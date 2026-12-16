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
