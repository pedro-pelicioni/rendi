import { useStore } from '@nanostores/react'
import { atom, computed } from 'nanostores'

import { canLog, type GameEvent, type GameEventKind, summarizeGame } from '@/features/game/data-access/game-logic'
import { dateKey } from '@/features/plan/data-access/plan-logic'
import { $fills } from '@/features/plan/data-access/plan-store'
import { play } from '@/features/shared/data-access/sound'
import { readJson, writeJson } from '@/features/shared/data-access/storage'

const KEY = 'game-events'
const MAX_EVENTS = 2000

/** Kept on this phone only. XP is recomputed from this log and from the signed buys every time. */
export const $events = atom<GameEvent[]>(readJson<GameEvent[]>(KEY, []))

export const $game = computed([$fills, $events], (fills, events) => summarizeGame(fills, events))

/** Records something that happened. Returns false when it does not count (already logged, or over today's cap). */
export function logEvent(kind: GameEventKind, now: Date = new Date()) {
  const day = dateKey(now)
  const events = $events.get()
  if (!canLog(events, kind, day)) return false
  const next = [...events, { day, kind }].slice(-MAX_EVENTS)
  writeJson(KEY, next)
  $events.set(next)
  // XP earned rings a coin; the shield has its own sound in the battle.
  if (kind !== 'shield') play('coin')
  return true
}

export function useGame() {
  return useStore($game)
}

export function useGameEvents() {
  return useStore($events)
}
