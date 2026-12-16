/**
 * Pure rules for "explain before you sign". The inputs are what the transaction actually does when
 * simulated (balance changes of the user's own accounts), never what an API or a model said it does.
 */

export type Level = 'block' | 'info' | 'ok' | 'warn'

export interface BalanceChange {
  decimals: number
  /** Positive when the user receives, negative when the user pays. In whole tokens. */
  delta: number
  mint: string
  symbol: string
}

export interface TokenFlag {
  code: string
  level: Level
  text: string
}

export interface ReviewInput {
  changes: BalanceChange[]
  inMint: string
  inPriceUsd: number
  inSymbol: string
  outMint: string
  outPriceUsd: number
  outSymbol: string
  /** Most the user agreed to pay, in whole input tokens. */
  plannedIn: number
  simulationError: string | null
  solMint: string
  tokenFlags: TokenFlag[]
}

export interface ReviewCheck {
  detail: string
  level: Level
  title: string
}

export interface ReviewVerdict {
  checks: ReviewCheck[]
  costPct: number | null
  costUsd: number | null
  level: 'block' | 'ok' | 'warn'
  paid: number
  paidUsd: number
  received: number
  receivedUsd: number
}

/** Fees plus the one-time rent for a new token account stay well under this. */
export const MAX_NETWORK_COST_SOL = 0.01
/** Paying up to this much over the plan is rounding, not a different trade. */
export const PAY_TOLERANCE = 0.005
export const WARN_COST_PCT = 1
export const BLOCK_COST_PCT = 3

export function judgeReview(input: ReviewInput): ReviewVerdict {
  const checks: ReviewCheck[] = []
  const empty = { costPct: null, costUsd: null, paid: 0, paidUsd: 0, received: 0, receivedUsd: 0 }

  if (input.simulationError) {
    checks.push({
      detail: `Solana rejected it in simulation: ${input.simulationError}`,
      level: 'block',
      title: 'This transaction would fail',
    })
    return { ...empty, checks, level: 'block' }
  }

  const deltaOf = (mint: string) => input.changes.find((change) => change.mint === mint)?.delta ?? 0
  const solDelta = deltaOf(input.solMint)
  const payingWithSol = input.inMint === input.solMint
  const buyingSol = input.outMint === input.solMint

  const received = Math.max(0, deltaOf(input.outMint))
  const paidRaw = Math.max(0, -deltaOf(input.inMint))
  // When SOL is the payment, fees and rent are mixed into the same balance. The swap spends exactly the
  // planned amount, so anything beyond it is network cost, judged below and kept out of the price check.
  const paid = payingWithSol ? Math.min(paidRaw, input.plannedIn) : paidRaw
  const networkCostSol = payingWithSol ? Math.max(0, paidRaw - paid) : buyingSol ? 0 : Math.max(0, -solDelta)

  if (received <= 0) {
    checks.push({
      detail: `Your ${input.outSymbol} balance does not go up.`,
      level: 'block',
      title: 'You would receive nothing',
    })
  }
  if (paidRaw <= 0) {
    checks.push({
      detail: `Your ${input.inSymbol} balance does not go down, so this is not the buy you asked for.`,
      level: 'block',
      title: 'Not the trade you asked for',
    })
  }
  if (!payingWithSol && paidRaw > input.plannedIn * (1 + PAY_TOLERANCE)) {
    checks.push({
      detail: `It takes ${trim(paidRaw)} ${input.inSymbol}, more than the ${trim(input.plannedIn)} you set.`,
      level: 'block',
      title: 'It takes more than you agreed',
    })
  }
  if (networkCostSol > MAX_NETWORK_COST_SOL) {
    checks.push({
      detail: `It takes ${trim(networkCostSol)} SOL beyond the trade. Network fees are normally a tiny fraction of that.`,
      level: 'block',
      title: 'It takes extra SOL',
    })
  } else if (networkCostSol >= 0.0005) {
    // Fees, plus the refundable deposit Solana asks for the first time a wallet holds a token.
    checks.push({
      detail: `${trim(networkCostSol)} SOL in network fees and account deposits, on top of the trade.`,
      level: 'info',
      title: 'Network cost',
    })
  }

  for (const change of input.changes) {
    if (change.mint === input.inMint || change.mint === input.outMint || change.mint === input.solMint) continue
    if (change.delta < 0) {
      checks.push({
        detail: `It also removes ${trim(-change.delta)} ${change.symbol} from your wallet.`,
        level: 'block',
        title: 'It takes something you did not ask for',
      })
    }
  }

  const paidUsd = paid * input.inPriceUsd
  const receivedUsd = received * input.outPriceUsd
  const costUsd = paidUsd - receivedUsd
  const costPct = paidUsd > 0 ? (costUsd / paidUsd) * 100 : null

  if (costPct !== null && received > 0 && paid > 0) {
    if (costPct > BLOCK_COST_PCT) {
      checks.push({
        detail: `You would get ${costPct.toFixed(1)}% less than Coingecko's market price. That is too far off.`,
        level: 'block',
        title: 'Bad price',
      })
    } else if (costPct > WARN_COST_PCT) {
      checks.push({
        detail: `You would get ${costPct.toFixed(1)}% less than Coingecko's market price.`,
        level: 'warn',
        title: 'Price is a bit off',
      })
    } else {
      checks.push({
        detail:
          costPct <= 0
            ? "You get Coingecko's market price or better."
            : `Within ${Math.max(costPct, 0.01).toFixed(2)}% of Coingecko's market price.`,
        level: 'ok',
        title: 'Fair price',
      })
    }
  }

  for (const flag of input.tokenFlags) {
    checks.push({ detail: flag.text, level: flag.level, title: flagTitle(flag) })
  }

  const level = checks.some((check) => check.level === 'block')
    ? 'block'
    : checks.some((check) => check.level === 'warn')
      ? 'warn'
      : 'ok'
  return { checks, costPct, costUsd, level, paid, paidUsd, received, receivedUsd }
}

export function flagTitle(flag: TokenFlag) {
  switch (flag.code) {
    case 'authorities':
      return 'Fixed supply'
    case 'freeze':
      return 'Can be frozen'
    case 'holders':
      return 'Concentrated ownership'
    case 'honeypot':
      return 'Possible trap'
    case 'impostor':
      return 'Copy of a known token'
    case 'few-holders':
      return 'Few holders'
    case 'volume':
      return 'Suspicious volume'
    case 'liquidity':
      return 'Liquidity'
    case 'mint':
      return 'Supply can grow'
    case 'native':
      return 'Native coin'
    case 'no-price':
      return 'No market price'
    case 'score':
      return 'Trust score'
    case 'verified':
      return 'Verified'
    default:
      return 'Token check'
  }
}

function trim(value: number) {
  return value.toLocaleString('en-US', { maximumSignificantDigits: 6 })
}
