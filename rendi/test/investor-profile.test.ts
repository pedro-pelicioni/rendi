import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  type Answers,
  dollarPick,
  idleEstimate,
  isComplete,
  profileFor,
  profileReason,
  QUESTIONS,
} from '../src/features/investor/data-access/investor-profile'

const all = (value: number): Answers => Object.fromEntries(QUESTIONS.map((question) => [question.id, value]))

test('the score picks the profile', () => {
  assert.equal(profileFor(all(0)), 'steady')
  assert.equal(profileFor(all(1)), 'balanced')
  assert.equal(profileFor(all(2)), 'bold')
})

test('money needed within months is always Steady', () => {
  assert.equal(profileFor({ ...all(2), horizon: 0 }), 'steady')
  assert.match(profileReason({ ...all(2), horizon: 0 }) ?? '', /within months/)
})

test('selling after a fall, or no DeFi yet, is never Bold', () => {
  assert.equal(profileFor({ ...all(2), drop: 0 }), 'balanced')
  assert.equal(profileFor({ ...all(2), experience: 0 }), 'balanced')
  assert.equal(profileReason(all(2)), null)
})

test('every question needs an answer', () => {
  assert.equal(isComplete({ goal: 1 }), false)
  assert.equal(isComplete(all(1)), true)
  assert.equal(
    QUESTIONS.every((question) => question.options.length === 3),
    true,
  )
})

test('idle dollars: only stablecoins count', () => {
  const { idleUsd, yearlyUsd } = idleEstimate(
    [
      { isStable: true, valueUsd: 68.28 },
      { isStable: false, valueUsd: 1.12 },
    ],
    4.3,
  )
  assert.equal(idleUsd, 68.28)
  assert.ok(Math.abs(yearlyUsd - 2.936) < 0.001)
})

test('idle dollars are quoted at a dollar yield, never at SOL staking', () => {
  const pools = [
    { asset: 'USDC', id: 'kamino' },
    { asset: 'SOL', id: 'inf' },
    { asset: 'USDC', id: 'rwa' },
  ]
  assert.equal(dollarPick(pools, 'inf')?.id, 'kamino')
  assert.equal(dollarPick(pools, 'rwa')?.id, 'rwa')
  assert.equal(dollarPick([{ asset: 'SOL', id: 'inf' }], 'inf'), null)
})
