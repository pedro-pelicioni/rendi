/**
 * Pure rules for the Vault, the Base building for money put to work. Opening it costs a key: the SOL
 * Kamino keeps to open the person's account, paid once on the first deposit. The game is to earn that key
 * back. The Vault grows with the days money stays in it, never with how much is in it.
 */
import type { Deposit } from '@/features/investor/data-access/deposit-store-logic'

/** What opening a Kamino account took on a real first deposit, on 2026-12-16. The review reads the exact cost. */
export const KEY_SOL_ESTIMATE = 0.0151
/** The quest: earn the key back within a year. */
export const PAYBACK_GOAL_MONTHS = 12
/** Days money has stayed in the Vault for levels 2, 3 and 4. */
export const VAULT_STEPS = [0, 7, 30, 90] as const

const DAY_MS = 86_400_000

/** Months a deposit needs to earn back a key, at a yearly rate in percent. Infinite when it earns nothing. */
export function paybackMonths(keyUsd: number, amountUsd: number, apy: number) {
  if (keyUsd <= 0) return 0
  const yearly = amountUsd * (apy / 100)
  return yearly > 0 ? (keyUsd / yearly) * 12 : Number.POSITIVE_INFINITY
}

/** The smallest whole-dollar deposit that earns the key back within `months`. */
export function amountForPayback(keyUsd: number, apy: number, months = PAYBACK_GOAL_MONTHS) {
  if (keyUsd <= 0) return 0
  if (apy <= 0) return Number.POSITIVE_INFINITY
  return Math.ceil((keyUsd / (apy / 100)) * (12 / months))
}

export interface VaultState {
  daysKept: number
  /** Estimated from each deposit's rate on the day it was made. */
  earnedUsd: number
  /** What the key cost in dollars, or null when no key was paid (the account already existed). */
  keyUsd: number | null
  level: number
  next: number | null
  open: boolean
  /** 0 to 1: how much of the key the Vault has earned back. 1 when there was no key. */
  paidBack: number
  principalUsd: number
  /** What everything in the Vault earns in a year at the rates of the day each deposit was made. */
  yearlyUsd: number
}

/** Months left until the key is earned back, or 0 when it is. */
export function monthsToKey(vault: VaultState) {
  if (!vault.keyUsd || vault.paidBack >= 1) return 0
  return vault.yearlyUsd > 0 ? ((vault.keyUsd - vault.earnedUsd) / vault.yearlyUsd) * 12 : Number.POSITIVE_INFINITY
}

/** A number of months in words: "less than a month", "1 month", "22 months", "over 8 years". */
export function monthsText(months: number) {
  if (!Number.isFinite(months) || months > 96) return 'over 8 years'
  if (months < 1) return 'less than a month'
  const whole = Math.ceil(months)
  return whole === 1 ? '1 month' : `${whole} months`
}

export function vaultState(deposits: Deposit[], now: number): VaultState {
  if (deposits.length === 0) {
    return {
      daysKept: 0,
      earnedUsd: 0,
      keyUsd: null,
      level: 1,
      next: VAULT_STEPS[1],
      open: false,
      paidBack: 0,
      principalUsd: 0,
      yearlyUsd: 0,
    }
  }
  const first = Math.min(...deposits.map((deposit) => Date.parse(deposit.at)))
  const daysKept = Math.max(0, Math.floor((now - first) / DAY_MS))
  let earnedUsd = 0
  let principalUsd = 0
  let yearlyUsd = 0
  let keyUsd: number | null = null
  for (const deposit of deposits) {
    const amountUsd = deposit.amountUsd ?? deposit.amount
    principalUsd += amountUsd
    yearlyUsd += amountUsd * ((deposit.apy ?? 0) / 100)
    const days = Math.max(0, (now - Date.parse(deposit.at)) / DAY_MS)
    earnedUsd += amountUsd * ((deposit.apy ?? 0) / 100) * (days / 365)
    if (deposit.keyUsd) keyUsd = (keyUsd ?? 0) + deposit.keyUsd
  }
  let level = 1
  for (let index = 1; index < VAULT_STEPS.length; index++) if (daysKept >= VAULT_STEPS[index]) level = index + 1
  return {
    daysKept,
    earnedUsd,
    keyUsd,
    level,
    next: level < VAULT_STEPS.length ? VAULT_STEPS[level] : null,
    open: true,
    paidBack: keyUsd ? Math.min(1, earnedUsd / keyUsd) : 1,
    principalUsd,
    yearlyUsd,
  }
}
