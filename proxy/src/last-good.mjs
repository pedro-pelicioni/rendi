/**
 * Keeps the last good answer of the read-only screens, to show it again when market data is briefly
 * unavailable (Coingecko's per-minute limit, a timeout). Every one of these answers carries its own
 * `asOf`, so a replayed one still tells the truth about its age.
 *
 * Quotes and token safety checks are never replayed: a price to sign at and a safety verdict have to
 * be fresh or fail.
 */
const REPLAYABLE = new Set(['/v1/briefing', '/v1/history', '/v1/targets', '/v1/yields'])
export const REPLAY_FOR_MS = 10 * 60_000

export function createLastGood({ keepMs = REPLAY_FOR_MS, maxEntries = 500, now = () => Date.now() } = {}) {
  const entries = new Map()

  function keyOf(url) {
    const path = url.pathname.replace(/\/+$/, '') || '/'
    if (!REPLAYABLE.has(path)) return null
    const query = [...url.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b))
    return `${path}?${new URLSearchParams(query)}`
  }

  return {
    /** The last good answer for this URL, or undefined when there is none recent enough. */
    recall(url) {
      const key = keyOf(url)
      const hit = key ? entries.get(key) : undefined
      if (!hit) return undefined
      if (now() - hit.at > keepMs) {
        entries.delete(key)
        return undefined
      }
      return hit.body
    },
    remember(url, body) {
      const key = keyOf(url)
      if (!key || typeof body?.asOf !== 'string') return
      entries.delete(key)
      if (entries.size >= maxEntries) entries.delete(entries.keys().next().value)
      entries.set(key, { at: now(), body })
    },
  }
}
