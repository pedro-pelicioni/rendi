/**
 * Pure rules for the quest line. Ren asks for one thing at a time. The path starts with what is free (a class,
 * a free signature, a plan, a token check, a question) and ends with what moves money (the first buy, the
 * vault). After the path, the quest of the day is the buy the user set up themselves. Any quest done today
 * opens that day's chest. Nothing here asks for a bigger amount, a new token or more risk.
 */
import { chestXp, type GameEvent, type GameEventKind, xpForLevel, XP } from '@/features/game/data-access/game-logic'
import { nextRegion, type RegionId } from '@/features/map/data-access/map-logic'
import { dateKey, type Fill, hasFillOn, isDue, type Plan } from '@/features/plan/data-access/plan-logic'
import { formatTime, formatUsd } from '@/features/shared/data-access/format'

export type QuestId = 'ask' | 'buy' | 'class' | 'forge' | 'radar' | 'vault' | 'verify'

export interface Quest {
  /** What the button says. */
  action: string
  done: boolean
  id: QuestId
  /** Where on the map it happens; null for Ren's own tab. */
  region: RegionId | null
  /** One line in Ren's voice: why this quest, now. */
  say: string
  title: string
  xp: number
}

export interface QuestInput {
  events: GameEvent[]
  fills: Fill[]
  /** The investor profile is taken. */
  hasClass: boolean
  /** Dollars sitting in the wallet, earning nothing. */
  idleUsd: number
  now: Date
  plan: Plan | null
}

/** Everything a person can do for XP, apart from opening the app and the chest itself. */
const QUEST_KINDS: readonly GameEventKind[] = [
  'ask',
  'deposit',
  'notifications-on',
  'plan-set',
  'profile',
  'shield',
  'sign-in',
  'token-check',
  'vault-key',
]

function buyQuest({ fills, now, plan }: QuestInput, done: boolean): Quest {
  const first = fills.length === 0
  const symbol = plan?.buySymbol ?? 'token'
  const say = !plan?.enabled
    ? 'The forge is out. Relight it to make your daily buy again.'
    : isDue(plan, fills, now)
      ? `Today’s ${symbol} buy is ready. I check what it really does before you sign.`
      : `Your ${symbol} buy is set for ${formatTime(plan.hour, plan.minute)}. You can do it now if you like.`
  return {
    action: plan?.enabled ? 'Review and sign' : 'Relight the forge',
    done,
    id: 'buy',
    region: 'forge',
    say,
    title: first ? 'Sign your first buy' : 'Sign today’s buy',
    xp: XP.buy,
  }
}

/** The path, in order. Each step is done once, for good. */
export function questPath(input: QuestInput): Quest[] {
  const { events, fills, hasClass, idleUsd, plan } = input
  const has = (kind: GameEventKind) => events.some((event) => event.kind === kind)
  return [
    {
      action: 'Find my class',
      done: hasClass || has('profile'),
      id: 'class',
      region: 'keep',
      say: 'Four questions, and I know which parts of the map fit you.',
      title: 'Choose your class',
      xp: XP.profile,
    },
    {
      action: 'Sign in with wallet',
      done: has('sign-in'),
      id: 'verify',
      region: 'keep',
      say: 'Prove this wallet is yours with one signature. It is free and nothing leaves it.',
      title: 'Prove the wallet is yours',
      xp: XP.signIn,
    },
    {
      action: 'Light the forge',
      done: has('plan-set') || Boolean(plan),
      id: 'forge',
      region: 'forge',
      say: 'Your forge is cold. Pick a token and a small amount a day, and I wake up.',
      title: 'Light the forge',
      xp: XP.planSet,
    },
    {
      action: 'Check a token',
      done: has('token-check'),
      id: 'radar',
      region: 'radar',
      say: 'Before a token gets near your hoard, the Radar checks its buyers, age and price with CoinGecko.',
      title: 'Check a token at the Radar',
      xp: XP.tokenCheck,
    },
    {
      action: 'Ask Ren',
      done: has('ask'),
      id: 'ask',
      region: null,
      say: 'Ask me anything about your wallet, in any language: why it moved, what is risky.',
      title: 'Ask Ren about your hoard',
      xp: XP.ask,
    },
    buyQuest(input, fills.length > 0),
    {
      action: 'Go to Stable Shore',
      done: has('deposit'),
      id: 'vault',
      region: 'shore',
      say:
        idleUsd >= 1
          ? `You have ${formatUsd(idleUsd)} in dollars doing nothing. The Shore pays interest on them.`
          : 'Dollars on the Shore earn interest in lending markets. A small deposit opens your vault.',
      title: 'Open your vault on the Shore',
      xp: XP.deposit,
    },
  ]
}

/** The one quest Ren asks for right now, or null when today's work is done. */
export function todayQuest(input: QuestInput): Quest | null {
  const today = dateKey(input.now)
  const boughtToday = hasFillOn(input.fills, today)
  const canBuy = Boolean(input.plan?.enabled)
  for (const quest of questPath(input)) {
    if (quest.done) continue
    // The buy waits while the forge is out; the next step comes first.
    if (quest.id === 'buy' && !canBuy) continue
    // Once the first buy is signed, today's buy comes before anything new.
    if (quest.id === 'vault' && canBuy && !boughtToday) return buyQuest(input, false)
    return quest
  }
  return canBuy && !boughtToday ? buyQuest(input, false) : null
}

/**
 * The screen that does a quest, for a link from outside the app (a widget). Choosing a class and signing in
 * happen in Ren's box on the World screen.
 */
export function questRoute(quest: Quest, plan: Plan | null): '/' | '/earn' | '/forge' | '/radar' | '/ren' | '/review' {
  switch (quest.id) {
    case 'ask':
      return '/ren'
    case 'buy':
      return plan?.enabled ? '/review' : '/forge'
    case 'forge':
      return '/forge'
    case 'radar':
      return '/radar'
    case 'vault':
      return '/earn'
    default:
      return '/'
  }
}

/** The quests that come back every day, each marked done if it was done today. */
export function dailyQuests(input: QuestInput): Quest[] {
  const today = dateKey(input.now)
  const doneToday = (kind: GameEventKind) => input.events.some((event) => event.kind === kind && event.day === today)
  const path = questPath(input)
  const repeat = (id: QuestId, kind: GameEventKind) => {
    const quest = path.find((item) => item.id === id)!
    return { ...quest, done: doneToday(kind), title: id === 'radar' ? 'Check a token' : 'Ask Ren a question' }
  }
  return [
    ...(input.plan?.enabled ? [buyQuest(input, hasFillOn(input.fills, today))] : []),
    repeat('radar', 'token-check'),
    repeat('ask', 'ask'),
  ]
}

/** Whether any quest was done on a day: what opens that day's chest. */
export function questDoneOn(events: GameEvent[], fills: Fill[], day: string) {
  return hasFillOn(fills, day) || events.some((event) => event.day === day && QUEST_KINDS.includes(event.kind))
}

export type ChestState = 'locked' | 'open' | 'ready'

export function chestState(events: GameEvent[], fills: Fill[], now: Date): { state: ChestState; xp: number } {
  const today = dateKey(now)
  const xp = chestXp(today)
  if (events.some((event) => event.kind === 'chest' && event.day === today)) return { state: 'open', xp }
  return { state: questDoneOn(events, fills, today) ? 'ready' : 'locked', xp }
}

/** The next region to open, and how much XP it still takes. */
export function nextUnlock(level: number, xp: number) {
  const region = nextRegion(level)
  if (!region) return null
  return { name: region.name, xpToGo: Math.max(0, xpForLevel(region.unlockLevel) - xp) }
}
