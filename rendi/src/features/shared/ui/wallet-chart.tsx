import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop } from 'react-native-svg'

import { Figure, Txt } from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'

export interface ChartPoint {
  date: string
  valueUsd: number
}

const HEIGHT = 132
const PAD_TOP = 14
const PAD_BOTTOM = 14
const PAD_X = 6

/** Pure: where each point lands, and the smooth path through them. */
export function layoutChart(points: ChartPoint[], width: number, height = HEIGHT) {
  if (points.length === 0 || width <= 0) return { area: '', line: '', spots: [] as { x: number; y: number }[] }
  const values = points.map((point) => point.valueUsd)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min
  const innerHeight = height - PAD_TOP - PAD_BOTTOM
  const step = points.length > 1 ? (width - PAD_X * 2) / (points.length - 1) : 0
  const spots = points.map((point, index) => ({
    x: PAD_X + step * index,
    // A wallet that did not move draws a level line through the middle, not along an edge.
    y: span === 0 ? PAD_TOP + innerHeight / 2 : PAD_TOP + (1 - (point.valueUsd - min) / span) * innerHeight,
  }))

  let line = `M ${spots[0].x.toFixed(1)} ${spots[0].y.toFixed(1)}`
  for (let i = 1; i < spots.length; i++) {
    const from = spots[i - 1]
    const to = spots[i]
    const mid = (from.x + to.x) / 2
    // Control points level with each end: the curve eases between days and never overshoots a value.
    line += ` C ${mid.toFixed(1)} ${from.y.toFixed(1)}, ${mid.toFixed(1)} ${to.y.toFixed(1)}, ${to.x.toFixed(1)} ${to.y.toFixed(1)}`
  }
  const last = spots[spots.length - 1]
  const area = `${line} L ${last.x.toFixed(1)} ${height} L ${spots[0].x.toFixed(1)} ${height} Z`
  return { area, line, spots }
}

function shortDay(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })
}

/**
 * The value of what the wallet holds today over the last days, with a dot on each day the user signed
 * a daily buy. `buyDates` are local calendar days (YYYY-MM-DD).
 */
export function WalletChart({ buyDates, points }: { buyDates: ReadonlySet<string>; points: ChartPoint[] }) {
  const [width, setWidth] = useState(0)
  const { area, line, spots } = layoutChart(points, width)
  const last = spots[spots.length - 1]
  const buys = spots.filter((_, index) => buyDates.has(points[index].date))

  return (
    <View
      accessibilityLabel={
        points.length > 1
          ? `Chart of the last ${points.length} days, from ${Math.round(points[0].valueUsd)} to ${Math.round(points[points.length - 1].valueUsd)} dollars`
          : 'Chart'
      }
      accessibilityRole="image"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ gap: 8 }}
    >
      <View style={{ height: HEIGHT }}>
        {width > 0 && spots.length > 1 ? (
          <Svg height={HEIGHT} width={width}>
            <Defs>
              <LinearGradient id="wallet-area" x1="0" x2="0" y1="0" y2="1">
                <Stop offset="0" stopColor={color.text} stopOpacity={0.14} />
                <Stop offset="1" stopColor={color.text} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Line stroke={color.lineSoft} strokeWidth={1} x1={0} x2={width} y1={HEIGHT - 0.5} y2={HEIGHT - 0.5} />
            <Path d={area} fill="url(#wallet-area)" />
            <Path d={line} fill="none" stroke={color.text} strokeLinecap="round" strokeWidth={1.6} />
            {buys.map((spot) => (
              <Circle
                cx={spot.x}
                cy={spot.y}
                fill={color.accent}
                key={spot.x}
                r={4.5}
                stroke={color.bg}
                strokeWidth={2}
              />
            ))}
            {last && !buyDates.has(points[points.length - 1].date) ? (
              <Circle cx={last.x} cy={last.y} fill={color.text} r={3} />
            ) : null}
          </Svg>
        ) : null}
      </View>
      {points.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Figure size="sm" tone="dim">
            {shortDay(points[0].date)}
          </Figure>
          {buys.length > 0 ? (
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: 6 }}>
              <View style={{ backgroundColor: color.accent, borderRadius: 4, height: 8, width: 8 }} />
              <Txt tone="dim" variant="small">
                Daily buy
              </Txt>
            </View>
          ) : null}
          <Figure size="sm" tone="dim">
            Today
          </Figure>
        </View>
      ) : null}
    </View>
  )
}
