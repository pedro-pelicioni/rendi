import Ionicons from '@expo/vector-icons/Ionicons'
import type { ComponentProps, PropsWithChildren } from 'react'
import { useState } from 'react'
import { Image, Linking, Pressable, Text, View } from 'react-native'

import type { Level } from '@/features/review/data-access/verdict'
import { COINGECKO_ATTRIBUTION_URL } from '@/features/shared/data-access/config'
import { formatSignedPct } from '@/features/shared/data-access/format'

export const COLORS = {
  down: '#D14343',
  info: '#6B7280',
  up: '#0B8A55',
  warn: '#C27803',
}

const LEVEL_ICON: Record<Level, { color: string; name: ComponentProps<typeof Ionicons>['name'] }> = {
  block: { color: COLORS.down, name: 'close-circle' },
  info: { color: COLORS.info, name: 'information-circle' },
  ok: { color: COLORS.up, name: 'checkmark-circle' },
  warn: { color: COLORS.warn, name: 'warning' },
}

export function SectionTitle({ children }: PropsWithChildren) {
  return (
    <Text className="text-xs font-semibold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
      {children}
    </Text>
  )
}

export function BodyText({ children, muted = false }: PropsWithChildren<{ muted?: boolean }>) {
  return (
    <Text
      className={
        muted
          ? 'text-sm leading-5 text-neutral-500 dark:text-neutral-400'
          : 'text-base leading-6 text-neutral-900 dark:text-white'
      }
    >
      {children}
    </Text>
  )
}

/** One line of the review: an icon for the level, what was checked, and what was found. */
export function CheckRow({ detail, level, title }: { detail: string; level: Level; title: string }) {
  const icon = LEVEL_ICON[level]
  return (
    <View className="flex-row gap-3">
      <Ionicons color={icon.color} name={icon.name} size={20} style={{ marginTop: 2 }} />
      <View className="flex-1 gap-0.5">
        <Text className="text-base font-semibold text-neutral-900 dark:text-white">{title}</Text>
        <Text className="text-sm leading-5 text-neutral-600 dark:text-neutral-300">{detail}</Text>
      </View>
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
  const radius = size / 2
  if (imageUrl && !failed) {
    return (
      <Image
        accessibilityIgnoresInvertColors
        onError={() => setFailed(true)}
        source={{ uri: imageUrl }}
        style={{ borderRadius: radius, height: size, width: size }}
      />
    )
  }
  return (
    <View
      className="items-center justify-center bg-neutral-200 dark:bg-neutral-800"
      style={{ borderRadius: radius, height: size, width: size }}
    >
      <Text className="text-xs font-bold text-neutral-700 dark:text-neutral-200">
        {symbol.slice(0, 3).toUpperCase()}
      </Text>
    </View>
  )
}

export function ChangeText({ className = 'text-sm', pct }: { className?: string; pct: number | null | undefined }) {
  if (pct === null || pct === undefined) return null
  const flat = Math.abs(pct) < 0.005
  return (
    <Text
      className={className}
      style={{ color: flat ? COLORS.info : pct > 0 ? COLORS.up : COLORS.down, fontWeight: '600' }}
    >
      {flat ? '0.00%' : formatSignedPct(pct)}
    </Text>
  )
}

/** Required wherever Coingecko data is shown. */
export function Attribution({ asOf }: { asOf?: string }) {
  const time = asOf ? new Date(asOf).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(COINGECKO_ATTRIBUTION_URL)}>
      <Text className="text-xs text-neutral-500 dark:text-neutral-400">
        {time ? `As of ${time} · ` : ''}
        <Text className="underline">Data provided by CoinGecko</Text>
      </Text>
    </Pressable>
  )
}

export function Pill({
  hint,
  label,
  onPress,
  selected,
  tintColor,
}: {
  hint?: string
  label: string
  onPress: () => void
  selected: boolean
  tintColor: string
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={
        selected
          ? 'rounded-full border px-4 py-2'
          : 'rounded-full border border-neutral-300 px-4 py-2 dark:border-neutral-700'
      }
      onPress={onPress}
      style={selected ? { backgroundColor: tintColor, borderColor: tintColor } : undefined}
    >
      <Text
        className={selected ? 'text-sm font-semibold' : 'text-sm font-semibold text-neutral-900 dark:text-white'}
        style={selected ? { color: '#FFFFFF' } : undefined}
      >
        {label}
        {hint ? <Text style={{ fontWeight: '400' }}>{`  ${hint}`}</Text> : null}
      </Text>
    </Pressable>
  )
}
