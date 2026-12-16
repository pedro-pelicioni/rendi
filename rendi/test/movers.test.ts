import assert from 'node:assert/strict'
import { test } from 'node:test'

import { moveCause, topMovers } from '../src/features/briefing/data-access/movers'

const holding = (symbol: string, change24hUsd: number) => ({
  change24hPct: change24hUsd,
  change24hUsd,
  mint: symbol,
  symbol,
})

test('the biggest moves come first, up or down', () => {
  const movers = topMovers([holding('SOL', 0.05), holding('USDC', -0.12), holding('JUP', 0.02)])
  assert.deepEqual(
    movers.map((mover) => mover.symbol),
    ['USDC', 'SOL'],
  )
})

test('moves under a cent are not named', () => {
  assert.deepEqual(topMovers([holding('USDC', 0.004), holding('SOL', -0.009)]), [])
})

test('the count can be raised', () => {
  assert.equal(topMovers([holding('A', 1), holding('B', 2), holding('C', 3)], 3).length, 3)
})

test('the cause names the token beside its own price move, once', () => {
  const sol = { change24hPct: -3.04, change24hUsd: -0.03, mint: 'sol', symbol: 'SOL' }
  const usdc = { change24hPct: -0.01, change24hUsd: -0.004, mint: 'usdc', symbol: 'USDC' }
  assert.equal(moveCause(-0.04, [usdc, sol]), 'Because SOL fell 3.0%.')
})

test('only tokens that pushed the same way as the wallet are named', () => {
  const sol = { change24hPct: 4.12, change24hUsd: 2.1, mint: 'sol', symbol: 'SOL' }
  const jup = { change24hPct: -12.4, change24hUsd: -0.5, mint: 'jup', symbol: 'JUP' }
  const bonk = { change24hPct: 1.5, change24hUsd: 0.2, mint: 'bonk', symbol: 'BONK' }
  assert.equal(moveCause(1.8, [jup, bonk, sol]), 'Because SOL rose 4.1% and BONK rose 1.5%.')
  assert.equal(moveCause(-0.5, [jup, sol]), 'Because JUP fell 12%.')
  assert.equal(moveCause(0.004, [sol]), null)
  assert.equal(moveCause(-1, [sol]), null)
})
