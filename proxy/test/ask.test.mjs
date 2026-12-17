import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  ASK_MODEL,
  AskError,
  buildContext,
  createAsk,
  OPENAI_URL,
  parseAsk,
  PER_WALLET_HOUR,
  readAnswer,
  SYSTEM,
} from '../src/ask.mjs'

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

/** A reply shaped like OpenAI's Responses API: reasoning first, then the message. */
const reply = (text, extra = {}) => ({
  model: 'gpt-6.2-sol-2026-11-17',
  output: [
    { summary: [], type: 'reasoning' },
    { content: [{ text, type: 'output_text' }], role: 'assistant', type: 'message' },
  ],
  status: 'completed',
  ...extra,
})
const json = (status, body) => ({ json: async () => body, ok: status < 400, status, statusText: String(status) })

test('readAnswer joins the text and turns a refusal or an empty reply into a plain line', () => {
  assert.equal(
    readAnswer({ output: [{ content: [{ text: 'Hi ', type: 'output_text' }, { text: 'there', type: 'output_text' }], type: 'message' }] }),
    'Hi there',
  )
  assert.equal(readAnswer(reply('Your SOL fell 4%.')), 'Your SOL fell 4%.')
  assert.match(readAnswer({ output: [{ content: [{ refusal: 'No.', type: 'refusal' }], type: 'message' }] }), /cannot help/)
  assert.match(readAnswer({ incomplete_details: { reason: 'content_filter' }, output: [], status: 'incomplete' }), /cannot help/)
  assert.match(readAnswer({ incomplete_details: { reason: 'max_output_tokens' }, output: [{ type: 'reasoning' }] }), /Ask me again/)
  assert.match(readAnswer(null), /Ask me again/)
})

test('one request per question: the model, low effort, nothing stored, and the fixed prompt first', async () => {
  const sent = []
  const fetchImpl = async (url, init) => {
    sent.push({ init, url })
    return json(200, reply('Your SOL fell 4%.'))
  }
  const ask = createAsk({ apiKey: 'test-key', fetchImpl })
  assert.equal(ask.enabled, true)
  assert.equal(ask.model, ASK_MODEL)
  const answer = await ask.answer({ context: '<wallet_data>x</wallet_data>', messages: [{ content: 'Why?', role: 'user' }], wallet: WALLET })
  assert.deepEqual(answer, { answer: 'Your SOL fell 4%.', model: 'gpt-6.2-sol-2026-11-17' })

  assert.equal(sent.length, 1)
  assert.equal(sent[0].url, OPENAI_URL)
  assert.equal(sent[0].init.method, 'POST')
  assert.equal(sent[0].init.headers.authorization, 'Bearer test-key')
  const body = JSON.parse(sent[0].init.body)
  assert.equal(body.model, 'gpt-6.2-sol')
  assert.deepEqual(body.reasoning, { effort: 'low' })
  assert.equal(body.store, false)
  assert.equal(body.instructions, undefined)
  assert.deepEqual(body.input[0], { content: SYSTEM, role: 'developer' })
  assert.deepEqual(body.input[1], { content: '<wallet_data>x</wallet_data>', role: 'developer' })
  assert.deepEqual(body.input[2], { content: 'Why?', role: 'user' })

  const other = createAsk({ apiKey: 'k', fetchImpl, model: 'gpt-6-luna' })
  await other.answer({ context: '', messages: [{ content: 'hi', role: 'user' }], wallet: WALLET })
  assert.equal(JSON.parse(sent[1].init.body).model, 'gpt-6-luna')
})

test('OpenAI errors become plain lines, and a server error is tried once more', async () => {
  const question = { context: '', messages: [{ content: 'hi', role: 'user' }], wallet: WALLET }
  const failing = (status, error) => createAsk({ apiKey: 'k', fetchImpl: async () => json(status, { error }) })
  const silent = console.error
  console.error = () => {}
  try {
    await assert.rejects(failing(401, { message: 'bad key' }).answer(question), (error) => error.code === 'ask-key' && error.status === 503)
    await assert.rejects(
      failing(429, { code: 'insufficient_quota', message: 'no credit' }).answer(question),
      (error) => error.code === 'ask-key' && /credit/.test(error.message),
    )
    await assert.rejects(failing(429, { code: 'rate_limit_exceeded' }).answer(question), (error) => error.code === 'ask-busy')
    await assert.rejects(failing(400, { message: 'bad' }).answer(question), (error) => error.code === 'ask' && error.status === 502)

    let calls = 0
    const flaky = createAsk({ apiKey: 'k', fetchImpl: async () => (++calls === 1 ? json(503, {}) : json(200, reply('back'))) })
    assert.equal((await flaky.answer(question)).answer, 'back')
    assert.equal(calls, 2)

    const down = createAsk({
      apiKey: 'k',
      fetchImpl: async () => {
        throw new TypeError('fetch failed')
      },
    })
    await assert.rejects(down.answer(question), (error) => error instanceof AskError && error.code === 'ask')
  } finally {
    console.error = silent
  }
})

test('no key, no Ren; and the hourly and daily limits hold', async () => {
  await assert.rejects(createAsk({}).answer({ context: '', messages: [], wallet: WALLET }), (error) => error instanceof AskError && error.code === 'ask-key')

  const fetchImpl = async () => json(200, reply('ok'))
  let time = Date.parse('2026-12-16T10:00:00Z')
  const ask = createAsk({ apiKey: 'k', dailyLimit: PER_WALLET_HOUR + 2, fetchImpl, now: () => time })
  const question = { context: '', messages: [{ content: 'hi', role: 'user' }], wallet: WALLET }
  for (let index = 0; index < PER_WALLET_HOUR; index++) await ask.answer(question)
  await assert.rejects(ask.answer(question), (error) => error.code === 'ask-rate')
  time += 3_600_000
  await ask.answer(question)
  await ask.answer({ ...question, wallet: 'So11111111111111111111111111111111111111112' })
  await assert.rejects(ask.answer(question), (error) => error.code === 'ask-daily')
  time += 24 * 3_600_000
  assert.equal((await ask.answer(question)).answer, 'ok')
})
