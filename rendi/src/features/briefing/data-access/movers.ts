import type { BriefingHolding } from '@/features/shared/data-access/api'

type Mover = Pick<BriefingHolding, 'change24hPct' | 'change24hUsd' | 'mint' | 'symbol'>

/**
 * The holdings that moved the wallet's value most in the last 24 hours, biggest first, so the change under the
 * balance always says which tokens made it. Moves under a cent are left out.
 */
export function topMovers<T extends Mover>(holdings: T[], count = 2): T[] {
  return holdings
    .filter((holding) => Math.abs(holding.change24hUsd) >= 0.01)
    .sort((a, b) => Math.abs(b.change24hUsd) - Math.abs(a.change24hUsd))
    .slice(0, count)
}

function pct(value: number) {
  const abs = Math.abs(value)
  return `${abs.toFixed(abs >= 10 ? 0 : 1)}%`
}

/**
 * Pure: why the wallet moved, in words, naming each token with its own price move ("Because SOL fell 3.0%.").
 * Only tokens that pushed the same way as the whole wallet are named, so "because" is always true; a token's
 * percentage is its price, never the wallet's, which is why it always sits beside the token's name.
 */
export function moveCause(change24hUsd: number, holdings: Mover[], count = 2): string | null {
  if (Math.abs(change24hUsd) < 0.01) return null
  const causes = topMovers(holdings, holdings.length)
    .filter((holding) => Math.sign(holding.change24hUsd) === Math.sign(change24hUsd))
    .slice(0, count)
  if (causes.length === 0) return null
  const parts = causes.map(
    (holding) => `${holding.symbol} ${holding.change24hPct < 0 ? 'fell' : 'rose'} ${pct(holding.change24hPct)}`,
  )
  return `Because ${parts.join(' and ')}.`
}
