import { getBase58Decoder } from '@solana/kit'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Account, useMobileWallet as UseMobileWallet } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Link } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { ScrollView, Text, View } from 'react-native'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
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
import { Attribution, BodyText, CheckRow, COLORS, SectionTitle } from '@/features/shared/ui/pocket-ui'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { WalletUiStatusAlert } from '@/features/wallet/ui/wallet-ui-status-alert'
import { formatError } from '@/features/wallet/util/format-error'

/** A Jupiter transaction carries a blockhash that expires in about a minute, so the review stays fresh. */
const REFRESH_MS = 25_000
const MAX_AGE_MS = 40_000
const WATCHED_HOLDINGS = 15

interface Review {
  changes: Awaited<ReturnType<typeof simulateForWallet>>['changes']
  fetchedAt: number
  quote: Quote
  slot: bigint
  verdict: ReviewVerdict
}

/** The transaction's blockhash is only good for about a minute, so an old review is rebuilt before signing. */
function isStale(review: Review) {
  return Date.now() - review.fetchedAt > MAX_AGE_MS
}

interface SignResult {
  confirmed: boolean
  paidUsd: number
  received: number
  signature: string
}

export function ReviewFeature() {
  const wallet = useMobileWallet()
  const plan = usePlan()

  if (!wallet.account) {
    return (
      <Page>
        <BodyText>{"Connect your wallet to review today's buy."}</BodyText>
        <WalletUiConnectButton connect={wallet.connect} size="lg">
          Connect wallet
        </WalletUiConnectButton>
      </Page>
    )
  }
  if (!plan) {
    return (
      <Page>
        <BodyText>There is no daily buy yet.</BodyText>
        <Link asChild href="/plan">
          <Button>Set up a daily buy</Button>
        </Link>
      </Page>
    )
  }
  return <ReviewBuy account={wallet.account} plan={plan} wallet={wallet} />
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView className="flex-1 bg-white dark:bg-black" contentContainerClassName="gap-6 px-4 py-4 pb-10">
      {children}
    </ScrollView>
  )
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
      addFill({
        buyMint: plan.buyMint,
        buySymbol: plan.buySymbol,
        date: dateKey(new Date()),
        paidUsd: current.verdict.paidUsd,
        received,
        signature,
      })
      void queryClient.invalidateQueries({ queryKey: ['briefing', account.address] })
      return { confirmed: status.confirmed, paidUsd: current.verdict.paidUsd, received, signature }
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
      return { changes: simulation.changes, fetchedAt: Date.now(), quote, slot: simulation.slot, verdict }
    },
    queryKey: ['review', account.address, plan.payMint, plan.buyMint, plan.amountUsd, cluster.url],
    refetchInterval: sign.isPending || sign.isSuccess ? false : REFRESH_MS,
    retry: 1,
    staleTime: 0,
  })

  if (sign.isSuccess) {
    const streak = computeStreak($fills.get(), new Date(), { graceDay: Boolean(isSeeker) })
    return (
      <Page>
        <Card className="gap-3 p-5">
          <SectionTitle>{sign.data.confirmed ? 'Confirmed' : 'Sent'}</SectionTitle>
          <Text className="text-3xl font-bold text-neutral-900 dark:text-white">
            {`+${formatAmount(sign.data.received)} ${plan.buySymbol}`}
          </Text>
          <BodyText>{`For ${formatUsd(sign.data.paidUsd)}. ${streak > 1 ? `That is ${streak} days in a row.` : 'Day one of your streak.'}`}</BodyText>
          {sign.data.confirmed ? null : (
            <BodyText muted>The network has not confirmed it yet. Check Activity in a moment.</BodyText>
          )}
          <BodyText muted>{`Signature ${sign.data.signature.slice(0, 8)}…${sign.data.signature.slice(-8)}`}</BodyText>
        </Card>
        <Link asChild href="/">
          <Button>Back to today</Button>
        </Link>
      </Page>
    )
  }

  if (!onMainnet) {
    return (
      <Page>
        <WalletUiStatusAlert
          description="Prices and swaps are mainnet data. Switch the cluster to Mainnet in Settings to review and sign a buy."
          status="danger"
          title="Mainnet only"
        />
      </Page>
    )
  }

  const data = review.data
  const blocked = data?.verdict.level === 'block'
  return (
    <Page>
      <Card className="gap-2 p-5">
        <SectionTitle>What you asked for</SectionTitle>
        <Text className="text-2xl font-bold text-neutral-900 dark:text-white">
          {`Buy ${formatUsd(plan.amountUsd)} of ${plan.buySymbol}`}
        </Text>
        <BodyText muted>{`Paid with ${plan.paySymbol} from your wallet.`}</BodyText>
      </Card>

      {review.isPending ? (
        <Card className="gap-2 p-5">
          <SectionTitle>Checking</SectionTitle>
          <BodyText muted>Building the transaction and running it against the network without sending it…</BodyText>
        </Card>
      ) : review.isError || !data ? (
        <View className="gap-3">
          <WalletUiStatusAlert
            description={formatError(review.error)}
            status="danger"
            title="Could not prepare the buy"
          />
          <Button variant="outline" onPress={() => void review.refetch()}>
            Try again
          </Button>
        </View>
      ) : (
        <>
          <Card className="gap-3 p-5">
            <SectionTitle>What this transaction does</SectionTitle>
            {data.changes.length === 0 ? (
              <BodyText muted>No balance changes could be read.</BodyText>
            ) : (
              data.changes.map((change) => (
                <View className="flex-row items-baseline justify-between" key={change.mint}>
                  <Text className="text-base text-neutral-900 dark:text-white">
                    {change.delta >= 0 ? 'You receive' : 'Leaves your wallet'}
                  </Text>
                  <Text className="text-lg font-bold" style={{ color: change.delta >= 0 ? COLORS.up : COLORS.down }}>
                    {`${change.delta >= 0 ? '+' : '-'}${formatAmount(Math.abs(change.delta))} ${change.symbol}`}
                  </Text>
                </View>
              ))
            )}
            <BodyText muted>
              Read from a simulation of the exact transaction you are about to sign, not from the quote.
            </BodyText>
          </Card>

          <Card className="gap-4 p-5">
            <SectionTitle>Checks</SectionTitle>
            {data.verdict.checks.map((check) => (
              <CheckRow
                detail={check.detail}
                key={`${check.title}-${check.detail}`}
                level={check.level}
                title={check.title}
              />
            ))}
            {data.verdict.costUsd !== null && data.verdict.received > 0 ? (
              <BodyText muted>
                {`${plan.buySymbol} is ${formatPrice(data.quote.output.priceUsd)} on the market. You pay ${formatUsd(data.verdict.paidUsd)} and receive ${formatUsd(data.verdict.receivedUsd)} worth.`}
              </BodyText>
            ) : null}
            <Attribution asOf={data.quote.asOf} />
          </Card>

          {sign.isError ? (
            <WalletUiStatusAlert description={formatError(sign.error)} status="danger" title="Not signed" />
          ) : null}

          {blocked ? (
            <WalletUiStatusAlert
              description="One of the checks failed, so Rendi will not send this to your wallet. Nothing was signed."
              status="danger"
              title="Refused"
            />
          ) : (
            <Button isDisabled={sign.isPending} size="lg" onPress={() => sign.mutate()}>
              {sign.isPending ? 'Waiting for your wallet…' : 'Sign with wallet'}
            </Button>
          )}
        </>
      )}
    </Page>
  )
}
