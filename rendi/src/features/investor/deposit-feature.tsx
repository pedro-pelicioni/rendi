import Ionicons from '@expo/vector-icons/Ionicons'
import { getBase58Decoder } from '@solana/kit'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Account, useMobileWallet as UseMobileWallet } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { XP } from '@/features/game/data-access/game-logic'
import { logEvent } from '@/features/game/data-access/game-store'
import { $deposits, addDeposit, useDeposits } from '@/features/investor/data-access/deposit-store'
import { type DepositVerdict, judgeDeposit, SETUP_FROM_SOL } from '@/features/investor/data-access/deposit-verdict'
import { useInvestor } from '@/features/investor/data-access/investor-store'
import { useYields } from '@/features/investor/data-access/use-yields'
import { KEY_SOL_ESTIMATE, monthsText, paybackMonths } from '@/features/investor/data-access/vault'
import { formatApy, RiskTag } from '@/features/investor/ui/risk-tag'
import { KeyArt, VaultKeyCard } from '@/features/investor/ui/vault-key'
import {
  decodeTransaction,
  type KnownToken,
  readTransaction,
  simulateForWallet,
  waitForConfirmation,
} from '@/features/review/data-access/review-engine'
import type { BalanceChange } from '@/features/review/data-access/verdict'
import { api, type EarnTransaction, type YieldPool } from '@/features/shared/data-access/api'
import { SOL_MINT } from '@/features/shared/data-access/config'
import { formatAmount, formatUsd } from '@/features/shared/data-access/format'
import {
  Attribution,
  CheckRow,
  Divider,
  Field,
  Figure,
  GhostButton,
  Notice,
  Panel,
  Pill,
  PrimaryButton,
  Screen,
  SectionTitle,
  Tag,
  TokenAvatar,
  Txt,
} from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { formatError } from '@/features/wallet/util/format-error'

/** The transaction carries a blockhash that expires in about a minute, so the review stays fresh. */
const REFRESH_MS = 25_000
const MAX_AGE_MS = 40_000
const WATCHED_HOLDINGS = 15
/** SOL kept back for fees and the one-time account cost when depositing SOL itself. */
const SOL_RESERVE = 0.05
const DOLLARS = new Set(['PYUSD', 'USDC', 'USDT'])

interface DepositReview {
  changes: BalanceChange[]
  fetchedAt: number
  built: EarnTransaction
  slot: bigint
  verdict: DepositVerdict
}

/** The blockhash is only good for about a minute, so an old review is rebuilt before signing. */
function isStale(review: DepositReview) {
  return Date.now() - review.fetchedAt > MAX_AGE_MS
}

function timeNow() {
  return Date.now()
}

interface DepositResult {
  amount: number
  confirmed: boolean
  first: boolean
  /** Months this deposit needs to earn back the key it bought, or null when it bought none. */
  keyMonths: number | null
  signature: string
}

/** Puts idle money to work in a lending market, from the person's own wallet, after Rendi's review. */
export function DepositFeature() {
  const router = useRouter()
  const wallet = useMobileWallet()
  const investor = useInvestor()
  const { pool: poolId } = useLocalSearchParams<{ pool?: string }>()
  const yields = useYields(investor?.id ?? null)
  const pool = yields.data?.pools.find((item) => item.id === poolId)

  if (!wallet.account) {
    return (
      <Screen>
        <Txt tone="soft">Connect your wallet to deposit from it.</Txt>
        <WalletUiConnectButton connect={wallet.connect} />
      </Screen>
    )
  }
  if (yields.isPending) {
    return (
      <Screen>
        <Txt tone="muted">Loading the market…</Txt>
      </Screen>
    )
  }
  if (!pool?.deposit) {
    return (
      <Screen>
        <Notice
          action={<GhostButton label="Back to Earn" onPress={() => router.back()} />}
          text="This market is not in your list right now, or Rendi cannot build its deposit."
          title="Not available"
        />
      </Screen>
    )
  }
  return <DepositInto account={wallet.account} pool={pool} wallet={wallet} />
}

function DepositInto({
  account,
  pool,
  wallet,
}: {
  account: Account
  pool: YieldPool
  wallet: ReturnType<typeof UseMobileWallet>
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { cluster } = useAppCluster()
  const briefing = useBriefing(account.address)
  const onMainnet = cluster.id === 'solana:mainnet'
  const vaultOpen = useDeposits().length > 0
  const deposit = pool.deposit!
  const isDollar = DOLLARS.has(pool.asset)

  const holdings = briefing.data?.holdings ?? []
  const holding = holdings.find((item) => item.mint === pool.assetMint)
  const solPriceUsd = holdings.find((item) => item.mint === SOL_MINT)?.priceUsd ?? null
  const assetPriceUsd = holding?.priceUsd ?? (isDollar ? 1 : (solPriceUsd ?? 0))
  const balance = holding?.amount ?? 0
  const spendable = pool.assetMint === SOL_MINT ? Math.max(0, balance - SOL_RESERVE) : balance
  const cap = assetPriceUsd > 0 ? deposit.maxUsd / assetPriceUsd : 0
  const max = Math.floor(Math.min(spendable, cap) * 100) / 100

  const [text, setText] = useState(() => (max > 0 ? String(Math.min(max, isDollar ? 10 : 0.1)) : ''))
  const [reviewing, setReviewing] = useState(false)
  const amount = Number(text.replace(',', '.'))
  const problem = !(amount > 0)
    ? 'Type an amount.'
    : amount > spendable
      ? `You have ${formatAmount(spendable)} ${pool.asset} to deposit.`
      : amount > cap
        ? `Up to ${formatUsd(deposit.maxUsd)} at a time for now.`
        : null

  const sign = useMutation({
    mutationFn: async (): Promise<DepositResult> => {
      let current: DepositReview | undefined = review.data
      if (!current || isStale(current)) current = (await review.refetch()).data
      if (!current) throw new Error('Could not prepare the transaction. Try again.')
      if (current.verdict.level === 'block') throw new Error('Rendi will not send this transaction for signing.')

      const signatureBytes = await wallet.signAndSendTransaction(
        decodeTransaction(current.built.transaction),
        current.slot,
      )
      const signature = getBase58Decoder().decode(signatureBytes)
      const status = await waitForConfirmation(cluster.url, signature)
      if (status.failed) throw new Error('The network rejected the transaction. Nothing was deposited.')

      const first = $deposits.get().length === 0
      const paidKey = current.verdict.networkCostSol >= SETUP_FROM_SOL
      addDeposit({
        amount: current.verdict.paid,
        amountUsd: current.verdict.paid * assetPriceUsd,
        apy: pool.apy,
        asset: pool.asset,
        at: new Date().toISOString(),
        confirmed: status.confirmed,
        keyUsd: paidKey ? current.verdict.setupUsd : null,
        poolId: pool.id,
        project: pool.project,
        signature,
        strategyId: deposit.strategyId,
      })
      logEvent('deposit')
      void queryClient.invalidateQueries({ queryKey: ['briefing', account.address] })
      void queryClient.invalidateQueries({ queryKey: ['history', account.address] })
      return {
        amount: current.verdict.paid,
        confirmed: status.confirmed,
        first,
        keyMonths:
          paidKey && current.verdict.setupUsd
            ? paybackMonths(current.verdict.setupUsd, current.verdict.paid * assetPriceUsd, pool.apy)
            : null,
        signature,
      }
    },
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    },
  })

  const review = useQuery({
    enabled: onMainnet && reviewing && problem === null,
    gcTime: 0,
    queryFn: async (): Promise<DepositReview> => {
      const built = await api.earnTransaction({
        action: 'lend',
        amount: String(amount),
        strategy: deposit.strategyId,
        wallet: account.address,
      })
      const tokens = new Map<string, KnownToken>()
      for (const item of holdings) tokens.set(item.mint, { decimals: 0, symbol: item.symbol })
      tokens.set(built.assetMint, { decimals: built.decimals, symbol: built.asset })
      const simulation = await simulateForWallet({
        inMint: built.assetMint,
        outMint: built.assetMint,
        rpcUrl: cluster.url,
        tokens,
        transactionBase64: built.transaction,
        wallet: account.address,
        // Anything valuable in the wallet is watched, so a transaction that touches it is caught.
        watchMints: holdings.slice(0, WATCHED_HOLDINGS).map((item) => item.mint),
      })
      const read = readTransaction(built.transaction)
      const verdict = judgeDeposit({
        amount,
        apy: pool.apy,
        asset: pool.asset,
        assetMint: built.assetMint,
        assetPriceUsd,
        changes: simulation.changes,
        feeCharged: built.feeCharged,
        feePayer: read.feePayer,
        programs: read.programs,
        project: pool.project,
        simulationError: simulation.error,
        solMint: SOL_MINT,
        solPriceUsd,
        wallet: account.address,
      })
      return { built, changes: simulation.changes, fetchedAt: timeNow(), slot: simulation.slot, verdict }
    },
    queryKey: ['deposit-review', account.address, deposit.strategyId, amount, cluster.url],
    refetchInterval: sign.isPending || sign.isSuccess ? false : REFRESH_MS,
    retry: 0,
    staleTime: 0,
  })

  const data = review.data
  const blocked = data?.verdict.level === 'block'
  // The review's own numbers, once it has read a deposit that would go through.
  const exact = data && data.verdict.paid > 0 ? data.verdict : null
  useEffect(() => {
    if (blocked) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined)
  }, [blocked])

  if (sign.isSuccess) {
    return (
      <Screen>
        <Panel tone="accent">
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
            <Ionicons color={color.up} name="checkmark-circle" size={20} />
            <Txt tone="soft" variant="label">
              {sign.data.confirmed ? 'Confirmed on Solana' : 'Sent to Solana'}
            </Txt>
          </View>
          <View style={{ gap: 2 }}>
            <Figure size="lg" tone="up">{`${formatAmount(sign.data.amount)} ${pool.asset}`}</Figure>
            <Txt
              tone="soft"
              variant="small"
            >{`Now in ${pool.project}, earning about ${formatApy(pool.apy)} a year. The rate moves every day.`}</Txt>
          </View>
          {sign.data.first ? <Tag label={`+${XP.deposit} XP`} tone="accent" /> : null}
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
            <KeyArt size={32} />
            <Txt style={{ flex: 1 }} tone="soft" variant="small">
              {sign.data.keyMonths !== null
                ? `Your vault is open. It earns its key back in about ${monthsText(sign.data.keyMonths)}; watch it in Base.`
                : 'It went into your vault. Watch it grow in Base.'}
            </Txt>
          </View>
          {sign.data.confirmed ? null : (
            <Txt tone="muted" variant="small">
              The network has not confirmed it yet. Check your wallet in a moment.
            </Txt>
          )}
          <Figure size="sm" tone="dim">
            {`Signature ${sign.data.signature.slice(0, 8)}…${sign.data.signature.slice(-8)}`}
          </Figure>
        </Panel>
        <PrimaryButton label="See your vault" onPress={() => router.navigate('/base')} />
        <GhostButton label="Back to Earn" onPress={() => router.back()} />
      </Screen>
    )
  }

  return (
    <Screen>
      <Panel>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <TokenAvatar imageUrl={pool.imageUrl} size={40} symbol={pool.asset} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt numberOfLines={1} variant="heading">
              {pool.project}
            </Txt>
            <Txt numberOfLines={1} tone="muted" variant="small">{`${pool.detail} · ${pool.asset}`}</Txt>
          </View>
          <Figure size="lg" tone="accent">
            {formatApy(pool.apy)}
          </Figure>
        </View>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
          <RiskTag risk={pool.risk} />
          <Txt tone="dim" variant="small">
            a year, variable
          </Txt>
        </View>
        <Txt tone="muted" variant="small">
          {`${deposit.via} builds the transaction and your wallet signs it. Neither Rendi nor ${deposit.via} ever holds your ${pool.asset}.`}
        </Txt>
      </Panel>

      {!onMainnet ? (
        <Notice text="Deposits are mainnet only. Switch the cluster to Mainnet in Profile." title="Mainnet only" />
      ) : null}

      <Panel>
        <SectionTitle>How much</SectionTitle>
        <Txt tone="muted" variant="small">
          {briefing.isPending
            ? 'Reading your balance…'
            : `You have ${formatAmount(balance)} ${pool.asset}${pool.assetMint === SOL_MINT ? `, ${SOL_RESERVE} SOL stays for fees` : ''}.`}
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(isDollar ? [5, 10, 25] : [0.05, 0.1, 0.25])
            .filter((value) => value < max)
            .map((value) => (
              <Pill
                key={value}
                label={isDollar ? `$${value}` : `${value} SOL`}
                onPress={() => {
                  setReviewing(false)
                  setText(String(value))
                }}
                selected={amount === value}
              />
            ))}
          {max > 0 ? (
            <Pill
              label={`${max < cap ? 'All' : 'Max'} ${isDollar ? formatUsd(max) : `${max} SOL`}`}
              onPress={() => {
                setReviewing(false)
                setText(String(max))
              }}
              selected={amount === max}
            />
          ) : null}
        </View>
        <Field
          accessibilityLabel={`Amount in ${pool.asset}`}
          keyboardType="decimal-pad"
          onChangeText={(value) => {
            setReviewing(false)
            setText(value)
          }}
          placeholder={`Amount in ${pool.asset}`}
          value={text}
        />
        <Txt tone={problem && text ? 'down' : 'muted'} variant="small">
          {!text
            ? 'Pick or type an amount.'
            : problem
              ? problem
              : `About ${formatUsd(amount * assetPriceUsd * (pool.apy / 100))} a year at today's rate.`}
        </Txt>
      </Panel>

      <VaultKeyCard
        amountUsd={amount > 0 ? amount * assetPriceUsd : 0}
        apy={pool.apy}
        estimated={!exact}
        keySol={exact ? exact.networkCostSol : KEY_SOL_ESTIMATE}
        keyUsd={exact ? exact.setupUsd : solPriceUsd !== null ? KEY_SOL_ESTIMATE * solPriceUsd : null}
        maxUsd={isDollar ? max : 0}
        onPick={(value) => {
          setReviewing(false)
          setText(String(value))
        }}
        open={exact ? exact.networkCostSol < SETUP_FROM_SOL : vaultOpen}
        project={pool.project}
      />

      {!reviewing ? (
        <PrimaryButton
          disabled={problem !== null || !onMainnet}
          label="Review deposit"
          onPress={() => setReviewing(true)}
        />
      ) : review.isPending ? (
        <Panel>
          <Txt variant="heading">Running the transaction</Txt>
          <Txt tone="muted" variant="small">
            {`Rendi asks ${deposit.via} for the deposit and runs it against the network without sending it, to see what it would really do.`}
          </Txt>
        </Panel>
      ) : review.isError || !data ? (
        <Notice
          action={<GhostButton label="Try again" onPress={() => void review.refetch()} />}
          text={formatError(review.error)}
          title="Could not prepare the deposit"
        />
      ) : (
        <>
          <Panel>
            <SectionTitle>What this transaction does</SectionTitle>
            {data.changes.filter((change) => change.delta !== 0).length === 0 ? (
              <Txt tone="muted" variant="small">
                No balance changes could be read.
              </Txt>
            ) : (
              data.changes
                .filter((change) => change.delta !== 0)
                .map((change, index) => (
                  <View key={change.mint} style={{ gap: 14 }}>
                    {index > 0 ? <Divider /> : null}
                    <View style={{ gap: 2 }}>
                      <Txt tone="muted" variant="small">
                        {change.delta >= 0 ? 'Enters your wallet' : 'Leaves your wallet'}
                      </Txt>
                      <Figure size="lg" tone={change.delta >= 0 ? 'up' : 'down'}>
                        {`${change.delta >= 0 ? '+' : '−'}${formatAmount(Math.abs(change.delta))} ${change.symbol}`}
                      </Figure>
                    </View>
                  </View>
                ))
            )}
            <Txt tone="dim" variant="small">
              Read from a simulation of the exact transaction you are about to sign.
            </Txt>
          </Panel>

          <Panel tone={blocked ? 'danger' : 'plain'}>
            <SectionTitle>Checks</SectionTitle>
            {data.verdict.checks.map((check, index) => (
              <Animated.View
                entering={FadeInDown.delay(index * 130).duration(240)}
                key={`${check.title}-${check.detail}`}
              >
                <CheckRow detail={check.detail} level={check.level} title={check.title} />
              </Animated.View>
            ))}
            <Attribution asOf={data.built.asOf} />
          </Panel>

          {sign.isError ? <Notice text={formatError(sign.error)} title="Not signed" /> : null}

          {blocked ? (
            <Notice
              text="A check failed, so Rendi will not send this to your wallet. Nothing was signed and nothing left your wallet."
              title="Refused"
            />
          ) : (
            <PrimaryButton
              disabled={sign.isPending}
              hint={sign.isPending || $deposits.get().length > 0 ? undefined : `+${XP.deposit} XP`}
              label={sign.isPending ? 'Waiting for your wallet…' : 'Deposit with wallet'}
              onPress={() => sign.mutate()}
            />
          )}
          <GhostButton label="Change amount" onPress={() => setReviewing(false)} />
        </>
      )}
    </Screen>
  )
}
