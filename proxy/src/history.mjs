import { getBriefing } from './briefing.mjs'

export const HISTORY_DAYS = 7
/** Holdings that get a real price history. The rest are small and are held at today's price. */
const MAX_TRACKED = 3
const MIN_SHARE_PCT = 5
const DAY_MS = 86_400_000

/**
 * Pure: what today's holdings were worth at each of the last daily closes.
 * It is not a record of past balances: the amounts are today's, only the prices move.
 * A holding with no usable candles stays flat at its current price.
 */
export function buildHistory({ holdings, closesByMint, totalUsd, now = new Date(), days = HISTORY_DAYS }) {
  const today = Math.floor(now.getTime() / DAY_MS)
  const points = Array.from({ length: days }, (_, index) => ({ day: today - (days - 1 - index), valueUsd: 0 }))
  const tracked = []

  for (const holding of holdings) {
    const closeByDay = new Map()
    for (const candle of closesByMint.get(holding.mint) ?? []) {
      if (candle.close > 0) closeByDay.set(Math.floor(candle.time / 86_400), candle.close)
    }
    const usable = closeByDay.size >= 2
    if (usable) tracked.push(holding.symbol)

    // A day with no candle (no trades) repeats the previous close; days before the first candle use the first one.
    const firstClose = usable ? closeByDay.get(Math.min(...closeByDay.keys())) : null
    let lastClose = null
    for (const point of points) {
      let price = holding.priceUsd
      if (usable) {
        if (closeByDay.has(point.day)) lastClose = closeByDay.get(point.day)
        price = lastClose ?? firstClose
      }
      point.valueUsd += holding.amount * price
    }
  }

  // The last point is "now": the same total the briefing shows.
  if (points.length > 0) points[points.length - 1].valueUsd = totalUsd

  return {
    points: points.map((point) => ({
      date: new Date(point.day * DAY_MS).toISOString().slice(0, 10),
      valueUsd: Math.round(point.valueUsd * 100) / 100,
    })),
    tracked,
  }
}

/** Pure: the few holdings worth a price history. Small ones would not move the line and cost API calls. */
export function holdingsToTrack(holdings) {
  return holdings
    .filter((holding) => !holding.isStable && holding.sharePct >= MIN_SHARE_PCT)
    .sort((a, b) => b.valueUsd - a.valueUsd)
    .slice(0, MAX_TRACKED)
}

/** Reads the wallet (through the briefing, so both share one cache) and Coingecko's daily candles. */
export async function getHistory(deps, wallet) {
  const key = `history:${wallet}`
  const cached = deps.cache.get(key)
  if (cached) return cached

  const briefing = await getBriefing(deps, wallet)
  const closesByMint = new Map()
  let failed = 0
  // One at a time: this endpoint is the first to run into Coingecko's per-minute limit.
  for (const holding of holdingsToTrack(briefing.holdings)) {
    try {
      closesByMint.set(holding.mint, await deps.coingecko.tokenDailyCloses(holding.mint, HISTORY_DAYS))
    } catch {
      // One token without a chart must not cost the whole wallet its history.
      failed += 1
      closesByMint.set(holding.mint, [])
    }
  }
  const history = buildHistory({ closesByMint, holdings: briefing.holdings, totalUsd: briefing.totalUsd })
  const result = {
    asOf: briefing.asOf,
    attribution: 'Data provided by CoinGecko',
    basis: 'current-holdings',
    days: HISTORY_DAYS,
    // True when a price history could not be read this time (rate limit, timeout): worth asking again soon.
    partial: failed > 0,
    points: history.points,
    tracked: history.tracked,
    wallet,
  }
  // Daily closes barely change, so a complete answer is kept for a while. A partial one is tried again soon.
  deps.cache.set(key, result, failed > 0 ? 15_000 : 10 * 60_000)
  return result
}
