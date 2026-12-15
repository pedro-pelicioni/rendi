/** Pure rules for the daily buy: when it is due, the streak, and how the buys so far are doing. */

export interface Plan {
  amountUsd: number
  buyMint: string
  buyName: string
  buySymbol: string
  enabled: boolean
  hour: number
  minute: number
  payMint: string
  paySymbol: string
}

export interface Fill {
  /** Local calendar day of the buy, YYYY-MM-DD. */
  date: string
  buyMint: string
  buySymbol: string
  /** Dollars paid, priced by Coingecko at signing time. */
  paidUsd: number
  /** Tokens received, read from the confirmed transaction when possible. */
  received: number
  signature: string
}

export function dateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function dayNumber(key: string) {
  const [year, month, day] = key.split('-').map(Number)
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000)
}

export function hasFillOn(fills: Fill[], day: string) {
  return fills.some((fill) => fill.date === day)
}

/** The buy is due once the chosen time has passed and nothing was signed today. */
export function isDue(plan: Plan | null, fills: Fill[], now: Date) {
  if (!plan?.enabled) return false
  if (hasFillOn(fills, dateKey(now))) return false
  return now.getHours() * 60 + now.getMinutes() >= plan.hour * 60 + plan.minute
}

/**
 * Consecutive days with a signed buy, counted back from today (or yesterday, so the streak is not
 * shown as lost before today's buy is due). With `graceDay` (Seeker Genesis Token holders) one missed
 * day inside any 7-day stretch does not break the streak.
 */
export function computeStreak(fills: Fill[], now: Date, { graceDay = false } = {}) {
  const days = [...new Set(fills.map((fill) => dayNumber(fill.date)))].sort((a, b) => b - a)
  if (days.length === 0) return 0
  const today = dayNumber(dateKey(now))
  const allowedLag = graceDay ? 2 : 1
  if (today - days[0] > allowedLag) return 0

  let streak = 1
  let lastGraceAt: number | null = null
  for (let i = 1; i < days.length; i++) {
    const gap = days[i - 1] - days[i]
    if (gap === 1) {
      streak++
      continue
    }
    const graceAvailable = graceDay && (lastGraceAt === null || lastGraceAt - days[i] >= 7)
    if (gap === 2 && graceAvailable) {
      lastGraceAt = days[i]
      streak++
      continue
    }
    break
  }
  return streak
}

export interface FillSummary {
  avgPriceUsd: number
  buys: number
  investedUsd: number
  pnlPct: number | null
  pnlUsd: number | null
  tokens: number
  valueUsd: number | null
}

/** What the buys of one token cost and what they are worth at Coingecko's current price. */
export function summarizeFills(fills: Fill[], buyMint: string, currentPriceUsd: number | null): FillSummary | null {
  const own = fills.filter((fill) => fill.buyMint === buyMint && fill.received > 0)
  if (own.length === 0) return null
  const investedUsd = own.reduce((total, fill) => total + fill.paidUsd, 0)
  const tokens = own.reduce((total, fill) => total + fill.received, 0)
  const valueUsd = currentPriceUsd === null ? null : tokens * currentPriceUsd
  const pnlUsd = valueUsd === null ? null : valueUsd - investedUsd
  return {
    avgPriceUsd: investedUsd / tokens,
    buys: own.length,
    investedUsd,
    pnlPct: pnlUsd === null || investedUsd === 0 ? null : (pnlUsd / investedUsd) * 100,
    pnlUsd,
    tokens,
    valueUsd,
  }
}
