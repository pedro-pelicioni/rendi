import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'

import { readJson, writeJson } from '@/features/shared/data-access/storage'

const KEY = 'signed-in'

/** Wallet address → when it last signed in to Rendi on this phone (ISO time). */
export const $signedIn = atom<Record<string, string>>(readJson<Record<string, string>>(KEY, {}))

export function markSignedIn(address: string, at: Date = new Date()) {
  const next = { ...$signedIn.get(), [address]: at.toISOString() }
  writeJson(KEY, next)
  $signedIn.set(next)
}

export function useSignedInAt(address: string): string | null {
  return useStore($signedIn)[address] ?? null
}
