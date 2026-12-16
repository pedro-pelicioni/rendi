import Ionicons from '@expo/vector-icons/Ionicons'
import { getBase58Decoder } from '@solana/kit'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Account, useMobileWallet as UseMobileWallet } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { useEffect } from 'react'
import { View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { XP } from '@/features/game/data-access/game-logic'
import { logEvent } from '@/features/game/data-access/game-store'
import { computeStreak, dateKey, type Plan } from '@/features/plan/data-access/plan-logic'
import { $fills, addFill, usePlan } from '@/features/plan/data-access/plan-store'
import {
  decodeTransaction,
  type KnownToken,
  readReceivedAmount,
  simulateForWallet,
  waitForConfirmation,
} from '@/features/review/data-access/review-engine'
import { judgeReview, type ReviewVerdict } from '@/features/review/data-access/verdict'
import { api, type Quote } from '@/features/shared/data-access/api'
import { SOL_MINT } from '@/features/shared/data-access/config'
import { formatAmount, formatPrice, formatUsd } from '@/features/shared/data-access/format'
import {
  Attribution,
  CheckRow,
  Divider,
  Figure,
  GhostButton,
  Notice,
  Panel,
  PrimaryButton,
  Screen,
  SectionTitle,
  Tag,
  Txt,
} from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { formatError } from '@/features/wallet/util/format-error'

/** A Jupiter transaction carries a blockhash that expires in about a minute, so the review stays fresh. */
const REFRESH_MS = 25_000
const MAX_AGE_MS = 40_000
const WATCHED_HOLDINGS = 15

interface Review {
  changes: Awaited<ReturnType<typeof simulateForWallet>>['changes']
  fetchedAt: number
  quote: Quote
  /** False when the network rejected the transaction outright, for example for lack of funds. */
  simulated: boolean
  slot: bigint
  verdict: ReviewVerdict
}

/** The transaction's blockhash is only good for about a minute, so an old review is rebuilt before signing. */
function isStale(review: Review) {
  return Date.now() - review.fetchedAt > MAX_AGE_MS
}

interface SignResult {
  confirmed: boolean
  /** Whether this was the first buy of the day, the one that earns XP. */
  firstToday: boolean
  paidUsd: number
  received: number
  signature: string
}

export function ReviewFeature() {
  const router = useRouter()
  const wallet = useMobileWallet()
  const plan = usePlan()

  if (!wallet.account) {
    return (
      <Screen>
        <Txt tone="soft">{"Connect your wallet to review today's buy."}</Txt>
        <WalletUiConnectButton connect={wallet.connect} />
      </Screen>
    )
  }
  if (!plan) {
    return (
      <Screen>
        <Txt tone="soft">There is no daily buy yet.</Txt>
        <PrimaryButton label="Set up a daily buy" onPress={() => router.navigate('/plan')} />
      </Screen>
    )
  }
  return <ReviewBuy account={wallet.account} plan={plan} wallet={wallet} />
}

function ReviewBuy({
  account,
  plan,
  wallet,
}: {
  account: Account
  plan: Plan
  wallet: ReturnType<typeof UseMobileWallet>
}) {
  const router = useRouter()
  const { cluster } = useAppCluster()
  const queryClient = useQueryClient()
  const briefing = useBriefing(account.address)
  const { data: isSeeker } = useHasSeekerGenesisToken(account.address)
  const onMainnet = cluster.id === 'solana:mainnet'

  const sign = useMutation({
    mutationFn: async (): Promise<SignResult> => {
      let current: Review | undefined = review.data
      if (!current || isStale(current)) {
        current = (await review.refetch()).data
      }
      if (!current) throw new Error('Could not prepare the transaction. Try again.')
      if (current.verdict.level === 'block') throw new Error('Rendi will not send this transaction for signing.')

      const signatureBytes = await wallet.signAndSendTransaction(
        decodeTransaction(current.quote.transaction),
        current.slot,
      )
      const signature = getBase58Decoder().decode(signatureBytes)
      const status = await waitForConfirmation(cluster.url, signature)
      if (status.failed) throw new Error('The network rejected the transaction. Nothing was bought.')

      const actual = status.confirmed
        ? await readReceivedAmount(cluster.url, signature, account.address, plan.buyMint)
        : null
      const received = actual !== null && actual > 0 ? actual : current.verdict.received
      const today = dateKey(new Date())
      const firstToday = !$fills.get().some((fill) => fill.date === today)
      addFill({
        buyMint: plan.buyMint,
        buySymbol: plan.buySymbol,
        date: today,
        paidUsd: current.verdict.paidUsd,
        received,
        signature,
      })
      void queryClient.invalidateQueries({ queryKey: ['briefing', account.address] })
      void queryClient.invalidateQueries({ queryKey: ['history', account.address] })
      return { confirmed: status.confirmed, firstToday, paidUsd: current.verdict.paidUsd, received, signature }
    },
    onSuccess: () => {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
    },
  })

  const review = useQuery({
    enabled: onMainnet,
    gcTime: 0,
    queryFn: async (): Promise<Review> => {
      const quote = await api.quote({
        amountUsd: plan.amountUsd,
        inputMint: plan.payMint,
        outputMint: plan.buyMint,
        wallet: account.address,
      })
      const inSymbol = quote.input.symbol ?? plan.paySymbol
      const outSymbol = quote.output.symbol ?? plan.buySymbol
      const holdings = briefing.data?.holdings ?? []
      const tokens = new Map<string, KnownToken>()
      for (const holding of holdings) tokens.set(holding.mint, { decimals: 0, symbol: holding.symbol })
      tokens.set(plan.payMint, { decimals: quote.input.decimals, symbol: inSymbol })
      tokens.set(plan.buyMint, { decimals: quote.output.decimals, symbol: outSymbol })

      const simulation = await simulateForWallet({
        inMint: plan.payMint,
        outMint: plan.buyMint,
        rpcUrl: cluster.url,
        tokens,
        transactionBase64: quote.transaction,
        wallet: account.address,
        // Anything valuable in the wallet is watched, so a transaction that touches it is caught.
        watchMints: holdings.slice(0, WATCHED_HOLDINGS).map((holding) => holding.mint),
      })
      const verdict = judgeReview({
        changes: simulation.changes,
        inMint: plan.payMint,
        inPriceUsd: quote.input.priceUsd,
        inSymbol,
        outMint: plan.buyMint,
        outPriceUsd: quote.output.priceUsd,
        outSymbol,
        plannedIn: Number(quote.quote.inAmount) / 10 ** quote.input.decimals,
        simulationError: simulation.error,
        solMint: SOL_MINT,
        tokenFlags: quote.output.check.flags,
      })
      return {
        changes: simulation.changes,
        fetchedAt: Date.now(),
        quote,
        simulated: simulation.error === null,
        slot: simulation.slot,
        verdict,
      }
    },
    queryKey: ['review', account.address, plan.payMint, plan.buyMint, plan.amountUsd, cluster.url],
    refetchInterval: sign.isPending || sign.isSuccess ? false : REFRESH_MS,
    retry: 1,
    staleTime: 0,
  })

  const data = review.data
  const blocked = data?.verdict.level === 'block'

  // The shield earns its entry when a transaction that would have gone through is stopped by a check
  // (bad price, risky token, takes more than agreed). A wallet that simply cannot pay does not count.
  const caught = blocked && Boolean(data?.simulated)
  useEffect(() => {
    if (!blocked) return
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined)
    if (caught) logEvent('shield')
  }, [blocked, caught])

  if (sign.isSuccess) {
    const streak = computeStreak($fills.get(), new Date(), { graceDay: Boolean(isSeeker) })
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
            <Figure size="lg" tone="up">{`+${formatAmount(sign.data.received)} ${plan.buySymbol}`}</Figure>
            <Txt tone="soft" variant="small">{`For ${formatUsd(sign.data.paidUsd)}.`}</Txt>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Tag label={streak > 1 ? `${streak} days in a row` : 'Day one'} tone="accent" />
            {sign.data.firstToday ? <Tag label={`+${XP.buy} XP`} tone="accent" /> : null}
          </View>
          {sign.data.confirmed ? null : (
            <Txt tone="muted" variant="small">
              The network has not confirmed it yet. Check Activity in a moment.
            </Txt>
          )}
          <Figure size="sm" tone="dim">
            {`Signature ${sign.data.signature.slice(0, 8)}…${sign.data.signature.slice(-8)}`}
          </Figure>
        </Panel>
        <PrimaryButton label="Back to home" onPress={() => router.dismissTo('/')} />
        <GhostButton label="See your base" onPress={() => router.navigate('/base')} />
      </Screen>
    )
  }

  if (!onMainnet) {
    return (
      <Screen>
        <Notice
          text="Prices and swaps are mainnet data. Switch the cluster to Mainnet in Profile to review and sign a buy."
          title="Mainnet only"
        />
      </Screen>
    )
  }

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Txt tone="muted" variant="label">
          You asked for
        </Txt>
        <Txt variant="display">{`${formatUsd(plan.amountUsd)} of ${plan.buySymbol}`}</Txt>
        <Txt tone="muted" variant="small">{`Paid with ${plan.paySymbol} from your wallet.`}</Txt>
      </View>

      {review.isPending ? (
        <Panel>
          <Txt variant="heading">Running the transaction</Txt>
          <Txt tone="muted" variant="small">
            Rendi builds the swap and runs it against the network without sending it, to see what it would really do.
          </Txt>
        </Panel>
      ) : review.isError || !data ? (
        <Notice
          action={<GhostButton label="Try again" onPress={() => void review.refetch()} />}
          text={formatError(review.error)}
          title="Could not prepare the buy"
        />
      ) : (
        <>
          <Panel>
            <SectionTitle>What this transaction does</SectionTitle>
            {data.changes.length === 0 ? (
              <Txt tone="muted" variant="small">
                No balance changes could be read.
              </Txt>
            ) : (
              data.changes.map((change, index) => (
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
              Read from a simulation of the exact transaction you are about to sign, not from the quote.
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
            {data.verdict.costUsd !== null && data.verdict.received > 0 ? (
              <Txt tone="muted" variant="small">
                {`${plan.buySymbol} is ${formatPrice(data.quote.output.priceUsd)} on the market. You pay ${formatUsd(data.verdict.paidUsd)} and receive ${formatUsd(data.verdict.receivedUsd)} worth.`}
              </Txt>
            ) : null}
            <Attribution asOf={data.quote.asOf} />
          </Panel>

          {sign.isError ? <Notice text={formatError(sign.error)} title="Not signed" /> : null}

          {blocked ? (
            <Notice
              text={
                data.simulated
                  ? 'A check failed, so Rendi will not send this to your wallet. Nothing was signed and nothing left your wallet.'
                  : `This would not go through, so Rendi will not send it to your wallet. Add ${plan.paySymbol} and a little SOL for the network fee, then open this review again.`
              }
              title="Refused"
            />
          ) : (
            <PrimaryButton
              disabled={sign.isPending}
              hint={sign.isPending ? undefined : `+${XP.buy} XP`}
              label={sign.isPending ? 'Waiting for your wallet…' : 'Sign with wallet'}
              onPress={() => sign.mutate()}
            />
          )}
        </>
      )}
    </Screen>
  )
}
