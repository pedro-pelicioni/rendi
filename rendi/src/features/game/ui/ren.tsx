import { useEffect } from 'react'
import { type ImageSourcePropType, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'

import type { GameState } from '@/features/game/data-access/game-logic'
import { type RenMood, renRank, type RenState, renStats } from '@/features/game/data-access/ren'
import { Divider, Panel, PixelText, Txt, XpBar } from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'

export const REN_SPRITES: Record<RenMood, ImageSourcePropType> = {
  guard: require('../../../../assets/game/ren-guard.png'),
  happy: require('../../../../assets/game/ren-happy.png'),
  lit: require('../../../../assets/game/ren-lit.png'),
  sleep: require('../../../../assets/game/ren-sleep.png'),
  wait: require('../../../../assets/game/ren-wait.png'),
}

const MOOD_WORDS: Record<RenMood, string> = {
  guard: 'Ren, on guard with a shield',
  happy: 'Ren, celebrating',
  lit: 'Ren, awake by the forge',
  sleep: 'Ren, asleep',
  wait: 'Ren, waiting for today’s buy',
}

/** Idle motion by mood: a slow breath asleep, a bob awake, a hop when fed. Still when motion is reduced. */
const MOTION: Record<RenMood, { lift: number; ms: number }> = {
  guard: { lift: 2, ms: 500 },
  happy: { lift: 9, ms: 360 },
  lit: { lift: 4, ms: 950 },
  sleep: { lift: 2, ms: 1700 },
  wait: { lift: 5, ms: 620 },
}

export function RenSprite({ mood, size }: { mood: RenMood; size: number }) {
  const reduced = useReducedMotion()
  const lift = useSharedValue(0)

  useEffect(() => {
    if (reduced) return
    const { lift: height, ms } = MOTION[mood]
    const ease = Easing.inOut(Easing.quad)
    lift.value = withRepeat(
      withSequence(withTiming(-height, { duration: ms, easing: ease }), withTiming(0, { duration: ms, easing: ease })),
      -1,
    )
    return () => cancelAnimation(lift)
  }, [lift, mood, reduced])

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: lift.value }] }))
  return (
    <Animated.Image
      accessibilityLabel={MOOD_WORDS[mood]}
      accessible
      resizeMode="contain"
      source={REN_SPRITES[mood]}
      style={[{ height: size, width: size }, style]}
    />
  )
}

/** Home: Ren, what Ren needs today, and the level bar. */
export function RenCard({ game, ren }: { game: GameState; ren: RenState }) {
  const rank = renRank(game.level)
  return (
    <Panel tone={ren.mood === 'wait' ? 'accent' : 'plain'}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
        <RenSprite mood={ren.mood} size={116} />
        <View style={{ flex: 1, gap: 6 }}>
          <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 8 }}>
            <PixelText size={22}>Ren</PixelText>
            <PixelText size={15} tone="accent">
              {rank.name}
            </PixelText>
          </View>
          <Txt tone="soft" variant="small">
            {ren.line}
          </Txt>
        </View>
      </View>
      <XpBar floor={game.levelFloorXp} level={game.level} next={game.nextLevelXp} xp={game.xp} />
    </Panel>
  )
}

/** Base: Ren large, and the character sheet. Every number on it comes from something the user did. */
export function RenSheet({ game, ren }: { game: GameState; ren: RenState }) {
  const rank = renRank(game.level)
  const stats = renStats(game)
  return (
    <Panel>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <RenSprite mood={ren.mood} size={196} />
        <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 10 }}>
          <PixelText size={28}>Ren</PixelText>
          <PixelText size={18} tone="accent">
            {`${rank.name} · Lv ${game.level}`}
          </PixelText>
        </View>
        <Txt style={{ textAlign: 'center' }} tone="soft" variant="small">
          {ren.line}
        </Txt>
      </View>
      <XpBar floor={game.levelFloorXp} level={game.level} next={game.nextLevelXp} xp={game.xp} />
      <Divider />
      {stats.map((stat) => (
        <View key={stat.id} style={{ gap: 6 }}>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
            <PixelText size={16} style={{ flex: 1 }}>
              {stat.name}
            </PixelText>
            <View accessibilityLabel={`${stat.name} level ${stat.level} of 5`} style={{ flexDirection: 'row', gap: 3 }}>
              {Array.from({ length: 5 }, (_, index) => (
                <View
                  key={index}
                  style={{ backgroundColor: index < stat.level ? color.accent : color.line, height: 12, width: 12 }}
                />
              ))}
            </View>
          </View>
          <Txt tone="muted" variant="small">
            {stat.detail}
          </Txt>
        </View>
      ))}
      <Txt tone="dim" variant="small">
        {rank.next
          ? `Ren grows into a ${rank.next.name} at level ${rank.next.level}.`
          : 'Ren is fully grown. The streak still counts.'}
      </Txt>
    </Panel>
  )
}
