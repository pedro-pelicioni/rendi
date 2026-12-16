import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import { Image, Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { xpForLevel } from '@/features/game/data-access/game-logic'
import { useGame } from '@/features/game/data-access/game-store'
import { renRank } from '@/features/game/data-access/ren'
import { RenSprite } from '@/features/game/ui/ren'
import { useDeposits } from '@/features/investor/data-access/deposit-store'
import { PROFILES } from '@/features/investor/data-access/investor-profile'
import { retakeProfile, useInvestor } from '@/features/investor/data-access/investor-store'
import { useYields } from '@/features/investor/data-access/use-yields'
import { vaultState } from '@/features/investor/data-access/vault'
import { formatApy, RiskTag } from '@/features/investor/ui/risk-tag'
import {
  explored,
  nextRegion,
  type Region,
  type RegionId,
  REGIONS,
  regionStatus,
  type RegionStatus,
} from '@/features/map/data-access/map-logic'
import { computeStreak } from '@/features/plan/data-access/plan-logic'
import { useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { readJson, writeJson } from '@/features/shared/data-access/storage'
import { formatUsd } from '@/features/shared/data-access/format'
import { Figure, LevelChip, PixelMeter, PixelText, Txt } from '@/features/shared/ui/kit'
import { NamePlate, PixelBox, PixelButton } from '@/features/shared/ui/pixel'
import { color } from '@/features/shared/ui/theme'

const MAP = require('../../../assets/game/world-map.jpg')
const MAP_RATIO = 2048 / 1360
const SEEN_KEY = 'map-seen-level'

/** Read outside render, so the clock is not part of the component. */
function currentTime() {
  return Date.now()
}

export function MapFeature() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const game = useGame()
  const investor = useInvestor()
  const profile = investor?.id ?? null
  const [selected, setSelected] = useState<RegionId>('keep')
  const [discovered] = useState(() => newlyOpened(game.level))

  const height = width * MAP_RATIO
  const world = explored(game.level, profile)
  const upcoming = nextRegion(game.level)

  function pick(id: RegionId) {
    setSelected(id)
    scroll.current?.scrollTo({ animated: true, y: height * 0.55 })
  }

  return (
    <View style={{ backgroundColor: color.bg, flex: 1 }}>
      {/* The map scrolls under an opaque band, never under the clock and battery icons. */}
      <View
        pointerEvents="none"
        style={{
          backgroundColor: color.bg,
          height: insets.top,
          left: 0,
          position: 'absolute',
          right: 0,
          top: 0,
          zIndex: 2,
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }} ref={scroll}>
        <View
          style={{
            alignItems: 'center',
            flexDirection: 'row',
            gap: 12,
            paddingBottom: 12,
            paddingHorizontal: 16,
            paddingTop: insets.top + 12,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <PixelText size={26}>World</PixelText>
            <Txt tone="muted" variant="small">
              {`${world.open} of ${world.total} regions open${upcoming ? `. Next: ${upcoming.name} at level ${upcoming.unlockLevel}.` : '. You have seen it all.'}`}
            </Txt>
          </View>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.navigate('/base')}>
            <LevelChip level={game.level} />
          </Pressable>
        </View>

        {discovered ? (
          <View style={{ paddingBottom: 12, paddingHorizontal: 16 }}>
            <PixelBox edge={color.up} fill="#06170F">
              <PixelText size={17} tone="up">
                New region discovered
              </PixelText>
              <Txt
                tone="soft"
                variant="small"
              >{`${discovered.name} opened at level ${discovered.unlockLevel}. ${discovered.blurb}`}</Txt>
            </PixelBox>
          </View>
        ) : null}

        <View style={{ height, width }}>
          <Image accessibilityIgnoresInvertColors resizeMode="cover" source={MAP} style={{ height, width }} />
          {REGIONS.map((region) => (
            <Fog
              height={height}
              key={region.id}
              region={region}
              status={regionStatus(region, { level: game.level, profile })}
              width={width}
            />
          ))}
          <RenOnMap
            height={height}
            region={REGIONS.find((region) => region.id === selected) ?? REGIONS[0]}
            width={width}
          />
          {REGIONS.map((region) => (
            <Pin
              height={height}
              key={region.id}
              onPress={() => pick(region.id)}
              region={region}
              selected={selected === region.id}
              status={regionStatus(region, { level: game.level, profile })}
              width={width}
            />
          ))}
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 18 }}>
          <RegionPanel
            level={game.level}
            profile={profile}
            region={REGIONS.find((region) => region.id === selected) ?? REGIONS[0]}
            xp={game.xp}
          />
        </View>
      </ScrollView>
    </View>
  )
}

/** The region that opened since the map was last seen, once; the level is then marked as seen. */
function newlyOpened(level: number): Region | null {
  const seen = readJson<number>(SEEN_KEY, 1)
  if (level <= seen) return null
  writeJson(SEEN_KEY, level)
  return REGIONS.filter((region) => region.unlockLevel > seen && region.unlockLevel <= level).at(-1) ?? null
}

function Fog({
  height,
  region,
  status,
  width,
}: {
  height: number
  region: Region
  status: RegionStatus
  width: number
}) {
  if (!status.locked) return null
  const size = width * 0.36
  return (
    <View
      pointerEvents="none"
      style={{
        backgroundColor: 'rgba(0,0,0,0.62)',
        borderRadius: size / 2,
        height: size,
        left: region.x * width - size / 2,
        position: 'absolute',
        top: region.y * height - size / 2,
        width: size,
      }}
    />
  )
}

function Pin({
  height,
  onPress,
  region,
  selected,
  status,
  width,
}: {
  height: number
  onPress: () => void
  region: Region
  selected: boolean
  status: RegionStatus
  width: number
}) {
  const edge = selected ? color.accent : status.locked ? color.dim : status.playable ? color.text : color.muted
  const label = 112
  return (
    <Pressable
      accessibilityLabel={`${region.name}, ${status.locked ? `locked, ${status.note}` : status.playable ? 'open' : 'skipped by your class'}`}
      accessibilityRole="button"
      hitSlop={6}
      onPress={onPress}
      style={{
        alignItems: 'center',
        left: Math.min(width - label - 4, Math.max(4, region.x * width - label / 2)),
        position: 'absolute',
        top: region.y * height + 14,
        width: label,
      }}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: selected ? color.accent : 'rgba(0,0,0,0.82)',
          borderColor: edge,
          borderWidth: 2,
          flexDirection: 'row',
          gap: 4,
          paddingHorizontal: 6,
          paddingVertical: 2,
        }}
      >
        {status.locked ? (
          <Ionicons color={selected ? color.accentInk : color.muted} name="lock-closed" size={11} />
        ) : null}
        <PixelText numberOfLines={1} size={12} style={{ color: selected ? color.accentInk : edge }}>
          {region.name}
        </PixelText>
      </View>
    </Pressable>
  )
}

/** Ren flies to the region you pick and bobs there. */
function RenOnMap({ height, region, width }: { height: number; region: Region; width: number }) {
  const reduced = useReducedMotion()
  const size = 46
  const x = useSharedValue(region.x * width - size / 2)
  const y = useSharedValue(region.y * height - size - 6)
  const bob = useSharedValue(0)

  useEffect(() => {
    const duration = reduced ? 0 : 650
    const ease = Easing.inOut(Easing.cubic)
    x.value = withTiming(region.x * width - size / 2, { duration, easing: ease })
    y.value = withTiming(region.y * height - size - 6, { duration, easing: ease })
  }, [height, reduced, region, width, x, y])

  useEffect(() => {
    if (reduced) return
    bob.value = withRepeat(withSequence(withTiming(-5, { duration: 420 }), withTiming(0, { duration: 420 })), -1)
  }, [bob, reduced])

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value + bob.value }] }))
  return (
    <Animated.View pointerEvents="none" style={[{ left: 0, position: 'absolute', top: 0 }, style]}>
      <RenSprite mood="happy" size={size} />
    </Animated.View>
  )
}

function RegionPanel({
  level,
  profile,
  region,
  xp,
}: {
  level: number
  profile: keyof typeof PROFILES | null
  region: Region
  xp: number
}) {
  const status = regionStatus(region, { level, profile })
  const edge = status.locked ? color.dim : status.playable ? color.accent : color.muted
  return (
    <View>
      <NamePlate edge={edge} label={region.name} />
      <PixelBox edge={edge}>
        <Txt tone="soft" variant="body">
          {region.blurb}
        </Txt>
        {status.locked ? (
          <Locked level={level} region={region} xp={xp} />
        ) : (
          <>
            {status.note ? (
              <Txt tone="warn" variant="small">
                {status.note}
              </Txt>
            ) : null}
            <RegionBody playable={status.playable} profile={profile} region={region} />
          </>
        )}
      </PixelBox>
    </View>
  )
}

function Locked({ level, region, xp }: { level: number; region: Region; xp: number }) {
  const goal = xpForLevel(region.unlockLevel)
  const from = xpForLevel(level)
  return (
    <View style={{ gap: 8 }}>
      <View style={{ alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt tone="muted" variant="label">{`Opens at level ${region.unlockLevel}`}</Txt>
        <Figure size="sm" tone="muted">{`${Math.max(0, goal - xp)} XP to go`}</Figure>
      </View>
      <PixelMeter tone="dim" value={goal > from ? (xp - from) / (goal - from) : 0} />
      <Txt tone="dim" variant="small">
        XP comes from real habits: sign today’s buy, check a token before you buy it, ask Ren, keep your vault.
      </Txt>
    </View>
  )
}

function RegionBody({
  playable,
  profile,
  region,
}: {
  playable: boolean
  profile: keyof typeof PROFILES | null
  region: Region
}) {
  const router = useRouter()
  const wallet = useMobileWallet()
  const address = wallet.account?.address
  const game = useGame()
  const plan = usePlan()
  const fills = useFills()
  const deposits = useDeposits()
  const yields = useYields(profile)
  const briefing = useBriefing(address)

  if (region.id === 'keep') {
    return (
      <>
        <Txt variant="heading">{`Ren the ${renRank(game.level).name}, level ${game.level}`}</Txt>
        <PixelButton label="Enter the base" onPress={() => router.navigate('/base')} />
      </>
    )
  }

  if (region.id === 'forge') {
    const streak = computeStreak(fills, new Date(currentTime()))
    return (
      <>
        <Txt variant="heading">
          {plan?.enabled
            ? `${formatUsd(plan.amountUsd)} of ${plan.buySymbol} a day. Streak: ${streak} ${streak === 1 ? 'day' : 'days'}.`
            : 'The forge is cold. Pick a token and a small amount to light it.'}
        </Txt>
        <PixelButton
          label={plan?.enabled ? 'Open missions' : 'Light the forge'}
          onPress={() => router.navigate('/plan')}
        />
      </>
    )
  }

  if (region.id === 'radar') {
    return (
      <>
        <Txt variant="heading">{`${game.checks} ${game.checks === 1 ? 'token' : 'tokens'} checked so far.`}</Txt>
        <PixelButton hint="+5 XP" label="Check a token" onPress={() => router.navigate('/plan')} />
      </>
    )
  }

  if (region.id === 'marsh') {
    const monsters = briefing.data?.illiquid.count ?? 0
    return (
      <>
        <Txt variant="heading">
          {monsters > 0
            ? `${monsters} ${monsters === 1 ? 'token' : 'tokens'} in your wallet ${monsters === 1 ? 'has' : 'have'} almost no buyers. Rendi leaves them out of your total.`
            : 'No marsh creatures in your wallet right now.'}
        </Txt>
        <Txt
          tone="muted"
          variant="small"
        >{`The shield has refused ${game.shields} ${game.shields === 1 ? 'transaction' : 'transactions'} for you.`}</Txt>
        <PixelButton label="Ask Ren about them" onPress={() => router.navigate('/ask')} tone="plain" />
      </>
    )
  }

  // The places to earn: Stable Shore, Sol Highlands, Ember Peaks.
  if (!profile) {
    return (
      <>
        <Txt variant="heading">Take the investor profile to see which of these fit you.</Txt>
        <PixelButton label="Find my class" onPress={retakeProfile} />
      </>
    )
  }
  // A market Rendi can deposit into comes first: it is the one this region's button opens.
  const pools = (yields.data?.pools ?? [])
    .filter((pool) => pool.risk === region.risk)
    .sort((a, b) => Number(Boolean(b.deposit)) - Number(Boolean(a.deposit)))
    .slice(0, 3)
  const vault = vaultState(deposits, currentTime())
  const depositPool = pools.find((pool) => pool.deposit)
  return (
    <>
      {playable && pools.length > 0 ? (
        <View style={{ gap: 10 }}>
          {pools.map((pool) => (
            <View key={pool.id} style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Txt numberOfLines={1} variant="heading">{`${pool.project} ${pool.symbol}`}</Txt>
                <Txt numberOfLines={1} tone="muted" variant="small">
                  {pool.detail}
                </Txt>
              </View>
              <RiskTag risk={pool.risk} />
              <Figure size="sm" tone="accent">
                {formatApy(pool.apy)}
              </Figure>
            </View>
          ))}
          <Txt tone="dim" variant="small">
            A year, variable. Yields from DefiLlama and Pods.
          </Txt>
        </View>
      ) : playable && yields.isLoading ? (
        <Txt tone="muted" variant="small">
          Scouting the rates…
        </Txt>
      ) : null}
      {region.id === 'shore' && briefing.data && briefing.data.idleStableUsd >= 1 ? (
        <Txt
          tone="soft"
          variant="small"
        >{`You have ${formatUsd(briefing.data.idleStableUsd)} in dollars doing nothing.`}</Txt>
      ) : null}
      {playable && depositPool ? (
        <PixelButton
          hint={vault.open ? undefined : '+30 XP'}
          label={vault.open ? 'Deposit more' : 'Open the vault'}
          onPress={() => router.navigate({ params: { pool: depositPool.id }, pathname: '/deposit' })}
        />
      ) : null}
      {playable ? <PixelButton label="All markets" onPress={() => router.navigate('/earn')} tone="plain" /> : null}
    </>
  )
}
