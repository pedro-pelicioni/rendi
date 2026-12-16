import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  amountForPayback,
  monthsText,
  monthsToKey,
  paybackMonths,
  vaultState,
} from '../src/features/investor/data-access/vault'

const DAY = 86_400_000
const START = Date.parse('2026-12-16T12:00:00.000Z')
const deposit = (over: Record<string, unknown>) => ({
  amount: 25,
  amountUsd: 25,
  apy: 4.5,
  asset: 'USDC',
  at: new Date(START).toISOString(),
  confirmed: true,
  keyUsd: 0.84 as number | null,
  poolId: 'pods:Kamino-USDC-solana',
  project: 'Kamino',
  signature: 's1',
  strategyId: 'Kamino-USDC-solana',
  ...over,
})

test('payback: the real case of 2026-12-16, a $0.84 key at 4.5%', () => {
  // $10 earns $0.45 a year: the key needs about 22 months.
  assert.equal(Math.ceil(paybackMonths(0.84, 10, 4.5)), 23)
  assert.ok(paybackMonths(0.84, 25, 4.5) < 12)
  assert.equal(amountForPayback(0.84, 4.5), 19)
  assert.ok(paybackMonths(0.84, 19, 4.5) <= 12)
  assert.ok(paybackMonths(0.84, 18, 4.5) > 12)
  assert.equal(paybackMonths(0, 10, 4.5), 0)
  assert.equal(paybackMonths(0.84, 10, 0), Number.POSITIVE_INFINITY)
})

test('months in words', () => {
  assert.equal(monthsText(0.4), 'less than a month')
  assert.equal(monthsText(1), '1 month')
  assert.equal(monthsText(22.4), '23 months')
  assert.equal(monthsText(Number.POSITIVE_INFINITY), 'over 8 years')
})

test('a locked vault, then one that earns its key back over time and levels up with the days kept', () => {
  assert.equal(vaultState([], START).open, false)

  const day0 = vaultState([deposit({})], START)
  assert.equal(day0.open, true)
  assert.equal(day0.level, 1)
  assert.equal(day0.next, 7)
  assert.equal(day0.paidBack, 0)

  const month = vaultState([deposit({})], START + 30 * DAY)
  assert.equal(month.level, 3)
  assert.ok(Math.abs(month.earnedUsd - 25 * 0.045 * (30 / 365)) < 1e-9)
  assert.ok(month.paidBack > 0.1 && month.paidBack < 0.12)
  assert.ok(Math.abs(monthsToKey(month) - (0.84 - month.earnedUsd) / ((25 * 0.045) / 12)) < 1e-9)

  const year = vaultState([deposit({})], START + 365 * DAY)
  assert.equal(year.paidBack, 1)
  assert.equal(year.level, 4)
  assert.equal(year.next, null)
  assert.equal(monthsToKey(year), 0)
})

test('size does not level the vault, and a deposit that bought no key has nothing to pay back', () => {
  const big = vaultState([deposit({ amount: 100, amountUsd: 100 })], START + 3 * DAY)
  const small = vaultState([deposit({ amount: 5, amountUsd: 5 })], START + 3 * DAY)
  assert.equal(big.level, small.level)

  const noKey = vaultState([deposit({ keyUsd: null })], START)
  assert.equal(noKey.keyUsd, null)
  assert.equal(noKey.paidBack, 1)

  const two = vaultState(
    [deposit({}), deposit({ at: new Date(START + 10 * DAY).toISOString(), keyUsd: null, signature: 's2' })],
    START + 10 * DAY,
  )
  assert.equal(two.daysKept, 10)
  assert.equal(two.principalUsd, 50)
  assert.equal(two.keyUsd, 0.84)
})
