import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chestXp, CHEST_RANGE, type GameEvent, summarizeGame } from '../src/features/game/data-access/game-logic'
import {
  chestState,
  dailyQuests,
  nextUnlock,
  type QuestInput,
  questPath,
  questRoute,
  todayQuest,
} from '../src/features/game/data-access/quest-logic'
import type { Fill, Plan } from '../src/features/plan/data-access/plan-logic'

const NOW = new Date(2026, 11, 16, 10, 0)
const TODAY = '2026-12-16'
const PLAN: Plan = {
  amountUsd: 5,
  buyMint: 'sol',
  buyName: 'Solana',
  buySymbol: 'SOL',
  enabled: true,
  hour: 8,
  minute: 0,
  payMint: 'usdc',
  paySymbol: 'USDC',
}
const fill = (date: string): Fill => ({
  buyMint: 'sol',
  buySymbol: 'SOL',
  date,
  paidUsd: 5,
  received: 0.04,
  signature: `sig-${date}`,
})
const on = (kind: GameEvent['kind'], day = TODAY): GameEvent => ({ day, kind })
const input = (over: Partial<QuestInput> = {}): QuestInput => ({
  events: [],
  fills: [],
  hasClass: true,
  idleUsd: 0,
  now: NOW,
  plan: null,
  ...over,
})

test('the path starts with what is free and asks for one thing at a time', () => {
  assert.equal(todayQuest(input({ hasClass: false }))?.id, 'class')
  assert.equal(todayQuest(input())?.id, 'verify')
  assert.equal(todayQuest(input({ events: [on('sign-in')] }))?.id, 'forge')
  const lit = input({ events: [on('sign-in'), on('plan-set')], plan: PLAN })
  assert.equal(todayQuest(lit)?.id, 'radar')
  assert.equal(todayQuest({ ...lit, events: [...lit.events, on('token-check')] })?.id, 'ask')
  assert.deepEqual(
    questPath(input()).map((quest) => quest.id),
    ['class', 'verify', 'forge', 'radar', 'ask', 'buy', 'vault'],
  )
})

test('after the free steps the buy comes first, every day, then the vault', () => {
  const free = [on('sign-in'), on('plan-set'), on('token-check'), on('ask')]
  const first = todayQuest(input({ events: free, plan: PLAN }))
  assert.equal(first?.id, 'buy')
  assert.equal(first?.title, 'Sign your first buy')
  assert.match(first?.say ?? '', /SOL buy is ready/)
  // Bought before, not today: today's buy comes before the vault.
  const yesterday = input({ events: free, fills: [fill('2026-12-15')], plan: PLAN })
  assert.equal(todayQuest(yesterday)?.title, 'Sign today’s buy')
  // Bought today: the vault is next, with the idle dollars in Ren's words.
  const today = input({ events: free, fills: [fill(TODAY)], idleUsd: 68.21, plan: PLAN })
  assert.equal(todayQuest(today)?.id, 'vault')
  assert.match(todayQuest(today)?.say ?? '', /\$68\.21 in dollars doing nothing/)
  // Everything done for today.
  assert.equal(todayQuest({ ...today, events: [...free, on('deposit')] }), null)
})

test('a paused forge does not leave Ren asking for a buy that cannot happen', () => {
  const paused = { ...PLAN, enabled: false }
  const quest = todayQuest(
    input({ events: [on('sign-in'), on('plan-set'), on('token-check'), on('ask')], plan: paused }),
  )
  assert.equal(quest?.id, 'vault')
  assert.equal(
    dailyQuests(input({ plan: paused })).some((item) => item.id === 'buy'),
    false,
  )
})

test('daily quests reset each day', () => {
  const daily = dailyQuests(input({ events: [on('token-check', '2026-12-15'), on('ask')], plan: PLAN }))
  assert.deepEqual(
    daily.map((quest) => [quest.id, quest.done]),
    [
      ['buy', false],
      ['radar', false],
      ['ask', true],
    ],
  )
})

test('the chest opens once a day, after any quest, and gives the same XP however often it is read', () => {
  assert.equal(chestState([on('check-in')], [], NOW).state, 'locked')
  assert.equal(chestState([on('token-check')], [], NOW).state, 'ready')
  assert.equal(chestState([], [fill(TODAY)], NOW).state, 'ready')
  assert.equal(chestState([on('token-check'), on('chest')], [], NOW).state, 'open')
  const xp = chestXp(TODAY)
  assert.equal(chestXp(TODAY), xp)
  assert.ok(xp >= CHEST_RANGE[0] && xp <= CHEST_RANGE[1])
  // Over a month the chest is not the same every day.
  const month = Array.from({ length: 30 }, (_, i) => chestXp(`2026-11-${String(i + 1).padStart(2, '0')}`))
  assert.ok(new Set(month).size > 5)
  const game = summarizeGame([], [on('chest'), on('chest', '2026-12-15')])
  assert.equal(game.xp, chestXp(TODAY) + chestXp('2026-12-15'))
})

test('the next region and the XP it still takes', () => {
  assert.deepEqual(nextUnlock(1, 40), { name: 'Sol Highlands', xpToGo: 60 })
  assert.deepEqual(nextUnlock(2, 120), { name: 'Ember Peaks', xpToGo: 480 })
  assert.equal(nextUnlock(9, 5000), null)
})

test('a widget tap on a quest opens the screen that does it', () => {
  const routes = Object.fromEntries(questPath(input()).map((quest) => [quest.id, questRoute(quest, PLAN)]))
  assert.deepEqual(routes, {
    ask: '/ren',
    buy: '/review',
    class: '/',
    forge: '/forge',
    radar: '/radar',
    vault: '/earn',
    verify: '/',
  })
  // With the forge out, the buy quest leads to the forge to relight it.
  const buy = questPath(input()).find((quest) => quest.id === 'buy')!
  assert.equal(questRoute(buy, { ...PLAN, enabled: false }), '/forge')
  assert.equal(questRoute(buy, null), '/forge')
})
