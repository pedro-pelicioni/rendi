/**
 * The investor profile: four questions, one answer each, and a rule that turns them into Steady, Balanced or Bold.
 * Pure, so it is tested. The profile decides which kinds of yield Rendi shows first; it is a starting point the
 * person can retake at any time, not advice.
 */

export type ProfileId = 'balanced' | 'bold' | 'steady'
export type QuestionId = 'drop' | 'experience' | 'goal' | 'horizon'
export type Answers = Partial<Record<QuestionId, number>>

export interface Question {
  id: QuestionId
  options: { detail: string; label: string }[]
  title: string
}

/** Each option scores its position: the first 0, the second 1, the third 2. */
export const QUESTIONS: Question[] = [
  {
    id: 'goal',
    options: [
      { detail: 'Stay ahead of inflation, nothing wild', label: 'Keep it safe' },
      { detail: 'Some ups and downs are fine', label: 'Grow it steadily' },
      { detail: 'I accept big swings for more', label: 'Grow it fast' },
    ],
    title: 'What is this money for?',
  },
  {
    id: 'horizon',
    options: [
      { detail: 'Rent, bills, an emergency', label: 'Within a few months' },
      { detail: 'A trip, a course, a car', label: 'In one to three years' },
      { detail: 'It can sit and grow', label: 'Not for years' },
    ],
    title: 'When could you need it back?',
  },
  {
    id: 'drop',
    options: [
      { detail: 'Before it falls any further', label: 'I sell' },
      { detail: 'Prices come back, usually', label: 'I wait' },
      { detail: 'It is on sale', label: 'I buy more' },
    ],
    title: 'Your $100 is worth $70 a week later.',
  },
  {
    id: 'experience',
    options: [
      { detail: 'Lending and staking are new to me', label: 'Never' },
      { detail: 'I have staked or lent a little', label: 'A few times' },
      { detail: 'I know what a vault curator does', label: 'Often' },
    ],
    title: 'Have you used DeFi before?',
  },
]

export interface ProfileInfo {
  /** What Rendi will show first, in one line. */
  shows: string
  id: ProfileId
  /** The character class, for the game. */
  klass: string
  line: string
  name: string
  /** The yield risks this profile sees, lowest first. */
  risks: YieldRisk[]
}

export type YieldRisk = 'high' | 'low' | 'medium'

export const PROFILES: Record<ProfileId, ProfileInfo> = {
  balanced: {
    id: 'balanced',
    klass: 'Ranger',
    line: 'Mostly dollars that earn, plus some SOL that earns staking rewards.',
    name: 'Balanced',
    risks: ['low', 'medium'],
    shows: 'Dollar lending and SOL staking',
  },
  bold: {
    id: 'bold',
    klass: 'Explorer',
    line: 'Higher yields from curated vaults and staking, with more ways to lose.',
    name: 'Bold',
    risks: ['low', 'medium', 'high'],
    shows: 'Lending, staking and higher yield vaults',
  },
  steady: {
    id: 'steady',
    klass: 'Keeper',
    line: 'Your dollars stay dollars and earn interest while they wait.',
    name: 'Steady',
    risks: ['low'],
    shows: 'Dollar lending on the largest markets',
  },
}

export function isComplete(answers: Answers) {
  return QUESTIONS.every((question) => typeof answers[question.id] === 'number')
}

/**
 * Pure: the profile for a full set of answers. The score sets it (0–2 Steady, 3–5 Balanced, 6–8 Bold), then two
 * guards lower it: money needed within months is always Steady, and someone who would sell after a fall, or has
 * never used DeFi, is never Bold.
 */
export function profileFor(answers: Answers): ProfileId {
  const score = QUESTIONS.reduce((total, question) => total + (answers[question.id] ?? 0), 0)
  let profile: ProfileId = score <= 2 ? 'steady' : score <= 5 ? 'balanced' : 'bold'
  if (answers.horizon === 0) return 'steady'
  if (profile === 'bold' && (answers.drop === 0 || answers.experience === 0)) profile = 'balanced'
  return profile
}

/**
 * Pure: what the dollars in the wallet could earn in a year at a rate, before the rate moves. Only stablecoins
 * count, because those are the dollars sitting still.
 */
export function idleEstimate(holdings: { isStable: boolean; valueUsd: number }[], apy: number) {
  const idleUsd = holdings.filter((holding) => holding.isStable).reduce((total, holding) => total + holding.valueUsd, 0)
  return { idleUsd, yearlyUsd: (idleUsd * apy) / 100 }
}

/**
 * Pure: the pool to quote for idle dollars. Dollars earn dollar yields, so a SOL staking pick does not count:
 * the profile's pick if it is a dollar pool, else its best ranked dollar pool.
 */
export function dollarPick<T extends { asset: string; id: string }>(pools: T[], pickId: string | null): T | null {
  const pick = pools.find((pool) => pool.id === pickId)
  if (pick && pick.asset !== 'SOL') return pick
  return pools.find((pool) => pool.asset !== 'SOL') ?? null
}

/** Pure: why this profile, in the person's own answers. */
export function profileReason(answers: Answers): string | null {
  if (answers.horizon === 0) return 'You may need this money within months, so it stays in dollars.'
  if (answers.drop === 0) return 'You would sell after a fall, so Rendi leaves out the riskiest vaults.'
  if (answers.experience === 0) return 'DeFi is new to you, so Rendi starts with the simplest options.'
  return null
}
