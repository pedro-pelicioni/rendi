import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'

import type { Fill, Plan } from '@/features/plan/data-access/plan-logic'
import { readJson, readString, writeJson, writeString } from '@/features/shared/data-access/storage'

const PLAN_KEY = 'plan'
const FILLS_KEY = 'fills'
const WALLET_KEY = 'last-wallet'
const MAX_FILLS = 400

export const $plan = atom<Plan | null>(readJson<Plan | null>(PLAN_KEY, null))
export const $fills = atom<Fill[]>(readJson<Fill[]>(FILLS_KEY, []))

export function savePlan(plan: Plan | null) {
  writeJson(PLAN_KEY, plan)
  $plan.set(plan)
}

export function addFill(fill: Fill) {
  const next = [...$fills.get(), fill].slice(-MAX_FILLS)
  writeJson(FILLS_KEY, next)
  $fills.set(next)
}

/** The background task has no wallet session, so it reads the last connected address from disk. */
export function rememberWallet(address: string | null) {
  writeString(WALLET_KEY, address)
}

export function lastWallet() {
  return readString(WALLET_KEY)
}

export function usePlan() {
  return useStore($plan)
}

export function useFills() {
  return useStore($fills)
}
