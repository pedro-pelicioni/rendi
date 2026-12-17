/**
 * Pixel sprites for the home screen widgets, written as rows of letters: one letter is one block, a dot is
 * empty. Android draws a widget as a picture, so each sprite becomes a small SVG that stays crisp at any size.
 */
export type Palette = Readonly<Record<string, string>>

/** Turns rows of letters into an SVG, one rectangle per run of same-colored blocks. */
export function pixelSvg(rows: readonly string[], palette: Palette) {
  const width = Math.max(...rows.map((row) => row.length))
  const rects: string[] = []
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const key = row[x]
      let run = 1
      while (row[x + run] === key) run++
      const fill = palette[key]
      if (fill) rects.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${fill}"/>`)
      x += run
    }
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${rows.length}" shape-rendering="crispEdges">${rects.join('')}</svg>`
}

const CHEST_SHUT = [
  '..KKKKKKKK..',
  '.KLLLLLLLLK.',
  'KLLLLLLLLLLK',
  'KLLLLLLLLLLK',
  'KKKKKGGKKKKK',
  'KBBBBGGBBBBK',
  'KBBBBBBBBBBK',
  'KDDDDDDDDDDK',
  'KBBBBBBBBBBK',
  'KKKKKKKKKKKK',
]

const CHEST_OPEN = [
  '..KKKKKKKK..',
  '.KLLLLLLLLK.',
  '.KLLLLLLLLK.',
  '.KKKKKKKKKK.',
  'KYYWYYYYWYYK',
  'KYYYYYWYYYYK',
  'KKKKKKKKKKKK',
  'KBBBBBBBBBBK',
  'KDDDDDDDDDDK',
  'KBBBBBBBBBBK',
  'KKKKKKKKKKKK',
]

const FLAME = ['...F...', '...FF..', '..FFF..', '.FFOFF.', '.FOOOFF', 'FFOYOOF', 'FOYYYOF', 'FOYYYOF', '.FOOOF.']

const CHECK = ['......G', '.....GG', 'G...GG.', 'GG.GG..', '.GGG...', '..G....']

export type ChestLook = 'locked' | 'open' | 'ready'

const CHEST_PALETTES: Record<ChestLook, Palette> = {
  locked: { B: '#262626', D: '#1A1A1A', G: '#5A5A5A', K: '#3A3A3A', L: '#303030' },
  open: { B: '#A0521A', D: '#6E3600', K: '#2B1400', L: '#5A3008', W: '#FFF3C4', Y: '#FFD25A' },
  ready: { B: '#C4610F', D: '#8A4100', G: '#FFD25A', K: '#4A2300', L: '#FF8A1F' },
}

/** The chest; open has its lid up and gold inside, one row taller. */
export function chestSvg(look: ChestLook) {
  return pixelSvg(look === 'open' ? CHEST_OPEN : CHEST_SHUT, CHEST_PALETTES[look])
}

/** The streak's flame: lit while the days in a row go on, grey when they stopped. */
export function flameSvg(lit: boolean) {
  return pixelSvg(
    FLAME,
    lit ? { F: '#FF8A1F', O: '#FFB347', Y: '#FFE08A' } : { F: '#3A3A3A', O: '#2A2A2A', Y: '#202020' },
  )
}

export function checkSvg(fill = '#3FCF8E') {
  return pixelSvg(CHECK, { G: fill })
}

/** Width over height of each sprite, so a widget can size them without stretching. */
export const SPRITE_RATIO = { check: 7 / 6, chest: 12 / 10, chestOpen: 12 / 11, flame: 7 / 9 } as const
