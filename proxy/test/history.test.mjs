import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createCache } from '../src/cache.mjs'
import { createCoinGecko, pickHistoryPool } from '../src/coingecko.mjs'
import { buildHistory, getHistory, holdingsToTrack } from '../src/history.mjs'
import { BadRequest } from '../src/quote.mjs'
import { parseRpcRequest, RPC_METHODS } from '../src/rpc.mjs'

const NOW = new Date('2026-12-16T10:00:00Z')
const DAY = 86_400
const today = Math.floor(NOW.getTime() / 1000 / DAY) * DAY

function closes(prices) {
  // Oldest first, ending today.
  return prices.map((close, index) => ({ close, time: today - (prices.length - 1 - index) * DAY }))
}

test("history: values today's amounts at each daily close and ends on the briefing total", () => {
  const history = buildHistory({
    closesByMint: new Map([['sol', closes([100, 110, 120])]]),
    days: 3,
    holdings: [
      { amount: 2, mint: 'sol', priceUsd: 121, symbol: 'SOL' },
      { amount: 50, mint: 'usdc', priceUsd: 1, symbol: 'USDC' },
    ],
    now: NOW,
    totalUsd: 292,
  })

  assert.deepEqual(
    history.points.map((point) => point.valueUsd),
    [250, 270, 292],
  )
  assert.deepEqual(
    history.points.map((point) => point.date),
    ['2026-12-14', '2026-12-15', '2026-12-16'],
  )
  assert.deepEqual(history.tracked, ['SOL'])
})

test('history: a day without a candle repeats the previous close, days before the first use the first', () => {
  const sparse = [
    { close: 10, time: today - 2 * DAY },
    { close: 12, time: today },
  ]
  const history = buildHistory({
    closesByMint: new Map([['x', sparse]]),
    days: 4,
    holdings: [{ amount: 1, mint: 'x', priceUsd: 12, symbol: 'X' }],
    now: NOW,
    totalUsd: 12,
  })
  assert.deepEqual(
    history.points.map((point) => point.valueUsd),
    [10, 10, 10, 12],
  )
})

test('history: a token with no chart stays flat at its current price and is not reported as tracked', () => {
  const history = buildHistory({
    closesByMint: new Map([['x', []]]),
    days: 3,
    holdings: [{ amount: 4, mint: 'x', priceUsd: 2.5, symbol: 'X' }],
    now: NOW,
    totalUsd: 10,
  })
  assert.deepEqual(
    history.points.map((point) => point.valueUsd),
    [10, 10, 10],
  )
  assert.deepEqual(history.tracked, [])
})

const SOL = 'So11111111111111111111111111111111111111112'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const pool = (address, base, quote, reserve, createdAt) => ({
  attributes: { address, pool_created_at: createdAt, reserve_in_usd: String(reserve) },
  relationships: {
    base_token: { data: { id: `solana_${base}` } },
    quote_token: { data: { id: `solana_${quote}` } },
  },
})

test('history pool: a made-up token with a huge reported reserve does not win', () => {
  const now = Date.parse('2026-12-16T00:00:00Z')
  const pools = [
    pool('FAKE1', 'SCAMxxx', SOL, 1_600_000_000, '2026-12-09T00:00:00Z'),
    pool('FAKE2', 'SCAMyyy', SOL, 1_000_000_000, '2026-12-15T00:00:00Z'),
    pool('REAL', SOL, USDC, 13_700_000, '2026-05-01T00:00:00Z'),
  ]
  assert.equal(pickHistoryPool(pools, SOL, now), 'REAL')
})

test('history pool: an older pool beats a bigger one created this week; unknown pairs give nothing', () => {
  const now = Date.parse('2026-12-16T00:00:00Z')
  const pools = [
    pool('NEW', 'MINT', SOL, 900_000, '2026-12-14T00:00:00Z'),
    pool('OLD', USDC, 'MINT', 200_000, '2026-01-01T00:00:00Z'),
    pool('OLDER-SMALL', 'MINT', SOL, 50_000, '2026-01-01T00:00:00Z'),
  ]
  assert.equal(pickHistoryPool(pools, 'MINT', now), 'OLD')
  // With only a young pool, it is still better than no chart.
  assert.equal(pickHistoryPool(pools.slice(0, 1), 'MINT', now), 'NEW')
  assert.equal(pickHistoryPool([pool('ODD', 'MINT', 'OTHER', 5_000_000, '2026-01-01T00:00:00Z')], 'MINT', now), null)
  assert.equal(pickHistoryPool([], 'MINT', now), null)
})

test('daily closes: reads the chosen pool, sorted oldest first', async () => {
  const seen = []
  const fetchImpl = async (url) => {
    seen.push(url.pathname)
    if (url.pathname.endsWith('/tokens/MINT/pools')) {
      return Response.json({ data: [pool('POOL', 'MINT', USDC, 1_000_000, '2026-01-01T00:00:00Z')] })
    }
    if (url.pathname.endsWith('/pools/POOL/ohlcv/day')) {
      assert.equal(url.searchParams.get('token'), 'MINT')
      return Response.json({
        data: { attributes: { ohlcv_list: [[200, 1, 1, 1, '2.5', 9], [100, 1, 1, 1, '2', 9], [300, 1, 1, 1, null, 9]] } },
      })
    }
    return new Response('{}', { status: 404 })
  }
  const coingecko = createCoinGecko({ baseUrl: 'http://stub', cache: createCache(), fetchImpl, plan: 'demo' })
  assert.deepEqual(await coingecko.tokenDailyCloses('MINT', 3), [
    { close: 2, time: 100 },
    { close: 2.5, time: 200 },
  ])
  assert.ok(!seen.some((path) => path.includes('/tokens/MINT/ohlcv')))
})

test('daily closes: no trustworthy pool means no chart, and no candle request', async () => {
  const seen = []
  const fetchImpl = async (url) => {
    seen.push(url.pathname)
    return Response.json({ data: [pool('ODD', 'MINT', 'OTHER', 9_000_000, '2026-01-01T00:00:00Z')] })
  }
  const coingecko = createCoinGecko({ baseUrl: 'http://stub', cache: createCache(), fetchImpl, plan: 'pro' })
  assert.deepEqual(await coingecko.tokenDailyCloses('MINT'), [])
  assert.equal(seen.length, 1)
})

test('rpc relay: only single calls to read-only methods get through', () => {
  const call = parseRpcRequest(JSON.stringify({ id: 7, jsonrpc: '2.0', method: 'getBalance', params: ['x'] }))
  assert.deepEqual(call, { id: 7, jsonrpc: '2.0', method: 'getBalance', params: ['x'] })

  assert.throws(() => parseRpcRequest('not json'), BadRequest)
  assert.throws(() => parseRpcRequest(JSON.stringify([{ method: 'getBalance' }])), BadRequest)
  assert.throws(() => parseRpcRequest(JSON.stringify({ method: 'sendTransaction', params: ['x'] })), BadRequest)
  assert.throws(() => parseRpcRequest(JSON.stringify({ method: 'requestAirdrop', params: [] })), BadRequest)
  assert.throws(() => parseRpcRequest(JSON.stringify({ method: 'getBalance', params: 'x' })), BadRequest)

  // Nothing on the list can broadcast or change state.
  for (const method of RPC_METHODS) assert.ok(method.startsWith('get') || method === 'simulateTransaction', method)
})

test('history: only the few large, moving holdings get a price history', () => {
  const holdings = [
    { isStable: false, mint: 'a', sharePct: 60, valueUsd: 600 },
    { isStable: true, mint: 'usdc', sharePct: 20, valueUsd: 200 },
    { isStable: false, mint: 'b', sharePct: 8, valueUsd: 80 },
    { isStable: false, mint: 'c', sharePct: 6, valueUsd: 60 },
    { isStable: false, mint: 'd', sharePct: 5, valueUsd: 50 },
    { isStable: false, mint: 'dust', sharePct: 1, valueUsd: 10 },
  ]
  assert.deepEqual(
    holdingsToTrack(holdings).map((holding) => holding.mint),
    ['a', 'b', 'c'],
  )
})

test('history: a complete answer is cached, a rate-limited one is retried', async () => {
  let clock = 0
  const cache = createCache({ now: () => clock })
  const briefing = {
    asOf: 'now',
    holdings: [{ amount: 1, isStable: false, mint: 'sol', priceUsd: 12, sharePct: 100, symbol: 'SOL', valueUsd: 12 }],
    totalUsd: 12,
  }
  cache.set('briefing:WALLET', briefing, 3_600_000)
  let calls = 0
  let limited = true
  const coingecko = {
    tokenDailyCloses: async () => {
      calls += 1
      if (limited) throw new Error('429')
      const day = Math.floor(Date.now() / 86_400_000) * 86_400
      return [
        { close: 10, time: day - 86_400 },
        { close: 12, time: day },
      ]
    },
  }
  const deps = { cache, coingecko }

  const first = await getHistory(deps, 'WALLET')
  assert.deepEqual(first.tracked, [])
  assert.equal(first.partial, true)
  clock += 5_000
  await getHistory(deps, 'WALLET')
  assert.equal(calls, 1, 'a partial answer is still kept for a few seconds')

  limited = false
  clock += 20_000
  const second = await getHistory(deps, 'WALLET')
  assert.deepEqual(second.tracked, ['SOL'])
  assert.equal(second.partial, false)
  clock += 5 * 60_000
  await getHistory(deps, 'WALLET')
  assert.equal(calls, 2, 'a complete answer is reused')
})

test('prices: a pay-with token the onchain endpoint cannot price falls back to the coin price', async () => {
  const seen = []
  const fetchImpl = async (url) => {
    seen.push(url.pathname)
    if (url.pathname.includes('/onchain/simple/networks/solana/token_price/')) {
      return Response.json({
        data: {
          attributes: {
            h24_price_change_percentage: { [SOL]: '1.5', [USDC]: '' },
            token_prices: { [SOL]: '55', [USDC]: null, UNKNOWN: null },
            total_reserve_in_usd: { [SOL]: '900000000', [USDC]: '290000000' },
          },
        },
      })
    }
    if (url.pathname === '/simple/price') {
      assert.equal(url.searchParams.get('ids'), 'usd-coin')
      return Response.json({ 'usd-coin': { usd: 0.9998, usd_24h_change: 0.01 } })
    }
    return new Response('{}', { status: 404 })
  }
  const coingecko = createCoinGecko({ baseUrl: 'http://stub', cache: createCache(), fetchImpl, plan: 'demo' })
  const prices = await coingecko.tokenPrices([SOL, USDC, 'UNKNOWN'])
  assert.equal(prices.get(SOL).priceUsd, 55)
  assert.equal(prices.get(USDC).priceUsd, 0.9998)
  assert.equal(prices.get(USDC).liquidityUsd, 290000000, 'liquidity still comes from the onchain answer')
  assert.equal(prices.has('UNKNOWN'), false, 'an unknown token is never given a made-up price')
  assert.equal(seen.filter((path) => path === '/simple/price').length, 1)
})

test('prices: when the fallback fails too, the token simply stays unpriced', async () => {
  const fetchImpl = async (url) => {
    if (url.pathname.includes('/token_price/')) {
      return Response.json({ data: { attributes: { token_prices: { [USDC]: null } } } })
    }
    return new Response('{}', { status: 429 })
  }
  const coingecko = createCoinGecko({ baseUrl: 'http://stub', cache: createCache(), fetchImpl, plan: 'demo' })
  const prices = await coingecko.tokenPrices([USDC])
  assert.equal(prices.has(USDC), false)
})

test('plan: an endpoint the key is not allowed to use is asked once, not on every briefing', async () => {
  const seen = []
  const fetchImpl = async (url) => {
    seen.push(url.pathname)
    if (url.pathname.includes('/pnl')) return new Response('{"error":"plan"}', { status: 401 })
    if (url.pathname === '/insights') return new Response('{"error":"plan"}', { status: 403 })
    return new Response('{}', { status: 404 })
  }
  const coingecko = createCoinGecko({ baseUrl: 'http://stub', cache: createCache(), fetchImpl, plan: 'demo' })
  assert.equal(await coingecko.walletPnl('A'), null)
  assert.equal(await coingecko.walletPnl('B'), null)
  assert.deepEqual(await coingecko.coinInsights('solana'), [])
  assert.deepEqual(await coingecko.coinInsights('jupiter'), [])
  assert.equal(seen.filter((path) => path.includes('/pnl')).length, 1)
  assert.equal(seen.filter((path) => path === '/insights').length, 1)
})

test('plan: a wallet Coingecko does not know is not mistaken for a plan limit', async () => {
  let calls = 0
  const fetchImpl = async () => {
    calls += 1
    return new Response('{}', { status: 404 })
  }
  const coingecko = createCoinGecko({ baseUrl: 'http://stub', cache: createCache(), fetchImpl, plan: 'pro' })
  assert.equal(await coingecko.walletPnl('A'), null)
  assert.equal(await coingecko.walletPnl('B'), null)
  assert.equal(calls, 2)
})
