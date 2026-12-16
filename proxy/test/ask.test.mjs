import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ASK_MODEL, AskError, buildContext, createAsk, parseAsk, PER_WALLET_HOUR, readAnswer, SYSTEM } from '../src/ask.mjs'

const WALLET = '7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF'

test('parseAsk keeps the last turns, starts on a question and ends on one', () => {
  const turns = Array.from({ length: 20 }, (_, index) => ({ content: `turn ${index}`, role: index % 2 ? 'assistant' : 'user' }))
  turns.push({ content: '  Why did my wallet drop?  ', role: 'user' })
  const ask = parseAsk(JSON.stringify({ messages: turns, profile: 'bold', wallet: WALLET }))
  assert.equal(ask.messages[0].role, 'user')
  assert.equal(ask.messages.at(-1).content, 'Why did my wallet drop?')
  assert.ok(ask.messages.length <= 12)
  assert.equal(ask.profile, 'bold')

  assert.throws(() => parseAsk('{'), /valid JSON/)
  assert.throws(() => parseAsk(JSON.stringify({ messages: turns, wallet: 'nope' })), /wallet/)
  assert.throws(() => parseAsk(JSON.stringify({ messages: [{ content: 'hi', role: 'assistant' }], wallet: WALLET })), /question/)
  const long = parseAsk(JSON.stringify({ messages: [{ content: 'x'.repeat(5000), role: 'user' }], profile: 'yolo', wallet: WALLET }))
  assert.equal(long.messages[0].content.length, 600)
  assert.equal(long.profile, 'steady')
})

test('the context holds the real numbers, the yields and the game, marked as data', () => {
  const context = buildContext({
    briefing: {
      asOf: '2026-12-16T12:00:00.000Z',
      change24hPct: -2.5,
      change24hUsd: -3.1,
      concentration: { sharePct: 62, symbol: 'SOL' },
      holdings: [
        { amount: 0.5, change24hPct: -4, isStable: false, liquidityUsd: 9e8, name: 'Solana', sharePct: 62, symbol: 'SOL', unrealizedPnlUsd: null, valueUsd: 75 },
        { amount: 45, change24hPct: 0, isStable: true, liquidityUsd: null, name: 'USD Coin', sharePct: 38, symbol: 'USDC', unrealizedPnlUsd: null, valueUsd: 45 },
      ],
      idleStableUsd: 45,
      illiquid: { count: 2, valueUsd: 3 },
      pnl: null,
      totalUsd: 120,
    },
    game: { achievements: ['First buy'], level: 3, profileName: 'Keeper', streakDays: 4, vault: { open: false }, xp: 140 },
    now: new Date('2026-12-16T12:00:00Z'),
    profile: 'steady',
    yields: { pools: [{ apy: 4.5, deposit: { maxUsd: 100 }, detail: 'Main market', project: 'Kamino', risk: 'low', symbol: 'USDC', tvlUsd: 85e6, why: 'Lending.' }] },
  })
  assert.match(context, /^<wallet_data>/)
  assert.match(context, /Wallet value \$120\.00, -3\.10 USD \(-2\.50%\)/)
  assert.match(context, /SOL \(Solana\): 0\.5 = \$75\.00, 62\.0% of wallet/)
  assert.match(context, /Stablecoins not invested: \$45\.00/)
  assert.match(context, /Kamino USDC \(Main market\): 4\.50% a year, low risk/)
  assert.match(context, /can deposit from Rendi/)
  assert.match(context, /<game>\nLevel 3, 140 XP\./)
  assert.match(context, /Vault still locked/)
  assert.ok(!context.includes('undefined'))

  assert.match(buildContext({ briefing: null, game: null, profile: 'steady', yields: null }), /could not be loaded/)
})

test('readAnswer joins the text and turns a refusal into a plain line', () => {
  assert.equal(readAnswer({ content: [{ text: 'Hi ', type: 'text' }, { text: 'there', type: 'text' }], stop_reason: 'end_turn' }), 'Hi there')
  assert.match(readAnswer({ content: [], stop_reason: 'refusal' }), /cannot help/)
  assert.match(readAnswer({ content: [{ thinking: '', type: 'thinking' }], stop_reason: 'end_turn' }), /Ask me again/)
})

test('one request per question: the model, low effort, fallbacks, and the cached system prompt first', async () => {
  const sent = []
  const client = {
    beta: {
      messages: {
        create: async (params) => {
          sent.push(params)
          return { content: [{ text: 'Your SOL fell 4%.', type: 'text' }], model: ASK_MODEL, stop_reason: 'end_turn' }
        },
      },
    },
  }
  const ask = createAsk({ client })
  assert.equal(ask.enabled, true)
  const reply = await ask.answer({ context: '<wallet_data>x</wallet_data>', messages: [{ content: 'Why?', role: 'user' }], wallet: WALLET })
  assert.deepEqual(reply, { answer: 'Your SOL fell 4%.', model: ASK_MODEL })
  const [params] = sent
  assert.equal(params.model, 'claude-opus-5-5')
  assert.deepEqual(params.output_config, { effort: 'low' })
  assert.equal(params.fallbacks, 'default')
  assert.deepEqual(params.betas, ['server-side-fallback-2026-07-01'])
  assert.equal(params.system[0].text, SYSTEM)
  assert.deepEqual(params.system[0].cache_control, { type: 'ephemeral' })
  assert.equal(params.system[1].text, '<wallet_data>x</wallet_data>')
  assert.equal(params.thinking, undefined)
})

test('no key, no Ren; and the hourly and daily limits hold', async () => {
  await assert.rejects(createAsk({}).answer({ context: '', messages: [], wallet: WALLET }), (error) => error instanceof AskError && error.code === 'ask-key')

  const client = { beta: { messages: { create: async () => ({ content: [{ text: 'ok', type: 'text' }], model: ASK_MODEL, stop_reason: 'end_turn' }) } } }
  let time = Date.parse('2026-12-16T10:00:00Z')
  const ask = createAsk({ client, dailyLimit: PER_WALLET_HOUR + 2, now: () => time })
  const question = { context: '', messages: [{ content: 'hi', role: 'user' }], wallet: WALLET }
  for (let index = 0; index < PER_WALLET_HOUR; index++) await ask.answer(question)
  await assert.rejects(ask.answer(question), (error) => error.code === 'ask-rate')
  time += 3_600_000
  await ask.answer(question)
  await ask.answer({ ...question, wallet: 'So11111111111111111111111111111111111111112' })
  await assert.rejects(ask.answer(question), (error) => error.code === 'ask-daily')
  time += 24 * 3_600_000
  assert.deepEqual(await ask.answer(question), { answer: 'ok', model: ASK_MODEL })
})
