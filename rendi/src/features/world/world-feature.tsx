import Ionicons from '@expo/vector-icons/Ionicons'
import type { Account, useMobileWallet as UseMobileWallet } from '@wallet-ui/react-native-kit'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react'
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

import { moveCause } from '@/features/briefing/data-access/movers'
import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { useWalletSync } from '@/features/briefing/data-access/use-wallet-sync'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import { CHEST_RANGE, xpForLevel } from '@/features/game/data-access/game-logic'
import { logEvent, useGame, useGameEvents } from '@/features/game/data-access/game-store'
import {
  chestState,
  type Quest,
  type QuestInput,
  questPath,
  todayQuest,
} from '@/features/game/data-access/quest-logic'
import type { RenMood } from '@/features/game/data-access/ren'
import { useRen } from '@/features/game/data-access/use-ren'
import { Hud } from '@/features/game/ui/hud'
import { RenSprite } from '@/features/game/ui/ren'
import { useDeposits } from '@/features/investor/data-access/deposit-store'
import type { ProfileId } from '@/features/investor/data-access/investor-profile'
import { retakeProfile, useInvestor } from '@/features/investor/data-access/investor-store'
import { useYields } from '@/features/investor/data-access/use-yields'
import { vaultState } from '@/features/investor/data-access/vault'
import { formatApy, RiskTag } from '@/features/investor/ui/risk-tag'
import { type Region, type RegionId, REGIONS, regionStatus, type RegionStatus } from '@/features/map/data-access/map-logic'
import { computeStreak, dateKey } from '@/features/plan/data-access/plan-logic'
import { useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { formatSignedUsd, formatUsd } from '@/features/shared/data-access/format'
import { Attribution, Figure, Notice, PixelMeter, PixelText, Txt } from '@/features/shared/ui/kit'
import { Mark } from '@/features/shared/ui/mark'
import { NamePlate, PixelBox, PixelButton } from '@/features/shared/ui/pixel'
import { color, EDGE } from '@/features/shared/ui/theme'
import { markSignedIn } from '@/features/wallet/data-access/sign-in-store'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { useWalletSignIn } from '@/features/wallet/data-access/use-wallet-sign-in'
import { WalletUiConnectButton } from '@/features/wallet/ui/wallet-ui-connect-button'
import { formatError } from '@/features/wallet/util/format-error'

const MAP = require('../../../assets/game/world-map.jpg')
const MAP_RATIO = 2048 / 1360
const SIGN_IN_STATEMENT = 'Sign in to Rendi. This proves the wallet is yours. It is free and moves no funds.'

type Wallet = ReturnType<typeof UseMobileWallet>

/** Read outside render, so the clock is not part of the component. */
function currentTime() {
  return Date.now()
}

function isRegion(id: string | undefined): id is RegionId {
  return REGIONS.some((region) => region.id === id)
}

/** The first screen: the world map, the game bar on top, and Ren with today's one quest below. */
export function WorldFeature() {
  const wallet = useMobileWallet()
  return wallet.account ? <World account={wallet.account} wallet={wallet} /> : <Welcome connect={wallet.connect} />
}

function World({ account, wallet }: { account: Account; wallet: Wallet }) {
  const router = useRouter()
  const params = useLocalSearchParams<{ region?: string }>()
  const { height: screen, width } = useWindowDimensions()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const game = useGame()
  const events = useGameEvents()
  const fills = useFills()
  const plan = usePlan()
  const investor = useInvestor()
  const seeker = useHasSeekerGenesisToken(account.address)
  const briefing = useWalletSync(account.address, Boolean(seeker.data))
  const ren = useRen(Boolean(seeker.data))
  const profile = investor?.id ?? null

  const now = new Date(currentTime())
  const input: QuestInput = {
    events,
    fills,
    hasClass: Boolean(investor),
    idleUsd: briefing.data?.idleStableUsd ?? 0,
    now,
    plan,
  }
  const quest = todayQuest(input)
  const chest = chestState(events, fills, now)

  // Another tab can open a region: /?region=shore.
  const [selected, setSelected] = useState<RegionId | null>(isRegion(params.region) ? params.region : null)
  const [lastParam, setLastParam] = useState(params.region)
  if (params.region !== lastParam) {
    setLastParam(params.region)
    if (isRegion(params.region)) setSelected(params.region)
  }

  const mapHeight = width * MAP_RATIO
  const [viewHeight, setViewHeight] = useState(0)
  const renAt = selected ?? quest?.region ?? 'keep'
  const focus = REGIONS.find((region) => region.id === renAt) ?? REGIONS[0]

  // Keep the place Ren is at in view.
  useEffect(() => {
    if (!viewHeight) return
    const y = Math.max(0, Math.min(mapHeight - viewHeight, focus.y * mapHeight - viewHeight / 2))
    scroll.current?.scrollTo({ animated: true, y })
  }, [focus, mapHeight, viewHeight])

  function close() {
    setSelected(null)
    if (params.region) router.setParams({ region: undefined })
  }

  return (
    <View style={{ backgroundColor: color.bg, flex: 1 }}>
      <Hud />
      <ScrollView
        onLayout={(event) => setViewHeight(event.nativeEvent.layout.height)}
        ref={scroll}
        showsVerticalScrollIndicator={false}
        style={{ flex: 1 }}
      >
        <WorldMap
          level={game.level}
          onPick={setSelected}
          profile={profile}
          questRegion={selected ? null : (quest?.region ?? null)}
          renAt={renAt}
          renMood={ren.mood}
          selected={selected}
          width={width}
        />
      </ScrollView>
      <View
        style={{
          backgroundColor: color.bg,
          borderTopColor: color.lineSoft,
          borderTopWidth: EDGE,
          maxHeight: screen * 0.5,
        }}
      >
        <ScrollView contentContainerStyle={{ padding: 12, paddingBottom: 14 }}>
          {selected ? (
            <RegionSheet
              address={account.address}
              level={game.level}
              onClose={close}
              profile={profile}
              region={REGIONS.find((region) => region.id === selected) ?? REGIONS[0]}
              xp={game.xp}
            />
          ) : (
            <RenDialog
              account={account}
              chest={chest}
              input={input}
              onRegion={setSelected}
              quest={quest}
              renLine={ren.line}
              wallet={wallet}
            />
          )}
        </ScrollView>
      </View>
    </View>
  )
}

/** Ren's dialogue box: the chest when it is ready, else today's one quest, else a quiet "done". */
function RenDialog({
  account,
  chest,
  input,
  onRegion,
  quest,
  renLine,
  wallet,
}: {
  account: Account
  chest: ReturnType<typeof chestState>
  input: QuestInput
  onRegion: (id: RegionId) => void
  quest: Quest | null
  renLine: string
  wallet: Wallet
}) {
  const router = useRouter()
  const { cluster } = useAppCluster()
  const signIn = useWalletSignIn({ account, cluster: cluster.id, signIn: wallet.signIn })
  const path = questPath(input)
  const step = quest ? path.findIndex((item) => item.id === quest.id && !item.done) : -1

  function act(next: Quest) {
    if (next.id === 'class') retakeProfile()
    else if (next.id === 'verify') {
      signIn.mutate(SIGN_IN_STATEMENT, {
        onSuccess: () => {
          markSignedIn(account.address)
          logEvent('sign-in')
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined)
        },
      })
    } else if (next.id === 'forge') router.navigate('/forge')
    else if (next.id === 'radar') router.navigate('/radar')
    else if (next.id === 'ask') router.navigate('/ren')
    else if (next.id === 'buy') router.navigate(input.plan?.enabled ? '/review' : '/forge')
    else onRegion('shore')
  }

  if (chest.state === 'ready') {
    return (
      <Dialog edge={color.up} tag="Chest ready">
        <PixelText size={19} tone="up">
          Quest done
        </PixelText>
        <Txt tone="soft">{`Today’s chest is ready. It holds ${CHEST_RANGE[0]} to ${CHEST_RANGE[1]} XP.`}</Txt>
        <PixelButton label="Open the chest" onPress={() => logEvent('chest')} />
      </Dialog>
    )
  }

  if (!quest) {
    const checksToday = input.events.filter(
      (event) => event.kind === 'token-check' && event.day === dateKey(input.now),
    ).length
    return (
      <Dialog tag="All done">
        <PixelText size={19}>Done for today</PixelText>
        <Txt tone="soft">{renLine}</Txt>
        {chest.state === 'open' ? (
          <Txt tone="muted" variant="small">{`Today’s chest gave ${chest.xp} XP. A new one waits tomorrow.`}</Txt>
        ) : null}
        {checksToday < 3 ? (
          <PixelButton
            hint="+5 XP"
            label="Check another token"
            onPress={() => router.navigate('/radar')}
            size="sm"
            tone="plain"
          />
        ) : null}
      </Dialog>
    )
  }

  const waiting = quest.id === 'verify' && signIn.isPending
  return (
    <Dialog tag={step >= 0 ? `Quest ${step + 1} of ${path.length}` : 'Daily quest'}>
      <PixelText size={19} tone="accent">
        {quest.title}
      </PixelText>
      <Txt tone="soft">{quest.say}</Txt>
      <PixelButton
        disabled={waiting}
        hint={waiting ? undefined : `+${quest.xp} XP`}
        label={waiting ? 'Waiting for your wallet…' : quest.action}
        onPress={() => act(quest)}
      />
      {quest.id === 'verify' && signIn.isError ? (
        <Notice text={formatError(signIn.error)} title="Not signed" />
      ) : null}
    </Dialog>
  )
}

function Dialog({ children, edge = color.accent, tag }: { children: ReactNode; edge?: string; tag: string }) {
  return (
    <View>
      <View style={{ alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between' }}>
        <NamePlate edge={edge} label="Ren" />
        <Txt style={{ marginBottom: 2, marginRight: 4 }} tone="muted" variant="small">
          {tag}
        </Txt>
      </View>
      <PixelBox edge={edge} padding={12} shadow={false}>
        {children}
      </PixelBox>
    </View>
  )
}

/** The map art with its regions: fog on what is still shut, a name on each, and Ren where the action is. */
function WorldMap({
  level,
  onPick,
  profile,
  questRegion,
  renAt,
  renMood,
  selected,
  width,
}: {
  level: number
  onPick?: (id: RegionId) => void
  profile: ProfileId | null
  questRegion: RegionId | null
  renAt: RegionId
  renMood: RenMood
  selected: RegionId | null
  width: number
}) {
  const height = width * MAP_RATIO
  return (
    <View style={{ height, width }}>
      <Image accessibilityIgnoresInvertColors resizeMode="cover" source={MAP} style={{ height, width }} />
      {REGIONS.map((region) => (
        <Fog
          height={height}
          key={region.id}
          region={region}
          status={regionStatus(region, { level, profile })}
          width={width}
        />
      ))}
      <RenOnMap
        height={height}
        mood={renMood}
        region={REGIONS.find((region) => region.id === renAt) ?? REGIONS[0]}
        width={width}
      />
      {onPick
        ? REGIONS.map((region) => (
            <Pin
              height={height}
              key={region.id}
              onPress={() => onPick(region.id)}
              quest={questRegion === region.id}
              region={region}
              selected={selected === region.id}
              status={regionStatus(region, { level, profile })}
              width={width}
            />
          ))
        : null}
    </View>
  )
}

function Fog({ height, region, status, width }: { height: number; region: Region; status: RegionStatus; width: number }) {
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
  quest,
  region,
  selected,
  status,
  width,
}: {
  height: number
  onPress: () => void
  quest: boolean
  region: Region
  selected: boolean
  status: RegionStatus
  width: number
}) {
  const edge =
    selected || quest ? color.accent : status.locked ? color.dim : status.playable ? color.text : color.muted
  const label = 124
  return (
    <Pressable
      accessibilityLabel={`${region.name}, ${status.locked ? `locked, ${status.note}` : status.playable ? 'open' : 'skipped by your class'}${quest ? ', today’s quest is here' : ''}`}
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
          borderWidth: EDGE,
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
        {quest ? (
          <PixelText size={13} style={{ color: selected ? color.accentInk : color.accent }}>
            !
          </PixelText>
        ) : null}
      </View>
    </Pressable>
  )
}

/** Ren flies to the place of the current quest, or the region you pick, and bobs there. */
function RenOnMap({ height, mood, region, width }: { height: number; mood: RenMood; region: Region; width: number }) {
  const reduced = useReducedMotion()
  const size = 50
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
      <RenSprite mood={mood} size={size} />
    </Animated.View>
  )
}

/** A region picked on the map: what is there for you, and the one button that goes in. */
function RegionSheet({
  address,
  level,
  onClose,
  profile,
  region,
  xp,
}: {
  address: string
  level: number
  onClose: () => void
  profile: ProfileId | null
  region: Region
  xp: number
}) {
  const status = regionStatus(region, { level, profile })
  const edge = status.locked ? color.dim : status.playable ? color.accent : color.muted
  return (
    <View>
      <View style={{ alignItems: 'flex-end', flexDirection: 'row', justifyContent: 'space-between' }}>
        <NamePlate edge={edge} label={region.name} />
        <Pressable accessibilityLabel="Close" accessibilityRole="button" hitSlop={12} onPress={onClose}>
          <Ionicons color={color.muted} name="close" size={22} style={{ marginBottom: 2 }} />
        </Pressable>
      </View>
      <PixelBox edge={edge} padding={12} shadow={false}>
        <Txt tone="soft" variant="small">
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
            <RegionBody address={address} playable={status.playable} profile={profile} region={region} />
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
        XP comes from real habits: today’s quest, your daily buy, a token checked before you buy it.
      </Txt>
    </View>
  )
}

function RegionBody({
  address,
  playable,
  profile,
  region,
}: {
  address: string
  playable: boolean
  profile: ProfileId | null
  region: Region
}) {
  const router = useRouter()
  const game = useGame()
  const plan = usePlan()
  const fills = useFills()
  const deposits = useDeposits()
  const yields = useYields(profile)
  const briefing = useBriefing(address)

  if (region.id === 'keep') {
    const data = briefing.data
    const cause = data ? moveCause(data.change24hUsd, data.holdings) : null
    return (
      <>
        {data ? (
          <View style={{ gap: 2 }}>
            <View style={{ alignItems: 'baseline', flexDirection: 'row', gap: 10 }}>
              <Figure size="lg">{formatUsd(data.totalUsd)}</Figure>
              {Math.abs(data.change24hUsd) >= 0.01 ? (
                <Figure tone={data.change24hUsd >= 0 ? 'up' : 'down'}>{formatSignedUsd(data.change24hUsd)}</Figure>
              ) : null}
            </View>
            <Txt tone="muted" variant="small">
              {cause ?? 'No change in 24 hours.'}
            </Txt>
          </View>
        ) : (
          <Txt tone="muted" variant="small">
            Reading your wallet…
          </Txt>
        )}
        <PixelButton label="Enter your keep" onPress={() => router.navigate('/keep')} />
      </>
    )
  }

  if (region.id === 'forge') {
    const streak = computeStreak(fills, new Date(currentTime()))
    return (
      <>
        <Txt variant="heading">
          {plan?.enabled
            ? `${formatUsd(plan.amountUsd)} of ${plan.buySymbol} a day. ${streak} ${streak === 1 ? 'day' : 'days'} in a row.`
            : 'The forge is cold. Pick a token and a small amount to light it.'}
        </Txt>
        <PixelButton
          label={plan?.enabled ? 'Open the forge' : 'Light the forge'}
          onPress={() => router.navigate('/forge')}
        />
      </>
    )
  }

  if (region.id === 'radar') {
    return (
      <>
        <Txt variant="heading">{`${game.checks} ${game.checks === 1 ? 'token' : 'tokens'} checked so far.`}</Txt>
        <PixelButton hint="+5 XP" label="Check a token" onPress={() => router.navigate('/radar')} />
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
        <PixelButton label="Ask Ren about them" onPress={() => router.navigate('/ren')} tone="plain" />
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
          <Txt tone="dim" variant="small">{`A year, variable. ${yields.data?.attribution ?? ''}`}</Txt>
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
      {playable ? (
        <PixelButton label="All markets" onPress={() => router.navigate('/earn')} size="sm" tone="plain" />
      ) : null}
    </>
  )
}

/** Before a wallet is connected: the same world, with Ren asleep on the Keep. */
function Welcome({ connect }: { connect: () => Promise<unknown> }) {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  return (
    <View style={{ backgroundColor: color.bg, flex: 1 }}>
      <View
        style={{
          alignItems: 'center',
          borderBottomColor: color.lineSoft,
          borderBottomWidth: EDGE,
          flexDirection: 'row',
          gap: 10,
          paddingBottom: 12,
          paddingHorizontal: 16,
          paddingTop: insets.top + 12,
        }}
      >
        <Mark size={26} />
        <PixelText size={22}>Rendi</PixelText>
      </View>
      <ScrollView contentOffset={{ x: 0, y: width * MAP_RATIO * 0.2 }} style={{ flex: 1 }}>
        <WorldMap
          level={1}
          profile={null}
          questRegion={null}
          renAt="keep"
          renMood="sleep"
          selected={null}
          width={width}
        />
      </ScrollView>
      <View style={{ borderTopColor: color.lineSoft, borderTopWidth: EDGE, gap: 10, padding: 12 }}>
        <Dialog tag="Asleep">
          <PixelText size={19}>A dragon with no hoard</PixelText>
          <Txt tone="soft">
            I guard a crypto hoard, but I cannot see yours yet. Connect your wallet and I wake up: your coins priced by
            CoinGecko, every buy checked before you sign, and a quest a day.
          </Txt>
          <WalletUiConnectButton connect={connect} />
          <Txt style={{ textAlign: 'center' }} tone="dim" variant="small">
            Rendi never holds your keys or your funds.
          </Txt>
        </Dialog>
        <Attribution />
      </View>
    </View>
  )
}
