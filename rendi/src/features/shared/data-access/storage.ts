import { createMMKV } from 'react-native-mmkv'

const storage = createMMKV({ id: 'rendi-data' })

export function readJson<T>(key: string, fallback: T): T {
  const raw = storage.getString(key)
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown) {
  storage.set(key, JSON.stringify(value))
}

export function readString(key: string) {
  return storage.getString(key) ?? null
}

export function writeString(key: string, value: string | null) {
  if (value === null) storage.remove(key)
  else storage.set(key, value)
}
