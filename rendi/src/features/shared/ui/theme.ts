/**
 * Rendi's visual tokens. The app is dark only: true black, white type, one orange accent.
 * Green and red are reserved for money going up or down and for a check passing or failing.
 */
export const color = {
  accent: '#FF8A1F',
  /** Text and icons on top of the accent. */
  accentInk: '#1A0D00',
  /** A faint wash of the accent, for the active building and selected rows. */
  accentWash: '#221305',
  bg: '#000000',
  dim: '#6B6B6B',
  down: '#E5645C',
  line: '#2A2A2A',
  lineSoft: '#1F1F1F',
  muted: '#8A8A8A',
  surface: '#0D0D0D',
  surfaceHigh: '#161616',
  text: '#EDEDED',
  textSoft: '#BDBDBD',
  up: '#3FCF8E',
  warn: '#E0A23A',
} as const

export const font = {
  medium: 'Geist_500Medium',
  mono: 'GeistMono_400Regular',
  monoMedium: 'GeistMono_500Medium',
  /** Game text only: Ren's name, levels, stats. */
  pixel: 'PixelifySans_600SemiBold',
  pixelRegular: 'PixelifySans_500Medium',
  regular: 'Geist_400Regular',
} as const

/**
 * The pixel face joins "fi" and "fl" into one glyph that reads as another letter ("first" shows as "Arst"), and
 * the join cannot be turned off from React Native. Every text in that face goes through `unjoined`, which slips
 * an invisible break between the two letters.
 */
export function unjoined(text: string) {
  return text.replace(/f(?=[il])/g, 'f\u200C')
}

/** Square corners everywhere: the app is drawn like a game window. Pills stay round only for avatars. */
export const radius = { card: 0, control: 0, pill: 999 } as const

/** The width of every frame, in the same blocks as the pixel art. */
export const EDGE = 2
