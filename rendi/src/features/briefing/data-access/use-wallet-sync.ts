import { useEffect } from 'react'

import { buildNotificationContent } from '@/features/briefing/data-access/briefing-notification'
import { notificationsAllowed, scheduleDailyBriefing } from '@/features/briefing/data-access/notifications'
import { useBriefing } from '@/features/briefing/data-access/use-briefing'
import { logEvent } from '@/features/game/data-access/game-store'
import { rememberWallet, useFills, usePlan } from '@/features/plan/data-access/plan-store'
import { saveWalletForWidget } from '@/features/widgets/widget-data'
import { updateWidgets } from '@/features/widgets/update-widgets'

/**
 * What the first screen does each time the wallet's numbers load: remember the wallet, feed the home screen
 * widgets, count the daily visit, and rewrite tomorrow's morning briefing with today's numbers.
 */
export function useWalletSync(address: string, isSeeker: boolean) {
  const briefing = useBriefing(address)
  const plan = usePlan()
  const fills = useFills()

  const numbers = briefing.data
  useEffect(() => {
    if (!numbers) return
    saveWalletForWidget({
      asOf: numbers.asOf,
      change24hPct: numbers.change24hPct,
      change24hUsd: numbers.change24hUsd,
      idleUsd: numbers.idleStableUsd,
      isSeeker,
      totalUsd: numbers.totalUsd,
    })
    void updateWidgets()
  }, [numbers, isSeeker])

  useEffect(() => {
    rememberWallet(address)
  }, [address])

  // Reading today's numbers is the daily visit.
  const loaded = briefing.isSuccess
  useEffect(() => {
    if (loaded) logEvent('check-in')
  }, [loaded])

  const notification = briefing.data?.notification
  useEffect(() => {
    if (!notification || !plan?.enabled) return
    void (async () => {
      if (await notificationsAllowed()) {
        await scheduleDailyBriefing(plan, buildNotificationContent(notification, plan, fills, new Date()))
      }
    })()
  }, [notification, plan, fills])

  return briefing
}
