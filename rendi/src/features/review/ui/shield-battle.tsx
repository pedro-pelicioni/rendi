import { useEffect, useState } from 'react'
import { View } from 'react-native'
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated'

import { RenSprite } from '@/features/game/ui/ren'
import { PixelArt } from '@/features/investor/ui/emblem'
import type { Level } from '@/features/review/data-access/verdict'
import { play } from '@/features/shared/data-access/sound'
import { CheckRow, Divider, PixelMeter, PixelText, Txt } from '@/features/shared/ui/kit'
import { PixelBox } from '@/features/shared/ui/pixel'
import { color } from '@/features/shared/ui/theme'

/** The transaction, drawn as the creature Ren faces: a sealed scroll with eyes. */
const SCROLL = [
  '................',
  '..oooooooooooo..',
  '.oWWWWWWWWWWWWo.',
  '.oWLLLLLLLLLLWo.',
  '.oWLKKLLLLKKLWo.',
  '.oWLKWLLLLKWLWo.',
  '.oWLLLLLLLLLLWo.',
  '.oWLLLoooooLLWo.',
  '.oWLLLLLLLLLLWo.',
  '.oWLGGGGGGGLLWo.',
  '.oWLLLLLLLLLLWo.',
  '.oWLGGGGGLLLLWo.',
  '.oWWWWWWWWWAAWo.',
  '..ooooooooADDAo.',
  '..........oAAo..',
  '...........oo...',
]

interface Check {
  detail: string
  level: Level
  title: string
}

/**
 * The checks of a review, played as an encounter: each check lands as a turn, the transaction's bar drops
 * with every one that passes, and the shield either wins or holds. Same checks, same words: only the framing.
 */
export function ShieldBattle({ blocked, checks, foe }: { blocked: boolean; checks: Check[]; foe: string }) {
  const reduced = useReducedMotion()
  const signature = checks.map((check) => `${check.level}:${check.title}`).join('|')
  const [shown, setShown] = useState({ count: reduced ? checks.length : 0, signature })

  // A new set of checks (not a refresh with the same ones) plays again from the first turn.
  if (shown.signature !== signature) setShown({ count: reduced ? checks.length : 0, signature })
  const count = shown.signature === signature ? shown.count : 0

  useEffect(() => {
    if (count >= checks.length) return
    const timer = setTimeout(
      () => {
        const next = checks[count]
        play(next.level === 'block' ? 'block' : 'hit')
        setShown((state) => ({ ...state, count: state.count + 1 }))
      },
      count === 0 ? 350 : 420,
    )
    return () => clearTimeout(timer)
  }, [checks, count])

  const done = count >= checks.length
  useEffect(() => {
    if (done && !blocked) play('victory')
  }, [blocked, done, signature])

  const landed = checks.slice(0, count)
  const passed = landed.filter((check) => check.level !== 'block').length
  const threat = blocked && done ? 1 - passed / Math.max(1, checks.length + 1) : 1 - passed / Math.max(1, checks.length)
  const warned = checks.some((check) => check.level === 'warn')
  const edge = done ? (blocked ? color.down : warned ? color.warn : color.up) : color.accent

  return (
    <PixelBox edge={edge}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
        <View style={{ alignItems: 'center', flex: 1, gap: 4 }}>
          <RenSprite mood="guard" size={64} />
          <PixelText size={13}>Ren</PixelText>
          <View style={{ alignSelf: 'stretch' }}>
            <PixelMeter segments={8} tone="up" value={1} />
          </View>
        </View>
        <PixelText size={22} tone="accent">
          vs
        </PixelText>
        <View style={{ alignItems: 'center', flex: 1, gap: 4, opacity: done && !blocked ? 0.35 : 1 }}>
          <PixelArt grid={SCROLL} size={64} />
          <PixelText numberOfLines={1} size={13}>
            {foe}
          </PixelText>
          <View style={{ alignSelf: 'stretch' }}>
            <PixelMeter segments={8} tone="down" value={threat} />
          </View>
        </View>
      </View>
      <Divider />
      {landed.map((check) => (
        <Animated.View entering={reduced ? undefined : FadeInDown.duration(220)} key={`${check.title}-${check.detail}`}>
          <CheckRow detail={check.detail} level={check.level} title={check.title} />
        </Animated.View>
      ))}
      {done ? (
        <PixelText size={18} style={{ color: edge }}>
          {blocked ? 'Shield held: refused' : warned ? 'Victory, read the warning' : 'Victory: safe to sign'}
        </PixelText>
      ) : (
        <Txt tone="muted" variant="small">{`Ren is checking… ${count} of ${checks.length}`}</Txt>
      )}
    </PixelBox>
  )
}
