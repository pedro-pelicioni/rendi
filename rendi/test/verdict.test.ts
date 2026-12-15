import assert from 'node:assert/strict'
import { test } from 'node:test'

import { type BalanceChange, judgeReview, type ReviewInput } from '../src/features/review/data-access/verdict'

const SOL = 'So11111111111111111111111111111111111111112'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

const change = (mint: string, symbol: string, delta: number): BalanceChange => ({ decimals: 6, delta, mint, symbol })

function input(overrides: Partial<ReviewInput>): ReviewInput {
  return {
    changes: [change(USDC, 'USDC', -5), change(JUP, 'JUP', 24.9), change(SOL, 'SOL', -0.00205)],
    inMint: USDC,
    inPriceUsd: 1,
    inSymbol: 'USDC',
    outMint: JUP,
    outPriceUsd: 0.2,
    outSymbol: 'JUP',
    plannedIn: 5,
    simulationError: null,
    solMint: SOL,
    tokenFlags: [],
    ...overrides,
  }
}
const titles = (verdict: ReturnType<typeof judgeReview>, level: string) =>
  verdict.checks.filter((check) => check.level === level).map((check) => check.title)

test('a fair buy passes and reports the real cost against market', () => {
  const verdict = judgeReview(input({}))
  assert.equal(verdict.level, 'ok')
  assert.equal(verdict.paid, 5)
  assert.equal(verdict.received, 24.9)
  assert.ok(Math.abs(verdict.receivedUsd - 4.98) < 1e-9)
  assert.ok(Math.abs((verdict.costPct ?? 0) - 0.4) < 1e-9)
  assert.deepEqual(titles(verdict, 'ok'), ['Fair price'])
  // 0.00205 SOL went to fees and to opening the JUP account: reported, not blamed on the price.
  assert.deepEqual(titles(verdict, 'info'), ['Network cost'])
})

test('a simulation failure blocks signing', () => {
  const verdict = judgeReview(
    input({ changes: [], simulationError: 'there is not enough balance in your wallet to pay for it.' }),
  )
  assert.equal(verdict.level, 'block')
  assert.deepEqual(titles(verdict, 'block'), ['This transaction would fail'])
})

test('a transaction that drains another token is refused', () => {
  const verdict = judgeReview(input({ changes: [...input({}).changes, change(BONK, 'BONK', -1_000_000)] }))
  assert.equal(verdict.level, 'block')
  assert.deepEqual(titles(verdict, 'block'), ['It takes something you did not ask for'])
})

test('taking more than the plan, or extra SOL, is refused', () => {
  const more = judgeReview(
    input({ changes: [change(USDC, 'USDC', -50), change(JUP, 'JUP', 249), change(SOL, 'SOL', -0.002)] }),
  )
  assert.deepEqual(titles(more, 'block'), ['It takes more than you agreed'])
  const sol = judgeReview(
    input({ changes: [change(USDC, 'USDC', -5), change(JUP, 'JUP', 24.9), change(SOL, 'SOL', -1.5)] }),
  )
  assert.deepEqual(titles(sol, 'block'), ['It takes extra SOL'])
})

test('receiving nothing is refused', () => {
  const verdict = judgeReview(input({ changes: [change(USDC, 'USDC', -5), change(JUP, 'JUP', 0)] }))
  assert.equal(verdict.level, 'block')
  assert.ok(titles(verdict, 'block').includes('You would receive nothing'))
})

test('price off market: warn above 1%, refuse above 3%', () => {
  const warn = judgeReview(input({ changes: [change(USDC, 'USDC', -5), change(JUP, 'JUP', 24.5)] }))
  assert.equal(warn.level, 'warn')
  assert.deepEqual(titles(warn, 'warn'), ['Price is a bit off'])
  const block = judgeReview(input({ changes: [change(USDC, 'USDC', -5), change(JUP, 'JUP', 20)] }))
  assert.equal(block.level, 'block')
  assert.deepEqual(titles(block, 'block'), ['Bad price'])
  const better = judgeReview(input({ changes: [change(USDC, 'USDC', -5), change(JUP, 'JUP', 25.5)] }))
  assert.equal(better.level, 'ok')
})

test('paying with SOL: fees and rent are separated from the trade', () => {
  // Plan: 0.03 SOL for JUP. Wallet loses 0.03 + 0.00205 (rent and fee).
  const base = { inMint: SOL, inPriceUsd: 165, inSymbol: 'SOL', plannedIn: 0.03 }
  const fine = judgeReview(input({ ...base, changes: [change(SOL, 'SOL', -0.03205), change(JUP, 'JUP', 24.7)] }))
  assert.equal(fine.level, 'ok')
  assert.equal(fine.paid, 0.03)
  assert.deepEqual(titles(fine, 'info'), ['Network cost'])
  const greedy = judgeReview(input({ ...base, changes: [change(SOL, 'SOL', -0.5), change(JUP, 'JUP', 24.7)] }))
  assert.deepEqual(titles(greedy, 'block'), ['It takes extra SOL'])
})

test('buying SOL: the SOL coming in is not mistaken for a fee', () => {
  const verdict = judgeReview(
    input({
      changes: [change(USDC, 'USDC', -5), change(SOL, 'SOL', 0.0301)],
      outMint: SOL,
      outPriceUsd: 165,
      outSymbol: 'SOL',
    }),
  )
  assert.equal(verdict.level, 'ok')
  assert.equal(verdict.received, 0.0301)
})

test('token flags from Coingecko carry their level into the verdict', () => {
  const warn = judgeReview(
    input({ tokenFlags: [{ code: 'liquidity', level: 'warn', text: 'Thin liquidity ($40K).' }] }),
  )
  assert.equal(warn.level, 'warn')
  const block = judgeReview(
    input({ tokenFlags: [{ code: 'honeypot', level: 'block', text: 'Flagged as a honeypot.' }] }),
  )
  assert.equal(block.level, 'block')
  assert.deepEqual(titles(block, 'block'), ['Possible trap'])
  const info = judgeReview(
    input({ tokenFlags: [{ code: 'freeze', level: 'info', text: 'The issuer can freeze this token.' }] }),
  )
  assert.equal(info.level, 'ok')
})
