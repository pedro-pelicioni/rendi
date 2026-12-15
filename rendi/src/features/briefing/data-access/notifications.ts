import * as Notifications from 'expo-notifications'
import { AndroidImportance } from 'expo-notifications'
import { Platform } from 'react-native'

import type { NotificationContent } from '@/features/briefing/data-access/briefing-notification'

const DAILY_ID = 'daily-briefing'
const CHANNEL_ID = 'briefing'
const CATEGORY_ID = 'briefing'
export const REVIEW_ACTION_ID = 'review'

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

let prepared: Promise<void> | null = null

/** Creates the Android channel and the "Review today's buy" action button. Safe to call many times. */
export function prepareNotifications() {
  prepared ??= (async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        importance: AndroidImportance.DEFAULT,
        name: 'Morning briefing',
      })
    }
    await Notifications.setNotificationCategoryAsync(CATEGORY_ID, [
      { buttonTitle: "Review today's buy", identifier: REVIEW_ACTION_ID, options: { opensAppToForeground: true } },
    ])
  })()
  return prepared
}

export async function notificationsAllowed() {
  return (await Notifications.getPermissionsAsync()).granted
}

export async function requestNotifications() {
  // Android 13+ only shows the permission prompt once a channel exists.
  await prepareNotifications()
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) return true
  if (!current.canAskAgain) return false
  return (await Notifications.requestPermissionsAsync()).granted
}

function toContent(content: NotificationContent): Notifications.NotificationContentInput {
  return {
    body: content.body,
    // The action button only makes sense when there is a buy to review.
    categoryIdentifier: content.url === '/review' ? CATEGORY_ID : undefined,
    data: { url: content.url },
    title: content.title,
  }
}

/**
 * Replaces the daily notification with fresh numbers. It fires at the exact time the user chose; the
 * background task and every app open call this again so the text is never more than about an hour old.
 */
export async function scheduleDailyBriefing(time: { hour: number; minute: number }, content: NotificationContent) {
  await prepareNotifications()
  await Notifications.cancelScheduledNotificationAsync(DAILY_ID).catch(() => undefined)
  await Notifications.scheduleNotificationAsync({
    content: toContent(content),
    identifier: DAILY_ID,
    trigger: {
      channelId: CHANNEL_ID,
      hour: time.hour,
      minute: time.minute,
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
    },
  })
}

export async function cancelDailyBriefing() {
  await Notifications.cancelScheduledNotificationAsync(DAILY_ID).catch(() => undefined)
}

/** Shows the briefing right away: used by "Send a test briefing" so nobody has to wait for morning. */
export async function sendBriefingNow(content: NotificationContent) {
  await prepareNotifications()
  await Notifications.scheduleNotificationAsync({ content: toContent(content), trigger: { channelId: CHANNEL_ID } })
}
