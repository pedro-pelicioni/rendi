import Ionicons from '@expo/vector-icons/Ionicons'
import { useRouter } from 'expo-router'
import { Pressable, View } from 'react-native'

import { dollarPick, idleEstimate, PROFILES } from '@/features/investor/data-access/investor-profile'
import { retakeProfile, useInvestor } from '@/features/investor/data-access/investor-store'
import { useYields } from '@/features/investor/data-access/use-yields'
import { ClassEmblem } from '@/features/investor/ui/emblem'
import { formatApy } from '@/features/investor/ui/risk-tag'
import type { BriefingHolding } from '@/features/shared/data-access/api'
import { formatUsd } from '@/features/shared/data-access/format'
import { Figure, Panel, PrimaryButton, Txt } from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'

/** Home: what the dollars sitting in the wallet could earn, ranked for the person's profile. Opens Earn. */
export function EarnCard({ holdings }: { holdings?: BriefingHolding[] }) {
  const router = useRouter()
  const investor = useInvestor()
  const yields = useYields(investor?.id ?? null)

  if (!investor) {
    return (
      <Panel tone="accent">
        <Txt variant="heading">What kind of investor are you?</Txt>
        <Txt tone="muted" variant="small">
          Four questions decide where Rendi looks for yield for your idle dollars.
        </Txt>
        <PrimaryButton hint="+15 XP" label="Find my profile" onPress={retakeProfile} />
      </Panel>
    )
  }

  const info = PROFILES[investor.id]
  const pools = yields.data?.pools ?? []
  const pick = pools.find((pool) => pool.id === yields.data?.pick)
  const dollars = dollarPick(pools, yields.data?.pick ?? null)
  const estimate = dollars && holdings ? idleEstimate(holdings, dollars.apy) : null
  const idle = estimate && estimate.idleUsd >= 1 ? estimate : null
  const shown = idle ? dollars : pick
  const headline = idle
    ? `${formatUsd(idle.idleUsd)} idle could earn ${formatUsd(idle.yearlyUsd)} a year`
    : pick
      ? `${pick.project} pays ${formatApy(pick.apy)} a year`
      : 'See where your money could earn'

  return (
    <Pressable accessibilityHint="Opens Earn" accessibilityRole="link" onPress={() => router.navigate('/earn')}>
      <Panel>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <ClassEmblem profile={investor.id} size={40} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt tone="muted" variant="label">{`Earn · ranked for a ${info.klass}`}</Txt>
            <Txt variant="heading">{headline}</Txt>
          </View>
          {shown ? (
            <Figure size="lg" tone="accent">
              {formatApy(shown.apy)}
            </Figure>
          ) : null}
          <Ionicons color={color.muted} name="chevron-forward" size={18} />
        </View>
      </Panel>
    </Pressable>
  )
}
