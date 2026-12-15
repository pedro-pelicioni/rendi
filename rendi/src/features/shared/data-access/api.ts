import { PROXY_URL } from '@/features/shared/data-access/config'
import type { TokenFlag } from '@/features/review/data-access/verdict'

export interface BriefingHolding {
  amount: number
  avgBuyPriceUsd: number | null
  change24hPct: number
  change24hUsd: number
  imageUrl: string | null
  isStable: boolean
  liquidityUsd: number | null
  mint: string
  name: string
  priceUsd: number
  sharePct: number
  symbol: string
  unrealizedPnlUsd: number | null
  valueUsd: number
}

export interface BriefingInsight {
  coinId: string
  description: string
  postedAt: string
  symbol: string
  title: string
}

export interface Briefing {
  asOf: string
  attribution: string
  change24hPct: number
  change24hUsd: number
  headline: string
  holdings: BriefingHolding[]
  idleStableUsd: number
  illiquid: { count: number; valueUsd: number }
  insights: BriefingInsight[]
  lines: string[]
  notification: { body: string; title: string }
  pnl: { realizedUsd: number | null; unrealizedUsd: number | null } | null
  totalUsd: number
  truncated: boolean
  unpricedCount: number
  wallet: string
}

export interface Target {
  change24hPct?: number | null
  decimals: number
  kind: 'crypto' | 'seeker' | 'stock'
  liquidityUsd?: number | null
  mint: string
  name: string
  priceUsd?: number
  symbol: string
}

export interface PayToken {
  decimals: number
  mint: string
  name: string
  symbol: string
}

export interface TargetsResponse {
  attribution: string
  payWith: PayToken[]
  targets: Target[]
}

export interface TokenCheck {
  change24hPct: number | null
  decimals: number | null
  flags: TokenFlag[]
  gtScore: number | null
  holders: { count: number | null; top10Pct: number | null } | null
  imageUrl: string | null
  liquidityUsd: number | null
  mint: string
  name: string | null
  priceUsd: number | null
  symbol: string | null
  verdict: 'block' | 'ok' | 'warn'
}

export interface Quote {
  asOf: string
  attribution: string
  input: { decimals: number; mint: string; priceUsd: number; symbol: string | null }
  lastValidBlockHeight: number | null
  output: {
    change24hPct: number | null
    check: { flags: TokenFlag[]; verdict: 'block' | 'ok' | 'warn' }
    decimals: number
    liquidityUsd: number | null
    mint: string
    priceUsd: number
    symbol: string | null
  }
  quote: {
    inAmount: string
    minOutAmount: string
    outAmount: string
    priceImpactPct: number
    route: string[]
    slippageBps: number
  }
  reference: { deviationPct: number; inValueUsd: number; outValueUsd: number }
  /** Unsigned transaction, base64. */
  transaction: string
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

async function get<T>(path: string, params: Record<string, number | string> = {}): Promise<T> {
  const query = Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
  let response: Response
  try {
    response = await fetch(`${PROXY_URL}${path}${query ? `?${query}` : ''}`, {
      headers: { accept: 'application/json' },
    })
  } catch {
    throw new ApiError('Could not reach the Rendi server. Check your connection.', 'network', 0)
  }
  const json = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null
  if (!response.ok || !json) {
    throw new ApiError(
      json?.error?.message ?? `Server error (${response.status}).`,
      json?.error?.code ?? 'server',
      response.status,
    )
  }
  return json as T
}

export const api = {
  briefing: (wallet: string) => get<Briefing>('/v1/briefing', { wallet }),
  quote: (params: { amountUsd: number; inputMint: string; outputMint: string; wallet: string }) =>
    get<Quote>('/v1/quote', params),
  targets: () => get<TargetsResponse>('/v1/targets'),
  tokenCheck: (mint: string) => get<TokenCheck>(`/v1/token/${mint}`),
}
