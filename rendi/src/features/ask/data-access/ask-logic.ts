/** Pure rules for the chat with Ren: what goes to the server, and which questions to offer. */

export interface ChatTurn {
  /** ISO time. */
  at: string
  content: string
  role: 'assistant' | 'user'
}

export interface AskTurn {
  content: string
  role: 'assistant' | 'user'
}

/** Turns the server reads: the server keeps the last twelve, so a few more would only cost bytes. */
export const SENT_TURNS = 12
export const KEPT_TURNS = 40
export const MAX_QUESTION = 600

/** The conversation as the server takes it: starting on a question, the newest turns only. */
export function requestTurns(turns: ChatTurn[], question: string): AskTurn[] {
  const recent = [
    ...turns.map(({ content, role }) => ({ content, role })),
    { content: question, role: 'user' as const },
  ].slice(-SENT_TURNS)
  while (recent.length > 1 && recent[0].role !== 'user') recent.shift()
  return recent
}

/** A question worth asking now, from what the wallet and the game look like. */
export function suggestionsFor({
  hasHoldings,
  idleUsd,
  level,
  vaultOpen,
}: {
  hasHoldings: boolean
  idleUsd: number
  level: number
  vaultOpen: boolean
}): string[] {
  const list = hasHoldings
    ? ['Why did my wallet move today?', 'Which of my tokens is the riskiest?']
    : ['What should I know before I start?']
  if (idleUsd >= 1) list.push('Where could my idle dollars earn?')
  list.push(vaultOpen ? 'How is my vault doing?' : 'Is the vault key worth it for me?')
  list.push(level < 3 ? 'How do I level up fast and safely?' : 'What is my next quest?')
  return list.slice(0, 4)
}
