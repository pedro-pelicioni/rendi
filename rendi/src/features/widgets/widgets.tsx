'use no memo'
// The widget library walks these components as plain functions; the React Compiler must leave them alone.

/**
 * Rendi's home screen widgets, drawn by Android from this JSX in the app's pixel look: square frames, the pixel
 * face for words, Geist Mono for numbers. Both show the game at a glance: Ren, the level, the days in a row,
 * today's quest and today's chest. The chest opens right on the widget; every other tap opens the screen that
 * does the thing.
 */
import { FlexWidget, ImageWidget, SvgWidget, TextWidget } from 'react-native-android-widget'

import type { RenMood } from '@/features/game/data-access/ren'
import { unjoined } from '@/features/shared/ui/theme'
import { checkSvg, chestSvg, flameSvg, SPRITE_RATIO } from '@/features/widgets/pixel-art'
import type { WidgetData, WidgetQuest } from '@/features/widgets/widget-data'

export const WIDGET_NAMES = ['RenWidget', 'HoardWidget'] as const
export type WidgetName = (typeof WIDGET_NAMES)[number]

/** The click that opens today's chest on the widget itself (see the task handler). */
export const OPEN_CHEST = 'OPEN_CHEST'

const BG = '#000000'
const PANEL = '#0D0D0D'
const FRAME = '#2A2A2A'
const TEXT = '#EDEDED'
const SOFT = '#BDBDBD'
const MUTED = '#8A8A8A'
const DIM = '#6B6B6B'
const ACCENT = '#FF8A1F'
const WASH = '#221305'
const UP = '#3FCF8E'
const UP_WASH = '#06170F'
const DOWN = '#E5645C'
/** Bundled into the APK by the widget plugin (see app.json). */
const PIXEL = 'PixelifySans_600SemiBold'
const MONO = 'GeistMono_500Medium'
const SANS = 'Geist_500Medium'

const SPRITES: Record<RenMood, number> = {
  guard: require('../../../assets/game/ren-guard.png'),
  happy: require('../../../assets/game/ren-happy.png'),
  lit: require('../../../assets/game/ren-lit.png'),
  sleep: require('../../../assets/game/ren-sleep.png'),
  wait: require('../../../assets/game/ren-wait.png'),
}

const CHEST_LINE = 'Do a quest to open it'

function link(route: string) {
  return { uri: route === '/' ? 'rendi://' : `rendi://${route.replace(/^\//, '')}` }
}

function usd(value: number) {
  const digits = Math.abs(value) >= 1000 ? 0 : 2
  return `$${value.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })}`
}

function pct(value: number) {
  return `${value >= 0 ? '+' : ''}${value.toFixed(Math.abs(value) >= 10 ? 1 : 2)}%`
}

function days(count: number) {
  return `${count} ${count === 1 ? 'day' : 'days'}`
}

/** The XP bar, in blocks like a game's health bar. */
function meter(segments: number, value: number) {
  const filled = Math.round(Math.max(0, Math.min(1, value)) * segments)
  return (
    <FlexWidget style={{ flexDirection: 'row', flexGap: 2, height: 6, width: 'match_parent' }}>
      {Array.from({ length: segments }, (_, index) => (
        <FlexWidget key={index} style={{ backgroundColor: index < filled ? ACCENT : FRAME, flex: 1, height: 6 }} />
      ))}
    </FlexWidget>
  )
}

function flame(streak: number, size: number) {
  return <SvgWidget style={{ height: size, width: Math.round(size * SPRITE_RATIO.flame) }} svg={flameSvg(streak > 0)} />
}

function chest(look: WidgetData['chest']['state'], width: number) {
  const ratio = look === 'open' ? SPRITE_RATIO.chestOpen : SPRITE_RATIO.chest
  return <SvgWidget style={{ height: Math.round(width / ratio), width }} svg={chestSvg(look)} />
}

function levelLine(data: WidgetData, size: number) {
  return (
    <FlexWidget style={{ alignItems: 'center', flexDirection: 'row', flexGap: 5 }}>
      <TextWidget style={{ color: TEXT, fontFamily: PIXEL, fontSize: size }} text="Lv" />
      <TextWidget style={{ color: TEXT, fontFamily: MONO, fontSize: size }} text={String(data.level)} />
    </FlexWidget>
  )
}

function streakLine(streak: number, size: number) {
  return (
    <FlexWidget style={{ alignItems: 'center', flexDirection: 'row', flexGap: 4 }}>
      {flame(streak, size + 2)}
      <TextWidget style={{ color: streak > 0 ? ACCENT : DIM, fontFamily: MONO, fontSize: size }} text={days(streak)} />
    </FlexWidget>
  )
}

/** Ren's ask for today, in an orange frame; a tap opens the screen that does it. */
function questBox(quest: WidgetQuest, size: number, lines: number) {
  return (
    <FlexWidget
      accessibilityLabel={`Today's quest: ${quest.title}, ${quest.xp} XP`}
      clickAction="OPEN_URI"
      clickActionData={link(quest.route)}
      style={{
        alignItems: 'center',
        backgroundColor: WASH,
        borderColor: ACCENT,
        borderWidth: 2,
        flex: 1,
        flexDirection: 'row',
        flexGap: 6,
        height: 'match_parent',
        paddingHorizontal: 8,
      }}
    >
      <FlexWidget style={{ flex: 1 }}>
        <TextWidget
          maxLines={lines}
          style={{ color: TEXT, fontFamily: PIXEL, fontSize: size }}
          text={unjoined(quest.title)}
          truncate="END"
        />
      </FlexWidget>
      <TextWidget style={{ color: ACCENT, fontFamily: MONO, fontSize: size - 2 }} text={`+${quest.xp}`} />
    </FlexWidget>
  )
}

/** The chest as a button: green and tappable when ready, grey when shut, dim once opened today. */
function chestButton(data: WidgetData, size: number) {
  const { state, xp } = data.chest
  const ready = state === 'ready'
  return (
    <FlexWidget
      accessibilityLabel={
        ready
          ? 'Open today’s chest'
          : state === 'open'
            ? `Today’s chest gave ${xp} XP`
            : `Today’s chest. ${CHEST_LINE}.`
      }
      clickAction={ready ? OPEN_CHEST : 'OPEN_URI'}
      clickActionData={ready ? undefined : link('/quests')}
      style={{
        alignItems: 'center',
        backgroundColor: ready ? UP_WASH : PANEL,
        borderColor: ready ? UP : FRAME,
        borderWidth: 2,
        height: size,
        justifyContent: 'center',
        width: size,
      }}
    >
      {chest(state, Math.round(size * 0.68))}
    </FlexWidget>
  )
}

/** What fills the quest slot when Ren asks for nothing more today. */
function doneBox(data: WidgetData, size: number) {
  const opened = data.chest.state === 'open'
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={link('/quests')}
      style={{
        alignItems: 'center',
        backgroundColor: PANEL,
        borderColor: FRAME,
        borderWidth: 2,
        flex: 1,
        flexDirection: 'row',
        flexGap: 6,
        height: 'match_parent',
        paddingHorizontal: 8,
      }}
    >
      <FlexWidget style={{ flex: 1 }}>
        <TextWidget style={{ color: SOFT, fontFamily: PIXEL, fontSize: size }} text="Done for today" />
      </FlexWidget>
      {opened ? (
        <TextWidget style={{ color: MUTED, fontFamily: MONO, fontSize: size - 2 }} text={`+${data.chest.xp}`} />
      ) : null}
    </FlexWidget>
  )
}

/** A tick box and a title for each daily quest, in the tall wide widget. */
function dailyRows(data: WidgetData) {
  return (
    <FlexWidget style={{ flexDirection: 'column', flexGap: 6, width: 'match_parent' }}>
      <TextWidget style={{ color: MUTED, fontFamily: PIXEL, fontSize: 12 }} text="Every day" />
      {data.daily.map((quest) => (
        <FlexWidget
          accessibilityLabel={`${quest.done ? 'Done' : 'Not done'}, ${quest.title}`}
          clickAction="OPEN_URI"
          clickActionData={link(quest.route)}
          key={quest.title}
          style={{ alignItems: 'center', flexDirection: 'row', flexGap: 8, width: 'match_parent' }}
        >
          <FlexWidget
            style={{
              alignItems: 'center',
              borderColor: quest.done ? UP : DIM,
              borderWidth: 2,
              height: 16,
              justifyContent: 'center',
              width: 16,
            }}
          >
            {quest.done ? <SvgWidget style={{ height: 8, width: 9 }} svg={checkSvg()} /> : null}
          </FlexWidget>
          <FlexWidget style={{ flex: 1 }}>
            <TextWidget
              maxLines={1}
              style={{ color: quest.done ? MUTED : TEXT, fontFamily: PIXEL, fontSize: 13 }}
              text={unjoined(quest.title)}
              truncate="END"
            />
          </FlexWidget>
          <TextWidget
            style={{ color: quest.done ? DIM : ACCENT, fontFamily: MONO, fontSize: 11 }}
            text={`+${quest.xp}`}
          />
        </FlexWidget>
      ))}
    </FlexWidget>
  )
}

function frame(width: number) {
  return {
    backgroundColor: BG,
    borderColor: FRAME,
    borderWidth: 3,
    height: 'match_parent',
    padding: width < 150 ? 8 : 10,
    width: 'match_parent',
  } as const
}

/** Small: Ren, the level, the streak, and one line for today: the chest when ready, else the quest. */
export function RenWidget({ data, height, width }: { data: WidgetData; height: number; width: number }) {
  const slot = height >= 170 ? 44 : 36
  // Ren sits beside the level and the streak, as in the app's top bar; the quest gets the full width below.
  const edge = 2 * ((width < 150 ? 8 : 10) + 3)
  const sprite = Math.max(32, Math.min(Math.floor((width - edge) * 0.45), height - edge - slot - 6 - 12 - 22))
  const ready = data.chest.state === 'ready'
  return (
    <FlexWidget
      accessibilityLabel={`Ren, level ${data.level}, ${days(data.ren.streak)} in a row. ${
        ready ? 'Today’s chest is ready.' : data.quest ? `Today: ${data.quest.title}.` : 'Done for today.'
      }`}
      clickAction="OPEN_URI"
      clickActionData={link('/')}
      style={{ ...frame(width), flexDirection: 'column', flexGap: 6, justifyContent: 'space-between' }}
    >
      <FlexWidget style={{ alignItems: 'center', flexDirection: 'row', flexGap: 8, width: 'match_parent' }}>
        <FlexWidget style={{ backgroundColor: WASH, borderColor: ACCENT, borderWidth: 2, padding: 2 }}>
          <ImageWidget image={SPRITES[data.ren.mood]} imageHeight={sprite} imageWidth={sprite} />
        </FlexWidget>
        <FlexWidget style={{ flex: 1, flexDirection: 'column', flexGap: 6 }}>
          {levelLine(data, 15)}
          {streakLine(data.ren.streak, 12)}
        </FlexWidget>
      </FlexWidget>
      {meter(10, data.progress)}
      <FlexWidget style={{ flexDirection: 'row', flexGap: 6, height: slot, width: 'match_parent' }}>
        {ready ? (
          <FlexWidget
            accessibilityLabel="Open today’s chest"
            clickAction={OPEN_CHEST}
            style={{
              alignItems: 'center',
              backgroundColor: UP_WASH,
              borderColor: UP,
              borderWidth: 2,
              flex: 1,
              flexDirection: 'row',
              flexGap: 8,
              height: 'match_parent',
              justifyContent: 'center',
            }}
          >
            {chest('ready', 22)}
            <TextWidget style={{ color: UP, fontFamily: PIXEL, fontSize: 14 }} text="Open chest" />
          </FlexWidget>
        ) : data.quest ? (
          questBox(data.quest, 13, 2)
        ) : (
          doneBox(data, 13)
        )}
      </FlexWidget>
    </FlexWidget>
  )
}

/** Wide: Ren and the streak beside the level, the wallet, today's quest and the chest. Taller adds the daily list. */
export function HoardWidget({ data, height, width }: { data: WidgetData; height: number; width: number }) {
  const tall = height >= 230
  // Ren stays small enough to leave the quest and the rank their words.
  const portrait = Math.max(52, Math.min(height - 2 * 13 - 34, tall ? 110 : 76))
  const slot = 44
  const wallet = data.wallet
  const change = wallet?.change24hPct ?? 0
  return (
    <FlexWidget
      accessibilityLabel={`Rendi. Ren level ${data.level}, ${days(data.ren.streak)} in a row.${
        wallet ? ` Wallet ${usd(wallet.totalUsd)}, ${pct(change)} today.` : ''
      } ${data.quest ? `Today: ${data.quest.title}.` : 'Done for today.'}`}
      clickAction="OPEN_URI"
      clickActionData={link('/')}
      style={{ ...frame(width), flexDirection: 'row', flexGap: 10 }}
    >
      <FlexWidget style={{ alignItems: 'center', flexDirection: 'column', flexGap: 8 }}>
        <FlexWidget style={{ backgroundColor: WASH, borderColor: ACCENT, borderWidth: 2, padding: 3 }}>
          <ImageWidget image={SPRITES[data.ren.mood]} imageHeight={portrait} imageWidth={portrait} />
        </FlexWidget>
        {streakLine(data.ren.streak, 12)}
      </FlexWidget>

      <FlexWidget
        style={{
          flex: 1,
          flexDirection: 'column',
          flexGap: 6,
          height: 'match_parent',
          justifyContent: 'space-between',
        }}
      >
        <FlexWidget style={{ flexDirection: 'column', flexGap: 6, width: 'match_parent' }}>
          <FlexWidget
            clickAction="OPEN_URI"
            clickActionData={link('/keep')}
            style={{ alignItems: 'center', flexDirection: 'row', flexGap: 6, width: 'match_parent' }}
          >
            {levelLine(data, 16)}
            <FlexWidget style={{ flex: 1 }}>
              <TextWidget
                maxLines={1}
                style={{ color: ACCENT, fontFamily: PIXEL, fontSize: 15 }}
                text={unjoined(data.rank)}
                truncate="END"
              />
            </FlexWidget>
            {wallet ? (
              <TextWidget style={{ color: TEXT, fontFamily: SANS, fontSize: 17 }} text={usd(wallet.totalUsd)} />
            ) : null}
          </FlexWidget>
          {meter(12, data.progress)}
          <FlexWidget style={{ alignItems: 'center', flexDirection: 'row', flexGap: 6, width: 'match_parent' }}>
            <FlexWidget style={{ flex: 1 }}>
              <TextWidget
                maxLines={1}
                style={{ color: MUTED, fontFamily: SANS, fontSize: 11 }}
                text={data.next ? `${data.next.xpToGo} XP to ${data.next.name}` : `${data.xp} XP`}
                truncate="END"
              />
            </FlexWidget>
            {wallet ? (
              <TextWidget
                style={{ color: change >= 0 ? UP : DOWN, fontFamily: MONO, fontSize: 11 }}
                text={pct(change)}
              />
            ) : null}
          </FlexWidget>
        </FlexWidget>

        {tall ? dailyRows(data) : null}

        <FlexWidget style={{ flexDirection: 'column', flexGap: 3, width: 'match_parent' }}>
          <FlexWidget style={{ flexDirection: 'row', flexGap: 6, height: slot, width: 'match_parent' }}>
            {data.quest ? questBox(data.quest, 13, 2) : doneBox(data, 13)}
            {chestButton(data, slot)}
          </FlexWidget>
          {wallet ? (
            <TextWidget style={{ color: DIM, fontFamily: SANS, fontSize: 9 }} text="Data provided by CoinGecko" />
          ) : null}
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  )
}

export function renderWidget(name: string, data: WidgetData, width: number, height: number) {
  return name === 'HoardWidget' ? (
    <HoardWidget data={data} height={height} width={width} />
  ) : (
    <RenWidget data={data} height={height} width={width} />
  )
}
