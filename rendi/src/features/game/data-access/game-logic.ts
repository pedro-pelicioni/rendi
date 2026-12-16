/**
 * Pure rules for Rendi's progress layer. XP comes only from things that really happened: a buy the user
 * signed, a transaction the review refused, a token checked before buying. Nothing here rewards trading
 * more, trading bigger or taking more risk, and XP has no money value.
 */
import type { Fill } from '@/features/plan/data-access/plan-logic'

export type GameEventKind =
  | 'ask'
  | 'check-in'
  | 'chest'
  | 'deposit'
  | 'notifications-on'
  | 'plan-set'
  | 'profile'
  | 'shield'
  | 'sign-in'
  | 'token-check'
  | 'vault-key'

export interface GameEvent {
  /** Local calendar day, YYYY-MM-DD. */
  day: string
  kind: GameEventKind
}

export const XP = {
  ask: 5,
  buy: 50,
  checkIn: 5,
  deposit: 30,
  fiveDayWeek: 60,
  notificationsOn: 10,
  planSet: 30,
  profile: 15,
  shield: 15,
  signIn: 20,
  streak30: 400,
  streak7: 100,
  tokenCheck: 5,
  vaultKey: 40,
} as const

/** Kinds that count once, ever. */
export const ONCE: readonly GameEventKind[] = [
  'deposit',
  'notifications-on',
  'plan-set',
  'profile',
  'sign-in',
  'vault-key',
]
/** Kinds that count a few times a day at most, so repeating an action cannot farm XP. */
export const DAILY_CAP: Partial<Record<GameEventKind, number>> = {
  ask: 1,
  'check-in': 1,
  chest: 1,
  shield: 1,
  'token-check': 3,
}

/** The least and most a daily chest gives. */
export const CHEST_RANGE = [5, 25] as const

/**
 * What the chest of a given day holds. It looks random from one day to the next, but it is a fixed function of
 * the date, so XP can always be recomputed from the log and opening it twice cannot change the result.
 */
export function chestXp(day: string) {
  let hash = 2166136261
  for (let i = 0; i < day.length; i++) hash = Math.imul(hash ^ day.charCodeAt(i), 16777619)
  const [low, high] = CHEST_RANGE
  return low + ((hash >>> 0) % (high - low + 1))
}

export const FORGE_STEPS = [0, 7, 30, 90] as const
export const SHIELD_STEPS = [0, 5, 20, 60] as const

function dayNumber(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000)
}

/** The Monday that starts the week a day belongs to, as a day number. */
function weekStart(day: number) {
  // Day 0 (1970-01-01) was a Thursday, so day 4 was a Monday.
  return day - ((((day - 4) % 7) + 7) % 7)
}

const KIND_XP: Record<Exclude<GameEventKind, 'chest'>, number> = {
  ask: XP.ask,
  'check-in': XP.checkIn,
  deposit: XP.deposit,
  'notifications-on': XP.notificationsOn,
  'plan-set': XP.planSet,
  profile: XP.profile,
  shield: XP.shield,
  'sign-in': XP.signIn,
  'token-check': XP.tokenCheck,
  'vault-key': XP.vaultKey,
}

/** What one event is worth, for the "+XP" that shows when it is logged. */
export function xpFor(kind: GameEventKind, day: string) {
  return kind === 'chest' ? chestXp(day) : KIND_XP[kind]
}

export const KIND_LABEL: Record<GameEventKind, string> = {
  ask: 'Asked Ren',
  'check-in': 'Daily visit',
  chest: 'Today’s chest',
  deposit: 'Vault opened',
  'notifications-on': 'Morning briefing on',
  'plan-set': 'Forge lit',
  profile: 'Class chosen',
  shield: 'Shield held',
  'sign-in': 'Wallet verified',
  'token-check': 'Token checked',
  'vault-key': 'Key paid back',
}

/** Whether logging this event now would count, given what is already logged. */
export function canLog(events: GameEvent[], kind: GameEventKind, day: string) {
  if (ONCE.includes(kind)) return !events.some((event) => event.kind === kind)
  const cap = DAILY_CAP[kind]
  if (cap === undefined) return true
  return events.filter((event) => event.kind === kind && event.day === day).length < cap
}

/** Total XP needed to reach a level. Level 1 starts at 0. */
export function xpForLevel(level: number) {
  return 50 * level * (level - 1)
}

export function levelFromXp(xp: number) {
  let level = 1
  while (xpForLevel(level + 1) <= xp) level += 1
  const floor = xpForLevel(level)
  const next = xpForLevel(level + 1)
  return { floor, level, next, progress: (xp - floor) / (next - floor) }
}

/** The longest run of consecutive days with a signed buy. */
export function bestStreak(fills: Fill[]) {
  const days = [...new Set(fills.map((fill) => dayNumber(fill.date)))].sort((a, b) => a - b)
  let best = 0
  let run = 0
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && days[i] - days[i - 1] === 1 ? run + 1 : 1
    if (run > best) best = run
  }
  return best
}

/** A building's level from how much it has been used. Steps are the counts where each level starts. */
export function stepLevel(count: number, steps: readonly number[]) {
  let level = 1
  for (let i = 1; i < steps.length; i++) if (count >= steps[i]) level = i + 1
  const next = level < steps.length ? steps[level] : null
  return { level, next }
}

export interface XpLine {
  count: number
  label: string
  xp: number
}

export interface GameState {
  best: number
  buys: number
  checkIns: number
  checks: number
  /** A deposit went into the Vault from Rendi. */
  deposited: boolean
  /** The Vault earned back what its key cost. */
  keyPaid: boolean
  level: number
  levelFloorXp: number
  lines: XpLine[]
  nextLevelXp: number
  progress: number
  shields: number
  signedIn: boolean
  xp: number
}

export function summarizeGame(fills: Fill[], events: GameEvent[]): GameState {
  const buyDays = [...new Set(fills.map((fill) => dayNumber(fill.date)))]
  const count = (kind: GameEventKind) => events.filter((event) => event.kind === kind).length
  const best = bestStreak(fills)
  const chests = events.filter((event) => event.kind === 'chest')

  const buysPerWeek = new Map<number, number>()
  for (const day of buyDays) buysPerWeek.set(weekStart(day), (buysPerWeek.get(weekStart(day)) ?? 0) + 1)
  const fiveDayWeeks = [...buysPerWeek.values()].filter((days) => days >= 5).length

  const lines: XpLine[] = [
    { count: buyDays.length, label: 'Daily buys you signed', xp: buyDays.length * XP.buy },
    { count: fiveDayWeeks, label: 'Weeks with five buys', xp: fiveDayWeeks * XP.fiveDayWeek },
    { count: best >= 7 ? 1 : 0, label: 'Seven days in a row', xp: best >= 7 ? XP.streak7 : 0 },
    { count: best >= 30 ? 1 : 0, label: 'Thirty days in a row', xp: best >= 30 ? XP.streak30 : 0 },
    { count: count('shield'), label: 'Transactions the shield refused', xp: count('shield') * XP.shield },
    { count: count('token-check'), label: 'Tokens checked before buying', xp: count('token-check') * XP.tokenCheck },
    { count: count('check-in'), label: 'Days you opened Rendi', xp: count('check-in') * XP.checkIn },
    { count: count('ask'), label: 'Days you asked Ren', xp: count('ask') * XP.ask },
    {
      count: chests.length,
      label: 'Daily chests opened',
      xp: chests.reduce((total, event) => total + chestXp(event.day), 0),
    },
    { count: count('sign-in'), label: 'Wallet verified', xp: count('sign-in') * XP.signIn },
    { count: count('plan-set'), label: 'Daily buy set up', xp: count('plan-set') * XP.planSet },
    { count: count('profile'), label: 'Investor profile taken', xp: count('profile') * XP.profile },
    { count: count('deposit'), label: 'First money put to work', xp: count('deposit') * XP.deposit },
    { count: count('vault-key'), label: 'Vault key paid back', xp: count('vault-key') * XP.vaultKey },
    {
      count: count('notifications-on'),
      label: 'Morning briefing on',
      xp: count('notifications-on') * XP.notificationsOn,
    },
  ].filter((line) => line.xp > 0)

  const xp = lines.reduce((total, line) => total + line.xp, 0)
  const { floor, level, next, progress } = levelFromXp(xp)
  return {
    best,
    buys: buyDays.length,
    checkIns: count('check-in'),
    checks: count('token-check'),
    level,
    levelFloorXp: floor,
    lines,
    nextLevelXp: next,
    progress,
    shields: count('shield'),
    deposited: count('deposit') > 0,
    keyPaid: count('vault-key') > 0,
    signedIn: count('sign-in') > 0,
    xp,
  }
}

export interface Mission {
  done: boolean
  goal: number
  id: string
  progress: number
  reward: string
  text: string
  title: string
}

/** This week's goals. All three are about showing up and checking, none about amounts. */
export function weeklyMissions(fills: Fill[], events: GameEvent[], now: Date): Mission[] {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const today = dayNumber(`${now.getFullYear()}-${month}-${String(now.getDate()).padStart(2, '0')}`)
  const start = weekStart(today)
  const inWeek = (day: string) => {
    const number = dayNumber(day)
    return number >= start && number < start + 7
  }
  const buyDays = new Set(fills.filter((fill) => inWeek(fill.date)).map((fill) => fill.date)).size
  const checkIns = new Set(events.filter((event) => event.kind === 'check-in' && inWeek(event.day)).map((e) => e.day))
    .size
  const checks = events.filter((event) => event.kind === 'token-check' && inWeek(event.day)).length

  return [
    {
      done: buyDays >= 5,
      goal: 5,
      id: 'five-buys',
      progress: Math.min(buyDays, 5),
      reward: `+${XP.fiveDayWeek} XP`,
      text: 'Review and sign your daily buy on five days this week.',
      title: 'Five-day week',
    },
    {
      done: checkIns >= 5,
      goal: 5,
      id: 'check-ins',
      progress: Math.min(checkIns, 5),
      reward: `+${XP.checkIn} XP a day`,
      text: 'Open Rendi and read your numbers on five days this week.',
      title: 'Know your wallet',
    },
    {
      done: checks >= 1,
      goal: 1,
      id: 'token-check',
      progress: Math.min(checks, 1),
      reward: `+${XP.tokenCheck} XP`,
      text: 'Scan any token at the Radar Tower and read what it finds.',
      title: 'Check before you buy',
    },
  ]
}

export interface Achievement {
  earned: boolean
  id: string
  text: string
  title: string
}

export function achievements(
  state: GameState,
  { hasSkrName, isSeeker }: { hasSkrName: boolean; isSeeker: boolean },
): Achievement[] {
  return [
    { earned: state.buys >= 1, id: 'first-buy', text: 'Sign your first daily buy.', title: 'First buy' },
    { earned: state.best >= 7, id: 'week', text: 'Seven days in a row.', title: 'One week' },
    { earned: state.best >= 30, id: 'month', text: 'Thirty days in a row.', title: 'One month' },
    {
      earned: state.shields >= 1,
      id: 'shield',
      text: 'The review refused a transaction for you.',
      title: 'Shield held',
    },
    { earned: state.signedIn, id: 'verified', text: 'Sign in with your wallet.', title: 'Verified' },
    { earned: state.deposited, id: 'vault', text: 'Put idle money to work from Rendi.', title: 'Vault opened' },
    { earned: state.keyPaid, id: 'key', text: 'Your vault earned back what its key cost.', title: 'Key paid back' },
    { earned: isSeeker, id: 'seeker', text: 'Connect a wallet with a Seeker Genesis Token.', title: 'Seeker' },
    { earned: hasSkrName, id: 'skr', text: 'Connect a wallet with a .skr name.', title: 'Named' },
  ]
}
