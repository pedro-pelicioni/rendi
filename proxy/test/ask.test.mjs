import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  ASK_MODEL,
  ASK_URL,
  AskError,
  buildContext,
  createAsk,
  MAX_COMPLETION_TOKENS,
  parseAsk,
  PER_WALLET_HOUR,
  plainText,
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

/** A reply shaped like a Chat Completions answer from gpt-oss on Groq, its reasoning left out. */
const reply = (text, extra = {}) => ({
  choices: [{ finish_reason: 'stop', index: 0, message: { content: text, role: 'assistant' } }],
  model: 'openai/gpt-oss-120b',
  object: 'chat.completion',
  ...extra,
})
const json = (status, body) => ({ json: async () => body, ok: status < 400, status, statusText: String(status) })

test('readAnswer takes the message text and turns a refusal or an empty reply into a plain line', () => {
  assert.equal(readAnswer(reply('  Your SOL fell 4%. ')), 'Your SOL fell 4%.')
  assert.equal(readAnswer({ choices: [{ message: { content: [{ text: 'Hi ', type: 'text' }, { text: 'there', type: 'text' }] } }] }), 'Hi there')
  assert.match(readAnswer({ choices: [{ message: { content: null, refusal: 'No.' } }] }), /cannot help/)
  assert.match(readAnswer({ choices: [{ finish_reason: 'content_filter', message: { content: '' } }] }), /cannot help/)
  assert.match(readAnswer({ choices: [{ finish_reason: 'length', message: { content: '' } }] }), /Ask me again/)
  assert.match(readAnswer(null), /Ask me again/)
})

test('plainText drops Markdown marks and the typographic characters the pixel font lacks', () => {
  assert.equal(
    plainText('## Hoard\nYour hoard holds **USDC 127.11 ≈ $127.21** and __SOL__.\n\n* USDC is low‑risk, 24 h `stable`.  \n• SOL moved 3.09%'),
    'Hoard\nYour hoard holds USDC 127.11 ≈ $127.21 and SOL.\n\n- USDC is low-risk, 24 h stable.\n- SOL moved 3.09%',
  )
  assert.equal(plainText('Keep 2 * 3 = 6 as it is.'), 'Keep 2 * 3 = 6 as it is.')
  assert.equal(readAnswer(reply('**Yes.** Your USDC is safe‑ish.')), 'Yes. Your USDC is safe-ish.')
})

test('one request per question: Groq by default, gpt-oss at low effort, and the fixed prompt first', async () => {
  const sent = []
  const fetchImpl = async (url, init) => {
    sent.push({ init, url })
    return json(200, reply('Your SOL fell 4%.'))
  }
  const ask = createAsk({ apiKey: 'test-key', fetchImpl })
  assert.equal(ask.enabled, true)
  assert.equal(ask.model, ASK_MODEL)
  assert.equal(ask.host, 'api.groq.com')
  const answer = await ask.answer({ context: '<wallet_data>x</wallet_data>', messages: [{ content: 'Why?', role: 'user' }], wallet: WALLET })
  assert.deepEqual(answer, { answer: 'Your SOL fell 4%.', model: 'openai/gpt-oss-120b' })

  assert.equal(sent.length, 1)
  assert.equal(sent[0].url, ASK_URL)
  assert.equal(sent[0].init.method, 'POST')
  assert.equal(sent[0].init.headers.authorization, 'Bearer test-key')
  const body = JSON.parse(sent[0].init.body)
  assert.equal(body.model, 'openai/gpt-oss-120b')
  assert.equal(body.reasoning_effort, 'low')
  assert.equal(body.include_reasoning, false)
  assert.equal(body.max_completion_tokens, MAX_COMPLETION_TOKENS)
  assert.equal(body.messages.length, 2)
  assert.deepEqual(body.messages[0], { content: `${SYSTEM}\n\n<wallet_data>x</wallet_data>`, role: 'system' })
  assert.ok(body.messages[0].content.startsWith(SYSTEM))
  assert.deepEqual(body.messages[1], { content: 'Why?', role: 'user' })

  // Another provider and model: no gpt-oss settings, which other models would refuse.
  const other = createAsk({ apiKey: 'k', fetchImpl, model: 'gpt-6-luna', url: 'https://api.openai.com/v1/chat/completions' })
  assert.equal(other.host, 'api.openai.com')
  await other.answer({ context: '', messages: [{ content: 'hi', role: 'user' }], wallet: WALLET })
  assert.equal(sent[1].url, 'https://api.openai.com/v1/chat/completions')
  const otherBody = JSON.parse(sent[1].init.body)
  assert.equal(otherBody.model, 'gpt-6-luna')
  assert.equal(otherBody.reasoning_effort, undefined)
  assert.equal(otherBody.include_reasoning, undefined)
  assert.deepEqual(otherBody.messages[0], { content: SYSTEM, role: 'system' })
})

test('provider errors become plain lines, and a server error is tried once more', async () => {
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
    await assert.rejects(
      failing(429, { code: 'credit_balance_exhausted', message: 'You have no credits remaining.' }).answer(question),
      (error) => error.code === 'ask-key' && /credit/.test(error.message),
    )
    await assert.rejects(failing(429, { code: 'rate_limit_exceeded' }).answer(question), (error) => error.code === 'ask-busy')
    // Groq's documented error has a type and a message, and no code.
    await assert.rejects(failing(429, { message: 'Rate limit reached', type: 'tokens' }).answer(question), (error) => error.code === 'ask-busy')
    await assert.rejects(failing(413, { message: 'Request too large', type: 'tokens' }).answer(question), (error) => error.code === 'ask-busy')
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
