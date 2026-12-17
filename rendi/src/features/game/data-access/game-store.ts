import { useStore } from '@nanostores/react'
import { atom, computed } from 'nanostores'

import {
  canLog,
  type GameEvent,
  type GameEventKind,
  KIND_LABEL,
  summarizeGame,
  xpFor,
} from '@/features/game/data-access/game-logic'
import { dateKey } from '@/features/plan/data-access/plan-logic'
import { $fills } from '@/features/plan/data-access/plan-store'
import { play } from '@/features/shared/data-access/sound'
import { readJson, writeJson } from '@/features/shared/data-access/storage'

const KEY = 'game-events'
const MAX_EVENTS = 2000

/** Kept on this phone only. XP is recomputed from this log and from the signed buys every time. */
export const $events = atom<GameEvent[]>(readJson<GameEvent[]>(KEY, []))

export const $game = computed([$fills, $events], (fills, events) => summarizeGame(fills, events))

/** The last XP earned, shown for a moment over whatever screen is open. */
export const $gain = atom<{ at: number; label: string; xp: number } | null>(null)

/** Shows "+XP" for something earned outside the event log, such as a signed buy. */
export function showGain(label: string, xp: number) {
  $gain.set({ at: Date.now(), label, xp })
}

/**
 * Records something that happened. Returns false when it does not count (already logged, or over today's cap).
 * `quiet` skips the sound and the "+XP" toast, for a tap on a home screen widget with the app closed.
 */
export function logEvent(kind: GameEventKind, now: Date = new Date(), { quiet = false }: { quiet?: boolean } = {}) {
  const day = dateKey(now)
  const events = $events.get()
  if (!canLog(events, kind, day)) return false
  const next = [...events, { day, kind }].slice(-MAX_EVENTS)
  writeJson(KEY, next)
  $events.set(next)
  if (quiet) return true
  // XP earned rings a coin; the shield has its own sound in the battle, the chest its own fanfare.
  if (kind === 'chest') play('victory')
  else if (kind !== 'shield') play('coin')
  showGain(KIND_LABEL[kind], xpFor(kind, day))
  return true
}

export function useGame() {
  return useStore($game)
}

export function useGain() {
  return useStore($gain)
}

export function useGameEvents() {
  return useStore($events)
}
