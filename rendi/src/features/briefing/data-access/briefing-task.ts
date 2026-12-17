import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'

import { buildNotificationContent } from '@/features/briefing/data-access/briefing-notification'
import { notificationsAllowed, scheduleDailyBriefing } from '@/features/briefing/data-access/notifications'
import { $fills, $plan, lastWallet } from '@/features/plan/data-access/plan-store'
import { api } from '@/features/shared/data-access/api'
import { hasWidgets, updateWidgets } from '@/features/widgets/update-widgets'
import { readWidgetData, saveWalletForWidget } from '@/features/widgets/widget-data'

const BRIEFING_TASK = 'rendi-briefing-refresh'

/**
 * Fetches a fresh briefing, rewrites tomorrow morning's notification with it and redraws the home screen
 * widgets. Skips the network when neither a notification nor a widget would use the numbers.
 */
export async function refreshScheduledBriefing() {
  const wallet = lastWallet()
  const plan = $plan.get()
  const notify = Boolean(plan?.enabled) && (await notificationsAllowed())
  const widgets = await hasWidgets()
  if (!wallet || (!notify && !widgets)) return false
  const briefing = await api.briefing(wallet)
  if (widgets) {
    saveWalletForWidget({
      asOf: briefing.asOf,
      change24hPct: briefing.change24hPct,
      change24hUsd: briefing.change24hUsd,
      idleUsd: briefing.idleStableUsd,
      isSeeker: Boolean(readWidgetData().wallet?.isSeeker),
      totalUsd: briefing.totalUsd,
    })
    await updateWidgets()
  }
  if (notify && plan) {
    await scheduleDailyBriefing(plan, buildNotificationContent(briefing.notification, plan, $fills.get(), new Date()))
  }
  return true
}

// Must be defined at module scope: Android starts the JS runtime headless to run it.
TaskManager.defineTask(BRIEFING_TASK, async () => {
  try {
    await refreshScheduledBriefing()
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

/** Asks Android to wake the app about once an hour (the system decides the exact moment). */
export async function registerBriefingTask() {
  try {
    await BackgroundTask.registerTaskAsync(BRIEFING_TASK, { minimumInterval: 60 })
  } catch {
    // Background work can be restricted by the user or the device; the app still refreshes on open.
  }
}
