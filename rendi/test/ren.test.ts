import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { GameEvent } from '../src/features/game/data-access/game-logic'
import { renRank, renState, renStats } from '../src/features/game/data-access/ren'
import type { Fill, Plan } from '../src/features/plan/data-access/plan-logic'

const plan = (hour: number, minute = 0): Plan => ({
  amountUsd: 5,
  buyMint: 'SOL',
  buyName: 'Solana',
  buySymbol: 'SOL',
  enabled: true,
  hour,
  minute,
  payMint: 'USDC',
  paySymbol: 'USDC',
})
const fill = (date: string): Fill => ({
  buyMint: 'SOL',
  buySymbol: 'SOL',
  date,
  paidUsd: 5,
  received: 0.05,
  signature: `sig-${date}`,
})
const at = (iso: string) => new Date(iso)

test('Ren sleeps until there is a daily buy', () => {
  const ren = renState({ events: [], fills: [], now: at('2026-12-15T10:00:00'), plan: null })
  assert.equal(ren.mood, 'sleep')
  assert.equal(ren.route, '/forge')
})

test('Ren waits when the buy is due and not yet signed', () => {
  const ren = renState({ events: [], fills: [], now: at('2026-12-15T10:00:00'), plan: plan(8) })
  assert.equal(ren.mood, 'wait')
  assert.equal(ren.route, '/review')
  assert.match(ren.line, /SOL/)
})

test('Ren is lit before the buy time', () => {
  const ren = renState({ events: [], fills: [], now: at('2026-12-15T06:00:00'), plan: plan(8, 30) })
  assert.equal(ren.mood, 'lit')
  assert.equal(ren.label, 'Next 08:30')
})

test('Ren is happy once today is signed, and counts the streak', () => {
  const fills = [fill('2026-12-13'), fill('2026-12-14'), fill('2026-12-15')]
  const ren = renState({ events: [], fills, now: at('2026-12-15T12:00:00'), plan: plan(8) })
  assert.equal(ren.mood, 'happy')
  assert.equal(ren.streak, 3)
  assert.equal(ren.label, 'Day 3')
})

test('A refused transaction today puts Ren on guard, whatever else happened', () => {
  const events: GameEvent[] = [{ day: '2026-12-15', kind: 'shield' }]
  const ren = renState({ events, fills: [fill('2026-12-15')], now: at('2026-12-15T12:00:00'), plan: plan(8) })
  assert.equal(ren.mood, 'guard')
})

test('A broken streak cools the forge before the next buy time', () => {
  const ren = renState({ events: [], fills: [fill('2026-12-10')], now: at('2026-12-15T06:00:00'), plan: plan(8) })
  assert.equal(ren.mood, 'sleep')
  assert.equal(ren.label, 'Forge cooling')
})

test('Ren grows by level, never by money', () => {
  assert.deepEqual(renRank(1), { name: 'Hatchling', next: { level: 5, name: 'Drake' } })
  assert.equal(renRank(5).name, 'Drake')
  assert.equal(renRank(12).name, 'Wyrm')
  assert.deepEqual(renRank(40), { name: 'Elder', next: null })
})

test('Stats come from real actions', () => {
  const [discipline, defense, insight] = renStats({ best: 4, buys: 12, checkIns: 2, checks: 1, shields: 3 })
  assert.equal(discipline.level, 3)
  assert.equal(defense.count, 16)
  assert.equal(defense.level, 3)
  assert.equal(insight.level, 1)
  assert.match(discipline.detail, /12 buys signed, best streak 4 days/)
})
