/**
 * Pure rules for a deposit into a lending market, built by Pods and signed by the person's own wallet.
 * Like the daily buy, the verdict reads what the exact transaction does in simulation, never what an API
 * says it does: which programs it calls, what leaves the wallet, and what it costs in SOL.
 */
import type { BalanceChange, Level, ReviewCheck } from '@/features/review/data-access/verdict'

/** Programs a Pods deposit into Kamino may call. Anything else is refused. */
export const DEPOSIT_PROGRAMS: Record<string, string> = {
  '11111111111111111111111111111111': 'Solana system',
  AddressLookupTab1e1111111111111111111111111: 'Solana address tables',
  ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL: 'Solana token accounts',
  ComputeBudget111111111111111111111111111111: 'Solana fee settings',
  FarmsPZpWu9i7Kky8tPN37rs2TpmMrAZrC7S7vJa91Hr: 'Kamino rewards',
  // Pods' own marker: it records which request built the transaction and is given no accounts to touch.
  G7WyTTDWEFDefk7BYcqriqSdkRmXXGapUGc7CeA4GYPN: 'Pods',
  KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD: 'Kamino Lend',
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: 'Solana tokens',
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: 'Solana tokens',
}

/** Opening a Kamino account (its record, the obligation and a lookup table) costs about 0.03 SOL, once. */
export const MAX_DEPOSIT_COST_SOL = 0.08
export const SETUP_FROM_SOL = 0.005
/** Taking up to this much over the typed amount is rounding, not a different deposit. */
export const DEPOSIT_TOLERANCE = 0.005

export interface DepositInput {
  /** What the person typed, in whole tokens. */
  amount: number
  /** Yearly rate in percent, for comparing a one-time cost with what the deposit earns. */
  apy: number
  asset: string
  assetMint: string
  assetPriceUsd: number
  changes: BalanceChange[]
  /** Pods' fee for this transaction, in the token's smallest unit. */
  feeCharged: string
  /** The account that pays the network fee, read from the transaction. */
  feePayer: string | null
  programs: string[]
  project: string
  simulationError: string | null
  solMint: string
  solPriceUsd: number | null
  wallet: string
}

export interface DepositVerdict {
  checks: ReviewCheck[]
  level: 'block' | 'ok' | 'warn'
  networkCostSol: number
  /** What leaves the wallet into the market, in whole tokens. */
  paid: number
  setupUsd: number | null
  yearlyUsd: number
}

export function judgeDeposit(input: DepositInput): DepositVerdict {
  const checks: ReviewCheck[] = []
  const yearlyUsd = input.amount * input.assetPriceUsd * (input.apy / 100)
  const finish = (paid: number, networkCostSol: number, setupUsd: number | null): DepositVerdict => {
    const level = checks.some((check) => check.level === 'block')
      ? 'block'
      : checks.some((check) => check.level === 'warn')
        ? 'warn'
        : 'ok'
    return { checks, level, networkCostSol, paid, setupUsd, yearlyUsd }
  }

  const unknown = input.programs.filter((program) => !(program in DEPOSIT_PROGRAMS))
  if (unknown.length > 0) {
    checks.push({
      detail: `It calls ${unknown.map((program) => `${program.slice(0, 4)}…${program.slice(-4)}`).join(', ')}, which is not part of a ${input.project} deposit.`,
      level: 'block',
      title: 'Calls a program Rendi does not know',
    })
  }
  if (input.feePayer !== input.wallet) {
    checks.push({
      detail: 'The transaction was built for another account, so it is not yours to sign.',
      level: 'block',
      title: 'Not built for your wallet',
    })
  }
  if (input.simulationError) {
    checks.push({
      detail: `Solana rejected it in simulation: ${input.simulationError}`,
      level: 'block',
      title: 'This deposit would fail',
    })
    return finish(0, 0, null)
  }

  const deltaOf = (mint: string) => input.changes.find((change) => change.mint === mint)?.delta ?? 0
  const depositingSol = input.assetMint === input.solMint
  const left = Math.max(0, -deltaOf(input.assetMint))
  // Depositing SOL mixes fees and account costs into the same balance; anything beyond the amount is cost.
  const paid = depositingSol ? Math.min(left, input.amount) : left
  const networkCostSol = depositingSol ? Math.max(0, left - input.amount) : Math.max(0, -deltaOf(input.solMint))

  if (paid <= 0) {
    checks.push({
      detail: `Your ${input.asset} balance does not go down, so this is not the deposit you asked for.`,
      level: 'block',
      title: `Nothing goes into ${input.project}`,
    })
  } else if (!depositingSol && paid > input.amount * (1 + DEPOSIT_TOLERANCE)) {
    checks.push({
      detail: `It takes ${trim(paid)} ${input.asset}, more than the ${trim(input.amount)} you typed.`,
      level: 'block',
      title: 'It takes more than you typed',
    })
  } else {
    checks.push({
      detail: `${trim(paid)} ${input.asset} goes into ${input.project} and earns about ${input.apy.toFixed(1)}% a year. Rendi and Pods never hold it.`,
      level: 'ok',
      title: 'The amount you typed',
    })
  }

  for (const change of input.changes) {
    if (change.mint === input.assetMint || change.mint === input.solMint || change.delta >= 0) continue
    checks.push({
      detail: `It also removes ${trim(-change.delta)} ${change.symbol} from your wallet.`,
      level: 'block',
      title: 'It takes something you did not ask for',
    })
  }

  let setupUsd: number | null = null
  if (networkCostSol > MAX_DEPOSIT_COST_SOL) {
    checks.push({
      detail: `It takes ${trim(networkCostSol)} SOL beyond the deposit. Opening a ${input.project} account costs far less.`,
      level: 'block',
      title: 'It takes extra SOL',
    })
  } else if (networkCostSol >= SETUP_FROM_SOL) {
    setupUsd = input.solPriceUsd ? networkCostSol * input.solPriceUsd : null
    checks.push({
      detail: `${trim(networkCostSol)} SOL${setupUsd ? ` (about $${setupUsd.toFixed(2)})` : ''} opens your ${input.project} account. Only the first deposit pays it.`,
      level: 'info',
      title: 'One-time account cost',
    })
    if (setupUsd !== null && setupUsd > yearlyUsd) {
      checks.push({
        detail: `At ${input.apy.toFixed(1)}% a year this deposit earns about $${yearlyUsd.toFixed(2)}, less than the account cost. A larger first deposit pays it back sooner.`,
        level: 'warn',
        title: 'Small for a first deposit',
      })
    }
  } else if (networkCostSol >= 0.0005) {
    checks.push({ detail: `${trim(networkCostSol)} SOL in network fees.`, level: 'info', title: 'Network cost' })
  }

  if (input.feeCharged !== '0' && input.feeCharged !== '') {
    checks.push({ detail: 'Pods charges a fee on this deposit.', level: 'warn' as Level, title: 'Service fee' })
  } else if (unknown.length === 0) {
    checks.push({
      detail: `Only ${input.project}'s lending program and Solana's own programs. Pods built it and charges nothing.`,
      level: 'ok',
      title: `Goes straight to ${input.project}`,
    })
  }

  return finish(paid, networkCostSol, setupUsd)
}

function trim(value: number) {
  return value.toLocaleString('en-US', { maximumSignificantDigits: 6 })
}
