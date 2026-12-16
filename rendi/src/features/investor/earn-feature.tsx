import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { Linking, Pressable, View } from 'react-native'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { idleEstimate, PROFILES, type YieldRisk } from '@/features/investor/data-access/investor-profile'
import { retakeProfile, useInvestor } from '@/features/investor/data-access/investor-store'
import { useYields } from '@/features/investor/data-access/use-yields'
import { ClassEmblem } from '@/features/investor/ui/emblem'
import { formatApy, RiskTag } from '@/features/investor/ui/risk-tag'
import type { YieldPool } from '@/features/shared/data-access/api'
import { formatUsd } from '@/features/shared/data-access/format'
import {
  Divider,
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
  const estimate = pick && briefing.data ? idleEstimate(briefing.data.holdings, pick.apy) : null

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
            >{`At ${formatApy(pick?.apy ?? 0)} on ${pick?.project}, if the rate holds. Rates change every day.`}</Txt>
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
                  onBuy={pool.buyMint ? () => router.navigate('/plan') : undefined}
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
          {`${yields.data.attribution} Rendi shows where to earn; you deposit on the protocol's own app, from your own wallet. Not financial advice.`}
        </Txt>
      ) : null}
    </Screen>
  )
}

function PoolRow({ onBuy, pick, pool }: { onBuy?: () => void; pick: boolean; pool: YieldPool }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <TokenAvatar imageUrl={pool.imageUrl} size={34} symbol={pool.asset} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt numberOfLines={1} variant="heading">
            {pool.project}
          </Txt>
          <Txt numberOfLines={1} tone="muted" variant="small">{`${pool.detail} · ${pool.symbol}`}</Txt>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <PixelText size={22} tone="accent">
            {formatApy(pool.apy)}
          </PixelText>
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
      </View>
      <Txt tone="soft" variant="small">
        {pool.why}
      </Txt>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <GhostButton icon="open-outline" label="Details" onPress={() => void Linking.openURL(pool.url)} />
        </View>
        {onBuy ? (
          <View style={{ flex: 1 }}>
            <GhostButton icon="flag-outline" label="Buy it daily" onPress={onBuy} />
          </View>
        ) : null}
      </View>
    </View>
  )
}
