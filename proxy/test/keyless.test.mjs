import assert from 'node:assert/strict'
import { test } from 'node:test'

import { getBriefing, orderForPricing } from '../src/briefing.mjs'
import { createCache } from '../src/cache.mjs'
import { createCoinGecko } from '../src/coingecko.mjs'
import { SOL_MINT, USDC_MINT } from '../src/tokens.mjs'

function recorder() {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push({ headers: options.headers, url: String(url) })
    return { json: async () => ({ data: [] }), ok: true }
  }
  return { calls, fetchImpl }
}

test('keyless: without a key, onchain paths go to the public onchain API and the rest to the public coin API', async () => {
  const { calls, fetchImpl } = recorder()
  const coingecko = createCoinGecko({ fetchImpl, plan: 'pro' })
  assert.equal(coingecko.keyless, true)

  await coingecko.get('/onchain/networks/solana/tokens/MINT/pools', { page: 1 })
  await coingecko.get('/simple/price', { ids: 'solana', vs_currencies: 'usd' })

  assert.equal(calls[0].url, 'https://api.geckoterminal.com/api/v2/networks/solana/tokens/MINT/pools?page=1')
  assert.equal(calls[1].url, 'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd')
  for (const call of calls) assert.deepEqual(Object.keys(call.headers), ['accept'])
})

test('keyless: with a key, every path goes to the plan address with the key header', async () => {
  const { calls, fetchImpl } = recorder()
  const coingecko = createCoinGecko({ apiKey: 'test-key', fetchImpl, plan: 'demo' })
  assert.equal(coingecko.keyless, false)

  await coingecko.get('/onchain/networks/solana/tokens/MINT/pools')

  assert.equal(calls[0].url, 'https://api.coingecko.com/api/v3/onchain/networks/solana/tokens/MINT/pools')
  assert.equal(calls[0].headers['x-cg-demo-api-key'], 'test-key')
})

test('keyless: an address given on purpose (tests, a stub) is never rewritten', async () => {
  const { calls, fetchImpl } = recorder()
  const coingecko = createCoinGecko({ baseUrl: 'http://stub', fetchImpl, plan: 'demo' })
  assert.equal(coingecko.keyless, false)

  await coingecko.get('/onchain/simple/networks/solana/token_price/MINT')

  assert.equal(calls[0].url, 'http://stub/onchain/simple/networks/solana/token_price/MINT')
})

test('extras: a rate limit on wallet PnL or Coin Insights means "none this time", not a failed briefing', async () => {
  const fetchImpl = async () => ({ ok: false, status: 429, text: async () => 'slow down' })
  const coingecko = createCoinGecko({ apiKey: 'test-key', fetchImpl, plan: 'demo' })

  assert.equal(await coingecko.walletPnl('WALLET'), null)
  assert.deepEqual(await coingecko.coinInsights('solana'), [])
})

test('extras: without a key the plan-only endpoints are not asked at all', async () => {
  const { calls, fetchImpl } = recorder()
  const coingecko = createCoinGecko({ fetchImpl, plan: 'demo' })

  assert.equal(await coingecko.walletPnl('WALLET'), null)
  assert.deepEqual(await coingecko.coinInsights('solana'), [])
  assert.equal(calls.length, 0)
})

test('long wallets: a rate limit after the first batch keeps what was priced and lists the rest as skipped', async () => {
  const mints = Array.from({ length: 70 }, (_, index) => `MINT${index}`)
  let call = 0
  const fetchImpl = async (url) => {
    call++
    if (call > 1) return { ok: false, status: 429, text: async () => 'slow down' }
    const asked = decodeURIComponent(String(url)).split('/token_price/')[1].split('?')[0].split(',')
    return { json: async () => ({ data: { attributes: { token_prices: Object.fromEntries(asked.map((mint) => [mint, '1'])) } } }), ok: true }
  }
  const coingecko = createCoinGecko({ apiKey: 'test-key', fetchImpl, plan: 'demo' })

  const prices = await coingecko.tokenPrices(mints, { partialOk: true })

  assert.equal(prices.size, 30)
  assert.equal(prices.skipped.length, 40)
  assert.equal(prices.skipped[0], 'MINT30')
})

test('long wallets: a rate limit on the first batch is still an error, and so is any limit when partial is not allowed', async () => {
  const fetchImpl = async () => ({ ok: false, status: 429, text: async () => 'slow down' })
  const coingecko = createCoinGecko({ apiKey: 'test-key', fetchImpl, plan: 'demo' })

  await assert.rejects(coingecko.tokenPrices(['A'], { partialOk: true }), /429/)
  await assert.rejects(coingecko.tokenPrices(['A']), /429/)
})

test('long wallets: SOL and the stablecoins are priced first, the rest keep their order', () => {
  const holdings = ['SPAM1', USDC_MINT, 'SPAM2', SOL_MINT].map((mint) => ({ amount: 1, mint }))
  assert.deepEqual(
    orderForPricing(holdings).map((holding) => holding.mint),
    [SOL_MINT, USDC_MINT, 'SPAM1', 'SPAM2'],
  )
})

test('long wallets: tokens the rate limit skipped are reported as left out, not as worthless', async () => {
  const holdings = [
    { amount: 2, decimals: 9, mint: SOL_MINT, native: true },
    { amount: 5, decimals: 6, mint: 'SPAM1', native: false },
  ]
  const prices = new Map([[SOL_MINT, { change24hPct: 0, liquidityUsd: 1e9, marketCapUsd: null, priceUsd: 100, volume24hUsd: null }]])
  prices.skipped = ['SPAM1']
  const deps = {
    cache: createCache(),
    coingecko: {
      coinInsights: async () => [],
      keyless: true,
      plan: 'demo',
      tokenMetadata: async () => new Map(),
      tokenPrices: async () => prices,
      walletPnl: async () => null,
    },
    solana: { walletHoldings: async () => holdings },
  }

  const briefing = await getBriefing(deps, 'WALLET')

  assert.equal(briefing.totalUsd, 200)
  assert.equal(briefing.truncated, true)
  assert.equal(briefing.unpricedCount, 0)
})
