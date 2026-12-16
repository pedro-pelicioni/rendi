import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import { useRouter } from 'expo-router'
import type { ReactNode } from 'react'
import { Pressable, ScrollView, View } from 'react-native'

import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { achievements, CHEST_RANGE, weeklyMissions } from '@/features/game/data-access/game-logic'
import { logEvent, useGame, useGameEvents } from '@/features/game/data-access/game-store'
import {
  chestState,
  dailyQuests,
  type Quest,
  type QuestInput,
  questPath,
  todayQuest,
} from '@/features/game/data-access/quest-logic'
import { Hud } from '@/features/game/ui/hud'
import { retakeProfile, useInvestor } from '@/features/investor/data-access/investor-store'
import { useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { SOL_MINT } from '@/features/shared/data-access/config'
import { Figure, PixelMeter, PixelText, Txt } from '@/features/shared/ui/kit'
import { PixelBox, PixelButton } from '@/features/shared/ui/pixel'
import { color, EDGE } from '@/features/shared/ui/theme'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import { useSkrName } from '@/features/wallet/data-access/use-skr-name'

/** Read outside render, so the clock is not part of the component. */
function currentTime() {
  return Date.now()
}

/** The quest log: today's chest, today's quests, the path, this week and what has been earned. */
export function QuestsFeature() {
  const router = useRouter()
  const wallet = useMobileWallet()
  const address = wallet.account?.address
  const game = useGame()
  const events = useGameEvents()
  const fills = useFills()
  const plan = usePlan()
  const investor = useInvestor()
  const briefing = useBriefing(address)
  const seeker = useHasSeekerGenesisToken((address ?? SOL_MINT) as Parameters<typeof useHasSeekerGenesisToken>[0])
  const skr = useSkrName(address ?? null)

  const now = new Date(currentTime())
  const input: QuestInput = {
    events,
    fills,
    hasClass: Boolean(investor),
    idleUsd: briefing.data?.idleStableUsd ?? 0,
    now,
    plan,
  }
  const path = questPath(input)
  const next = todayQuest(input)
  const daily = dailyQuests(input)
  const chest = chestState(events, fills, now)
  const week = weeklyMissions(fills, events, now)
  const earned = achievements(game, {
    hasSkrName: Boolean(address && skr.data),
    isSeeker: Boolean(address && seeker.data),
  })

  function go(quest: Quest) {
    if (quest.id === 'class') retakeProfile()
    else if (quest.id === 'verify') router.navigate('/')
    else if (quest.id === 'forge') router.navigate('/forge')
    else if (quest.id === 'radar') router.navigate('/radar')
    else if (quest.id === 'ask') router.navigate('/ren')
    else if (quest.id === 'buy') router.navigate(plan?.enabled ? '/review' : '/forge')
    else router.navigate({ params: { region: 'shore' }, pathname: '/' })
  }

  return (
    <View style={{ backgroundColor: color.bg, flex: 1 }}>
      <Hud />
      <ScrollView contentContainerStyle={{ gap: 22, padding: 16, paddingBottom: 32 }}>
        <View style={{ gap: 4 }}>
          <PixelText size={28}>Quests</PixelText>
          <Txt tone="muted" variant="small">
            One quest a day opens the chest. Everything here comes from things you really did.
          </Txt>
        </View>

        <PixelBox
          edge={chest.state === 'ready' ? color.up : chest.state === 'open' ? color.line : color.accent}
          fill={chest.state === 'ready' ? '#06170F' : color.surface}
          shadow={chest.state === 'ready'}
        >
          <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}>
            <Ionicons
              color={chest.state === 'locked' ? color.dim : chest.state === 'ready' ? color.warn : color.muted}
              name={chest.state === 'open' ? 'gift-outline' : 'gift'}
              size={34}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <PixelText size={18} tone={chest.state === 'ready' ? 'up' : 'text'}>
                Today’s chest
              </PixelText>
              <Txt tone="muted" variant="small">
                {chest.state === 'locked'
                  ? `Do any quest today to open it. It holds ${CHEST_RANGE[0]} to ${CHEST_RANGE[1]} XP.`
                  : chest.state === 'ready'
                    ? 'Ready to open.'
                    : `It gave ${chest.xp} XP. A new one waits tomorrow.`}
              </Txt>
            </View>
          </View>
          {chest.state === 'ready' ? <PixelButton label="Open the chest" onPress={() => logEvent('chest')} /> : null}
        </PixelBox>

        <Section title="Today">
          {next && !daily.some((quest) => quest.id === next.id) ? (
            <QuestRow current onPress={() => go(next)} quest={next} />
          ) : null}
          {daily.map((quest) => (
            <QuestRow
              current={next?.id === quest.id}
              key={quest.id}
              onPress={() => go(quest)}
              quest={quest}
            />
          ))}
        </Section>

        <Section right={`${path.filter((quest) => quest.done).length} / ${path.length}`} title="Your path">
          {path.map((quest) => (
            <QuestRow
              current={!quest.done && next?.id === quest.id}
              key={quest.id}
              onPress={quest.done ? undefined : () => go(quest)}
              quest={quest}
            />
          ))}
        </Section>

        <Section title="This week">
          {week.map((mission) => (
            <View key={mission.id} style={{ gap: 6 }}>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 8 }}>
                <Txt style={{ flex: 1 }} tone={mission.done ? 'muted' : 'text'} variant="heading">
                  {mission.title}
                </Txt>
                <Figure size="sm" tone={mission.done ? 'up' : 'accent'}>
                  {mission.done ? 'Done' : mission.reward}
                </Figure>
              </View>
              <Txt tone="muted" variant="small">
                {mission.text}
              </Txt>
              <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <PixelMeter
                    segments={mission.goal > 1 ? mission.goal * 2 : 10}
                    tone={mission.done ? 'up' : 'accent'}
                    value={mission.progress / mission.goal}
                  />
                </View>
                <Figure size="sm" tone="muted">{`${mission.progress}/${mission.goal}`}</Figure>
              </View>
            </View>
          ))}
        </Section>

        <Section right={`${earned.filter((item) => item.earned).length} / ${earned.length}`} title="Achievements">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {earned.map((item) => (
              <View
                accessibilityLabel={`${item.title}, ${item.earned ? 'earned' : 'not yet'}: ${item.text}`}
                key={item.id}
                style={{
                  backgroundColor: item.earned ? color.accentWash : color.surface,
                  borderColor: item.earned ? color.accent : color.line,
                  borderWidth: EDGE,
                  gap: 4,
                  padding: 10,
                  width: '48%',
                }}
              >
                <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
                  <Ionicons
                    color={item.earned ? color.accent : color.dim}
                    name={item.earned ? 'ribbon' : 'ribbon-outline'}
                    size={16}
                  />
                  <PixelText numberOfLines={1} size={14} style={{ flex: 1 }} tone={item.earned ? 'text' : 'muted'}>
                    {item.title}
                  </PixelText>
                </View>
                <Txt numberOfLines={2} tone={item.earned ? 'muted' : 'dim'} variant="small">
                  {item.text}
                </Txt>
              </View>
            ))}
          </View>
        </Section>

        {game.lines.length > 0 ? (
          <Section right={`${game.xp} XP`} title="Where your XP came from">
            {game.lines.map((line) => (
              <View key={line.label} style={{ alignItems: 'baseline', flexDirection: 'row', gap: 12 }}>
                <Txt style={{ flex: 1 }} tone="soft" variant="small">
                  {line.count > 1 ? `${line.label} (${line.count})` : line.label}
                </Txt>
                <Figure size="sm" tone="muted">{`+${line.xp}`}</Figure>
              </View>
            ))}
          </Section>
        ) : null}

        <Txt tone="dim" variant="small">
          XP and levels are a record of what you did in Rendi. They are kept on this phone, have no money value and
          cannot be traded.
        </Txt>
      </ScrollView>
    </View>
  )
}

function Section({ children, right, title }: { children: ReactNode; right?: string; title: string }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ alignItems: 'baseline', flexDirection: 'row', justifyContent: 'space-between' }}>
        <PixelText size={18}>{title}</PixelText>
        {right ? (
          <Figure size="sm" tone="muted">
            {right}
          </Figure>
        ) : null}
      </View>
      {children}
    </View>
  )
}

/** One quest: a box that fills in when done, its name, its XP, and a way in when it is the one to do. */
function QuestRow({ current, onPress, quest }: { current: boolean; onPress?: () => void; quest: Quest }) {
  const ink = quest.done ? color.up : current ? color.accent : color.dim
  return (
    <Pressable
      accessibilityLabel={`${quest.title}, ${quest.done ? 'done' : `${quest.xp} XP`}`}
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: current ? color.accentWash : 'transparent',
        borderColor: current ? color.accent : color.lineSoft,
        borderWidth: EDGE,
        flexDirection: 'row',
        gap: 12,
        minHeight: 52,
        opacity: pressed ? 0.7 : 1,
        paddingHorizontal: 12,
        paddingVertical: 10,
      })}
    >
      <View
        style={{
          alignItems: 'center',
          backgroundColor: quest.done ? color.up : 'transparent',
          borderColor: ink,
          borderWidth: EDGE,
          height: 20,
          justifyContent: 'center',
          width: 20,
        }}
      >
        {quest.done ? <Ionicons color={color.bg} name="checkmark" size={14} /> : null}
      </View>
      <Txt
        numberOfLines={2}
        style={[{ flex: 1 }, quest.done && { textDecorationLine: 'line-through' }]}
        tone={quest.done ? 'muted' : current ? 'text' : 'soft'}
        variant="heading"
      >
        {quest.title}
      </Txt>
      <Figure size="sm" tone={quest.done ? 'muted' : 'accent'}>{`+${quest.xp}`}</Figure>
      {onPress && !quest.done ? <Ionicons color={current ? color.accent : color.dim} name="chevron-forward" size={16} /> : null}
    </Pressable>
  )
}
