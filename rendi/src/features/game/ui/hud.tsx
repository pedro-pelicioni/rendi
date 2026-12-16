import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Image, Pressable, View } from 'react-native'
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { useGain, useGame } from '@/features/game/data-access/game-store'
import { nextUnlock } from '@/features/game/data-access/quest-logic'
import { renRank } from '@/features/game/data-access/ren'
import { useRen } from '@/features/game/data-access/use-ren'
import { REN_SPRITES } from '@/features/game/ui/ren'
import { SOL_MINT } from '@/features/shared/data-access/config'
import { formatUsd } from '@/features/shared/data-access/format'
import { Figure, PixelMeter, PixelText, Txt } from '@/features/shared/ui/kit'
import { PixelBox } from '@/features/shared/ui/pixel'
import { color, EDGE } from '@/features/shared/ui/theme'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'

/**
 * The bar at the top of the game screens, the same everywhere: Ren (opens the profile), level and XP, how far
 * the next region is, the hoard in dollars (opens the Keep) and the days in a row.
 */
export function Hud() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const wallet = useMobileWallet()
  const address = wallet.account?.address
  const game = useGame()
  const briefing = useBriefing(address)
  const seeker = useHasSeekerGenesisToken((address ?? SOL_MINT) as Parameters<typeof useHasSeekerGenesisToken>[0])
  const ren = useRen(Boolean(address && seeker.data))
  const unlock = nextUnlock(game.level, game.xp)
  const streak = ren.streak

  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: color.bg,
        borderBottomColor: color.lineSoft,
        borderBottomWidth: EDGE,
        flexDirection: 'row',
        gap: 12,
        paddingBottom: 10,
        paddingHorizontal: 16,
        paddingTop: insets.top + 8,
      }}
    >
      <Pressable
        accessibilityHint="Opens your profile"
        accessibilityLabel={`Ren, ${ren.label}`}
        accessibilityRole="button"
        hitSlop={6}
        onPress={() => router.navigate('/profile')}
      >
        {({ pressed }) => (
          <View
            style={{
              backgroundColor: color.accentWash,
              borderColor: pressed ? color.text : color.accent,
              borderWidth: EDGE,
              padding: 2,
            }}
          >
            <Image resizeMode="contain" source={REN_SPRITES[ren.mood]} style={{ height: 42, width: 42 }} />
          </View>
        )}
      </Pressable>

      <View
        accessibilityLabel={`Level ${game.level}, ${game.xp} XP${unlock ? `, ${unlock.xpToGo} XP to ${unlock.name}` : ''}`}
        style={{ flex: 1, gap: 5 }}
      >
        <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 6 }}>
          <PixelText size={15}>Lv</PixelText>
          <Figure>{game.level}</Figure>
          <PixelText numberOfLines={1} size={15} style={{ flexShrink: 1 }} tone="accent">
            {renRank(game.level).name}
          </PixelText>
        </View>
        <PixelMeter segments={12} value={game.progress} />
        <Txt numberOfLines={1} tone="muted" variant="small">
          {unlock ? `${unlock.xpToGo} XP to ${unlock.name}` : `${game.xp} XP`}
        </Txt>
      </View>

      <Pressable
        accessibilityHint="Opens your keep"
        accessibilityLabel={`${briefing.data ? formatUsd(briefing.data.totalUsd) : 'Hoard'}, ${streak} ${streak === 1 ? 'day' : 'days'} in a row`}
        accessibilityRole="button"
        hitSlop={6}
        onPress={() => router.navigate('/keep')}
        style={({ pressed }) => [{ alignItems: 'flex-end', gap: 4 }, pressed && { opacity: 0.7 }]}
      >
        <Figure>{briefing.data ? formatUsd(briefing.data.totalUsd) : '$…'}</Figure>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 4 }}>
          <Ionicons color={streak > 0 ? color.accent : color.dim} name="flame" size={14} />
          <Figure size="sm" tone={streak > 0 ? 'accent' : 'muted'}>
            {`${streak} ${streak === 1 ? 'day' : 'days'}`}
          </Figure>
        </View>
      </Pressable>
    </View>
  )
}

const SHOWN_MS = 2200

/** "+20 XP" for a moment at the top of any screen, each time something earns XP. */
export function XpToast() {
  const insets = useSafeAreaInsets()
  const gain = useGain()
  const [hidden, setHidden] = useState<number | null>(null)

  useEffect(() => {
    if (!gain) return
    const timer = setTimeout(() => setHidden(gain.at), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [gain])

  if (!gain || hidden === gain.at || gain.xp <= 0) return null
  return (
    <Animated.View
      entering={FadeInUp.duration(220)}
      exiting={FadeOutUp.duration(220)}
      key={gain.at}
      pointerEvents="none"
      style={{ alignItems: 'center', left: 0, position: 'absolute', right: 0, top: insets.top + 74, zIndex: 50 }}
    >
      <PixelBox edge={color.accent} fill={color.accentWash} padding={8}>
        <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
          <Figure tone="accent">{`+${gain.xp} XP`}</Figure>
          <PixelText size={15}>{gain.label}</PixelText>
        </View>
      </PixelBox>
    </Animated.View>
  )
}
