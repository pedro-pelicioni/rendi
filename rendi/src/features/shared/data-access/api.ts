import { atom } from 'nanostores'

import type { AskTurn } from '@/features/ask/data-access/ask-logic'
import { PROXY_URL } from '@/features/shared/data-access/config'
import type { ProfileId, YieldRisk } from '@/features/investor/data-access/investor-profile'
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
  imageUrl?: string | null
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

/** One place idle money can earn, ranked by the server for an investor profile. */
export interface YieldPool {
  apy: number
  apyBase: number
  apyReward: number
  /** The token deposited: USDC, USDT, PYUSD or SOL. */
  asset: string
  assetMint: string
  /** Set when Rendi can buy this as the daily buy (JitoSOL). */
  buyMint: string | null
  /** Set when Rendi can build the deposit itself, through Pods, for the person's wallet to sign. */
  deposit: PoolDeposit | null
  /** The market or vault name, or "Earn" and "Liquid staking". */
  detail: string
  id: string
  imageUrl: string | null
  project: string
  risk: YieldRisk
  /** What you hold while it earns. */
  symbol: string
  tvlUsd: number
  /** The pool's page on DefiLlama. */
  url: string
  why: string
}

export interface PoolDeposit {
  /** Most dollars one deposit may move for now. */
  maxUsd: number
  strategyId: string
  via: string
}

export interface EarnTransaction {
  action: 'lend' | 'withdraw'
  amount: string
  amountRaw: string
  asOf: string
  asset: string
  assetMint: string
  decimals: number
  /** Pods' fee, in the token's smallest unit. */
  feeCharged: string
  strategyId: string
  /** Unsigned, base64. */
  transaction: string
  via: string
}

export interface Yields {
  asOf: string
  attribution: string
  pick: string | null
  pools: YieldPool[]
  profile: ProfileId
}

export interface TokenHeadline {
  label: string
  text: string
  tone: 'danger' | 'neutral' | 'ok' | 'warn'
}

export interface TokenCheck {
  change24hPct: number | null
  decimals: number | null
  flags: TokenFlag[]
  gtScore: number | null
  /** The plain verdict shown first. Older servers do not send it. */
  headline?: TokenHeadline | null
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

export interface WalletHistory {
  asOf: string
  attribution: string
  /** The amounts are today's; only the prices move. */
  basis: 'current-holdings'
  days: number
  /** True when a price history could not be read this time. Older servers do not send it. */
  partial?: boolean
  points: { date: string; valueUsd: number }[]
  tracked: string[]
  wallet: string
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

/** True while a request has been waiting long enough that the server is probably starting up. */
export const $serverWaking = atom(false)

const SLOW_AFTER_MS = 4_000
const ATTEMPT_TIMEOUT_MS = 70_000
const RETRY_DELAYS_MS = [3_000, 8_000]
let slowRequests = 0

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function get<T>(path: string, params: Record<string, number | string> = {}): Promise<T> {
  const query = Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
  const url = `${PROXY_URL}${path}${query ? `?${query}` : ''}`

  let markedSlow = false
  const slowTimer = setTimeout(() => {
    markedSlow = true
    slowRequests += 1
    $serverWaking.set(true)
  }, SLOW_AFTER_MS)

  try {
    // A sleeping server answers 502/503 or drops the connection while it starts, so those are retried.
    for (let attempt = 0; ; attempt += 1) {
      const canRetry = attempt < RETRY_DELAYS_MS.length
      let response: Response
      // AbortSignal.timeout is not available in every React Native runtime, so the timer is explicit.
      const abort = new AbortController()
      const attemptTimer = setTimeout(() => abort.abort(), ATTEMPT_TIMEOUT_MS)
      try {
        response = await fetch(url, { headers: { accept: 'application/json' }, signal: abort.signal })
      } catch {
        if (canRetry) {
          await wait(RETRY_DELAYS_MS[attempt])
          continue
        }
        throw new ApiError('Could not reach the Rendi server. Check your connection.', 'network', 0)
      } finally {
        clearTimeout(attemptTimer)
      }
      if ([502, 503, 504].includes(response.status) && canRetry) {
        await wait(RETRY_DELAYS_MS[attempt])
        continue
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
  } finally {
    clearTimeout(slowTimer)
    if (markedSlow) {
      slowRequests -= 1
      if (slowRequests === 0) $serverWaking.set(false)
    }
  }
}

/**
 * A question for the server. Sent again only when no answer arrived at all; a server error is shown, never
 * retried, so one question is never asked twice.
 */
async function post<T>(path: string, body: unknown): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const abort = new AbortController()
    const attemptTimer = setTimeout(() => abort.abort(), ATTEMPT_TIMEOUT_MS)
    let response: Response
    try {
      response = await fetch(`${PROXY_URL}${path}`, {
        body: JSON.stringify(body),
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        method: 'POST',
        signal: abort.signal,
      })
    } catch {
      if (attempt === 0) {
        await wait(RETRY_DELAYS_MS[0])
        continue
      }
      throw new ApiError('Could not reach the Rendi server. Check your connection.', 'network', 0)
    } finally {
      clearTimeout(attemptTimer)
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
}

/** What the app tells Ren about the game: numbers and short words only. */
export interface AskGame {
  achievements: string[]
  buys: number
  level: number
  planToken: string | null
  profileName: string | null
  refused: number
  streakDays: number
  title: string
  vault: { daysKept: number; keyPaidBackPct: number; open: boolean; principalUsd: number }
  xp: number
}

export interface AskReply {
  answer: string
  asOf: string
  model: string
}

export const api = {
  ask: (body: { game: AskGame; messages: AskTurn[]; profile: ProfileId; wallet: string }) =>
    post<AskReply>('/v1/ask', body),
  briefing: (wallet: string) => get<Briefing>('/v1/briefing', { wallet }),
  history: (wallet: string) => get<WalletHistory>('/v1/history', { wallet }),
  quote: (params: { amountUsd: number; inputMint: string; outputMint: string; wallet: string }) =>
    get<Quote>('/v1/quote', params),
  targets: () => get<TargetsResponse>('/v1/targets'),
  tokenCheck: (mint: string) => get<TokenCheck>(`/v1/token/${mint}`),
  earnTransaction: (params: { action: 'lend' | 'withdraw'; amount: string; strategy: string; wallet: string }) =>
    get<EarnTransaction>('/v1/earn/transaction', params),
  yields: (profile: ProfileId) => get<Yields>('/v1/yields', { profile }),
}
