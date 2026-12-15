/** In-memory TTL cache that also shares one in-flight request between concurrent callers. */
export function createCache({ maxEntries = 2000, now = () => Date.now() } = {}) {
  const entries = new Map()
  const inflight = new Map()

  function get(key) {
    const hit = entries.get(key)
    if (!hit) return undefined
    if (hit.expiresAt <= now()) {
      entries.delete(key)
      return undefined
    }
    return hit.value
  }

  function set(key, value, ttlMs) {
    if (entries.size >= maxEntries) {
      // Drop the oldest entry; Map keeps insertion order.
      entries.delete(entries.keys().next().value)
    }
    entries.set(key, { expiresAt: now() + ttlMs, value })
  }

  async function wrap(key, ttlMs, load) {
    const cached = get(key)
    if (cached !== undefined) return cached
    const pending = inflight.get(key)
    if (pending) return pending
    const promise = (async () => {
      try {
        const value = await load()
        if (value !== undefined) set(key, value, ttlMs)
        return value
      } finally {
        inflight.delete(key)
      }
    })()
    inflight.set(key, promise)
    return promise
  }

  return { get, set, wrap }
}
