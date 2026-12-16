import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  achievements,
  bestStreak,
  canLog,
  FORGE_STEPS,
  type GameEvent,
  levelFromXp,
  stepLevel,
  summarizeGame,
  weeklyMissions,
  XP,
  xpForLevel,
} from '../src/features/game/data-access/game-logic'
import type { Fill } from '../src/features/plan/data-access/plan-logic'

const fill = (date: string): Fill => ({
  buyMint: 'SOL',
  buySymbol: 'SOL',
  date,
  paidUsd: 5,
  received: 0.05,
  signature: `sig-${date}`,
})
const event = (kind: GameEvent['kind'], day: string): GameEvent => ({ day, kind })
const days = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) => fill(`2026-12-${String(from + index).padStart(2, '0')}`))

test('levels: thresholds grow and progress is measured inside the level', () => {
  assert.equal(xpForLevel(1), 0)
  assert.equal(xpForLevel(2), 100)
  assert.equal(xpForLevel(3), 300)
  assert.deepEqual(levelFromXp(0), { floor: 0, level: 1, next: 100, progress: 0 })
  assert.deepEqual(levelFromXp(100), { floor: 100, level: 2, next: 300, progress: 0 })
  assert.equal(levelFromXp(200).progress, 0.5)
})

test('xp: a new wallet has none', () => {
  const state = summarizeGame([], [])
  assert.equal(state.xp, 0)
  assert.equal(state.level, 1)
  assert.deepEqual(state.lines, [])
})

test('xp: buys count once per day, however many were signed that day', () => {
  const state = summarizeGame([fill('2026-12-01'), fill('2026-12-01'), fill('2026-12-02')], [])
  assert.equal(state.buys, 2)
  assert.equal(state.xp, 2 * XP.buy)
})

test('xp: a seven-day run adds the streak bonus and a five-buy week bonus', () => {
  // 2026-12-07 is a Monday, so these seven days are one calendar week.
  const state = summarizeGame(days(7, 7), [])
  assert.equal(state.best, 7)
  assert.equal(state.xp, 7 * XP.buy + XP.streak7 + XP.fiveDayWeek)
})

test('xp: five buys split across two weeks earn no week bonus', () => {
  // Thu 10 to Mon 14: four days in one week, one in the next.
  const state = summarizeGame(days(10, 5), [])
  assert.equal(state.xp, 5 * XP.buy)
})

test('streak: the best run ignores gaps and duplicates', () => {
  assert.equal(bestStreak([]), 0)
  assert.equal(bestStreak([fill('2026-12-01'), fill('2026-12-02'), fill('2026-12-02'), fill('2026-12-05')]), 2)
  assert.equal(bestStreak([fill('2026-11-30'), fill('2026-12-01')]), 2)
})

test('events: one-time kinds count once, daily kinds are capped', () => {
  const log: GameEvent[] = [event('sign-in', '2026-12-01'), event('shield', '2026-12-01')]
  assert.equal(canLog(log, 'sign-in', '2026-12-09'), false)
  assert.equal(canLog(log, 'plan-set', '2026-12-01'), true)
  assert.equal(canLog(log, 'shield', '2026-12-01'), false)
  assert.equal(canLog(log, 'shield', '2026-12-02'), true)

  const checks = [1, 2, 3].map(() => event('token-check', '2026-12-01'))
  assert.equal(canLog(checks.slice(0, 2), 'token-check', '2026-12-01'), true)
  assert.equal(canLog(checks, 'token-check', '2026-12-01'), false)
})

test('xp: events add their own lines', () => {
  const state = summarizeGame(
    [],
    [event('sign-in', '2026-12-01'), event('plan-set', '2026-12-01'), event('shield', '2026-12-02')],
  )
  assert.equal(state.xp, XP.signIn + XP.planSet + XP.shield)
  assert.equal(state.shields, 1)
  assert.equal(state.signedIn, true)
})

test('buildings: a level starts at each step', () => {
  assert.deepEqual(stepLevel(0, FORGE_STEPS), { level: 1, next: 7 })
  assert.deepEqual(stepLevel(7, FORGE_STEPS), { level: 2, next: 30 })
  assert.deepEqual(stepLevel(500, FORGE_STEPS), { level: 4, next: null })
})

test('missions: only this week counts', () => {
  // Wednesday 2026-12-16; the week runs Mon 14 to Sun 20.
  const now = new Date(2026, 11, 16, 9, 0)
  const fills = [fill('2026-12-13'), fill('2026-12-14'), fill('2026-12-15'), fill('2026-12-16')]
  const events = [
    event('check-in', '2026-12-13'),
    event('check-in', '2026-12-14'),
    event('check-in', '2026-12-16'),
    event('token-check', '2026-12-10'),
  ]
  const [buys, checkIns, tokenCheck] = weeklyMissions(fills, events, now)
  assert.equal(buys.progress, 3)
  assert.equal(buys.done, false)
  assert.equal(checkIns.progress, 2)
  assert.equal(tokenCheck.progress, 0)

  const [, , checked] = weeklyMissions(fills, [...events, event('token-check', '2026-12-16')], now)
  assert.equal(checked.done, true)
})

test('achievements: earned from the same facts', () => {
  const state = summarizeGame(days(7, 7), [event('shield', '2026-12-08')])
  const earned = achievements(state, { hasSkrName: false, isSeeker: true })
    .filter((achievement) => achievement.earned)
    .map((achievement) => achievement.id)
  assert.deepEqual(earned, ['first-buy', 'week', 'shield', 'seeker'])
})
