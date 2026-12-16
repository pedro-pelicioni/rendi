'use no memo'
// The widget library walks these components as plain functions; the React Compiler must leave them alone.

/**
 * Rendi's home screen widgets, drawn by Android from this JSX. Two sizes of one idea: Ren tells you what
 * today needs, the hoard adds what the wallet is worth. A tap opens the screen that acts on it.
 */
import { FlexWidget, ImageWidget, TextWidget } from 'react-native-android-widget'

import type { RenMood } from '@/features/game/data-access/ren'
import type { WidgetData } from '@/features/widgets/widget-data'

export const WIDGET_NAMES = ['RenWidget', 'HoardWidget'] as const
export type WidgetName = (typeof WIDGET_NAMES)[number]

const BG = '#0D0D0D'
const LINE = '#2A2A2A'
const TEXT = '#EDEDED'
const SOFT = '#BDBDBD'
const MUTED = '#8A8A8A'
const ACCENT = '#FF8A1F'
const UP = '#3FCF8E'
const DOWN = '#E5645C'
/** Bundled into the APK by the widget plugin (see app.json). */
const PIXEL = 'PixelifySans_600SemiBold'

const SPRITES: Record<RenMood, number> = {
  guard: require('../../../assets/game/ren-guard.png'),
  happy: require('../../../assets/game/ren-happy.png'),
  lit: require('../../../assets/game/ren-lit.png'),
  sleep: require('../../../assets/game/ren-sleep.png'),
  wait: require('../../../assets/game/ren-wait.png'),
}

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

/** Small: Ren, the level and the one word for today. */
export function RenWidget({ data, height, width }: { data: WidgetData; height: number; width: number }) {
  const sprite = Math.max(56, Math.min(width - 24, height - 66))
  return (
    <FlexWidget
      accessibilityLabel={`Ren, level ${data.level}. ${data.ren.line}`}
      clickAction="OPEN_URI"
      clickActionData={link(data.ren.route)}
      style={{
        alignItems: 'center',
        backgroundColor: BG,
        borderColor: LINE,
        borderRadius: 24,
        borderWidth: 1,
        flexDirection: 'column',
        height: 'match_parent',
        justifyContent: 'space-between',
        padding: 12,
        width: 'match_parent',
      }}
    >
      <FlexWidget
        style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}
      >
        <TextWidget style={{ color: TEXT, fontFamily: PIXEL, fontSize: 16 }} text="Ren" />
        <TextWidget
          style={{ color: ACCENT, fontFamily: 'sans-serif-medium', fontSize: 15 }}
          text={`Lv ${data.level}`}
        />
      </FlexWidget>
      <ImageWidget image={SPRITES[data.ren.mood]} imageHeight={sprite} imageWidth={sprite} />
      <TextWidget
        maxLines={1}
        style={{ color: data.ren.mood === 'wait' ? ACCENT : SOFT, fontFamily: 'sans-serif-medium', fontSize: 14 }}
        text={data.ren.label}
        truncate="END"
      />
    </FlexWidget>
  )
}

/** Wide: Ren beside the wallet's value, today's change and the level bar. */
export function HoardWidget({ data, height, width }: { data: WidgetData; height: number; width: number }) {
  const sprite = Math.max(64, Math.min(height - 28, 150))
  // Room left of the text column, less the "Lv N" label beside the bar.
  const track = Math.max(40, width - sprite - 44 - 48)
  const filled = Math.round(track * Math.max(0, Math.min(1, data.progress)))
  const wallet = data.wallet
  const change = wallet?.change24hPct ?? 0
  return (
    <FlexWidget
      accessibilityLabel={
        wallet
          ? `Rendi. Wallet ${usd(wallet.totalUsd)}, ${pct(change)} today. Ren level ${data.level}. ${data.ren.label}.`
          : `Rendi. Ren level ${data.level}. Open Rendi to read your wallet.`
      }
      clickAction="OPEN_URI"
      clickActionData={link(data.ren.route)}
      style={{
        alignItems: 'center',
        backgroundColor: BG,
        borderColor: LINE,
        borderRadius: 24,
        borderWidth: 1,
        flexDirection: 'row',
        flexGap: 12,
        height: 'match_parent',
        padding: 14,
        width: 'match_parent',
      }}
    >
      <ImageWidget image={SPRITES[data.ren.mood]} imageHeight={sprite} imageWidth={sprite} />
      <FlexWidget
        style={{ flex: 1, flexDirection: 'column', flexGap: 4, height: 'match_parent', justifyContent: 'center' }}
      >
        <TextWidget
          maxLines={1}
          style={{ color: MUTED, fontFamily: 'sans-serif-medium', fontSize: 14 }}
          text={`Ren · ${data.ren.label}`}
          truncate="END"
        />
        <TextWidget
          maxLines={1}
          style={{ color: TEXT, fontSize: 26, fontWeight: '600' }}
          text={wallet ? usd(wallet.totalUsd) : 'Open Rendi'}
          truncate="END"
        />
        <TextWidget
          maxLines={1}
          style={{ color: wallet ? (change >= 0 ? UP : DOWN) : MUTED, fontSize: 14 }}
          text={wallet ? `${pct(change)} in 24 hours` : 'to read your wallet'}
          truncate="END"
        />
        <FlexWidget style={{ alignItems: 'center', flexDirection: 'row', flexGap: 8, marginTop: 4 }}>
          <TextWidget
            style={{ color: ACCENT, fontFamily: 'sans-serif-medium', fontSize: 14 }}
            text={`Lv ${data.level}`}
          />
          <FlexWidget style={{ backgroundColor: LINE, height: 8, width: track }}>
            <FlexWidget style={{ backgroundColor: ACCENT, height: 8, width: filled }} />
          </FlexWidget>
        </FlexWidget>
        {wallet ? <TextWidget style={{ color: MUTED, fontSize: 10 }} text="Data provided by CoinGecko" /> : null}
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
