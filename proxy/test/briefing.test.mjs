import assert from 'node:assert/strict'
import { test } from 'node:test'

import { believablePnl, buildBriefing } from '../src/briefing.mjs'
import { mergeHoldings } from '../src/solana.mjs'
import { SOL_MINT, USDC_MINT } from '../src/tokens.mjs'

const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'
const RUG = 'RugRugRugRugRugRugRugRugRugRugRugRugRugRugR'

function market(priceUsd, change24hPct, liquidityUsd) {
  return { change24hPct, liquidityUsd, marketCapUsd: null, priceUsd, volume24hUsd: null }
}

test('totals, 24h change and movers come from balances and prices', () => {
  const briefing = buildBriefing({
    holdings: [
      { amount: 2, decimals: 9, mint: SOL_MINT, native: true },
      { amount: 100, decimals: 6, mint: USDC_MINT, native: false },
    ],
    metadata: new Map([[USDC_MINT, { name: 'USD Coin', symbol: 'USDC' }]]),
    now: new Date('2026-12-14T08:00:00Z'),
    prices: new Map([
      [SOL_MINT, market(110, 10, 5e8)],
      [USDC_MINT, market(1, 0, 9e8)],
    ]),
    wallet: 'wallet',
  })

  assert.equal(briefing.totalUsd, 320)
  // 2 SOL were worth 200 yesterday and 220 today.
  assert.ok(Math.abs(briefing.change24hUsd - 20) < 1e-9)
  assert.ok(Math.abs(briefing.change24hPct - (20 / 300) * 100) < 1e-9)
  assert.equal(briefing.movers[0].symbol, 'SOL')
  assert.equal(briefing.idleStableUsd, 100)
  assert.equal(briefing.headline, 'Your wallet is worth $320.00, up $20.00 (+6.7%) in 24 hours.')
  assert.deepEqual(briefing.lines, [
    'SOL moved it most: +$20.00 (+10%).',
    'SOL is 69% of your wallet.',
    '$100.00 in stablecoins is not invested.',
  ])
  assert.equal(briefing.notification.title, 'Good morning · $320.00 (+6.7%)')
})

test('tokens with almost no liquidity are not counted in the total', () => {
  const briefing = buildBriefing({
    holdings: [
      { amount: 1, decimals: 9, mint: SOL_MINT, native: true },
      { amount: 1_000_000, decimals: 6, mint: RUG, native: false },
    ],
    metadata: new Map([[RUG, { name: 'Rug', symbol: 'RUG' }]]),
    prices: new Map([
      [SOL_MINT, market(100, 0, 5e8)],
      [RUG, market(0.05, 400, 120)],
    ]),
    wallet: 'wallet',
  })

  assert.equal(briefing.totalUsd, 100)
  assert.equal(briefing.illiquid.count, 1)
  assert.equal(briefing.illiquid.valueUsd, 50_000)
  assert.equal(briefing.lines.at(-1), '1 token with almost no liquidity is not counted above.')
})

test('tokens Coingecko cannot price are reported, not guessed', () => {
  const briefing = buildBriefing({
    holdings: [
      { amount: 1, decimals: 9, mint: SOL_MINT, native: true },
      { amount: 5, decimals: 5, mint: BONK, native: false },
    ],
    metadata: new Map(),
    prices: new Map([[SOL_MINT, market(100, 0, 5e8)]]),
    wallet: 'wallet',
  })
  assert.equal(briefing.unpricedCount, 1)
  assert.equal(briefing.holdings.length, 1)
})

test('empty wallet', () => {
  const briefing = buildBriefing({
    holdings: [{ amount: 0, decimals: 9, mint: SOL_MINT, native: true }],
    metadata: new Map(),
    prices: new Map([[SOL_MINT, market(100, 1, 5e8)]]),
    wallet: 'wallet',
  })
  assert.equal(briefing.totalUsd, 0)
  assert.equal(briefing.headline, 'Your wallet is empty. Add SOL or USDC to get started.')
  assert.equal(briefing.notification.title, 'Good morning')
})

test('wallet PnL adds cost basis and an open-positions line', () => {
  const briefing = buildBriefing({
    holdings: [{ amount: 10, decimals: 5, mint: BONK, native: false }],
    metadata: new Map([[BONK, { symbol: 'BONK' }]]),
    pnl: {
      token_stats: [{ address: BONK, average_buy_price_usd: '4', unrealized_pnl_usd: '-15.5' }],
      total_realized_pnl_usd: '3',
      total_unrealized_pnl_usd: '-15.5',
    },
    prices: new Map([[BONK, market(2.45, -1, 4e6)]]),
    wallet: 'wallet',
  })
  assert.equal(briefing.holdings[0].avgBuyPriceUsd, 4)
  assert.deepEqual(briefing.pnl, { positions: 1, realizedUsd: 0, unrealizedUsd: -15.5 })
  assert.ok(briefing.lines.includes('Your open positions are down $15.50 against what you paid.'))
})

test('PnL that cannot be about the holding is dropped, and the wallet-wide total is never used', () => {
  const HYPE = 'Hype1111111111111111111111111111111111111111'
  const briefing = buildBriefing({
    holdings: [
      { amount: 2, decimals: 9, mint: SOL_MINT, native: true },
      { amount: 2, decimals: 6, mint: HYPE, native: false },
      { amount: 10, decimals: 5, mint: BONK, native: false },
    ],
    metadata: new Map([
      [HYPE, { symbol: 'HYPE' }],
      [BONK, { symbol: 'BONK' }],
    ]),
    pnl: {
      token_stats: [
        // A $60 position cannot be $95,731 in profit: Coingecko is following another balance.
        { address: HYPE, average_buy_price_usd: '49.9', realized_pnl_usd: '9000000', unrealized_pnl_usd: '95731.8' },
        { address: BONK, average_buy_price_usd: '4', realized_pnl_usd: '2', unrealized_pnl_usd: '-15.5' },
      ],
      total_realized_pnl_usd: '283844921.4',
      total_unrealized_pnl_usd: '-30888684.8',
    },
    prices: new Map([
      [SOL_MINT, market(100, 0, 5e8)],
      [HYPE, market(30, 0, 3e6)],
      [BONK, market(2.45, 0, 4e6)],
    ]),
    wallet: 'wallet',
  })
  const hype = briefing.holdings.find((row) => row.symbol === 'HYPE')
  assert.equal(hype.unrealizedPnlUsd, null)
  assert.equal(hype.avgBuyPriceUsd, 49.9)
  assert.deepEqual(briefing.pnl, { positions: 1, realizedUsd: 2, unrealizedUsd: -15.5 })
  assert.ok(briefing.lines.includes('BONK is down $15.50 against what you paid.'))
  assert.ok(!briefing.lines.some((line) => line.includes('30,888')))
})

test('stablecoins are not open positions, so their PnL is left out of the line', () => {
  const briefing = buildBriefing({
    holdings: [{ amount: 1000, decimals: 6, mint: USDC_MINT, native: false }],
    metadata: new Map([[USDC_MINT, { symbol: 'USDC' }]]),
    pnl: { token_stats: [{ address: USDC_MINT, average_buy_price_usd: '1.01', unrealized_pnl_usd: '-10' }] },
    prices: new Map([[USDC_MINT, market(1, 0, 9e8)]]),
    wallet: 'wallet',
  })
  assert.equal(briefing.pnl, null)
  assert.ok(!briefing.lines.some((line) => line.includes('against what you paid')))
})

test('believablePnl keeps a figure that fits the holding and drops one that cannot', () => {
  // Bought 10 at $4, now $2.45: the whole holding is down $15.50.
  assert.equal(believablePnl({ amount: 10, avgBuyPriceUsd: 4, priceUsd: 2.45, unrealizedUsd: -15.5 }), -15.5)
  // Half of it was bought, the rest arrived by transfer: still inside the range.
  assert.equal(believablePnl({ amount: 10, avgBuyPriceUsd: 4, priceUsd: 2.45, unrealizedUsd: -7.75 }), -7.75)
  // A loss larger than the whole holding could make, a gain on a losing position, a gain above its value.
  assert.equal(believablePnl({ amount: 10, avgBuyPriceUsd: 4, priceUsd: 2.45, unrealizedUsd: -1_000_000 }), null)
  assert.equal(believablePnl({ amount: 10, avgBuyPriceUsd: 4, priceUsd: 2.45, unrealizedUsd: 50 }), null)
  assert.equal(believablePnl({ amount: 2, avgBuyPriceUsd: 49.9, priceUsd: 30, unrealizedUsd: 95_731 }), null)
  // Nothing to check against.
  assert.equal(believablePnl({ amount: 10, avgBuyPriceUsd: null, priceUsd: 2.45, unrealizedUsd: -15.5 }), null)
  assert.equal(believablePnl({ amount: 10, avgBuyPriceUsd: 4, priceUsd: 2.45, unrealizedUsd: null }), null)
})

test('only recent insights are kept', () => {
  const briefing = buildBriefing({
    holdings: [{ amount: 1, decimals: 9, mint: SOL_MINT, native: true }],
    insights: [
      { coinId: 'solana', description: 'd', postedAt: '2026-12-13T20:00:00Z', symbol: 'SOL', title: 'Fresh' },
      { coinId: 'solana', description: 'd', postedAt: '2026-11-01T20:00:00Z', symbol: 'SOL', title: 'Stale' },
    ],
    metadata: new Map(),
    now: new Date('2026-12-14T08:00:00Z'),
    prices: new Map([[SOL_MINT, market(100, 2, 5e8)]]),
    wallet: 'wallet',
  })
  assert.deepEqual(briefing.insights.map((insight) => insight.title), ['Fresh'])
})

test('mergeHoldings sums accounts per mint and drops NFTs and empty accounts', () => {
  const account = (mint, uiAmountString, decimals) => ({
    account: { data: { parsed: { info: { mint, tokenAmount: { decimals, uiAmountString } } } } },
  })
  const holdings = mergeHoldings(1_500_000_000, [
    account(USDC_MINT, '10.5', 6),
    account(USDC_MINT, '1.5', 6),
    account(SOL_MINT, '0.5', 9),
    account('NftMint1111111111111111111111111111111111111', '1', 0),
    account(BONK, '0', 5),
  ])
  assert.deepEqual(holdings, [
    { amount: 2, decimals: 9, mint: SOL_MINT, native: true },
    { amount: 12, decimals: 6, mint: USDC_MINT, native: false },
  ])
})
