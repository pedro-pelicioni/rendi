import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildNotificationContent } from '../src/features/briefing/data-access/briefing-notification'
import type { Plan } from '../src/features/plan/data-access/plan-logic'

const briefing = {
  body: 'Your wallet is worth $320.00, up $20.00 (+6.7%) in 24 hours.',
  title: 'Good morning · $320.00 (+6.7%)',
}
const plan: Plan = {
  amountUsd: 5,
  buyMint: 'SOL',
  buyName: 'Solana',
  buySymbol: 'SOL',
  enabled: true,
  hour: 8,
  minute: 0,
  payMint: 'USDC',
  paySymbol: 'USDC',
}
const now = new Date(2026, 11, 14, 8, 0)

test('with a buy pending, the notification opens the review screen', () => {
  const content = buildNotificationContent(briefing, plan, [], now)
  assert.equal(content.url, '/review')
  assert.equal(content.title, briefing.title)
  assert.equal(content.body, `${briefing.body} Your $5 of SOL is ready to review.`)
})

test('after the buy of the day, or without a plan, it is only the briefing', () => {
  const done = [{ buyMint: 'SOL', buySymbol: 'SOL', date: '2026-12-14', paidUsd: 5, received: 0.03, signature: 's' }]
  assert.deepEqual(buildNotificationContent(briefing, plan, done, now), { ...briefing, url: '/' })
  assert.deepEqual(buildNotificationContent(briefing, null, [], now), { ...briefing, url: '/' })
  assert.deepEqual(buildNotificationContent(briefing, { ...plan, enabled: false }, [], now), { ...briefing, url: '/' })
})

test('cents are kept when the amount is not a whole dollar', () => {
  const content = buildNotificationContent(briefing, { ...plan, amountUsd: 2.5 }, [], now)
  assert.match(content.body, /Your \$2\.50 of SOL is ready to review\.$/)
})
