import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { useMemo } from 'react'
import { RefreshControl, View } from 'react-native'

import { moveCause } from '@/features/briefing/data-access/movers'
import { useBriefing, useHistory } from '@/features/briefing/data-access/use-briefing'
import { useDeposits } from '@/features/investor/data-access/deposit-store'
import { vaultState } from '@/features/investor/data-access/vault'
import { VaultPanel } from '@/features/investor/ui/vault-panel'
import { dateKey } from '@/features/plan/data-access/plan-logic'
import { useFills } from '@/features/plan/data-access/plan-store'
import { $serverWaking, type Briefing } from '@/features/shared/data-access/api'
import { formatAmount, formatSignedUsd, formatUsd } from '@/features/shared/data-access/format'
import {
  Attribution,
  ChangeText,
  Divider,
  Figure,
  GhostButton,
  Notice,
  Panel,
  SectionTitle,
  ShareBar,
  TokenAvatar,
  Txt,
  Screen,
} from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'
import { WalletChart } from '@/features/shared/ui/wallet-chart'
import { formatError } from '@/features/wallet/util/format-error'
import { useStore } from '@nanostores/react'

const MAX_HOLDINGS = 8

/** Read outside render, so the clock is not part of the component. */
function currentTime() {
  return Date.now()
}

/** Your Keep: the hoard itself. What you hold, what it is worth, what moved it, and the vault. */
export function KeepFeature() {
  const router = useRouter()
  const wallet = useMobileWallet()
  const address = wallet.account?.address
  const briefing = useBriefing(address)
  const history = useHistory(address)
  const fills = useFills()
  const deposits = useDeposits()
  const waking = useStore($serverWaking)
  const vault = vaultState(deposits, currentTime())

  return (
    <Screen
      refreshControl={
        <RefreshControl
          colors={[color.accent]}
          onRefresh={() => {
            void briefing.refetch()
            void history.refetch()
          }}
          progressBackgroundColor={color.surfaceHigh}
          refreshing={briefing.isRefetching}
          tintColor={color.accent}
        />
      }
    >
      {briefing.data ? (
        <>
          <Worth
            briefing={briefing.data}
            fillDates={fills.map((fill) => fill.date)}
            history={history.data && history.data.tracked.length > 0 ? history.data.points : undefined}
          />
          {briefing.isError ? (
            <Txt tone="dim" variant="small">
              Could not refresh just now. These are the last numbers that loaded.
            </Txt>
          ) : null}
          <Holdings briefing={briefing.data} />
          <Insights briefing={briefing.data} />
          <Attribution asOf={briefing.data.asOf} />
        </>
      ) : briefing.isError ? (
        <Notice
          action={<GhostButton label="Try again" onPress={() => void briefing.refetch()} />}
          text={formatError(briefing.error)}
          title="Could not load your wallet"
        />
      ) : (
        <Panel>
          <Txt variant="heading">{waking ? 'Waking the server' : 'Reading your wallet'}</Txt>
          <Txt tone="muted" variant="small">
            {waking
              ? 'The first load of the day can take up to a minute. It is fast after that.'
              : "Fetching your balances and today's prices."}
          </Txt>
        </Panel>
      )}
      <VaultPanel address={address} vault={vault} />
      <GhostButton icon="time-outline" label="Activity" onPress={() => router.navigate('/activity')} />
    </Screen>
  )
}

/** What the wallet is worth now, how it moved today, and the last seven days. */
function Worth({
  briefing,
  fillDates,
  history,
}: {
  briefing: Briefing
  fillDates: string[]
  history: { date: string; valueUsd: number }[] | undefined
}) {
  const changed = Math.abs(briefing.change24hUsd) >= 0.01
  // The server counts days in UTC. The chart is labelled in the phone's days, ending today,
  // so a buy signed this evening lands on today's point.
  const points = useMemo(() => {
    if (!history) return []
    const today = new Date()
    return history.map((point, index) => {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (history.length - 1 - index))
      // The last point is now: it always matches the number above the chart.
      const isLast = index === history.length - 1
      return { date: dateKey(day), valueUsd: isLast ? briefing.totalUsd : point.valueUsd }
    })
  }, [history, briefing.totalUsd])
  const buyDates = useMemo(() => new Set(fillDates), [fillDates])
  const empty = briefing.holdings.length === 0
  const cause = moveCause(briefing.change24hUsd, briefing.holdings)
  const tone = (usd: number) => (usd >= 0 ? 'up' : 'down')

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Figure size="xl">{formatUsd(briefing.totalUsd)}</Figure>
        {changed ? (
          <View style={{ gap: 4 }}>
            {/* One number for the whole wallet, in dollars; the tokens behind it are named in words below. */}
            <View style={{ alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Figure tone={tone(briefing.change24hUsd)}>{formatSignedUsd(briefing.change24hUsd)}</Figure>
              <Txt tone="muted" variant="small">
                in the last 24 hours
              </Txt>
            </View>
            {cause ? (
              <Txt tone="soft" variant="small">
                {cause}
              </Txt>
            ) : null}
          </View>
        ) : (
          <Txt tone="muted" variant="small">
            {empty ? 'Add SOL or USDC to this wallet to get started.' : 'No change in 24 hours.'}
          </Txt>
        )}
      </View>
      {!empty && points.length > 1 ? (
        <View style={{ gap: 6 }}>
          <WalletChart buyDates={buyDates} points={points} />
          <Txt tone="dim" variant="small">
            {"What you hold today, valued at each of the last 7 days' prices."}
          </Txt>
        </View>
      ) : null}
    </View>
  )
}

function Holdings({ briefing }: { briefing: Briefing }) {
  if (briefing.holdings.length === 0) return null
  const shown = briefing.holdings.slice(0, MAX_HOLDINGS)
  const hidden = briefing.holdings.length - shown.length
  return (
    <Panel>
      <SectionTitle>Holdings</SectionTitle>
      {shown.map((holding, index) => (
        <View key={holding.mint} style={{ gap: 14 }}>
          {index > 0 ? <Divider /> : null}
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
            <TokenAvatar imageUrl={holding.imageUrl} symbol={holding.symbol} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={{ alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt numberOfLines={1} variant="heading">
                  {holding.symbol}
                </Txt>
                <Figure>{formatUsd(holding.valueUsd)}</Figure>
              </View>
              <View style={{ alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' }}>
                <Figure size="sm" tone="muted">
                  {formatAmount(holding.amount)}
                </Figure>
                <ChangeText pct={holding.change24hPct} />
              </View>
              {holding.sharePct >= 1 ? <ShareBar pct={holding.sharePct} /> : null}
            </View>
          </View>
        </View>
      ))}
      {hidden > 0 ? (
        <Txt tone="muted" variant="small">{`And ${hidden} smaller holding${hidden === 1 ? '' : 's'}.`}</Txt>
      ) : null}
      {briefing.illiquid.count > 0 ? (
        <Txt tone="muted" variant="small">
          {`${briefing.illiquid.count} token${briefing.illiquid.count === 1 ? '' : 's'} with almost no liquidity (quoted at ${formatUsd(briefing.illiquid.valueUsd)}) ${briefing.illiquid.count === 1 ? 'is' : 'are'} left out: you could not really sell at that price.`}
        </Txt>
      ) : null}
      {briefing.truncated ? (
        <Txt tone="muted" variant="small">
          This wallet holds more tokens than could be priced just now, so the total may be short. SOL, USDC and USDT are
          always counted.
        </Txt>
      ) : null}
      {briefing.unpricedCount > 0 ? (
        <Txt tone="muted" variant="small">
          {`${briefing.unpricedCount} token${briefing.unpricedCount === 1 ? ' has' : 's have'} no market price and ${briefing.unpricedCount === 1 ? 'is' : 'are'} not counted.`}
        </Txt>
      ) : null}
    </Panel>
  )
}

/** CoinGecko's AI notes on the coins you hold. The move itself is already told above, in dollars and words. */
function Insights({ briefing }: { briefing: Briefing }) {
  if (briefing.insights.length === 0) return null
  return (
    <Panel>
      <SectionTitle>News on your coins</SectionTitle>
      {briefing.insights.map((insight) => (
        <View key={`${insight.coinId}-${insight.postedAt}`} style={{ gap: 4 }}>
          <Txt variant="heading">{`${insight.symbol}: ${insight.title}`}</Txt>
          <Txt tone="muted" variant="small">
            {insight.description}
          </Txt>
        </View>
      ))}
      <Txt tone="dim" variant="small">
        AI Coin Insights by CoinGecko.
      </Txt>
    </Panel>
  )
}
