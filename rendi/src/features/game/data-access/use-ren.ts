import { renState } from '@/features/game/data-access/ren'
import { useGameEvents } from '@/features/game/data-access/game-store'
import { useFills, usePlan } from '@/features/plan/data-access/plan-store'

/** Ren's mood and line right now, from this phone's plan, buys and game log. */
export function useRen(isSeeker: boolean) {
  const plan = usePlan()
  const fills = useFills()
  const events = useGameEvents()
  return renState({ events, fills, graceDay: isSeeker, now: new Date(), plan })
}
