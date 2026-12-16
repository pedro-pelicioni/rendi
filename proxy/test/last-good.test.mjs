import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createLastGood, REPLAY_FOR_MS } from '../src/last-good.mjs'

const url = (path) => new URL(path, 'http://localhost')

test('last good: a briefing is replayed for a while, then forgotten', () => {
  let clock = 1_000
  const lastGood = createLastGood({ now: () => clock })
  const body = { asOf: '2026-12-16T00:00:00.000Z', totalUsd: 12 }
  lastGood.remember(url('/v1/briefing?wallet=A'), body)

  assert.equal(lastGood.recall(url('/v1/briefing?wallet=A')), body)
  assert.equal(lastGood.recall(url('/v1/briefing/?wallet=A')), body, 'a trailing slash is the same route')
  assert.equal(lastGood.recall(url('/v1/briefing?wallet=B')), undefined, 'another wallet never sees it')

  clock += REPLAY_FOR_MS + 1
  assert.equal(lastGood.recall(url('/v1/briefing?wallet=A')), undefined)
})

test('last good: quotes and token checks are never kept', () => {
  const lastGood = createLastGood()
  const body = { asOf: '2026-12-16T00:00:00.000Z' }
  for (const path of ['/v1/quote?wallet=A&amountUsd=5', '/v1/token/MINT', '/v1/rpc', '/health']) {
    lastGood.remember(url(path), body)
    assert.equal(lastGood.recall(url(path)), undefined, path)
  }
})

test('last good: an answer without its own time is not kept', () => {
  const lastGood = createLastGood()
  lastGood.remember(url('/v1/targets'), { targets: [] })
  assert.equal(lastGood.recall(url('/v1/targets')), undefined)
})

test('last good: the oldest entry makes room for a new one', () => {
  const lastGood = createLastGood({ maxEntries: 2 })
  const body = (n) => ({ asOf: 'x', n })
  lastGood.remember(url('/v1/briefing?wallet=A'), body(1))
  lastGood.remember(url('/v1/briefing?wallet=B'), body(2))
  lastGood.remember(url('/v1/briefing?wallet=C'), body(3))
  assert.equal(lastGood.recall(url('/v1/briefing?wallet=A')), undefined)
  assert.equal(lastGood.recall(url('/v1/briefing?wallet=C')).n, 3)
})
