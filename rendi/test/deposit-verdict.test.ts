import assert from 'node:assert/strict'
import { test } from 'node:test'

import { depositedIn } from '../src/features/investor/data-access/deposit-store-logic'
import { judgeDeposit } from '../src/features/investor/data-access/deposit-verdict'

const SOL = 'So11111111111111111111111111111111111111112'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const ME = 'UmNiqYiBmnXeQ7Qgoc5djU4uzvrNGjX7o3vAy7GrKDk'
// The programs of a real Pods deposit into Kamino's USDC reserve, read on 2026-12-16.
const PODS_KAMINO = [
  'ComputeBudget111111111111111111111111111111',
  'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL',
  'AddressLookupTab1e1111111111111111111111111',
  'KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD',
  'G7WyTTDWEFDefk7BYcqriqSdkRmXXGapUGc7CeA4GYPN',
]

const change = (mint: string, delta: number, symbol: string) => ({ decimals: 6, delta, mint, symbol })
const base = {
  amount: 10,
  apy: 4.5,
  asset: 'USDC',
  assetMint: USDC,
  assetPriceUsd: 1,
  changes: [change(USDC, -10, 'USDC'), change(SOL, -0.000_02, 'SOL')],
  feeCharged: '0',
  feePayer: ME,
  programs: PODS_KAMINO,
  project: 'Kamino',
  simulationError: null,
  solMint: SOL,
  solPriceUsd: 130,
  wallet: ME,
}
const titles = (verdict: ReturnType<typeof judgeDeposit>) => verdict.checks.map((check) => check.title)

test('a plain deposit into Kamino through Pods passes', () => {
  const verdict = judgeDeposit(base)
  assert.equal(verdict.level, 'ok')
  assert.equal(verdict.paid, 10)
  assert.deepEqual(titles(verdict), ['The amount you typed', 'Goes straight to Kamino'])
})

test('an unknown program, another fee payer or a failed simulation is refused', () => {
  const stranger = judgeDeposit({ ...base, programs: [...PODS_KAMINO, 'Evi1111111111111111111111111111111111111111'] })
  assert.equal(stranger.level, 'block')
  assert.ok(titles(stranger).includes('Calls a program Rendi does not know'))
  assert.ok(!titles(stranger).includes('Goes straight to Kamino'))

  assert.equal(judgeDeposit({ ...base, feePayer: 'someone-else' }).level, 'block')

  const failed = judgeDeposit({ ...base, changes: [], simulationError: 'not enough USDC' })
  assert.equal(failed.level, 'block')
  assert.deepEqual(titles(failed), ['This deposit would fail'])
})

test('taking more than typed, or another token, is refused', () => {
  assert.ok(
    titles(judgeDeposit({ ...base, changes: [change(USDC, -12, 'USDC')] })).includes('It takes more than you typed'),
  )
  const extra = judgeDeposit({ ...base, changes: [...base.changes, change(BONK, -1000, 'Bonk')] })
  assert.equal(extra.level, 'block')
  assert.ok(titles(extra).includes('It takes something you did not ask for'))
  assert.equal(judgeDeposit({ ...base, changes: [change(SOL, -0.00002, 'SOL')] }).level, 'block')
})

test('the first deposit shows its account cost, and warns when the deposit cannot earn it back in a year', () => {
  const opening = [change(USDC, -10, 'USDC'), change(SOL, -0.031, 'SOL')]
  const small = judgeDeposit({ ...base, changes: opening })
  assert.equal(small.level, 'warn')
  assert.deepEqual(titles(small), [
    'The amount you typed',
    'One-time account cost',
    'Small for a first deposit',
    'Goes straight to Kamino',
  ])
  assert.ok(Math.abs((small.setupUsd ?? 0) - 4.03) < 1e-9)

  const larger = judgeDeposit({
    ...base,
    amount: 100,
    changes: [change(USDC, -100, 'USDC'), change(SOL, -0.031, 'SOL')],
  })
  assert.equal(larger.level, 'ok')
  assert.ok(titles(larger).includes('One-time account cost'))

  const greedy = judgeDeposit({ ...base, changes: [change(USDC, -10, 'USDC'), change(SOL, -0.5, 'SOL')] })
  assert.ok(titles(greedy).includes('It takes extra SOL'))
  assert.equal(greedy.level, 'block')
})

test('depositing SOL counts the amount apart from fees and account cost', () => {
  const verdict = judgeDeposit({
    ...base,
    amount: 1,
    asset: 'SOL',
    assetMint: SOL,
    assetPriceUsd: 130,
    changes: [change(SOL, -1.031, 'SOL')],
  })
  assert.equal(verdict.paid, 1)
  assert.ok(Math.abs(verdict.networkCostSol - 0.031) < 1e-9)
  assert.equal(verdict.level, 'ok')
})

test('a record of deposits adds up per strategy', () => {
  const at = '2026-12-16T00:00:00.000Z'
  const item = (strategyId: string, amount: number, signature: string) => ({
    amount,
    asset: 'USDC',
    at,
    confirmed: true,
    poolId: 'p',
    project: 'Kamino',
    signature,
    strategyId,
  })
  const list = [
    item('Kamino-USDC-solana', 10, 'a'),
    item('Kamino-USDC-solana', 2.5, 'b'),
    item('Kamino-SOL-solana', 1, 'c'),
  ]
  assert.equal(depositedIn(list, 'Kamino-USDC-solana'), 12.5)
  assert.equal(depositedIn(list, 'none'), 0)
})
