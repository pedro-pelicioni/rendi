import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createCache } from '../src/cache.mjs'
import { createCoinGecko } from '../src/coingecko.mjs'
import { compareWithMarket, usdToRaw } from '../src/quote.mjs'
import { assessToken, headline, impersonated } from '../src/tokencheck.mjs'
import { isSolanaAddress, PAY_WITH, SKR_MINT, SOL_MINT, STABLE_MINTS, TARGETS, USDC_MINT } from '../src/tokens.mjs'

const market = (liquidityUsd) => ({ change24hPct: 0, liquidityUsd, priceUsd: 1, volume24hUsd: 0 })

test('addresses: every built-in mint is a valid 32-byte address, junk is rejected', () => {
  for (const token of [...TARGETS, ...PAY_WITH]) assert.ok(isSolanaAddress(token.mint), token.symbol)
  for (const mint of STABLE_MINTS) assert.ok(isSolanaAddress(mint), mint)
  assert.ok(isSolanaAddress('11111111111111111111111111111111'))
  assert.equal(isSolanaAddress('not-an-address'), false)
  assert.equal(isSolanaAddress('0x9642b23ed1e01df1092b92641051881a322f5d4e'), false)
  assert.equal(isSolanaAddress(SOL_MINT.slice(0, 40)), false)
  assert.equal(isSolanaAddress(undefined), false)
})

test('token check: honeypot and near-zero liquidity block the buy', () => {
  const honeypot = assessToken({ info: { is_honeypot: 'yes' }, market: market(5e6), mint: 'x' })
  assert.equal(honeypot.verdict, 'block')
  const dry = assessToken({ info: {}, market: market(900), mint: 'x' })
  assert.equal(dry.verdict, 'block')
  const unpriced = assessToken({ info: {}, market: null, mint: 'x' })
  assert.equal(unpriced.verdict, 'block')
})

test('token check: unknown token with live authorities warns, a known issuer only informs', () => {
  const unknown = assessToken({
    info: { freeze_authority: 'yes', mint_authority: 'yes' },
    market: market(5e6),
    mint: 'x',
  })
  assert.equal(unknown.verdict, 'warn')
  assert.deepEqual(unknown.flags.filter((flag) => flag.level === 'warn').map((flag) => flag.code), ['freeze', 'mint'])

  const usdc = assessToken({
    info: { coingecko_coin_id: 'usd-coin', freeze_authority: 'yes', gt_verified: true, mint_authority: 'yes' },
    market: market(9e8),
    mint: USDC_MINT,
  })
  assert.equal(usdc.verdict, 'ok')
})

test('token check: clean token is ok, concentrated or low-score token warns', () => {
  const clean = assessToken({
    info: { freeze_authority: 'no', gt_score: 80, holders: { distribution_percentage: { top_10: '20' } }, is_honeypot: 'no', mint_authority: 'no' },
    market: market(2e6),
    mint: 'x',
  })
  assert.equal(clean.verdict, 'ok')
  const risky = assessToken({
    info: { freeze_authority: 'no', gt_score: 12, holders: { distribution_percentage: { top_10: '83.2' } }, mint_authority: 'no' },
    market: market(50_000),
    mint: 'x',
  })
  assert.equal(risky.verdict, 'warn')
  assert.deepEqual(risky.flags.filter((flag) => flag.level === 'warn').map((flag) => flag.code), ['liquidity', 'holders', 'score'])
})

test('token check: copies of well-known tokens are refused as fakes', () => {
  // Shapes seen on Solana on 2026-12-16: "USDC-SOL" with $70 of liquidity, "SOL-USDC" with $32K and 55 holders.
  const fake = assessToken({
    info: { holders: { count: 55, distribution_percentage: { top_10: '100.0001' } }, name: 'SOL-USDC', symbol: 'SOL-USDC' },
    market: { change24hPct: 0, liquidityUsd: 32_000, priceUsd: 1, volume24hUsd: 335_000 },
    mint: 'G557w7eM3TzJ8aQtWfKzDe5DrfYRWh65NRtZJ8EuAcJv',
  })
  assert.equal(fake.verdict, 'block')
  assert.equal(fake.headline.label, 'Fake USDC')
  assert.match(fake.flags[0].text, /real USDC is a different token \(EPjF…Dt1v\)/)
  assert.deepEqual(
    fake.flags.map((flag) => flag.code),
    ['impostor', 'liquidity', 'holders', 'few-holders', 'volume'],
  )
  assert.match(fake.flags.find((flag) => flag.code === 'holders').text, /hold 100% of/)

  // A listed token is never called a copy, whatever its symbol.
  const listed = assessToken({ info: { coingecko_coin_id: 'usd-coin', symbol: 'USDC' }, market: market(5e8), mint: 'other' })
  assert.notEqual(listed.verdict, 'block')
})

test('impersonation: whole words of the symbol, whole name only', () => {
  assert.equal(impersonated({ mint: 'x', symbol: 'USDC-SOL' })?.symbol, 'USDC')
  assert.equal(impersonated({ mint: 'x', symbol: '$WIF' })?.symbol, 'WIF')
  assert.equal(impersonated({ mint: 'x', symbol: 'wsol' })?.symbol, 'SOL')
  assert.equal(impersonated({ mint: 'x', name: 'Usdc', symbol: 'U$D' })?.symbol, 'USDC')
  assert.equal(impersonated({ mint: 'x', symbol: 'syrupUSDC' }), null)
  assert.equal(impersonated({ mint: 'x', symbol: 'JitoSOL2' }), null)
  assert.equal(impersonated({ mint: 'x', name: 'Ray of Light', symbol: 'ROL' }), null)
  // The real token is not a copy of itself.
  assert.equal(impersonated({ mint: USDC_MINT, symbol: 'USDC' }), null)
})

test('headline: the plain verdict a person reads first', () => {
  assert.equal(headline({ flags: [{ code: 'honeypot', level: 'block' }], known: false, verdict: 'block' }).label, 'Likely a scam')
  assert.equal(headline({ flags: [{ code: 'liquidity', level: 'block' }], known: false, verdict: 'block' }).label, 'High risk')
  const twoWarnings = [
    { code: 'mint', level: 'warn' },
    { code: 'holders', level: 'warn' },
  ]
  assert.equal(headline({ flags: twoWarnings, known: false, verdict: 'warn' }).label, 'Looks like a scam')
  assert.equal(headline({ flags: twoWarnings, known: true, verdict: 'warn' }).label, 'Be careful')
  assert.equal(headline({ flags: [], known: true, verdict: 'ok' }).label, 'Looks legitimate')
  assert.equal(headline({ flags: [], known: false, verdict: 'ok' }).label, 'No red flags found')
})

test('token check: SOL is always fine', () => {
  assert.equal(assessToken({ info: null, market: null, mint: SOL_MINT }).verdict, 'ok')
})

test('market comparison: positive deviation means the user gets less than market value', () => {
  // Pay 5 USDC, receive 0.0297 SOL at $165: 4.9005 USD of value, 1.99% below market.
  const result = compareWithMarket({
    inAmountRaw: '5000000',
    inDecimals: 6,
    inPriceUsd: 1,
    outAmountRaw: '29700000',
    outDecimals: 9,
    outPriceUsd: 165,
  })
  assert.equal(result.inValueUsd, 5)
  assert.ok(Math.abs(result.outValueUsd - 4.9005) < 1e-9)
  assert.ok(Math.abs(result.deviationPct - 1.99) < 1e-9)
})

test('usdToRaw rounds down and rejects nonsense', () => {
  assert.equal(usdToRaw(5, 1, 6), 5_000_000n)
  assert.equal(usdToRaw(5, 165, 9), 30_303_030n)
  assert.throws(() => usdToRaw(0, 1, 6))
  assert.throws(() => usdToRaw(5, 0, 6))
})

test('coingecko client: sends the key in the right header, parses prices, caches', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ headers: init.headers, url: String(url) })
    return new Response(
      JSON.stringify({
        data: {
          attributes: {
            h24_price_change_percentage: { [SOL_MINT]: '-1.5' },
            token_prices: { [SOL_MINT]: '165.2' },
            total_reserve_in_usd: { [SOL_MINT]: '1000000' },
          },
        },
      }),
      { status: 200 },
    )
  }
  const client = createCoinGecko({ apiKey: 'CG-test', cache: createCache(), fetchImpl, plan: 'pro' })
  const first = await client.tokenPrices([SOL_MINT, SKR_MINT])
  await client.tokenPrices([SOL_MINT, SKR_MINT])

  assert.equal(calls.length, 1, 'second call is served from cache')
  assert.ok(calls[0].url.startsWith('https://pro-api.coingecko.com/api/v3/onchain/simple/networks/solana/token_price/'))
  assert.equal(calls[0].headers['x-cg-pro-api-key'], 'CG-test')
  assert.deepEqual(first.get(SOL_MINT), {
    change24hPct: -1.5,
    liquidityUsd: 1_000_000,
    marketCapUsd: null,
    priceUsd: 165.2,
    volume24hUsd: null,
  })
  assert.equal(first.has(SKR_MINT), false, 'a token Coingecko did not price is absent, not zero')
})

test('coingecko client: plan-gated endpoints degrade to empty instead of failing the briefing', async () => {
  const fetchImpl = async () => new Response('{"error":"plan"}', { status: 401 })
  const client = createCoinGecko({ apiKey: 'CG-demo', cache: createCache(), fetchImpl, plan: 'demo' })
  assert.equal(await client.walletPnl('wallet'), null)
  assert.deepEqual(await client.coinInsights('solana'), [])
  await assert.rejects(() => client.tokenPrices([SOL_MINT]), /Coingecko 401/)
})
