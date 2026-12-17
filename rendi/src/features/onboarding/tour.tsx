import Ionicons from '@expo/vector-icons/Ionicons'
import { type ReactNode, useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated'

import { CHEST_RANGE, XP } from '@/features/game/data-access/game-logic'
import type { RenMood } from '@/features/game/data-access/ren'
import { RenSprite } from '@/features/game/ui/ren'
import { REGIONS } from '@/features/map/data-access/map-logic'
import { TokenVerdict } from '@/features/plan/ui/token-verdict'
import { Figure, PixelText, PrimaryButton, Txt } from '@/features/shared/ui/kit'
import { NamePlate, PixelBox } from '@/features/shared/ui/pixel'
import { color, EDGE, font } from '@/features/shared/ui/theme'

/**
 * How Rendi plays, in three cards: the world, the one quest a day with its chest, and the shield on every real
 * transaction. Shown at the first open and again from Profile, "How to play".
 */
export const TOUR_CARDS: { body: string; mood: RenMood; title: string; visual: () => ReactNode }[] = [
  {
    body: 'Every place on the map is a real tool. The Forge makes your daily buy, the Radar checks tokens, the Shore lets dollars earn.',
    mood: 'lit',
    title: 'A world on your wallet',
    visual: () => <MapWindow />,
  },
  {
    body: 'Ren asks for one small thing a day. Do it and the daily chest opens. Levels open new parts of the map.',
    mood: 'happy',
    title: 'One quest a day',
    visual: () => <QuestPreview />,
  },
  {
    body: 'Buys and deposits are real, and you sign each one. Rendi simulates it first and refuses fake tokens and bad prices.',
    mood: 'guard',
    title: 'Real money, checked first',
    visual: () => (
      <TokenVerdict
        check={{
          headline: {
            label: 'Fake USDC',
            text: 'This token copies the name of USDC. It is almost certainly a scam.',
            tone: 'danger',
          },
          verdict: 'block',
        }}
      />
    ),
  },
]

export function TourCard({ index, last, onNext }: { index: number; last: string; onNext: () => void }) {
  const card = TOUR_CARDS[index]
  return (
    <View style={styles.page}>
      <View style={styles.middle}>
        <RenSprite mood={card.mood} size={112} />
        <View style={{ alignSelf: 'stretch' }}>{card.visual()}</View>
        <View style={{ gap: 8 }}>
          <PixelText size={26} style={styles.centerText}>
            {card.title}
          </PixelText>
          <Txt style={styles.centerText} tone="muted">
            {card.body}
          </Txt>
        </View>
      </View>
      <View style={{ gap: 18 }}>
        <View style={styles.dots}>
          {TOUR_CARDS.map((item, dot) => (
            <View
              key={item.title}
              style={[styles.dot, dot === index && { backgroundColor: color.accent, width: 22 }]}
            />
          ))}
        </View>
        <PrimaryButton label={index === TOUR_CARDS.length - 1 ? last : 'Continue'} onPress={onNext} />
      </View>
    </View>
  )
}

const MAP = require('../../../assets/game/world-map.jpg')
const MAP_RATIO = 2048 / 1360
const WINDOW = 196
const FRAME = 3
/** Where the window starts on the map, as a fraction of its height: the band with the Radar, Keep and Forge. */
const WINDOW_TOP = 0.27

/** A slice of the world map with the names of the places in it. */
function MapWindow() {
  const [width, setWidth] = useState(0)
  // The map keeps its own shape at the frame's width and slides up behind the window.
  const height = width * MAP_RATIO
  const top = WINDOW_TOP * height
  const shown = REGIONS.filter((region) => {
    const y = region.y * height - top
    return region.unlockLevel === 1 && y > 12 && y < WINDOW - 12
  })
  return (
    <View
      onLayout={(event) => setWidth(Math.floor(event.nativeEvent.layout.width) - 2 * FRAME)}
      style={{ borderColor: color.text, borderWidth: FRAME, height: WINDOW + 2 * FRAME, overflow: 'hidden' }}
    >
      {width > 0 ? (
        <>
          <Image source={MAP} style={{ height, left: 0, position: 'absolute', top: -top, width }} />
          {shown.map((region) => (
            <View
              key={region.id}
              style={{
                alignItems: 'center',
                left: Math.max(4, Math.min(width - 124, region.x * width - 60)),
                position: 'absolute',
                top: region.y * height - top - 10,
                width: 120,
              }}
            >
              <Text style={styles.chip}>{region.name}</Text>
            </View>
          ))}
        </>
      ) : null}
    </View>
  )
}

/** Ren's box with today's quest, the chest under it, and the week of days in a row filling up. */
function QuestPreview() {
  return (
    <View style={{ gap: 14 }}>
      <View>
        <NamePlate edge={color.accent} label="Ren" />
        <PixelBox edge={color.accent} padding={12} shadow={false}>
          <Txt tone="muted" variant="small">
            Today’s quest
          </Txt>
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
            <PixelText size={18} style={{ flex: 1 }}>
              Check a token at the Radar
            </PixelText>
            <Figure size="sm" tone="accent">{`+${XP.tokenCheck} XP`}</Figure>
          </View>
        </PixelBox>
      </View>
      <PixelBox edge={color.up} fill="#06170F" padding={10} shadow={false}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 12 }}>
          <Ionicons color={color.warn} name="gift" size={26} />
          <PixelText size={16} style={{ flex: 1 }} tone="up">
            Daily chest
          </PixelText>
          <Figure size="sm" tone="up">{`${CHEST_RANGE[0]}–${CHEST_RANGE[1]} XP`}</Figure>
        </View>
      </PixelBox>
      <WeekStrip />
    </View>
  )
}

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** Seven days lighting up one after another: the streak, in one look. */
function WeekStrip() {
  return (
    <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
      {DAYS.map((day, index) => (
        <DayBlock day={day} index={index} key={index} />
      ))}
    </View>
  )
}

function DayBlock({ day, index }: { day: string; index: number }) {
  const lit = useSharedValue(0)
  useEffect(() => {
    lit.value = withDelay(250 + index * 140, withTiming(1, { duration: 220 }))
  }, [index, lit])
  const fill = useAnimatedStyle(() => ({ opacity: lit.value, transform: [{ scale: 0.6 + lit.value * 0.4 }] }))
  return (
    <View style={{ alignItems: 'center', gap: 6 }}>
      <View style={styles.dayBox}>
        <Animated.View style={[styles.dayFill, fill]} />
      </View>
      <PixelText size={12} tone="muted">
        {day}
      </PixelText>
    </View>
  )
}

const styles = StyleSheet.create({
  centerText: { textAlign: 'center' },
  chip: {
    backgroundColor: color.bg,
    borderColor: color.text,
    borderWidth: EDGE,
    color: color.text,
    fontFamily: font.pixel,
    fontSize: 12,
    paddingHorizontal: 5,
  },
  dayBox: {
    backgroundColor: color.surfaceHigh,
    borderColor: color.line,
    borderWidth: 1,
    height: 30,
    padding: 3,
    width: 30,
  },
  dayFill: { backgroundColor: color.accent, flex: 1 },
  dot: { backgroundColor: color.line, height: 8, width: 8 },
  dots: { flexDirection: 'row', gap: 6, justifyContent: 'center' },
  middle: { alignItems: 'center', flex: 1, gap: 18, justifyContent: 'center' },
  page: { flex: 1, justifyContent: 'space-between', paddingBottom: 4, paddingHorizontal: 20, paddingTop: 8 },
})
