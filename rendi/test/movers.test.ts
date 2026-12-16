import assert from 'node:assert/strict'
import { test } from 'node:test'

import { topMovers } from '../src/features/briefing/data-access/movers'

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
