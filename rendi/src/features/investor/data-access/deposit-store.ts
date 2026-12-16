import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'

import type { Deposit } from '@/features/investor/data-access/deposit-store-logic'
import { readJson, writeJson } from '@/features/shared/data-access/storage'

export { type Deposit, depositedIn } from '@/features/investor/data-access/deposit-store-logic'

const KEY = 'deposits'

export const $deposits = atom<Deposit[]>(readJson<Deposit[]>(KEY, []))

export function addDeposit(deposit: Deposit) {
  const next = [deposit, ...$deposits.get().filter((item) => item.signature !== deposit.signature)].slice(0, 200)
  writeJson(KEY, next)
  $deposits.set(next)
}

export function useDeposits() {
  return useStore($deposits)
}
