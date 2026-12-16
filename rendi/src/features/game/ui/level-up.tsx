import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Modal, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'

import { useGame } from '@/features/game/data-access/game-store'
import { renRank } from '@/features/game/data-access/ren'
import { RenSprite } from '@/features/game/ui/ren'
import { REGIONS } from '@/features/map/data-access/map-logic'
import { play } from '@/features/shared/data-access/sound'
import { readJson, writeJson } from '@/features/shared/data-access/storage'
import { Figure, PixelText, Txt } from '@/features/shared/ui/kit'
import { PixelBox, PixelButton } from '@/features/shared/ui/pixel'
import { color } from '@/features/shared/ui/theme'

const KEY = 'level-seen'
const SPARKS = Array.from({ length: 14 }, (_, index) => {
  const angle = (index / 14) * Math.PI * 2
  return {
    angle,
    distance: 110 + (index % 3) * 34,
    fill: index % 2 ? color.accent : '#FFC48A',
    size: index % 3 ? 8 : 12,
  }
})

/** A full-screen moment when the level goes up: Ren, the new level, and what it opened on the map. */
export function LevelUp() {
  const router = useRouter()
  const game = useGame()
  // The first time, the current level is taken as already seen: nothing to celebrate on install.
  const [seen, setSeen] = useState(() => {
    const stored = readJson<number | null>(KEY, null)
    if (stored !== null) return stored
    writeJson(KEY, game.level)
    return game.level
  })

  const from = seen
  const open = game.level > from
  useEffect(() => {
    if (!open) return
    play('levelup')
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
  }, [open])

  function close() {
    writeJson(KEY, game.level)
    setSeen(game.level)
  }

  if (!open) return null
  const opened = REGIONS.filter((region) => region.unlockLevel > from && region.unlockLevel <= game.level)
  const rank = renRank(game.level).name
  const grew = rank !== renRank(from).name

  return (
    <Modal animationType="fade" onRequestClose={close} statusBarTranslucent transparent visible>
      <View style={{ backgroundColor: 'rgba(0,0,0,0.88)', flex: 1, justifyContent: 'center', padding: 24 }}>
        <PixelBox edge={color.accent}>
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <PixelText size={36} tone="accent">
              Level up
            </PixelText>
            <View style={{ alignItems: 'center', height: 150, justifyContent: 'center', width: 150 }}>
              {SPARKS.map((spark, index) => (
                <Spark key={index} {...spark} delay={index * 25} />
              ))}
              <RenSprite mood="happy" size={130} />
            </View>
            <Figure size="lg" tone="text">{`Level ${game.level}`}</Figure>
            <Txt tone="soft" variant="body">
              {grew ? `Ren grew into a ${rank}.` : `Ren the ${rank} is getting stronger.`}
            </Txt>
            {opened.map((region) => (
              <Txt key={region.id} tone="up" variant="label">{`New region: ${region.name}`}</Txt>
            ))}
          </View>
          <PixelButton label="Continue" onPress={close} />
          {opened.length > 0 ? (
            <PixelButton
              label="Open the map"
              onPress={() => {
                close()
                router.navigate('/map')
              }}
              tone="plain"
            />
          ) : null}
        </PixelBox>
      </View>
    </Modal>
  )
}

function Spark({
  angle,
  delay,
  distance,
  fill,
  size,
}: {
  angle: number
  delay: number
  distance: number
  fill: string
  size: number
}) {
  const reduced = useReducedMotion()
  const travel = useSharedValue(0)

  useEffect(() => {
    if (reduced) return
    travel.value = withDelay(delay, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }))
  }, [delay, reduced, travel])

  const style = useAnimatedStyle(() => ({
    opacity: 1 - travel.value,
    transform: [
      { translateX: Math.cos(angle) * distance * travel.value },
      { translateY: Math.sin(angle) * distance * travel.value },
    ],
  }))
  if (reduced) return null
  return <Animated.View style={[{ backgroundColor: fill, height: size, position: 'absolute', width: size }, style]} />
}
