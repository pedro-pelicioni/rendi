/**
 * Ren, the dragon that guards the user's hoard. Pure rules: how Ren looks and what Ren says follow from
 * the user's own plan, signed buys and shield events, never from prices, amounts or risk. Ren never asks
 * for a bigger buy or a new token: only for the one the user already chose.
 */
import type { GameEvent } from '@/features/game/data-access/game-logic'
import { computeStreak, dateKey, type Fill, hasFillOn, isDue, type Plan } from '@/features/plan/data-access/plan-logic'

export type RenMood = 'guard' | 'happy' | 'lit' | 'sleep' | 'wait'

export interface RenState {
  /** Short status for a widget or a chip. */
  label: string
  /** One sentence in Ren's voice. */
  line: string
  mood: RenMood
  /** Where a tap should take the user. */
  route: '/' | '/forge' | '/review'
  streak: number
}

export interface RenInput {
  events: GameEvent[]
  fills: Fill[]
  graceDay?: boolean
  now: Date
  plan: Plan | null
}

function time(hour: number, minute: number) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

export function renState({ events, fills, graceDay = false, now, plan }: RenInput): RenState {
  const today = dateKey(now)
  const streak = computeStreak(fills, now, { graceDay })

  if (events.some((event) => event.kind === 'shield' && event.day === today)) {
    return {
      label: 'On guard',
      line: 'Ren stopped a transaction today that did not check out. Nothing left your wallet.',
      mood: 'guard',
      route: '/',
      streak,
    }
  }
  if (!plan?.enabled) {
    return {
      label: 'Forge cold',
      line: 'Ren is asleep. Set up a small daily buy to light the forge.',
      mood: 'sleep',
      route: '/forge',
      streak,
    }
  }
  if (hasFillOn(fills, today)) {
    return {
      label: streak > 1 ? `Day ${streak}` : 'Fed today',
      line:
        streak > 1
          ? `Fed for today. ${streak} days in a row.`
          : `Fed for today. Next buy tomorrow at ${time(plan.hour, plan.minute)}.`,
      mood: 'happy',
      route: '/',
      streak,
    }
  }
  if (isDue(plan, fills, now)) {
    return {
      label: 'Buy ready',
      line: `Today's ${plan.buySymbol} buy is ready. Review it, then sign in your wallet.`,
      mood: 'wait',
      route: '/review',
      streak,
    }
  }
  if (streak === 0 && fills.length > 0) {
    return {
      label: 'Forge cooling',
      line: `The streak ended, but the forge relights at ${time(plan.hour, plan.minute)} with today's buy.`,
      mood: 'sleep',
      route: '/',
      streak,
    }
  }
  return {
    label: `Next ${time(plan.hour, plan.minute)}`,
    line: `The forge is lit. Your ${plan.buySymbol} buy is ready at ${time(plan.hour, plan.minute)}.`,
    mood: 'lit',
    route: '/',
    streak,
  }
}

/** Ren grows with the user's level: what is earned by showing up, not by spending more. */
export const RANKS = [
  { from: 1, name: 'Hatchling' },
  { from: 5, name: 'Drake' },
  { from: 10, name: 'Wyrm' },
  { from: 20, name: 'Elder' },
] as const

export function renRank(level: number) {
  let index = 0
  for (let i = 1; i < RANKS.length; i++) if (level >= RANKS[i].from) index = i
  const next = RANKS[index + 1] ?? null
  return { name: RANKS[index].name, next: next ? { level: next.from, name: next.name } : null }
}

/** The three stats of Ren's sheet, each from one kind of real action. */
export const STAT_STEPS = [0, 3, 10, 30, 90] as const

export interface RenStat {
  count: number
  detail: string
  id: 'defense' | 'discipline' | 'insight'
  /** 1 to 5. */
  level: number
  name: string
}

export function renStats({
  best,
  buys,
  checkIns,
  checks,
  shields,
}: {
  best: number
  buys: number
  checkIns: number
  checks: number
  shields: number
}): RenStat[] {
  const level = (count: number) => {
    let value = 1
    for (let i = 1; i < STAT_STEPS.length; i++) if (count >= STAT_STEPS[i]) value = i + 1
    return value
  }
  const reviewed = buys + shields
  return [
    {
      count: buys,
      detail: `${buys} ${buys === 1 ? 'buy' : 'buys'} signed, best streak ${best} ${best === 1 ? 'day' : 'days'}`,
      id: 'discipline',
      level: level(buys),
      name: 'Discipline',
    },
    {
      count: reviewed + checks,
      detail: `${reviewed} reviewed, ${shields} refused, ${checks} ${checks === 1 ? 'token' : 'tokens'} checked`,
      id: 'defense',
      level: level(reviewed + checks),
      name: 'Defense',
    },
    {
      count: checkIns,
      detail: `${checkIns} ${checkIns === 1 ? 'day' : 'days'} you read your numbers`,
      id: 'insight',
      level: level(checkIns),
      name: 'Insight',
    },
  ]
}
