/**
 * Pure rules for the world map. Each region is a real place money can go, or a real habit, and opens with
 * level. Nothing here pushes toward riskier regions: they open late, and a class that skips a risk says so.
 */
import type { ProfileId, YieldRisk } from '@/features/investor/data-access/investor-profile'

export type RegionId = 'forge' | 'highlands' | 'keep' | 'marsh' | 'peaks' | 'radar' | 'shore'

export interface Region {
  blurb: string
  id: RegionId
  name: string
  /** The kind of yield found here, for regions that are places to earn. */
  risk: YieldRisk | null
  unlockLevel: number
  /** Where the landmark sits on the map art, as fractions of its width and height. */
  x: number
  y: number
}

export const REGIONS: Region[] = [
  {
    blurb: 'Your base. Ren, the forge, the shield and the vault live here.',
    id: 'keep',
    name: 'Home Keep',
    risk: null,
    unlockLevel: 1,
    x: 0.49,
    y: 0.44,
  },
  {
    blurb: 'Dollars that earn interest in lending markets. The calmest water on the map.',
    id: 'shore',
    name: 'Stable Shore',
    risk: 'low',
    unlockLevel: 1,
    x: 0.31,
    y: 0.73,
  },
  {
    blurb: 'Your daily buy: a little, every day, signed by you. Streaks heat the forge.',
    id: 'forge',
    name: 'Forge Hills',
    risk: null,
    unlockLevel: 1,
    x: 0.87,
    y: 0.44,
  },
  {
    blurb: 'Where scam tokens hide. Anything airdropped with no buyers ends up here.',
    id: 'marsh',
    name: 'Rug Marsh',
    risk: null,
    unlockLevel: 1,
    x: 0.84,
    y: 0.78,
  },
  {
    blurb: 'Check any token before it gets near your hoard: liquidity, age and scam signs.',
    id: 'radar',
    name: 'Radar Tower',
    risk: null,
    unlockLevel: 2,
    x: 0.12,
    y: 0.32,
  },
  {
    blurb: 'Staked and lent SOL. It earns more than dollars, and moves with the price of SOL.',
    id: 'highlands',
    name: 'Sol Highlands',
    risk: 'medium',
    unlockLevel: 3,
    x: 0.84,
    y: 0.1,
  },
  {
    blurb: 'The highest yields, often paid in reward tokens that can lose value fast.',
    id: 'peaks',
    name: 'Ember Peaks',
    risk: 'high',
    unlockLevel: 5,
    x: 0.16,
    y: 0.11,
  },
]

export const PROFILE_SEES: Record<ProfileId, YieldRisk[]> = {
  balanced: ['low', 'medium'],
  bold: ['low', 'medium', 'high'],
  steady: ['low'],
}

export interface RegionStatus {
  /** The region shows on the map but its door is shut. */
  locked: boolean
  /** Why it is shut, or why this class skips it; null when it is open. */
  note: string | null
  /** Open, and the player's class takes this kind of risk. */
  playable: boolean
}

export function regionStatus(
  region: Region,
  { level, profile }: { level: number; profile: ProfileId | null },
): RegionStatus {
  if (level < region.unlockLevel) {
    return { locked: true, note: `Opens at level ${region.unlockLevel}.`, playable: false }
  }
  if (region.risk && profile && !PROFILE_SEES[profile].includes(region.risk)) {
    const className = profile[0].toUpperCase() + profile.slice(1)
    return {
      locked: false,
      note: `${className} explorers skip this region. Your class comes from your investor profile.`,
      playable: false,
    }
  }
  return { locked: false, note: null, playable: true }
}

/** How much of the world the player has opened, counting only what their class plays. */
export function explored(level: number, profile: ProfileId | null) {
  const open = REGIONS.filter((region) => regionStatus(region, { level, profile }).playable).length
  return { open, total: REGIONS.length }
}

/** The next region to open, and the level it needs. */
export function nextRegion(level: number): Region | null {
  return REGIONS.filter((region) => region.unlockLevel > level).sort((a, b) => a.unlockLevel - b.unlockLevel)[0] ?? null
}
