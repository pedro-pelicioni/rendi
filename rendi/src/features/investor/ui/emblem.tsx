import { memo } from 'react'
import Svg, { Rect } from 'react-native-svg'

import type { ProfileId } from '@/features/investor/data-access/investor-profile'

/**
 * Pixel art drawn from a grid of letters, one letter a pixel, so it stays crisp at any size and needs no image
 * file. The class emblems: a shield for the Keeper, a bow for the Ranger, a compass for the Explorer.
 */
const PALETTE: Record<string, string> = {
  A: '#FF8A1F',
  D: '#B3570C',
  G: '#8A8A8A',
  K: '#1A1A1A',
  L: '#FFC48A',
  S: '#C9CED6',
  W: '#FFF4E6',
  o: '#3A1E06',
}

const EMBLEMS: Record<ProfileId, string[]> = {
  balanced: [
    '....AAAD........',
    '.....GAAD.......',
    '.....G.AAD......',
    '.....G..AAD.....',
    '.....G...AD.....',
    '.....G...AD.....',
    '.....G...AADW...',
    'LLL..G....ADWW..',
    'LSSSSSSSSSSSWWWW',
    'LLL..G...ADDWW..',
    '.....G...AD.W...',
    '.....G...AD.....',
    '.....G..ADD.....',
    '.....G.ADD......',
    '.....GADD.......',
    '....ADDD........',
  ],
  bold: [
    '.......LL.......',
    '....AAAAAAAA....',
    '...AADDDDDDAA...',
    '..AADKKAAKKDAA..',
    '.AADKKKAAKKKDAA.',
    '.ADKKKAAAAKKKDA.',
    '.ADKKKAAAAKKKDA.',
    'LADKKAAWWAAKKDAL',
    'LADKKSSWWSSKKDAL',
    '.ADKKKSSSSKKKDA.',
    '.ADKKKSSSSKKKDA.',
    '.AADKKKSSKKKDAA.',
    '..AADKKSSKKDAA..',
    '...AADDDDDDAA...',
    '....AAAAAAAA....',
    '.......LL.......',
  ],
  steady: [
    '...oooooooooo...',
    '..oLLLLLLLLLAo..',
    '..oLAAAAAAAADo..',
    '..oLAAAAAAAADo..',
    '..oLAAAWWAAADo..',
    '..oLAAWWWWAADo..',
    '..oLAWWWWWWADo..',
    '..oLAAWWWWAADo..',
    '..oLAAAWWAAADo..',
    '..oLAAAAAAAADo..',
    '...oLAAAAAADo...',
    '...oLAAAAAADo...',
    '....oLAAAADo....',
    '.....oLAADo.....',
    '......oADo......',
    '.......oo.......',
  ],
}

export const PixelArt = memo(function PixelArt({ grid, size }: { grid: string[]; size: number }) {
  const cells = grid.length
  return (
    <Svg height={size} viewBox={`0 0 ${cells} ${cells}`} width={size}>
      {grid.flatMap((row, y) =>
        [...row].map((letter, x) =>
          PALETTE[letter] ? (
            <Rect fill={PALETTE[letter]} height={1.02} key={`${x}-${y}`} width={1.02} x={x} y={y} />
          ) : null,
        ),
      )}
    </Svg>
  )
})

export function ClassEmblem({ profile, size }: { profile: ProfileId; size: number }) {
  return <PixelArt grid={EMBLEMS[profile]} size={size} />
}
