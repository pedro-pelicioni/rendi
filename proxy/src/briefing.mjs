import { signedPct, signedUsd, usd } from './format.mjs'
import { PAY_WITH, SOL_MINT, STABLE_MINTS, TARGETS } from './tokens.mjs'

/** Below this much pooled liquidity a quoted price is not something you could actually sell at. */
export const MIN_LIQUIDITY_USD = 1_000
/**
 * Mints priced per briefing: five calls on a paid plan (100 per call), three on Demo (30 per call),
 * two when the server has no key and reads the public endpoints.
 */
const MAX_MINTS = { demo: 90, pro: 500, public: 60 }
/** Priced first, in this order: what every buy is paid with, then the daily-buy list. */
const PRICED_FIRST = [
  ...new Set([SOL_MINT, ...STABLE_MINTS, ...PAY_WITH.map((token) => token.mint), ...TARGETS.map((token) => token.mint)]),
]

/**
 * Pure: the order holdings are priced in. When a wallet holds more tokens than one briefing prices,
 * or the rate limit cuts the list short, SOL, the stablecoins and the daily-buy tokens are never the
 * ones left out.
 */
export function orderForPricing(holdings) {
  const rank = new Map(PRICED_FIRST.map((mint, index) => [mint, index]))
  return holdings
    .map((holding, index) => ({ holding, index, rank: rank.get(holding.mint) ?? PRICED_FIRST.length }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((item) => item.holding)
}
const MAX_METADATA = 60
const INSIGHT_MAX_AGE_MS = 72 * 60 * 60_000

/**
 * Pure: turns chain balances and Coingecko market data into the morning briefing.
 * Every sentence is built from the numbers in the same object, never by a language model.
 */
export function buildBriefing({ wallet, holdings, prices, metadata, pnl = null, insights = [], now = new Date(), truncated = false }) {
  const rows = []
  const illiquid = []
  let unpricedCount = 0

  const pnlByMint = new Map((pnl?.token_stats ?? []).map((stat) => [stat.address, stat]))

  for (const holding of holdings) {
    const market = prices.get(holding.mint)
    const meta = metadata.get(holding.mint) ?? {}
    if (!market) {
      unpricedCount++
      continue
    }
    const valueUsd = holding.amount * market.priceUsd
    if (valueUsd < 0.01) continue
    const change24hPct = market.change24hPct ?? 0
    const previousValueUsd = valueUsd / (1 + change24hPct / 100)
    const stat = pnlByMint.get(holding.mint)
    const avgBuyPriceUsd = num(stat?.average_buy_price_usd)
    const row = {
      amount: holding.amount,
      avgBuyPriceUsd,
      change24hPct,
      change24hUsd: valueUsd - previousValueUsd,
      // SOL's token record points at the wrapped coin; market notes are filed under the coin itself.
      coingeckoCoinId: holding.mint === SOL_MINT ? 'solana' : (meta.coingeckoCoinId ?? null),
      decimals: holding.decimals,
      imageUrl: meta.imageUrl ?? null,
      isStable: STABLE_MINTS.has(holding.mint),
      liquidityUsd: market.liquidityUsd,
      mint: holding.mint,
      name: holding.mint === SOL_MINT ? 'Solana' : (meta.name ?? 'Unknown token'),
      native: holding.native,
      priceUsd: market.priceUsd,
      symbol: holding.mint === SOL_MINT ? 'SOL' : (meta.symbol ?? holding.mint.slice(0, 4)),
      unrealizedPnlUsd: believablePnl({
        amount: holding.amount,
        avgBuyPriceUsd,
        priceUsd: market.priceUsd,
        unrealizedUsd: num(stat?.unrealized_pnl_usd),
      }),
      valueUsd,
    }
    const liquid = holding.mint === SOL_MINT || (market.liquidityUsd ?? 0) >= MIN_LIQUIDITY_USD
    if (liquid) rows.push(row)
    else illiquid.push(row)
  }

  rows.sort((a, b) => b.valueUsd - a.valueUsd)
  const totalUsd = sum(rows, (row) => row.valueUsd)
  const change24hUsd = sum(rows, (row) => row.change24hUsd)
  const previousTotal = totalUsd - change24hUsd
  const change24hPct = previousTotal > 0 ? (change24hUsd / previousTotal) * 100 : 0
  for (const row of rows) row.sharePct = totalUsd > 0 ? (row.valueUsd / totalUsd) * 100 : 0

  const movers = rows
    .filter((row) => !row.isStable && Math.abs(row.change24hUsd) >= 0.01)
    .sort((a, b) => Math.abs(b.change24hUsd) - Math.abs(a.change24hUsd))
    .slice(0, 3)
  const idleStableUsd = sum(rows.filter((row) => row.isStable), (row) => row.valueUsd)
  const top = rows.find((row) => !row.isStable)
  const concentration = top && top.sharePct >= 50 && rows.length > 1 ? { sharePct: top.sharePct, symbol: top.symbol } : null
  const illiquidUsd = sum(illiquid, (row) => row.valueUsd)
  // Profit and loss is summed over the positions counted above, never taken from the wallet-wide total:
  // that total also adds up fake and unsellable tokens.
  const invested = rows.filter((row) => !row.isStable)
  const tracked = invested.filter((row) => row.unrealizedPnlUsd !== null)
  const pnlSummary =
    tracked.length > 0
      ? {
          positions: tracked.length,
          realizedUsd: sum(tracked, (row) => num(pnlByMint.get(row.mint)?.realized_pnl_usd) ?? 0),
          unrealizedUsd: sum(tracked, (row) => row.unrealizedPnlUsd),
        }
      : null

  const lines = []
  let headline
  if (totalUsd < 0.01) {
    headline = 'Your wallet is empty. Add SOL or USDC to get started.'
  } else if (Math.abs(change24hPct) < 0.05) {
    headline = `Your wallet is worth ${usd(totalUsd)}, about the same as yesterday.`
  } else {
    const direction = change24hUsd >= 0 ? 'up' : 'down'
    headline = `Your wallet is worth ${usd(totalUsd)}, ${direction} ${usd(change24hUsd)} (${signedPct(change24hPct)}) in 24 hours.`
  }
  if (movers[0]) {
    lines.push(`${movers[0].symbol} moved it most: ${signedUsd(movers[0].change24hUsd)} (${signedPct(movers[0].change24hPct)}).`)
  }
  if (concentration) lines.push(`${concentration.symbol} is ${concentration.sharePct.toFixed(0)}% of your wallet.`)
  if (idleStableUsd >= 1) lines.push(`${usd(idleStableUsd)} in stablecoins is not invested.`)
  if (pnlSummary && Math.abs(pnlSummary.unrealizedUsd) >= 1) {
    const direction = pnlSummary.unrealizedUsd >= 0 ? 'up' : 'down'
    const amount = usd(Math.abs(pnlSummary.unrealizedUsd))
    const subject =
      tracked.length === invested.length
        ? 'Your open positions are'
        : tracked.length === 1
          ? `${tracked[0].symbol} is`
          : `${tracked.length} of your positions are`
    lines.push(`${subject} ${direction} ${amount} against what you paid.`)
  }
  if (illiquidUsd >= 1) {
    const count = illiquid.length
    lines.push(`${count} token${count === 1 ? '' : 's'} with almost no liquidity ${count === 1 ? 'is' : 'are'} not counted above.`)
  }

  const cutoff = now.getTime() - INSIGHT_MAX_AGE_MS
  const freshInsights = insights.filter((insight) => Date.parse(insight.postedAt) >= cutoff).slice(0, 3)

  return {
    asOf: now.toISOString(),
    attribution: 'Data provided by CoinGecko',
    change24hPct,
    change24hUsd,
    concentration,
    headline,
    holdings: rows,
    idleStableUsd,
    illiquid: { count: illiquid.length, tokens: illiquid.slice(0, 20), valueUsd: illiquidUsd },
    insights: freshInsights,
    lines,
    movers: movers.map(({ change24hPct, change24hUsd, mint, symbol }) => ({ change24hPct, change24hUsd, mint, symbol })),
    notification: {
      body: [headline, ...lines.slice(0, 2)].join(' '),
      title:
        totalUsd < 0.01
          ? 'Good morning'
          : `Good morning · ${usd(totalUsd)} (${signedPct(change24hPct)})`,
    },
    pnl: pnlSummary,
    totalUsd,
    truncated,
    unpricedCount,
    wallet,
  }
}

/** Reads the chain and Coingecko, then builds the briefing. */
export async function getBriefing({ cache, coingecko, solana }, wallet) {
  return cache.wrap(`briefing:${wallet}`, 30_000, async () => {
    const all = orderForPricing(await solana.walletHoldings(wallet))
    const maxMints = MAX_MINTS[coingecko.keyless ? 'public' : coingecko.plan] ?? MAX_MINTS.demo
    const asked = all.length > maxMints ? all.slice(0, maxMints) : all

    const [prices, pnl] = await Promise.all([
      coingecko.tokenPrices(
        asked.map((holding) => holding.mint),
        { partialOk: true },
      ),
      coingecko.walletPnl(wallet),
    ])
    // Tokens that were not asked about (too many, or the rate limit cut the list) are left out and said so,
    // not reported as having no market price.
    const skipped = new Set(prices.skipped ?? [])
    const holdings = asked.filter((holding) => !skipped.has(holding.mint))
    const truncated = holdings.length < all.length

    // Names and logos only for what is worth showing: wallets full of airdropped spam would burn the rate limit.
    const worthShowing = holdings
      .map((holding) => ({ mint: holding.mint, valueUsd: holding.amount * (prices.get(holding.mint)?.priceUsd ?? 0) }))
      .filter((item) => item.valueUsd >= 0.01)
      .sort((a, b) => b.valueUsd - a.valueUsd)
      .slice(0, MAX_METADATA)
      .map((item) => item.mint)
    const metadata = await coingecko.tokenMetadata(worthShowing)

    const draft = buildBriefing({ holdings, metadata, pnl, prices, truncated, wallet })
    const insights = await collectInsights(coingecko, draft)
    return insights.length ? buildBriefing({ holdings, insights, metadata, pnl, prices, truncated, wallet }) : draft
  })
}

/** Coin Insights for the two tokens that moved the wallet most, so the "why" comes from Coingecko. */
async function collectInsights(coingecko, briefing) {
  const byMint = new Map(briefing.holdings.map((row) => [row.mint, row]))
  const targets = briefing.movers
    .map((mover) => byMint.get(mover.mint))
    .filter((row) => row?.coingeckoCoinId)
    .slice(0, 2)
  const lists = await Promise.all(
    targets.map(async (row) => {
      const items = await coingecko.coinInsights(row.coingeckoCoinId)
      return items.map((item) => ({
        coinId: row.coingeckoCoinId,
        description: item.description ?? '',
        postedAt: item.posted_at ?? null,
        symbol: row.symbol,
        title: item.title ?? '',
      }))
    }),
  )
  return lists.flat().filter((insight) => insight.title && insight.postedAt)
}

/**
 * Pure: a holding's unrealized profit or loss, or null when the figure cannot be about this holding.
 * Coingecko works it out from the wallet's trades. Tokens that came in or left by transfer, and wallets
 * that trade all day, leave it following a different balance from the one in the wallet. The check: had
 * the whole holding been bought at the average buy price, the result would be `whole`; a real figure
 * covers at most that many tokens, so it lies between zero and `whole`. The slack allows for the two
 * numbers being read a few minutes apart.
 */
export function believablePnl({ amount, avgBuyPriceUsd, priceUsd, unrealizedUsd }) {
  if (unrealizedUsd === null || avgBuyPriceUsd === null || avgBuyPriceUsd < 0) return null
  const whole = (priceUsd - avgBuyPriceUsd) * amount
  const slack = 0.02 * amount * priceUsd + 0.01
  return unrealizedUsd >= Math.min(0, whole) - slack && unrealizedUsd <= Math.max(0, whole) + slack ? unrealizedUsd : null
}

function sum(list, pick) {
  return list.reduce((total, item) => total + pick(item), 0)
}

function num(value) {
  if (value === null || value === undefined) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}
