import { useEffect } from 'react'

import { $events } from '@/features/game/data-access/game-store'
import { $fills, $plan } from '@/features/plan/data-access/plan-store'
import { updateWidgets } from '@/features/widgets/update-widgets'

/** Redraws the widgets whenever the plan, a signed buy or the game log changes, and when the app opens. */
export function useWidgetSync() {
  useEffect(() => {
    void updateWidgets()
    const redraw = () => void updateWidgets()
    const stops = [$plan.listen(redraw), $fills.listen(redraw), $events.listen(redraw)]
    return () => stops.forEach((stop) => stop())
  }, [])
}
