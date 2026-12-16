import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { G, Line, Polygon } from 'react-native-svg'

import { Figure, Txt } from '@/features/shared/ui/kit'
import { color } from '@/features/shared/ui/theme'

export type PlotId = 'autopilot' | 'forge' | 'radar' | 'shield' | 'vault'

export interface PlotState {
  /** Shown under the building in place of its level, for example "Locked". */
  badge?: string
  id: PlotId
  /** 1 to 4. Only for buildings that exist. */
  level?: number
  name: string
  /** `on`: built and working. `off`: built, waiting for the user. `soon`: not built yet. */
  status: 'off' | 'on' | 'soon'
}

const GRID = 9
/** Where each plot sits on the grid. x grows to the right and forward, y to the left and forward. */
const PLOTS: Record<PlotId, { size: number; x: number; y: number }> = {
  autopilot: { size: 2, x: 3.5, y: 3.5 },
  forge: { size: 2, x: 1, y: 6 },
  radar: { size: 2, x: 1, y: 1 },
  shield: { size: 2, x: 6, y: 1 },
  vault: { size: 2, x: 6, y: 6 },
}
const DRAW_ORDER: PlotId[] = ['radar', 'shield', 'autopilot', 'forge', 'vault']

interface Projection {
  oy: number
  th: number
  tw: number
  width: number
}

/** Pure: grid coordinates to screen. Height lifts a point straight up. */
export function project({ oy, th, tw, width }: Projection, x: number, y: number, z = 0): [number, number] {
  return [width / 2 + ((x - y) * tw) / 2, oy + ((x + y) * th) / 2 - z * th * 1.15]
}

function points(projection: Projection, corners: [number, number, number][]) {
  return corners
    .map(([x, y, z]) => project(projection, x, y, z))
    .map(([sx, sy]) => `${sx.toFixed(1)},${sy.toFixed(1)}`)
    .join(' ')
}

/** The three faces of a box you can see from the front: top, left and right. */
function boxFaces(p: Projection, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number) {
  return {
    left: points(p, [
      [x0, y1, z1],
      [x1, y1, z1],
      [x1, y1, z0],
      [x0, y1, z0],
    ]),
    right: points(p, [
      [x1, y0, z1],
      [x1, y1, z1],
      [x1, y1, z0],
      [x1, y0, z0],
    ]),
    top: points(p, [
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ]),
  }
}

interface Paint {
  edge: string
  left: string
  right: string
  top: string
}

const PAINT: Record<'accent' | 'idle' | 'light', Paint> = {
  accent: { edge: color.accent, left: '#120A02', right: '#1E1104', top: '#2E1A07' },
  idle: { edge: color.dim, left: '#0A0A0A', right: '#101010', top: '#171717' },
  light: { edge: color.text, left: '#0C0C0C', right: '#131313', top: '#1D1D1D' },
}

function Box({ faces, paint }: { faces: ReturnType<typeof boxFaces>; paint: Paint }) {
  return (
    <G>
      <Polygon fill={paint.left} points={faces.left} stroke={paint.edge} strokeLinejoin="round" strokeWidth={1.1} />
      <Polygon fill={paint.right} points={faces.right} stroke={paint.edge} strokeLinejoin="round" strokeWidth={1.1} />
      <Polygon fill={paint.top} points={faces.top} stroke={paint.edge} strokeLinejoin="round" strokeWidth={1.1} />
    </G>
  )
}

/** The Forge: a stepped block that gains a floor with every level. Its top glows while the daily buy is on. */
function Forge({ level, lit, p }: { level: number; lit: boolean; p: Projection }) {
  const { size, x, y } = PLOTS.forge
  const paint = lit ? PAINT.accent : PAINT.idle
  const floors = Array.from({ length: level }, (_, index) => index)
  const top = level * 0.62
  const inset = 0.2 * (level - 1) + 0.55
  return (
    <G>
      {floors.map((floor) => {
        const step = 0.2 * floor
        return (
          <Box
            faces={boxFaces(p, x + step, y + step, x + size - step, y + size - step, floor * 0.62, (floor + 1) * 0.62)}
            key={floor}
            paint={paint}
          />
        )
      })}
      <Polygon
        fill={lit ? color.accent : color.line}
        points={points(p, [
          [x + inset, y + inset, top],
          [x + size - inset, y + inset, top],
          [x + size - inset, y + size - inset, top],
          [x + inset, y + size - inset, top],
        ])}
      />
    </G>
  )
}

/** The Shield: a slab, a column and a cap. The column grows with every level. */
function Shield({ level, p }: { level: number; p: Projection }) {
  const { size, x, y } = PLOTS.shield
  const paint = PAINT.light
  const column = 0.45 + 0.42 * level
  return (
    <G>
      <Box faces={boxFaces(p, x, y, x + size, y + size, 0, 0.28)} paint={paint} />
      <Box faces={boxFaces(p, x + 0.6, y + 0.6, x + size - 0.6, y + size - 0.6, 0.28, 0.28 + column)} paint={paint} />
      <Box
        faces={boxFaces(p, x + 0.35, y + 0.35, x + size - 0.35, y + size - 0.35, 0.28 + column, 0.5 + column)}
        paint={paint}
      />
    </G>
  )
}

/** The Vault: a strongbox with a lid and a door. Locked it is grey; open, its door glows. It rises with each level. */
function Vault({ level, open, p }: { level: number; open: boolean; p: Projection }) {
  const { size, x, y } = PLOTS.vault
  const paint = open ? PAINT.accent : PAINT.idle
  const height = 0.75 + 0.22 * level
  const front = y + size - 0.25
  const door: [number, number, number][] = [
    [x + 0.6, front, height - 0.18],
    [x + size - 0.6, front, height - 0.18],
    [x + size - 0.6, front, 0.14],
    [x + 0.6, front, 0.14],
  ]
  const middle = (height - 0.04) / 2 + 0.06
  const dial: [number, number, number][] = [
    [x + size / 2 - 0.13, front, middle + 0.13],
    [x + size / 2 + 0.13, front, middle + 0.13],
    [x + size / 2 + 0.13, front, middle - 0.13],
    [x + size / 2 - 0.13, front, middle - 0.13],
  ]
  return (
    <G>
      <Box faces={boxFaces(p, x + 0.25, y + 0.25, x + size - 0.25, front, 0, height)} paint={paint} />
      <Box
        faces={boxFaces(p, x + 0.12, y + 0.12, x + size - 0.12, y + size - 0.12, height, height + 0.22)}
        paint={paint}
      />
      <Polygon
        fill={open ? color.accent : '#1E1E1E'}
        points={points(p, door)}
        stroke={open ? color.accent : color.dim}
        strokeLinejoin="round"
        strokeWidth={1}
      />
      <Polygon fill={open ? color.accentInk : color.dim} points={points(p, dial)} />
    </G>
  )
}

/**
 * The base: a field with one plot per function. Buildings that exist stand up and grow with use;
 * functions that are not built yet are empty, dashed plots.
 */
export function IsoBase({
  onSelect,
  plots,
  selected,
}: {
  onSelect: (id: PlotId) => void
  plots: PlotState[]
  selected: PlotId
}) {
  const [width, setWidth] = useState(0)
  const tw = width / GRID
  const th = tw * 0.56
  const oy = th * 1.6
  const height = oy + GRID * th + 10
  const p: Projection = { oy, th, tw, width }
  const byId = new Map(plots.map((plot) => [plot.id, plot]))

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height: width > 0 ? height : 240 }}>
      {width > 0 ? (
        <>
          <Svg height={height} width={width}>
            {Array.from({ length: GRID + 1 }, (_, index) => {
              const edge = index === 0 || index === GRID
              const [ax, ay] = project(p, index, 0)
              const [bx, by] = project(p, index, GRID)
              const [cx, cy] = project(p, 0, index)
              const [dx, dy] = project(p, GRID, index)
              const stroke = edge ? color.line : '#191919'
              return (
                <G key={index}>
                  <Line stroke={stroke} strokeWidth={1} x1={ax} x2={bx} y1={ay} y2={by} />
                  <Line stroke={stroke} strokeWidth={1} x1={cx} x2={dx} y1={cy} y2={dy} />
                </G>
              )
            })}

            {DRAW_ORDER.map((id) => {
              const plot = byId.get(id)
              if (!plot) return null
              const { size, x, y } = PLOTS[id]
              const isSelected = selected === id
              const ground = points(p, [
                [x, y, 0],
                [x + size, y, 0],
                [x + size, y + size, 0],
                [x, y + size, 0],
              ])
              // The selection ring sits a little outside the plot, so a building does not hide it.
              const ring = points(p, [
                [x - 0.3, y - 0.3, 0],
                [x + size + 0.3, y - 0.3, 0],
                [x + size + 0.3, y + size + 0.3, 0],
                [x - 0.3, y + size + 0.3, 0],
              ])
              return (
                <G key={id}>
                  {isSelected ? (
                    <Polygon
                      fill={color.accentWash}
                      points={ring}
                      stroke={color.accent}
                      strokeLinejoin="round"
                      strokeWidth={1.2}
                    />
                  ) : null}
                  <Polygon
                    fill={plot.status === 'soon' ? 'none' : '#0B0B0B'}
                    points={ground}
                    stroke={plot.status === 'soon' ? '#3A3A3A' : color.line}
                    strokeDasharray={plot.status === 'soon' ? '4 4' : undefined}
                    strokeLinejoin="round"
                    strokeWidth={1}
                  />
                  {id === 'forge' ? <Forge level={plot.level ?? 1} lit={plot.status === 'on'} p={p} /> : null}
                  {id === 'shield' ? <Shield level={plot.level ?? 1} p={p} /> : null}
                  {id === 'vault' && plot.status !== 'soon' ? (
                    <Vault level={plot.level ?? 1} open={plot.status === 'on'} p={p} />
                  ) : null}
                </G>
              )
            })}
          </Svg>

          {plots.map((plot) => {
            const { size, x, y } = PLOTS[plot.id]
            const built = plot.status !== 'soon'
            // Buildings are named under their front corner; empty plots are named on the plot itself.
            const [lx, ly] = built ? project(p, x + size, y + size) : project(p, x + size / 2, y + size / 2)
            const [left] = project(p, x, y + size)
            const [right] = project(p, x + size, y)
            const [, top] = project(p, x, y, built ? 3.4 : 0)
            const [, bottom] = project(p, x + size, y + size)
            return (
              <View key={plot.id} pointerEvents="box-none" style={{ position: 'absolute' }}>
                <Pressable
                  accessibilityLabel={`${plot.name}, ${plot.badge ?? (built ? `level ${plot.level ?? 1}` : 'coming soon')}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selected === plot.id }}
                  onPress={() => onSelect(plot.id)}
                  style={{
                    height: bottom - top + (built ? 40 : 0),
                    left,
                    position: 'absolute',
                    top,
                    width: right - left,
                  }}
                />
                <View
                  pointerEvents="none"
                  style={{
                    alignItems: 'center',
                    left: lx - 60,
                    position: 'absolute',
                    top: built ? ly + 4 : ly - 17,
                    width: 120,
                  }}
                >
                  <Txt tone={built ? 'text' : 'dim'} variant="label">
                    {plot.name}
                  </Txt>
                  <Figure
                    size="sm"
                    tone={built ? (plot.status === 'on' && plot.id !== 'shield' ? 'accent' : 'muted') : 'dim'}
                  >
                    {plot.badge ?? (built ? `Lv ${plot.level ?? 1}` : 'Soon')}
                  </Figure>
                </View>
              </View>
            )
          })}
        </>
      ) : null}
    </View>
  )
}
