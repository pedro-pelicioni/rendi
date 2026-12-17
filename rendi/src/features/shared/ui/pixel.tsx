/**
 * The 8-bit layer: dialogue windows with stepped corners and buttons with a block shadow that press in.
 * Words in the pixel face, numbers always in Geist: the pixel face's digits are hard to read.
 */
import * as Haptics from 'expo-haptics'
import type { PropsWithChildren } from 'react'
import { useEffect, useState } from 'react'
import { Pressable, type StyleProp, Text, type TextStyle, View, type ViewStyle } from 'react-native'
import { useReducedMotion } from 'react-native-reanimated'

import { color, font, unjoined } from '@/features/shared/ui/theme'
import { play } from '@/features/shared/data-access/sound'

const EDGE = 3
const CORNERS: ViewStyle[] = [
  { left: -EDGE, top: -EDGE },
  { right: -EDGE, top: -EDGE },
  { bottom: -EDGE, left: -EDGE },
  { bottom: -EDGE, right: -EDGE },
]

/** A game window: a thick frame with the corner pixels cut, and a hard shadow down and to the right. */
export function PixelBox({
  children,
  edge = color.text,
  fill = color.surface,
  padding = 14,
  shadow = true,
  style,
}: PropsWithChildren<{
  edge?: string
  fill?: string
  padding?: number
  shadow?: boolean
  style?: StyleProp<ViewStyle>
}>) {
  return (
    <View style={[{ paddingBottom: shadow ? 4 : 0, paddingRight: shadow ? 4 : 0 }, style]}>
      {shadow ? (
        <View
          style={{ backgroundColor: edge, bottom: 0, left: 4, opacity: 0.22, position: 'absolute', right: 0, top: 4 }}
        />
      ) : null}
      <View style={{ backgroundColor: fill, borderColor: edge, borderWidth: EDGE, gap: 8, padding }}>
        {children}
        {CORNERS.map((corner, index) => (
          <View
            key={index}
            pointerEvents="none"
            style={[{ backgroundColor: color.bg, height: EDGE, position: 'absolute', width: EDGE }, corner]}
          />
        ))}
      </View>
    </View>
  )
}

/** A name plate that sits on a window's top edge, like a speaker's name in a dialogue box. */
export function NamePlate({
  align = 'left',
  edge = color.text,
  label,
}: {
  align?: 'left' | 'right'
  edge?: string
  label: string
}) {
  return (
    <View
      style={{
        alignSelf: align === 'left' ? 'flex-start' : 'flex-end',
        backgroundColor: edge,
        marginBottom: -2,
        marginLeft: align === 'left' ? 10 : 0,
        marginRight: align === 'right' ? 14 : 0,
        paddingHorizontal: 8,
        paddingVertical: 1,
      }}
    >
      <Text style={{ color: color.bg, fontFamily: font.pixel, fontSize: 14, lineHeight: 18 }}>{unjoined(label)}</Text>
    </View>
  )
}

/** A chunky button: a block face on a block shadow, pushed in while pressed. */
export function PixelButton({
  disabled = false,
  hint,
  label,
  onPress,
  size = 'md',
  tone = 'accent',
}: {
  disabled?: boolean
  hint?: string
  label: string
  onPress?: () => void
  size?: 'md' | 'sm'
  tone?: 'accent' | 'plain'
}) {
  const face = disabled ? color.line : tone === 'accent' ? color.accent : color.surfaceHigh
  const ink = disabled ? color.muted : tone === 'accent' ? color.accentInk : color.text
  const depth = size === 'sm' ? 3 : 4
  return (
    <Pressable
      accessibilityLabel={hint ? `${label}, ${hint}` : label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
        play('blip')
        onPress?.()
      }}
      style={{ paddingBottom: depth, paddingRight: depth }}
    >
      {({ pressed }) => (
        <>
          <View
            style={{
              backgroundColor: tone === 'accent' && !disabled ? '#8A4100' : color.lineSoft,
              bottom: 0,
              left: depth,
              position: 'absolute',
              right: 0,
              top: depth,
            }}
          />
          <View
            style={{
              alignItems: 'center',
              backgroundColor: face,
              borderColor: tone === 'plain' ? color.text : face,
              borderWidth: tone === 'plain' ? 2 : 0,
              flexDirection: 'row',
              gap: 8,
              justifyContent: 'center',
              minHeight: size === 'sm' ? 40 : 52,
              paddingHorizontal: size === 'sm' ? 14 : 18,
              transform: pressed ? [{ translateX: depth }, { translateY: depth }] : [],
            }}
          >
            <Text
              style={{
                color: ink,
                fontFamily: font.pixel,
                fontSize: size === 'sm' ? 16 : 19,
                lineHeight: 24,
              }}
            >
              {unjoined(label)}
            </Text>
            {hint ? (
              <Text style={{ color: ink, fontFamily: font.mono, fontSize: 12, opacity: 0.75 }}>{hint}</Text>
            ) : null}
          </View>
        </>
      )}
    </Pressable>
  )
}

/** Text that types itself out, as a game character speaks. Shown whole when motion is reduced. */
export function Typewriter({ animate, style, text }: { animate: boolean; style?: StyleProp<TextStyle>; text: string }) {
  const reduced = useReducedMotion()
  const typing = animate && !reduced
  const [shown, setShown] = useState(typing ? 0 : text.length)

  useEffect(() => {
    if (!typing) return
    // About two seconds for any answer, a few letters a frame.
    const step = Math.max(1, Math.ceil(text.length / 110))
    const timer = setInterval(() => setShown((count) => Math.min(text.length, count + step)), 18)
    return () => clearInterval(timer)
  }, [text, typing])

  return <Text style={style}>{typing ? text.slice(0, shown) : text}</Text>
}
