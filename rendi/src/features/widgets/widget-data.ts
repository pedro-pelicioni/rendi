/**
 * What the home screen widgets show. Everything is read from this phone's own storage, so a widget can
 * redraw with the app closed: Ren, the quest and the chest from the plan, the signed buys and the game log;
 * the wallet from the last briefing that loaded.
 */
import { levelFromXp, summarizeGame } from '@/features/game/data-access/game-logic'
import { $events, logEvent } from '@/features/game/data-access/game-store'
import {
  chestState,
  type ChestState,
  dailyQuests,
  nextUnlock,
  type QuestInput,
  questRoute,
  todayQuest,
} from '@/features/game/data-access/quest-logic'
import { renRank, type RenState, renState } from '@/features/game/data-access/ren'
import { $investor } from '@/features/investor/data-access/investor-store'
import { $fills, $plan } from '@/features/plan/data-access/plan-store'
import { readJson, writeJson } from '@/features/shared/data-access/storage'

const WALLET_KEY = 'widget-wallet'

export interface WidgetWallet {
  asOf: string
  change24hPct: number
  change24hUsd: number
  /** Dollars in the wallet earning nothing; feeds the Shore quest's line. */
  idleUsd?: number
  isSeeker: boolean
  totalUsd: number
}

export interface WidgetQuest {
  done: boolean
  /** The screen a tap opens. */
  route: string
  title: string
  xp: number
}

export interface WidgetData {
  chest: { state: ChestState; xp: number }
  /** Today's repeating quests, each ticked when done. */
  daily: WidgetQuest[]
  level: number
  /** The next region to open, and the XP still to earn. */
  next: { name: string; xpToGo: number } | null
  progress: number
  /** The one thing Ren asks for now; null when today's work is done. */
  quest: WidgetQuest | null
  rank: string
  ren: RenState
  wallet: WidgetWallet | null
  xp: number
}

/** Called whenever a briefing loads, in the app or in the background task. */
export function saveWalletForWidget(wallet: WidgetWallet) {
  writeJson(WALLET_KEY, wallet)
}

export function clearWalletForWidget() {
  writeJson(WALLET_KEY, null)
}

export function readWidgetData(now: Date = new Date()): WidgetData {
  const wallet = readJson<WidgetWallet | null>(WALLET_KEY, null)
  const fills = $fills.get()
  const events = $events.get()
  const plan = $plan.get()
  const game = summarizeGame(fills, events)
  const { level, progress } = levelFromXp(game.xp)
  const input: QuestInput = {
    events,
    fills,
    hasClass: $investor.get() !== null,
    idleUsd: wallet?.idleUsd ?? 0,
    now,
    plan,
  }
  const quest = todayQuest(input)
  return {
    chest: chestState(events, fills, now),
    daily: dailyQuests(input).map((item) => ({
      done: item.done,
      route: questRoute(item, plan),
      title: item.title,
      xp: item.xp,
    })),
    level,
    next: nextUnlock(level, game.xp),
    progress,
    quest: quest ? { done: false, route: questRoute(quest, plan), title: quest.title, xp: quest.xp } : null,
    rank: renRank(level).name,
    ren: renState({ events, fills, graceDay: Boolean(wallet?.isSeeker), now, plan }),
    wallet,
    xp: game.xp,
  }
}

/**
 * Opens today's chest from the widget, with the app closed or open. Does nothing unless a quest was done today
 * and the chest is still shut. Returns the XP it gave, or null.
 */
export function openChestFromWidget(now: Date = new Date()) {
  const chest = chestState($events.get(), $fills.get(), now)
  if (chest.state !== 'ready') return null
  return logEvent('chest', now, { quiet: true }) ? chest.xp : null
}
