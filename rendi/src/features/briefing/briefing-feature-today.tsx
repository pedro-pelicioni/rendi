import Ionicons from '@expo/vector-icons/Ionicons'
import { useStore } from '@nanostores/react'
import type { Account, useMobileWallet as UseMobileWallet } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { useEffect, useMemo } from 'react'
import { Pressable, RefreshControl, View } from 'react-native'

import { buildNotificationContent } from '@/features/briefing/data-access/briefing-notification'
import { topMovers } from '@/features/briefing/data-access/movers'
import { EarnCard } from '@/features/investor/ui/earn-card'
import { notificationsAllowed, scheduleDailyBriefing } from '@/features/briefing/data-access/notifications'
import { useBriefing, useHistory } from '@/features/briefing/data-access/use-briefing'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { XP } from '@/features/game/data-access/game-logic'
import { logEvent, useGame } from '@/features/game/data-access/game-store'
import { useRen } from '@/features/game/data-access/use-ren'
import { RenCard, RenSprite } from '@/features/game/ui/ren'
import { computeStreak, dateKey, hasFillOn, isDue } from '@/features/plan/data-access/plan-logic'
import { rememberWallet, useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { $serverWaking, type Briefing } from '@/features/shared/data-access/api'
import {
  formatAmount,
  formatSignedPct,
  formatSignedUsd,
  formatTime,
  formatUsd,
} from '@/features/shared/data-access/format'
import {
  Attribution,
  ChangeText,
  Divider,
  Figure,
  GhostButton,
  LevelChip,
  Notice,
  Panel,
  PixelText,
  PrimaryButton,
  Screen,
  SectionTitle,
  ShareBar,
  Tag,
  TokenAvatar,
  Txt,
} from '@/features/shared/ui/kit'
import { Mark } from '@/features/shared/ui/mark'
import { PixelBox } from '@/features/shared/ui/pixel'
import { color } from '@/features/shared/ui/theme'
import { WalletChart } from '@/features/shared/ui/wallet-chart'
import { markSignedIn, useSignedInAt } from '@/features/wallet/data-access/sign-in-store'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { useSkrName } from '@/features/wallet/data-access/use-skr-name'
import { useWalletSignIn } from '@/features/wallet/data-access/use-wallet-sign-in'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { ellipsify } from '@/features/wallet/util/ellipsify'
import { formatError } from '@/features/wallet/util/format-error'
import { saveWalletForWidget } from '@/features/widgets/widget-data'
import { updateWidgets } from '@/features/widgets/update-widgets'

const MAX_HOLDINGS = 8
const SIGN_IN_STATEMENT = 'Sign in to Rendi. This proves the wallet is yours. It is free and moves no funds.'

type Wallet = ReturnType<typeof UseMobileWallet>

export function BriefingFeatureToday() {
  const wallet = useMobileWallet()
  return wallet.account ? <Home account={wallet.account} wallet={wallet} /> : <Welcome connect={wallet.connect} />
}

const FACTS = [
  {
    text: 'What you hold, what it is worth and what moved it, priced by CoinGecko every morning.',
    title: 'Your wallet, read for you',
  },
  {
    text: 'Rendi runs the transaction first and shows what really leaves and enters your wallet. If the price is off, it refuses.',
    title: 'One small buy, checked before you sign',
  },
  {
    text: 'Ren, your dragon, wakes when you sign your daily buy and grows with your level. Seeker owners get one day off a week.',
    title: 'A dragon that guards the habit',
  },
]

function Welcome({ connect }: { connect: () => Promise<unknown> }) {
  return (
    <Screen inset>
      <View style={{ gap: 30, paddingTop: 36 }}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
          <Mark size={30} />
          <Txt variant="title">Rendi</Txt>
        </View>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <RenSprite mood="sleep" size={200} />
          <Txt tone="muted" variant="small">
            Ren is asleep on an empty hoard.
          </Txt>
        </View>
        <Txt variant="hero">Build a habit your wallet can show for it.</Txt>
        <View style={{ gap: 16 }}>
          {FACTS.map((fact, index) => (
            <View key={fact.title} style={{ gap: 16 }}>
              {index > 0 ? <Divider /> : null}
              <View style={{ gap: 4 }}>
                <Txt variant="heading">{fact.title}</Txt>
                <Txt tone="muted">{fact.text}</Txt>
              </View>
            </View>
          ))}
        </View>
        <View style={{ gap: 12 }}>
          <WalletUiConnectButton connect={connect} />
          <Txt style={{ textAlign: 'center' }} tone="dim" variant="small">
            Rendi never holds your keys or your funds.
          </Txt>
        </View>
        <Attribution />
      </View>
    </Screen>
  )
}

function Home({ account, wallet }: { account: Account; wallet: Wallet }) {
  const router = useRouter()
  const briefing = useBriefing(account.address)
  const history = useHistory(account.address)
  const plan = usePlan()
  const fills = useFills()
  const game = useGame()
  const waking = useStore($serverWaking)
  const { data: isSeeker } = useHasSeekerGenesisToken(account.address)
  const { data: skrName } = useSkrName(account.address)
  const ren = useRen(Boolean(isSeeker))

  // The home screen widgets read the last numbers that loaded, so they can redraw with the app closed.
  const numbers = briefing.data
  useEffect(() => {
    if (!numbers) return
    saveWalletForWidget({
      asOf: numbers.asOf,
      change24hPct: numbers.change24hPct,
      change24hUsd: numbers.change24hUsd,
      isSeeker: Boolean(isSeeker),
      totalUsd: numbers.totalUsd,
    })
    void updateWidgets()
  }, [numbers, isSeeker])

  useEffect(() => {
    rememberWallet(account.address)
  }, [account.address])

  // Reading today's numbers is the daily check-in.
  const loaded = briefing.isSuccess
  useEffect(() => {
    if (loaded) logEvent('check-in')
  }, [loaded])

  // Every time fresh numbers arrive, tomorrow morning's notification is rewritten with them.
  const notification = briefing.data?.notification
  useEffect(() => {
    if (!notification || !plan?.enabled) return
    void (async () => {
      if (await notificationsAllowed()) {
        await scheduleDailyBriefing(plan, buildNotificationContent(notification, plan, fills, new Date()))
      }
    })()
  }, [notification, plan, fills])

  return (
    <Screen
      inset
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
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt numberOfLines={1} variant="heading">
            {skrName ?? ellipsify(account.address)}
          </Txt>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
            {isSeeker ? <Ionicons color={color.up} name="checkmark-circle" size={14} /> : null}
            <Txt tone="muted" variant="small">
              {isSeeker ? 'Seeker verified' : (account.label ?? 'Wallet connected')}
            </Txt>
          </View>
        </View>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.navigate('/base')}>
          <LevelChip level={game.level} />
        </Pressable>
      </View>

      <Pressable accessibilityHint="Opens your base" accessibilityRole="link" onPress={() => router.navigate('/base')}>
        <RenCard game={game} ren={ren} />
      </Pressable>

      <Pressable
        accessibilityHint="Opens the chat with Ren"
        accessibilityRole="button"
        onPress={() => router.navigate('/ask')}
      >
        {({ pressed }) => (
          <PixelBox edge={pressed ? color.text : color.accent} fill={color.accentWash} padding={12}>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
              <PixelText size={17} tone="accent">
                Ask Ren
              </PixelText>
              <Txt numberOfLines={2} style={{ flex: 1 }} tone="soft" variant="small">
                Why did it move? What is risky? Ask about your wallet in any language.
              </Txt>
              <Ionicons color={color.accent} name="chatbubble-ellipses" size={22} />
            </View>
          </PixelBox>
        )}
      </Pressable>

      {/* The wallet's numbers need market data. Level, the free signature and today's mission do not,
          so they stay on screen while the numbers load or when they cannot be read. */}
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
      <EarnCard holdings={briefing.data?.holdings} />
      <VerifyWallet account={account} rewarded={!game.signedIn} wallet={wallet} />
      <TodayMission isSeeker={Boolean(isSeeker)} />
      {briefing.data ? (
        <>
          <Holdings briefing={briefing.data} />
          <WhatChanged briefing={briefing.data} />
          <Attribution asOf={briefing.data.asOf} />
        </>
      ) : null}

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
  const movers = topMovers(briefing.holdings)
  const tone = (usd: number) => (usd >= 0 ? 'up' : 'down')

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Figure size="xl">{formatUsd(briefing.totalUsd)}</Figure>
        {changed ? (
          <View style={{ gap: 6 }}>
            <View style={{ alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Figure tone={tone(briefing.change24hUsd)}>
                {`${formatSignedUsd(briefing.change24hUsd)} (${formatSignedPct(briefing.change24hPct)})`}
              </Figure>
              <Txt tone="muted" variant="small">
                whole wallet, last 24 hours
              </Txt>
            </View>
            {/* Which tokens made that change, so the number above is never anonymous. */}
            {movers.length > 0 ? (
              <View style={{ alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Txt tone="muted" variant="small">
                  Moved by
                </Txt>
                {movers.map((mover, index) => (
                  <View key={mover.mint} style={{ alignItems: 'baseline', flexDirection: 'row', gap: 5 }}>
                    <Txt variant="label">{mover.symbol}</Txt>
                    <Figure size="sm" tone={tone(mover.change24hUsd)}>
                      {`${formatSignedUsd(mover.change24hUsd)} (${formatSignedPct(mover.change24hPct)})`}
                    </Figure>
                    {index < movers.length - 1 ? (
                      <Txt tone="dim" variant="small">
                        and
                      </Txt>
                    ) : null}
                  </View>
                ))}
              </View>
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

/** A free signature: proves the wallet is the user's without spending anything. */
function VerifyWallet({ account, rewarded, wallet }: { account: Account; rewarded: boolean; wallet: Wallet }) {
  const { cluster } = useAppCluster()
  const signedInAt = useSignedInAt(account.address)
  const signIn = useWalletSignIn({ account, cluster: cluster.id, signIn: wallet.signIn })
  if (signedInAt) return null

  return (
    <Panel>
      <View style={{ gap: 4 }}>
        <Txt variant="heading">Verify this wallet</Txt>
        <Txt tone="muted" variant="small">
          Sign a message to prove the wallet is yours. It is free and nothing leaves your wallet.
        </Txt>
      </View>
      <GhostButton
        disabled={signIn.isPending}
        hint={signIn.isPending || !rewarded ? undefined : `+${XP.signIn} XP`}
        label={signIn.isPending ? 'Waiting for your wallet…' : 'Sign in with wallet'}
        onPress={() =>
          signIn.mutate(SIGN_IN_STATEMENT, {
            onSuccess: () => {
              markSignedIn(account.address)
              logEvent('sign-in')
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
            },
          })
        }
      />
      {signIn.isError ? <Notice text={formatError(signIn.error)} title="Not signed" /> : null}
    </Panel>
  )
}

/** The one thing to do today: set a plan, review the buy, or see that it is done. */
function TodayMission({ isSeeker }: { isSeeker: boolean }) {
  const router = useRouter()
  const plan = usePlan()
  const fills = useFills()
  const now = new Date()
  const streak = computeStreak(fills, now, { graceDay: isSeeker })
  const doneToday = hasFillOn(fills, dateKey(now))
  const streakTag = streak > 0 ? <Tag label={`${streak}-day streak`} tone="accent" /> : null

  if (!plan?.enabled) {
    return (
      <Panel tone="accent">
        <SectionTitle>{"Today's mission"}</SectionTitle>
        <View style={{ gap: 4 }}>
          <Txt variant="title">Set up your daily buy</Txt>
          <Txt tone="soft" variant="small">
            Pick a token and a small amount. Rendi prepares the buy each morning and you approve it yourself.
          </Txt>
        </View>
        <PrimaryButton hint={`+${XP.planSet} XP`} label="Choose a token" onPress={() => router.navigate('/plan')} />
      </Panel>
    )
  }

  const amount = formatUsd(plan.amountUsd)
  if (doneToday) {
    return (
      <Panel>
        <SectionTitle right={streakTag}>{"Today's mission"}</SectionTitle>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
          <Ionicons color={color.up} name="checkmark-circle" size={24} />
          <Txt variant="title">Done for today</Txt>
        </View>
        <Txt tone="muted" variant="small">
          {`Next ${amount} of ${plan.buySymbol} tomorrow at ${formatTime(plan.hour, plan.minute)}.`}
        </Txt>
      </Panel>
    )
  }

  const due = isDue(plan, fills, now)
  return (
    <Panel tone={due ? 'accent' : 'plain'}>
      <SectionTitle right={streakTag}>{"Today's mission"}</SectionTitle>
      <View style={{ gap: 4 }}>
        <Txt variant="title">{`Buy ${amount} of ${plan.buySymbol}`}</Txt>
        <Txt tone="soft" variant="small">
          {due
            ? `Paid with ${plan.paySymbol}. Review what the transaction does, then sign.`
            : `Scheduled for ${formatTime(plan.hour, plan.minute)}, paid with ${plan.paySymbol}. You can also do it now.`}
        </Txt>
      </View>
      <PrimaryButton hint={`+${XP.buy} XP`} label="Review and sign" onPress={() => router.navigate('/review')} />
    </Panel>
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

function WhatChanged({ briefing }: { briefing: Briefing }) {
  if (briefing.lines.length === 0 && briefing.insights.length === 0) return null
  return (
    <Panel>
      <SectionTitle>What changed</SectionTitle>
      {briefing.lines.map((line) => (
        <Txt key={line} tone="soft">
          {line}
        </Txt>
      ))}
      {briefing.insights.map((insight) => (
        <View key={`${insight.coinId}-${insight.postedAt}`} style={{ gap: 4 }}>
          <Txt variant="heading">{`${insight.symbol}: ${insight.title}`}</Txt>
          <Txt tone="muted" variant="small">
            {insight.description}
          </Txt>
        </View>
      ))}
      {briefing.insights.length > 0 ? (
        <Txt tone="dim" variant="small">
          AI Coin Insights by CoinGecko.
        </Txt>
      ) : null}
    </Panel>
  )
}
