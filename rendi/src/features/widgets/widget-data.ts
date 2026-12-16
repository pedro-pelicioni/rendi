/**
 * What the home screen widgets show. Everything is read from this phone's own storage, so a widget can
 * redraw with the app closed: Ren from the plan, the signed buys and the game log; the wallet from the
 * last briefing that loaded.
 */
import { levelFromXp, summarizeGame } from '@/features/game/data-access/game-logic'
import { $events } from '@/features/game/data-access/game-store'
import { renRank, type RenState, renState } from '@/features/game/data-access/ren'
import { $fills, $plan } from '@/features/plan/data-access/plan-store'
import { readJson, writeJson } from '@/features/shared/data-access/storage'

const WALLET_KEY = 'widget-wallet'

export interface WidgetWallet {
  asOf: string
  change24hPct: number
  change24hUsd: number
  isSeeker: boolean
  totalUsd: number
}

export interface WidgetData {
  level: number
  progress: number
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
  const game = summarizeGame(fills, events)
  const { level, progress } = levelFromXp(game.xp)
  return {
    level,
    progress,
    rank: renRank(level).name,
    ren: renState({ events, fills, graceDay: Boolean(wallet?.isSeeker), now, plan: $plan.get() }),
    wallet,
    xp: game.xp,
  }
}
