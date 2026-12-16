import Svg, { Polygon } from 'react-native-svg'

import { color } from '@/features/shared/ui/theme'

const COS = Math.cos(Math.PI / 6)
const SIN = Math.sin(Math.PI / 6)

type Point = [number, number]

function project(x: number, y: number, z: number): Point {
  return [(x - y) * COS, (x + y) * SIN - z]
}

/** The three faces of a box you can see from the front. */
function box(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number) {
  return [
    {
      fill: color.accent,
      points: [project(x0, y0, z1), project(x1, y0, z1), project(x1, y1, z1), project(x0, y1, z1)],
    },
    { fill: '#C4620E', points: [project(x0, y1, z1), project(x1, y1, z1), project(x1, y1, z0), project(x0, y1, z0)] },
    { fill: '#803E08', points: [project(x1, y0, z1), project(x1, y1, z1), project(x1, y1, z0), project(x1, y0, z0)] },
  ]
}

// A wide slab with a smaller block on it: the forge from the Base, and the app icon (scripts/make-icons.py).
const FACES = [...box(0, 0, 3, 3, 0, 0.8), ...box(0.8, 0.8, 2.2, 2.2, 0.8, 2)]
const XS = FACES.flatMap((face) => face.points.map((point) => point[0]))
const YS = FACES.flatMap((face) => face.points.map((point) => point[1]))
const MIN_X = Math.min(...XS)
const MIN_Y = Math.min(...YS)
const WIDTH = Math.max(...XS) - MIN_X
const HEIGHT = Math.max(...YS) - MIN_Y

/** Rendi's mark. */
export function Mark({ size = 28 }: { size?: number }) {
  const pad = 0.06
  return (
    <Svg
      accessibilityElementsHidden
      height={(size * HEIGHT) / WIDTH}
      importantForAccessibility="no"
      viewBox={`${MIN_X - pad} ${MIN_Y - pad} ${WIDTH + pad * 2} ${HEIGHT + pad * 2}`}
      width={size}
    >
      {FACES.map((face, index) => (
        <Polygon
          fill={face.fill}
          key={index}
          points={face.points.map((point) => point.join(',')).join(' ')}
          stroke={color.bg}
          strokeLinejoin="round"
          strokeWidth={0.06}
        />
      ))}
    </Svg>
  )
}
