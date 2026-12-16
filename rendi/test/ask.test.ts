import assert from 'node:assert/strict'
import { test } from 'node:test'

import { requestTurns, SENT_TURNS, suggestionsFor } from '../src/features/ask/data-access/ask-logic'

const turn = (index: number) => ({
  at: new Date(Date.UTC(2026, 11, 16, 12, index)).toISOString(),
  content: `turn ${index}`,
  role: index % 2 ? ('assistant' as const) : ('user' as const),
})

test('the chat sent to Ren starts on a question, ends on the new one and keeps the newest turns', () => {
  const turns = Array.from({ length: 30 }, (_, index) => turn(index))
  const sent = requestTurns(turns, 'Why?')
  assert.ok(sent.length <= SENT_TURNS)
  assert.equal(sent[0].role, 'user')
  assert.deepEqual(sent.at(-1), { content: 'Why?', role: 'user' })
  assert.ok(sent.every((item) => !('at' in item)))
  assert.deepEqual(requestTurns([], 'Hi'), [{ content: 'Hi', role: 'user' }])
})

test('the questions offered follow the wallet and the game', () => {
  const empty = suggestionsFor({ hasHoldings: false, idleUsd: 0, level: 1, vaultOpen: false })
  assert.equal(empty[0], 'What should I know before I start?')
  assert.ok(empty.includes('Is the vault key worth it for me?'))

  const busy = suggestionsFor({ hasHoldings: true, idleUsd: 68, level: 4, vaultOpen: true })
  assert.equal(busy.length, 4)
  assert.ok(busy.includes('Where could my idle dollars earn?'))
  assert.ok(busy.includes('How is my vault doing?'))
  assert.ok(!busy.includes('What is my next quest?'))
})
