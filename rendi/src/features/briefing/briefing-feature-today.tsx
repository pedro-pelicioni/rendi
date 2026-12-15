import Ionicons from '@expo/vector-icons/Ionicons'
import type { Account, useMobileWallet as UseMobileWallet } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { Link } from 'expo-router'
import { Button } from 'heroui-native/button'
import { Card } from 'heroui-native/card'
import { useEffect } from 'react'
import { RefreshControl, ScrollView, Text, View } from 'react-native'

import { buildNotificationContent } from '@/features/briefing/data-access/briefing-notification'
import { notificationsAllowed, scheduleDailyBriefing } from '@/features/briefing/data-access/notifications'
import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { computeStreak, dateKey, hasFillOn, isDue } from '@/features/plan/data-access/plan-logic'
import { rememberWallet, useFills, usePlan } from '@/features/plan/data-access/plan-store'
import type { Briefing } from '@/features/shared/data-access/api'
import { formatAmount, formatSignedUsd, formatTime, formatUsd } from '@/features/shared/data-access/format'
import { Attribution, BodyText, ChangeText, COLORS, SectionTitle, TokenAvatar } from '@/features/shared/ui/pocket-ui'
import { useTheme } from '@/features/shell/data-access/use-theme'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { WalletUiStatusAlert } from '@/features/wallet/ui/wallet-ui-status-alert'
import { formatError } from '@/features/wallet/util/format-error'
import { WalletFeatureAccount } from '@/features/wallet/wallet-feature-account'

const MAX_HOLDINGS = 8

export function BriefingFeatureToday() {
  const wallet = useMobileWallet()
  return wallet.account ? <Connected account={wallet.account} wallet={wallet} /> : <Welcome connect={wallet.connect} />
}

function Welcome({ connect }: { connect: () => Promise<unknown> }) {
  return (
    <ScrollView
      className="flex-1 bg-white dark:bg-black"
      contentContainerClassName="flex-grow justify-center gap-8 px-6 py-10"
    >
      <View className="gap-3">
        <Text className="text-4xl font-bold text-neutral-900 dark:text-white">Know your money before coffee.</Text>
        <BodyText>
          Every morning Rendi tells you what your Solana wallet is worth, what moved it, and has one small buy ready for
          you.
        </BodyText>
        <BodyText>
          Before you sign, it runs the transaction and shows what really leaves and enters your wallet, checked against
          the market price.
        </BodyText>
      </View>
      <WalletUiConnectButton connect={connect} size="lg">
        Connect wallet
      </WalletUiConnectButton>
      <Attribution />
    </ScrollView>
  )
}

function Connected({ account, wallet }: { account: Account; wallet: ReturnType<typeof UseMobileWallet> }) {
  const { tintColor } = useTheme()
  const briefing = useBriefing(account.address)
  const plan = usePlan()
  const fills = useFills()
  const { data: isSeeker } = useHasSeekerGenesisToken(account.address)

  useEffect(() => {
    rememberWallet(account.address)
  }, [account.address])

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
    <ScrollView
      className="flex-1 bg-white dark:bg-black"
      contentContainerClassName="gap-6 px-4 py-2 pb-10"
      refreshControl={
        <RefreshControl
          onRefresh={() => void briefing.refetch()}
          refreshing={briefing.isRefetching}
          tintColor={tintColor}
        />
      }
    >
      <WalletFeatureAccount account={account} disconnect={wallet.disconnect} />

      {briefing.isPending ? (
        <Card className="gap-2 p-5">
          <SectionTitle>Today</SectionTitle>
          <BodyText muted>{"Reading your wallet and today's prices…"}</BodyText>
        </Card>
      ) : briefing.isError ? (
        <View className="gap-3">
          <WalletUiStatusAlert
            description={formatError(briefing.error)}
            status="danger"
            title="Could not load your briefing"
          />
          <Button variant="outline" onPress={() => void briefing.refetch()}>
            Try again
          </Button>
        </View>
      ) : (
        <>
          <Summary briefing={briefing.data} />
          <TodayAction isSeeker={Boolean(isSeeker)} />
          <Holdings briefing={briefing.data} />
          <Insights briefing={briefing.data} />
        </>
      )}

      <Link asChild href="./activity">
        <Button variant="outline">
          <View className="flex-row items-center justify-center gap-2">
            <Ionicons color={tintColor} name="time-outline" size={18} />
            <Button.Label>Activity</Button.Label>
          </View>
        </Button>
      </Link>
    </ScrollView>
  )
}

function Summary({ briefing }: { briefing: Briefing }) {
  const changed = Math.abs(briefing.change24hUsd) >= 0.01
  return (
    <Card className="gap-4 p-5">
      <View className="gap-1">
        <SectionTitle>Today</SectionTitle>
        <Text className="text-5xl font-bold text-neutral-900 dark:text-white">{formatUsd(briefing.totalUsd)}</Text>
        {changed ? (
          <View className="flex-row items-center gap-2">
            <Text
              className="text-base font-semibold"
              style={{ color: briefing.change24hUsd >= 0 ? COLORS.up : COLORS.down }}
            >
              {formatSignedUsd(briefing.change24hUsd)}
            </Text>
            <ChangeText className="text-base" pct={briefing.change24hPct} />
            <Text className="text-sm text-neutral-500 dark:text-neutral-400">in 24 hours</Text>
          </View>
        ) : null}
      </View>
      {briefing.lines.length > 0 ? (
        <View className="gap-2">
          {briefing.lines.map((line) => (
            <BodyText key={line}>{line}</BodyText>
          ))}
        </View>
      ) : (
        <BodyText>{briefing.headline}</BodyText>
      )}
      {briefing.unpricedCount > 0 ? (
        <BodyText muted>
          {`${briefing.unpricedCount} token${briefing.unpricedCount === 1 ? ' has' : 's have'} no market price and ${briefing.unpricedCount === 1 ? 'is' : 'are'} not counted.`}
        </BodyText>
      ) : null}
      <Attribution asOf={briefing.asOf} />
    </Card>
  )
}

/** The one thing to do today: set a plan, review the buy, or see that it is done. */
function TodayAction({ isSeeker }: { isSeeker: boolean }) {
  const plan = usePlan()
  const fills = useFills()
  const now = new Date()
  const streak = computeStreak(fills, now, { graceDay: isSeeker })
  const doneToday = hasFillOn(fills, dateKey(now))

  if (!plan?.enabled) {
    return (
      <Card className="gap-3 p-5">
        <SectionTitle>Your daily buy</SectionTitle>
        <BodyText>
          Pick a token and a small amount. Rendi prepares the buy each morning and you approve it with one tap.
        </BodyText>
        <Link asChild href="/plan">
          <Button>Set up a daily buy</Button>
        </Link>
      </Card>
    )
  }

  const amount = formatUsd(plan.amountUsd)
  return (
    <Card className="gap-3 p-5">
      <View className="flex-row items-center justify-between">
        <SectionTitle>Your daily buy</SectionTitle>
        {streak > 0 ? (
          <Text className="text-sm font-semibold text-neutral-900 dark:text-white">{`${streak}-day streak`}</Text>
        ) : null}
      </View>
      {doneToday ? (
        <>
          <Text className="text-2xl font-bold text-neutral-900 dark:text-white">Done for today</Text>
          <BodyText
            muted
          >{`Next ${amount} of ${plan.buySymbol} tomorrow at ${formatTime(plan.hour, plan.minute)}.`}</BodyText>
        </>
      ) : (
        <>
          <Text className="text-2xl font-bold text-neutral-900 dark:text-white">{`${amount} of ${plan.buySymbol}`}</Text>
          <BodyText muted>
            {isDue(plan, fills, now)
              ? `Paid with ${plan.paySymbol}. Review what the transaction does, then sign.`
              : `Scheduled for ${formatTime(plan.hour, plan.minute)}, paid with ${plan.paySymbol}. You can also do it now.`}
          </BodyText>
          <Link asChild href="/review">
            <Button>Review and sign</Button>
          </Link>
        </>
      )}
    </Card>
  )
}

function Holdings({ briefing }: { briefing: Briefing }) {
  if (briefing.holdings.length === 0) return null
  const shown = briefing.holdings.slice(0, MAX_HOLDINGS)
  const hidden = briefing.holdings.length - shown.length
  return (
    <Card className="gap-4 p-5">
      <SectionTitle>What you hold</SectionTitle>
      {shown.map((holding) => (
        <View className="flex-row items-center gap-3" key={holding.mint}>
          <TokenAvatar imageUrl={holding.imageUrl} symbol={holding.symbol} />
          <View className="flex-1">
            <Text className="text-base font-semibold text-neutral-900 dark:text-white" numberOfLines={1}>
              {holding.symbol}
            </Text>
            <Text className="text-sm text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
              {`${formatAmount(holding.amount)} · ${holding.sharePct.toFixed(holding.sharePct >= 10 ? 0 : 1)}% of wallet`}
            </Text>
          </View>
          <View className="items-end">
            <Text className="text-base font-semibold text-neutral-900 dark:text-white">
              {formatUsd(holding.valueUsd)}
            </Text>
            <ChangeText pct={holding.change24hPct} />
          </View>
        </View>
      ))}
      {hidden > 0 ? <BodyText muted>{`And ${hidden} smaller holding${hidden === 1 ? '' : 's'}.`}</BodyText> : null}
      {briefing.illiquid.count > 0 ? (
        <BodyText muted>
          {`${briefing.illiquid.count} token${briefing.illiquid.count === 1 ? '' : 's'} with almost no liquidity (quoted at ${formatUsd(briefing.illiquid.valueUsd)}) ${briefing.illiquid.count === 1 ? 'is' : 'are'} left out: you could not really sell at that price.`}
        </BodyText>
      ) : null}
    </Card>
  )
}

function Insights({ briefing }: { briefing: Briefing }) {
  if (briefing.insights.length === 0) return null
  return (
    <Card className="gap-4 p-5">
      <SectionTitle>Why it moved</SectionTitle>
      {briefing.insights.map((insight) => (
        <View className="gap-1" key={`${insight.coinId}-${insight.postedAt}`}>
          <Text className="text-base font-semibold text-neutral-900 dark:text-white">{`${insight.symbol}: ${insight.title}`}</Text>
          <BodyText muted>{insight.description}</BodyText>
        </View>
      ))}
      <BodyText muted>AI Coin Insights by CoinGecko.</BodyText>
    </Card>
  )
}
