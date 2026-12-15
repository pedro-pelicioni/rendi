import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  computeStreak,
  dateKey,
  type Fill,
  isDue,
  type Plan,
  summarizeFills,
} from '../src/features/plan/data-access/plan-logic'

const plan: Plan = {
  amountUsd: 5,
  buyMint: 'SOL',
  buyName: 'Solana',
  buySymbol: 'SOL',
  enabled: true,
  hour: 8,
  minute: 30,
  payMint: 'USDC',
  paySymbol: 'USDC',
}
const fill = (date: string, paidUsd = 5, received = 0.05): Fill => ({
  buyMint: 'SOL',
  buySymbol: 'SOL',
  date,
  paidUsd,
  received,
  signature: `sig-${date}`,
})
const at = (iso: string) => new Date(iso)

test('dateKey uses the local calendar day', () => {
  assert.equal(dateKey(new Date(2026, 11, 5, 23, 59)), '2026-12-05')
})

test('the buy is due only after the chosen time and only once a day', () => {
  assert.equal(isDue(plan, [], new Date(2026, 11, 14, 8, 29)), false)
  assert.equal(isDue(plan, [], new Date(2026, 11, 14, 8, 30)), true)
  assert.equal(isDue(plan, [fill('2026-12-14')], new Date(2026, 11, 14, 9, 0)), false)
  assert.equal(isDue(plan, [fill('2026-12-13')], new Date(2026, 11, 14, 9, 0)), true)
  assert.equal(isDue({ ...plan, enabled: false }, [], new Date(2026, 11, 14, 9, 0)), false)
  assert.equal(isDue(null, [], new Date(2026, 11, 14, 9, 0)), false)
})

test('streak counts consecutive days and survives until today is over', () => {
  const now = new Date(2026, 11, 14, 7, 0)
  assert.equal(computeStreak([], now), 0)
  assert.equal(computeStreak([fill('2026-12-14')], now), 1)
  assert.equal(computeStreak([fill('2026-12-11'), fill('2026-12-12'), fill('2026-12-13')], now), 3)
  assert.equal(computeStreak([fill('2026-12-12'), fill('2026-12-13'), fill('2026-12-14')], now), 3)
  // Two buys on one day count once.
  assert.equal(computeStreak([fill('2026-12-13'), fill('2026-12-13'), fill('2026-12-14')], now), 2)
  // Missed yesterday and the day before: the streak is gone.
  assert.equal(computeStreak([fill('2026-12-10'), fill('2026-12-11'), fill('2026-12-12')], now), 0)
  // A gap in the middle ends the count there.
  assert.equal(computeStreak([fill('2026-12-09'), fill('2026-12-10'), fill('2026-12-13'), fill('2026-12-14')], now), 2)
})

test('Seeker grace day forgives one missed day per week, not two', () => {
  const now = new Date(2026, 11, 14, 7, 0)
  const oneGap = [fill('2026-12-09'), fill('2026-12-10'), fill('2026-12-12'), fill('2026-12-13')]
  assert.equal(computeStreak(oneGap, now), 2)
  assert.equal(computeStreak(oneGap, now, { graceDay: true }), 4)
  // Missed yesterday entirely: still alive with the grace day.
  assert.equal(computeStreak([fill('2026-12-11'), fill('2026-12-12')], now, { graceDay: true }), 2)
  const twoGaps = [fill('2026-12-08'), fill('2026-12-10'), fill('2026-12-12'), fill('2026-12-13')]
  assert.equal(computeStreak(twoGaps, now, { graceDay: true }), 3)
  // Two missed days in a row are never forgiven.
  assert.equal(computeStreak([fill('2026-12-09'), fill('2026-12-12'), fill('2026-12-13')], now, { graceDay: true }), 2)
})

test('summarizeFills gives cost basis and result at the current price', () => {
  const fills = [fill('2026-12-12', 5, 0.05), fill('2026-12-13', 5, 0.04), { ...fill('2026-12-13'), buyMint: 'JUP' }]
  const summary = summarizeFills(fills, 'SOL', 120)
  assert.ok(summary)
  assert.equal(summary.buys, 2)
  assert.equal(summary.investedUsd, 10)
  assert.ok(Math.abs(summary.tokens - 0.09) < 1e-12)
  assert.ok(Math.abs(summary.avgPriceUsd - 10 / 0.09) < 1e-9)
  assert.ok(Math.abs((summary.valueUsd ?? 0) - 10.8) < 1e-9)
  assert.ok(Math.abs((summary.pnlPct ?? 0) - 8) < 1e-9)
  assert.equal(summarizeFills(fills, 'BONK', 1), null)
  assert.equal(summarizeFills(fills, 'SOL', null)?.pnlUsd, null)
})
