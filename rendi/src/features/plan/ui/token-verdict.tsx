import Ionicons from '@expo/vector-icons/Ionicons'
import type { ComponentProps } from 'react'
import { View } from 'react-native'

import type { TokenCheck, TokenHeadline } from '@/features/shared/data-access/api'
import { Txt } from '@/features/shared/ui/kit'
import { color, radius } from '@/features/shared/ui/theme'

const LOOK: Record<
  TokenHeadline['tone'],
  { background: string; border: string; icon: ComponentProps<typeof Ionicons>['name']; ink: string }
> = {
  danger: { background: '#260C0A', border: '#5A2622', icon: 'skull', ink: color.down },
  neutral: { background: color.surfaceHigh, border: color.line, icon: 'help-circle', ink: color.text },
  ok: { background: '#0A2117', border: '#1D5A3E', icon: 'shield-checkmark', ink: color.up },
  warn: { background: '#251A06', border: '#5C4410', icon: 'warning', ink: color.warn },
}

/** For an older server that sends no headline: the same verdict in plainer words. */
function fallback(check: Pick<TokenCheck, 'verdict'>): TokenHeadline {
  if (check.verdict === 'block') return { label: 'High risk', text: 'Rendi will not buy this token.', tone: 'danger' }
  if (check.verdict === 'warn')
    return { label: 'Be careful', text: 'Read the warnings before you choose it.', tone: 'warn' }
  return { label: 'No red flags found', text: 'Nothing worrying in its CoinGecko data.', tone: 'neutral' }
}

/** The first thing a token check says: is this real, fake or a scam, in one line. */
export function TokenVerdict({ check }: { check: Pick<TokenCheck, 'headline' | 'verdict'> }) {
  const headline = check.headline ?? fallback(check)
  const look = LOOK[headline.tone] ?? LOOK.neutral
  return (
    <View
      accessibilityRole="summary"
      style={{
        alignItems: 'center',
        backgroundColor: look.background,
        borderColor: look.border,
        borderRadius: radius.control,
        borderWidth: 1,
        flexDirection: 'row',
        gap: 12,
        padding: 14,
      }}
    >
      <Ionicons color={look.ink} name={look.icon} size={30} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ color: look.ink }} variant="title">
          {headline.label}
        </Txt>
        <Txt tone="soft" variant="small">
          {headline.text}
        </Txt>
      </View>
    </View>
  )
}
