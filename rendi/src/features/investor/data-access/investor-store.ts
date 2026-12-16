import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'

import type { Answers, ProfileId } from '@/features/investor/data-access/investor-profile'
import { readJson, writeJson } from '@/features/shared/data-access/storage'

const PROFILE_KEY = 'investor-profile'
const ONBOARDED_KEY = 'onboarded'

export interface SavedProfile {
  answers: Answers
  /** ISO time it was taken. */
  at: string
  id: ProfileId
}

export const $investor = atom<SavedProfile | null>(readJson<SavedProfile | null>(PROFILE_KEY, null))
export const $onboarded = atom<boolean>(readJson<boolean>(ONBOARDED_KEY, false))

export function saveInvestor(profile: SavedProfile) {
  writeJson(PROFILE_KEY, profile)
  $investor.set(profile)
}

export function finishOnboarding() {
  writeJson(ONBOARDED_KEY, true)
  $onboarded.set(true)
}

/** Opens the questions again, over the app. */
export function retakeProfile() {
  writeJson(ONBOARDED_KEY, false)
  $onboarded.set(false)
}

export function useInvestor() {
  return useStore($investor)
}

export function useOnboarded() {
  return useStore($onboarded)
}
