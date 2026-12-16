import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Linking, Pressable, StyleSheet, View } from 'react-native'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { depositedIn, useDeposits } from '@/features/investor/data-access/deposit-store'
import { dollarPick, idleEstimate, PROFILES, type YieldRisk } from '@/features/investor/data-access/investor-profile'
import { retakeProfile, useInvestor } from '@/features/investor/data-access/investor-store'
import { useYields } from '@/features/investor/data-access/use-yields'
import { ClassEmblem } from '@/features/investor/ui/emblem'
import { formatApy, RiskTag } from '@/features/investor/ui/risk-tag'
import type { YieldPool } from '@/features/shared/data-access/api'
import { formatAmount, formatUsd } from '@/features/shared/data-access/format'
import {
  Divider,
  Figure,
  GhostButton,
  Notice,
  Panel,
  PixelText,
  PrimaryButton,
  Screen,
  SectionTitle,
  TokenAvatar,
  Txt,
} from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'

const SECTIONS: Record<YieldRisk, { text: string; title: string }> = {
  high: {
    text: 'More yield, from riskier borrowers, real-world loans or rewards that can end.',
    title: 'Higher yield vaults',
  },
  low: { text: 'Your dollars stay dollars. The rate moves with demand for loans.', title: 'Dollars that earn' },
  medium: { text: 'You hold SOL that earns more SOL. Its dollar value moves with SOL.', title: 'SOL that earns' },
}

const compactUsd = (value: number) =>
  value >= 1e9 ? `$${(value / 1e9).toFixed(1)}B` : value >= 1e6 ? `$${Math.round(value / 1e6)}M` : formatUsd(value)

/** Where idle money can earn on Solana, ranked for the person's investor profile. */
export function EarnFeature() {
  const router = useRouter()
  const investor = useInvestor()
  const { account } = useMobileWallet()
  const briefing = useBriefing(account?.address)
  const yields = useYields(investor?.id ?? null)
  const deposits = useDeposits()

  if (!investor) {
    return (
      <Screen>
        <Panel tone="accent">
          <Txt variant="title">Find your investor profile first</Txt>
          <Txt tone="muted">Four questions decide which yields Rendi shows you, and in what order.</Txt>
          <PrimaryButton hint="+15 XP" label="Answer four questions" onPress={retakeProfile} />
        </Panel>
      </Screen>
    )
  }

  const info = PROFILES[investor.id]
  const pools = yields.data?.pools ?? []
  const pick = pools.find((pool) => pool.id === yields.data?.pick)
  const dollars = dollarPick(pools, yields.data?.pick ?? null)
  const estimate = dollars && briefing.data ? idleEstimate(briefing.data.holdings, dollars.apy) : null

  return (
    <Screen>
      <Panel>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}>
          <ClassEmblem profile={investor.id} size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <PixelText size={22} tone="accent">
              {info.klass}
            </PixelText>
            <Txt tone="muted" variant="small">{`${info.name} profile · ${info.shows}`}</Txt>
          </View>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={retakeProfile}>
            <Txt tone="accent" variant="label">
              Change
            </Txt>
          </Pressable>
        </View>
        {estimate && estimate.idleUsd >= 1 ? (
          <>
            <Divider />
            <Txt variant="heading">{`Your ${formatUsd(estimate.idleUsd)} in dollars could earn about ${formatUsd(estimate.yearlyUsd)} a year`}</Txt>
            <Txt
              tone="muted"
              variant="small"
            >{`At ${formatApy(dollars?.apy ?? 0)} on ${dollars?.project}, if the rate holds. Rates change every day.`}</Txt>
          </>
        ) : null}
      </Panel>

      {yields.isError ? (
        <Notice
          action={<GhostButton label="Try again" onPress={() => void yields.refetch()} />}
          text="The yield list could not be loaded just now."
          title="No yields yet"
        />
      ) : null}
      {yields.isPending ? (
        <Panel>
          <Txt variant="heading">Ranking yields on Solana</Txt>
          <Txt tone="muted" variant="small">
            Reading the largest lending and staking markets.
          </Txt>
        </Panel>
      ) : null}

      {info.risks.map((risk) => {
        const rows = pools.filter((pool) => pool.risk === risk)
        if (rows.length === 0) return null
        return (
          <Panel key={risk}>
            <SectionTitle>{SECTIONS[risk].title}</SectionTitle>
            <Txt tone="muted" variant="small">
              {SECTIONS[risk].text}
            </Txt>
            {rows.map((pool) => (
              <View key={pool.id} style={{ gap: 14 }}>
                <Divider />
                <PoolRow
                  deposited={pool.deposit ? depositedIn(deposits, pool.deposit.strategyId) : 0}
                  onBuy={pool.buyMint ? () => router.navigate('/plan') : undefined}
                  onDeposit={
                    pool.deposit && account
                      ? () => router.navigate({ params: { pool: pool.id }, pathname: '/deposit' })
                      : undefined
                  }
                  pick={pool.id === pick?.id}
                  pool={pool}
                />
              </View>
            ))}
          </Panel>
        )
      })}

      {yields.data ? (
        <Txt tone="dim" variant="small">
          {`${yields.data.attribution} Markets with Deposit are built by Pods and signed by your own wallet; for the rest you deposit on the protocol's own app. Not financial advice.`}
        </Txt>
      ) : null}
    </Screen>
  )
}

/** One pool. The whole row opens its page; only a high risk gets its own reason, the section says the rest. */
function PoolRow({
  deposited,
  onBuy,
  onDeposit,
  pick,
  pool,
}: {
  deposited: number
  onBuy?: () => void
  onDeposit?: () => void
  pick: boolean
  pool: YieldPool
}) {
  return (
    <Pressable
      accessibilityHint="Opens the pool's page"
      accessibilityRole="link"
      onPress={() => void Linking.openURL(pool.url)}
      style={({ pressed }) => [{ gap: 10 }, pressed && { opacity: 0.7 }]}
    >
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <TokenAvatar imageUrl={pool.imageUrl} size={34} symbol={pool.asset} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt numberOfLines={1} variant="heading">
            {pool.project}
          </Txt>
          <Txt numberOfLines={1} tone="muted" variant="small">{`${pool.detail} · ${pool.symbol}`}</Txt>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Figure size="lg" tone="accent">
            {formatApy(pool.apy)}
          </Figure>
          <Txt tone="dim" variant="small">{`${compactUsd(pool.tvlUsd)} in it`}</Txt>
        </View>
      </View>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
        <RiskTag risk={pool.risk} />
        {pick ? (
          <PixelText size={13} tone="accent">
            Best match
          </PixelText>
        ) : null}
        <View style={{ flex: 1 }} />
        {onBuy ? (
          <Pressable accessibilityRole="button" hitSlop={10} onPress={onBuy}>
            <Txt tone="accent" variant="label">
              Buy it daily
            </Txt>
          </Pressable>
        ) : null}
        {onDeposit ? (
          <Pressable
            accessibilityLabel={`Deposit into ${pool.project} ${pool.detail}`}
            accessibilityRole="button"
            hitSlop={10}
            onPress={onDeposit}
            style={({ pressed }) => [styles.deposit, pressed && { opacity: 0.7 }]}
          >
            <Txt tone="accent" variant="label">
              Deposit
            </Txt>
          </Pressable>
        ) : null}
        <Ionicons color={color.muted} name="open-outline" size={16} />
      </View>
      {deposited > 0 ? (
        <Pressable
          accessibilityHint="Opens Kamino's app, where you can see and withdraw it"
          accessibilityRole="link"
          hitSlop={6}
          onPress={() => void Linking.openURL('https://app.kamino.finance/lending')}
        >
          <Txt
            tone="soft"
            variant="small"
          >{`You put ${formatAmount(deposited)} ${pool.asset} here through Rendi. See it or withdraw on ${pool.project}'s app.`}</Txt>
        </Pressable>
      ) : null}
      {pool.risk === 'high' ? (
        <Txt tone="soft" variant="small">
          {pool.why}
        </Txt>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  deposit: {
    borderColor: color.accent,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
})
