import { useStore } from '@nanostores/react'
import { atom } from 'nanostores'

import { type ChatTurn, KEPT_TURNS } from '@/features/ask/data-access/ask-logic'
import { readJson, writeJson } from '@/features/shared/data-access/storage'

const key = (wallet: string) => `ask:${wallet}`

/** Each wallet's chat, kept on this phone only. Loaded from storage the first time it is read. */
const $chats = atom<Record<string, ChatTurn[]>>({})

export function chatFor(wallet: string) {
  return $chats.get()[wallet] ?? readJson<ChatTurn[]>(key(wallet), [])
}

export function addTurn(wallet: string, turn: ChatTurn) {
  const next = [...chatFor(wallet), turn].slice(-KEPT_TURNS)
  writeJson(key(wallet), next)
  $chats.set({ ...$chats.get(), [wallet]: next })
}

export function clearChat(wallet: string) {
  writeJson(key(wallet), [])
  $chats.set({ ...$chats.get(), [wallet]: [] })
}

export function useChat(wallet: string) {
  const chats = useStore($chats)
  return chats[wallet] ?? readJson<ChatTurn[]>(key(wallet), [])
}
