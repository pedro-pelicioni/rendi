import { View } from 'react-native'

import { amountForPayback, monthsText, PAYBACK_GOAL_MONTHS, paybackMonths } from '@/features/investor/data-access/vault'
import { PixelArt } from '@/features/investor/ui/emblem'
import { Figure, Panel, Pill, PixelMeter, PixelText, Txt } from '@/features/shared/ui/kit'

/** The vault key, one letter a pixel: a ring, a shaft and two teeth. */
const KEY = [
  '................',
  '................',
  '................',
  '..oooo..........',
  '.oLLAAo.........',
  'oLAooAAo........',
  'oAo..oAo........',
  'oAo..oAoooooooo.',
  'oAo..oAAAAAAAAAo',
  'oDo..oDDDDDDDDDo',
  'oDDooDDooDDoDDo.',
  '.oDDDDo..oDooDo.',
  '..oooo...oo.oo..',
  '................',
  '................',
  '................',
]

export function KeyArt({ size }: { size: number }) {
  return <PixelArt grid={KEY} size={size} />
}

/**
 * The key a first deposit buys, and the quest that goes with it: earn the key back within a year. The bar
 * shows how much of the key one year of this deposit pays back.
 */
export function VaultKeyCard({
  amountUsd,
  apy,
  estimated,
  keySol,
  keyUsd,
  maxUsd,
  onPick,
  open,
  project,
}: {
  amountUsd: number
  apy: number
  /** True before the review has read the exact cost. */
  estimated: boolean
  keySol: number
  keyUsd: number | null
  /** Largest deposit that can be suggested, in dollars; 0 to suggest none. */
  maxUsd: number
  onPick: (amountUsd: number) => void
  open: boolean
  project: string
}) {
  if (open) {
    return (
      <Panel>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <KeyArt size={40} />
          <View style={{ flex: 1, gap: 2 }}>
            <PixelText size={18} tone="up">
              Vault open
            </PixelText>
            <Txt tone="muted" variant="small">
              {`You already have the key to ${project}. This deposit goes straight in, with no key to pay back.`}
            </Txt>
          </View>
        </View>
      </Panel>
    )
  }

  const months = keyUsd !== null && amountUsd > 0 ? paybackMonths(keyUsd, amountUsd, apy) : null
  const within = months !== null && months <= PAYBACK_GOAL_MONTHS
  const need = keyUsd !== null ? amountForPayback(keyUsd, apy) : null
  const yearShare = months !== null && months > 0 ? Math.min(1, PAYBACK_GOAL_MONTHS / months) : 0
  return (
    <Panel tone={within ? 'accent' : 'plain'}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <KeyArt size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <PixelText size={18} tone="accent">
            Vault key
          </PixelText>
          <Txt tone="muted" variant="small">
            {`Your first deposit opens your vault on ${project}. The key costs ${estimated ? 'about ' : ''}${keySol.toFixed(4)} SOL${keyUsd !== null ? ` ($${keyUsd.toFixed(2)})` : ''}, once.`}
          </Txt>
        </View>
      </View>
      {months !== null ? (
        <View style={{ gap: 8 }}>
          <View style={{ alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' }}>
            <Txt tone="soft" variant="label">
              Quest: earn the key back in a year
            </Txt>
            <Figure size="sm" tone={within ? 'up' : 'warn'}>{`${Math.round(yearShare * 100)}%`}</Figure>
          </View>
          <PixelMeter segments={12} tone={within ? 'up' : 'warn'} value={yearShare} />
          <Txt tone={within ? 'up' : 'warn'} variant="small">
            {within
              ? `This deposit earns the key back in ${monthsText(months)}. Quest complete.`
              : `This deposit needs ${monthsText(months)} to earn the key back.`}
          </Txt>
          {!within && need !== null && need > amountUsd && need <= maxUsd ? (
            <View style={{ flexDirection: 'row' }}>
              <Pill label={`Make it $${need} to finish in a year`} onPress={() => onPick(need)} selected={false} />
            </View>
          ) : null}
        </View>
      ) : null}
    </Panel>
  )
}
