import { dateKey, type Fill, hasFillOn, type Plan } from '@/features/plan/data-access/plan-logic'

export interface NotificationContent {
  body: string
  title: string
  /** Screen the notification opens. */
  url: '/' | '/review'
}

/**
 * Pure: the morning notification. The numbers come from the briefing the server built from chain
 * balances and Coingecko prices; this only adds the reminder about today's buy.
 */
export function buildNotificationContent(
  briefing: { body: string; title: string },
  plan: Plan | null,
  fills: Fill[],
  now: Date,
): NotificationContent {
  const buyPending = Boolean(plan?.enabled) && !hasFillOn(fills, dateKey(now))
  if (!plan || !buyPending) {
    return { body: briefing.body, title: briefing.title, url: '/' }
  }
  const amount = Number.isInteger(plan.amountUsd) ? String(plan.amountUsd) : plan.amountUsd.toFixed(2)
  return {
    body: `${briefing.body} Your $${amount} of ${plan.buySymbol} is ready to review.`,
    title: briefing.title,
    url: '/review',
  }
}
