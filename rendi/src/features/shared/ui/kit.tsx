/**
 * Rendi's own components. One look everywhere, drawn like a game window: black field, square frames with the
 * corner pixels cut, words in the pixel face for titles and buttons, numbers in a monospaced face, and orange
 * only where the user is meant to act or has earned something.
 */
import Ionicons from '@expo/vector-icons/Ionicons'
import * as Haptics from 'expo-haptics'
import type { ComponentProps, PropsWithChildren, ReactElement, ReactNode } from 'react'
import { useEffect, useState } from 'react'
import {
  Animated,
  Image,
  Linking,
  Pressable,
  type RefreshControlProps,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { Level } from '@/features/review/data-access/verdict'
import { COINGECKO_ATTRIBUTION_URL } from '@/features/shared/data-access/config'
import { formatSignedPct } from '@/features/shared/data-access/format'
import { PixelButton } from '@/features/shared/ui/pixel'
import { color, EDGE, font, radius, unjoined } from '@/features/shared/ui/theme'

export type Tone = 'accent' | 'dim' | 'down' | 'muted' | 'soft' | 'text' | 'up' | 'warn'

const TONE: Record<Tone, string> = {
  accent: color.accent,
  dim: color.dim,
  down: color.down,
  muted: color.muted,
  soft: color.textSoft,
  text: color.text,
  up: color.up,
  warn: color.warn,
}

const TYPE = {
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  display: { fontFamily: font.medium, fontSize: 28, letterSpacing: -0.5, lineHeight: 34 },
  heading: { fontFamily: font.medium, fontSize: 16, lineHeight: 22 },
  hero: { fontFamily: font.medium, fontSize: 36, letterSpacing: -0.9, lineHeight: 41 },
  label: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  title: { fontFamily: font.medium, fontSize: 20, letterSpacing: -0.2, lineHeight: 26 },
} as const satisfies Record<string, TextStyle>

export function Txt({
  style,
  tone = 'text',
  variant = 'body',
  ...props
}: TextProps & { tone?: Tone; variant?: keyof typeof TYPE }) {
  return <Text {...props} style={[TYPE[variant], { color: TONE[tone] }, style]} />
}

const FIGURE = {
  lg: { fontFamily: font.medium, fontSize: 26, letterSpacing: -0.5, lineHeight: 32 },
  md: { fontFamily: font.monoMedium, fontSize: 16, lineHeight: 22 },
  sm: { fontFamily: font.mono, fontSize: 13, lineHeight: 18 },
  xl: { fontFamily: font.medium, fontSize: 46, letterSpacing: -1.4, lineHeight: 52 },
} as const satisfies Record<string, TextStyle>

/** A number. Digits are fixed width, so they line up in a column and do not jump when a value refreshes. */
export function Figure({
  size = 'md',
  style,
  tone = 'text',
  ...props
}: TextProps & { size?: keyof typeof FIGURE; tone?: Tone }) {
  return <Text {...props} style={[FIGURE[size], { color: TONE[tone], fontVariant: ['tabular-nums'] }, style]} />
}

/** A full screen. `inset` leaves room for the status bar on screens that draw their own title. */
export function Screen({
  children,
  inset = false,
  keyboardShouldPersistTaps,
  refreshControl,
}: PropsWithChildren<{
  inset?: boolean
  keyboardShouldPersistTaps?: 'handled'
  refreshControl?: ReactElement<RefreshControlProps>
}>) {
  const insets = useSafeAreaInsets()
  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.screenContent, { paddingTop: inset ? insets.top + 14 : 14 }]}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        refreshControl={refreshControl}
        style={styles.screen}
      >
        {children}
      </ScrollView>
      {/* Content scrolls under an opaque band, never under the clock and battery icons. */}
      {inset ? <View pointerEvents="none" style={[styles.statusBand, { height: insets.top }]} /> : null}
    </View>
  )
}

export function ScreenTitle({ right, title }: { right?: ReactNode; title: string }) {
  return (
    <View style={styles.screenTitle}>
      <Text
        accessibilityRole="header"
        style={{
          color: color.text,
          flex: 1,
          fontFamily: font.pixel,
          fontSize: 28,
          lineHeight: 34,
        }}
      >
        {unjoined(title)}
      </Text>
      {right}
    </View>
  )
}

export function Panel({
  children,
  style,
  tone = 'plain',
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; tone?: 'accent' | 'danger' | 'plain' }>) {
  return (
    <View
      style={[styles.panel, tone === 'accent' && styles.panelAccent, tone === 'danger' && styles.panelDanger, style]}
    >
      {children}
      <Corners />
    </View>
  )
}

const CORNERS: ViewStyle[] = [
  { left: -EDGE, top: -EDGE },
  { right: -EDGE, top: -EDGE },
  { bottom: -EDGE, left: -EDGE },
  { bottom: -EDGE, right: -EDGE },
]

/** The corner pixels of a frame, cut away so it reads as drawn in blocks. */
export function Corners() {
  return CORNERS.map((corner, index) => (
    <View
      key={index}
      pointerEvents="none"
      style={[{ backgroundColor: color.bg, height: EDGE, position: 'absolute', width: EDGE }, corner]}
    />
  ))
}

export function Divider() {
  return <View style={styles.divider} />
}

/** The name of a group of things on screen. Sentence case, quiet. */
export function SectionTitle({ children, right }: PropsWithChildren<{ right?: ReactNode }>) {
  return (
    <View style={styles.sectionTitle}>
      <Txt style={{ flex: 1 }} tone="muted" variant="label">
        {children}
      </Txt>
      {right}
    </View>
  )
}

export function BodyText({ children, muted = false }: PropsWithChildren<{ muted?: boolean }>) {
  return (
    <Txt tone={muted ? 'muted' : 'soft'} variant={muted ? 'small' : 'body'}>
      {children}
    </Txt>
  )
}

function tap() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
}

export function PrimaryButton({
  disabled = false,
  hint,
  label,
  onPress,
}: {
  disabled?: boolean
  /** Small text on the right of the label, for example the XP an action earns. */
  hint?: string
  label: string
  onPress?: () => void
}) {
  return <PixelButton disabled={disabled} hint={hint} label={label} onPress={onPress} />
}

export function GhostButton({
  disabled = false,
  hint,
  icon,
  label,
  onPress,
  tone = 'text',
}: {
  disabled?: boolean
  hint?: string
  icon?: ComponentProps<typeof Ionicons>['name']
  label: string
  onPress?: () => void
  tone?: 'down' | 'text'
}) {
  const ink = disabled ? color.dim : TONE[tone]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        tap()
        onPress?.()
      }}
      style={({ pressed }) => [styles.button, styles.buttonGhost, pressed && styles.pressed]}
    >
      {icon ? <Ionicons color={ink} name={icon} size={17} /> : null}
      <Text style={[styles.buttonLabel, { color: ink, fontFamily: font.pixel, fontSize: 17 }]}>{unjoined(label)}</Text>
      {hint ? <Text style={[styles.buttonHint, { color: disabled ? color.dim : color.accent }]}>{hint}</Text> : null}
    </Pressable>
  )
}

/** A choice among a few. The chosen one is outlined in the accent; the filled accent is kept for the main action. */
export function Pill({
  label,
  onPress,
  selected,
}: {
  label: string
  onPress: () => void
  selected: boolean
  /** Kept so older call sites compile; the accent is always the theme's. */
  tintColor?: string
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, selected && styles.pillOn, pressed && styles.pressed]}
    >
      <Text style={[styles.pillLabel, { color: selected ? color.accent : color.textSoft }]}>{label}</Text>
    </Pressable>
  )
}

/** A one-line text field: an address, a URL, a short message. */
export function Field({ style, ...props }: TextInputProps) {
  return (
    <TextInput
      autoCapitalize="none"
      autoCorrect={false}
      placeholderTextColor={color.dim}
      selectionColor={color.accent}
      {...props}
      style={[styles.field, style]}
    />
  )
}

/** A small tag: Seeker, a level, a status. */
export function Tag({ label, tone = 'muted' }: { label: string; tone?: Tone }) {
  return (
    <View style={[styles.tag, { borderColor: tone === 'muted' ? color.line : TONE[tone] }]}>
      <Text style={[styles.tagLabel, { color: tone === 'muted' ? color.textSoft : TONE[tone] }]}>{label}</Text>
    </View>
  )
}

export function LevelChip({ level }: { level: number }) {
  return (
    <View accessibilityLabel={`Level ${level}`} style={styles.levelChip}>
      <Text style={styles.levelChipLabel}>Level</Text>
      <Text style={styles.levelChipNumber}>{level}</Text>
    </View>
  )
}

/** A thin bar that fills from the left. `value` runs from 0 to 1. */
export function Meter({ height = 6, tone = 'accent', value }: { height?: number; tone?: Tone; value: number }) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0))
  // Held in state, not a ref: the animated value is read while rendering.
  const [fill] = useState(() => new Animated.Value(clamped))
  useEffect(() => {
    Animated.timing(fill, { duration: 500, toValue: clamped, useNativeDriver: false }).start()
  }, [clamped, fill])
  return (
    <View style={[styles.meter, { height }]}>
      <Animated.View
        style={{
          backgroundColor: TONE[tone],
          height,
          width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
        }}
      />
    </View>
  )
}

export function XpBar({ floor, level, next, xp }: { floor: number; level: number; next: number; xp: number }) {
  return (
    <View accessibilityLabel={`Level ${level}, ${xp} of ${next} XP`} style={{ gap: 8 }}>
      <View style={styles.rowBetween}>
        <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 6 }}>
          <PixelText size={15}>Level</PixelText>
          <Figure>{level}</Figure>
        </View>
        <Figure size="sm" tone="muted">{`${xp} / ${next} XP`}</Figure>
      </View>
      <PixelMeter value={(xp - floor) / (next - floor)} />
    </View>
  )
}

/**
 * Game text: Ren, ranks, stats, class names. Words only: its 5 reads as an S, so numbers (levels, XP, prices,
 * rates) stay in the plain faces.
 */
/** Plain strings in the pixel face, with the "fi" join broken (see `unjoined`). */
function unjoinText(children: ReactNode): ReactNode {
  if (typeof children === 'string') return unjoined(children)
  if (Array.isArray(children)) return children.map((child) => (typeof child === 'string' ? unjoined(child) : child))
  return children
}

export function PixelText({
  children,
  numberOfLines,
  size = 16,
  style,
  tone = 'text',
}: PropsWithChildren<{ numberOfLines?: number; size?: number; style?: StyleProp<TextStyle>; tone?: Tone }>) {
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          color: TONE[tone],
          fontFamily: font.pixel,
          fontSize: size,
          lineHeight: Math.round(size * 1.3),
        },
        style,
      ]}
    >
      {unjoinText(children)}
    </Text>
  )
}

/** A segmented bar, drawn as blocks like a game's health bar. */
export function PixelMeter({
  segments = 20,
  tone = 'accent',
  value,
}: {
  segments?: number
  tone?: Tone
  value: number
}) {
  const filled = Math.round(Math.max(0, Math.min(1, value)) * segments)
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {Array.from({ length: segments }, (_, index) => (
        <View key={index} style={{ backgroundColor: index < filled ? TONE[tone] : color.line, flex: 1, height: 8 }} />
      ))}
    </View>
  )
}

/** How much of the wallet one holding is. */
export function ShareBar({ pct }: { pct: number }) {
  return (
    <View style={styles.shareTrack}>
      <View style={[styles.shareFill, { width: `${Math.max(2, Math.min(100, pct))}%` }]} />
    </View>
  )
}

const LEVEL_ICON: Record<Level, { color: string; name: ComponentProps<typeof Ionicons>['name'] }> = {
  block: { color: color.down, name: 'close-circle' },
  info: { color: color.muted, name: 'information-circle' },
  ok: { color: color.up, name: 'checkmark-circle' },
  warn: { color: color.warn, name: 'warning' },
}

/** One line of a check: an icon for the result, what was checked, and what was found. */
export function CheckRow({ detail, level, title }: { detail: string; level: Level; title: string }) {
  const icon = LEVEL_ICON[level]
  return (
    <View style={styles.checkRow}>
      <Ionicons color={icon.color} name={icon.name} size={19} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Txt variant="heading">{title}</Txt>
        <Txt tone="muted" variant="small">
          {detail}
        </Txt>
      </View>
    </View>
  )
}

/** Something the user should read before going on: an error, a refusal, a caveat. */
export function Notice({
  action,
  text,
  title,
  tone = 'down',
}: {
  action?: ReactNode
  text: string
  title: string
  tone?: 'down' | 'muted' | 'up' | 'warn'
}) {
  return (
    <View style={[styles.notice, { borderLeftColor: TONE[tone] }]}>
      <Txt tone={tone === 'muted' ? 'text' : tone} variant="heading">
        {title}
      </Txt>
      <Txt tone="soft" variant="small">
        {text}
      </Txt>
      {action}
    </View>
  )
}

export function TokenAvatar({
  imageUrl,
  size = 36,
  symbol,
}: {
  imageUrl?: string | null
  size?: number
  symbol: string
}) {
  const [failed, setFailed] = useState(false)
  if (imageUrl && !failed) {
    return (
      <Image
        accessibilityIgnoresInvertColors
        onError={() => setFailed(true)}
        source={{ uri: imageUrl }}
        style={{ backgroundColor: color.surfaceHigh, borderRadius: size / 2, height: size, width: size }}
      />
    )
  }
  return (
    <View style={[styles.avatar, { borderRadius: size / 2, height: size, width: size }]}>
      <Text style={styles.avatarLabel}>{symbol.slice(0, 4).toUpperCase()}</Text>
    </View>
  )
}

export function ChangeText({
  pct,
  size = 'sm',
}: {
  /** Kept so older call sites compile. */
  className?: string
  pct: number | null | undefined
  size?: 'md' | 'sm'
}) {
  if (pct === null || pct === undefined) return null
  const flat = Math.abs(pct) < 0.005
  return (
    <Figure size={size} tone={flat ? 'muted' : pct > 0 ? 'up' : 'down'}>
      {flat ? '0.00%' : formatSignedPct(pct)}
    </Figure>
  )
}

/** Required wherever Coingecko data is shown. */
export function Attribution({ asOf }: { asOf?: string }) {
  const time = asOf ? new Date(asOf).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(COINGECKO_ATTRIBUTION_URL)}>
      <Txt tone="dim" variant="small">
        {time ? `As of ${time}. ` : ''}
        <Txt style={{ textDecorationLine: 'underline' }} tone="muted" variant="small">
          Data provided by CoinGecko
        </Txt>
      </Txt>
    </Pressable>
  )
}

/** Kept for the screens that still use the old names. */
export const COLORS = { down: color.down, info: color.muted, up: color.up, warn: color.warn }

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', backgroundColor: color.surfaceHigh, justifyContent: 'center' },
  avatarLabel: { color: color.textSoft, fontFamily: font.monoMedium, fontSize: 9 },
  button: {
    alignItems: 'center',
    borderRadius: radius.control,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 52,
    paddingHorizontal: 18,
  },
  buttonGhost: { borderColor: color.line, borderWidth: EDGE },
  buttonHint: { fontFamily: font.mono, fontSize: 13 },
  buttonLabel: { fontFamily: font.medium, fontSize: 16 },
  checkRow: { flexDirection: 'row', gap: 12 },
  divider: { backgroundColor: color.lineSoft, height: 1 },
  field: {
    backgroundColor: color.bg,
    borderColor: color.line,
    borderRadius: radius.control,
    borderWidth: EDGE,
    color: color.text,
    fontFamily: font.mono,
    fontSize: 14,
    minHeight: 50,
    paddingHorizontal: 14,
  },
  levelChip: {
    alignItems: 'center',
    borderColor: color.accent,
    borderWidth: EDGE,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  levelChipLabel: { color: color.accent, fontFamily: font.pixel, fontSize: 14 },
  levelChipNumber: { color: color.accent, fontFamily: font.monoMedium, fontSize: 15 },
  meter: { backgroundColor: color.line, overflow: 'hidden' },
  notice: { borderLeftWidth: 2, gap: 6, paddingLeft: 14, paddingVertical: 2 },
  panel: {
    backgroundColor: color.surface,
    borderColor: color.line,
    borderRadius: radius.card,
    borderWidth: EDGE,
    gap: 14,
    padding: 16,
  },
  panelAccent: { backgroundColor: color.accentWash, borderColor: color.accent },
  panelDanger: { borderColor: '#5A2622' },
  pill: {
    borderColor: color.line,
    borderWidth: EDGE,
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  pillLabel: { fontFamily: font.medium, fontSize: 14 },
  pillOn: { backgroundColor: color.accentWash, borderColor: color.accent },
  pressed: { opacity: 0.7 },
  rowBetween: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  screen: { backgroundColor: color.bg, flex: 1 },
  statusBand: { backgroundColor: color.bg, left: 0, position: 'absolute', right: 0, top: 0 },
  screenContent: { gap: 20, paddingBottom: 36, paddingHorizontal: 20 },
  screenTitle: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  sectionTitle: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  shareFill: { backgroundColor: color.dim, height: 3 },
  shareTrack: { backgroundColor: color.lineSoft, height: 3, overflow: 'hidden' },
  tag: { borderWidth: 1, paddingHorizontal: 8, paddingVertical: 2 },
  tagLabel: { fontFamily: font.medium, fontSize: 12 },
})
