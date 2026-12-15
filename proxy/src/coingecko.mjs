const BASE_URLS = {
  demo: 'https://api.coingecko.com/api/v3',
  pro: 'https://pro-api.coingecko.com/api/v3',
}
const KEY_HEADERS = { demo: 'x-cg-demo-api-key', pro: 'x-cg-pro-api-key' }

export class CoinGeckoError extends Error {
  constructor(message, { status, path }) {
    super(message)
    this.name = 'CoinGeckoError'
    this.status = status
    this.path = path
  }
}

/**
 * Minimal Coingecko API client. The key only ever lives here, on the server.
 * `baseUrl` exists so tests can point the client at a stub.
 */
export function createCoinGecko({ apiKey, plan = 'pro', baseUrl, cache, fetchImpl = fetch }) {
  const root = baseUrl ?? BASE_URLS[plan]
  if (!root) throw new Error(`Unknown COINGECKO_PLAN "${plan}". Use "pro" or "demo".`)

  async function get(path, params = {}, { ttlMs = 30_000 } = {}) {
    const url = new URL(root + path)
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
    }
    const load = async () => {
      const headers = { accept: 'application/json' }
      if (apiKey) headers[KEY_HEADERS[plan]] = apiKey
      const response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(15_000) })
      if (!response.ok) {
        const body = await response.text().catch(() => '')
        throw new CoinGeckoError(`Coingecko ${response.status} on ${path}: ${body.slice(0, 200)}`, {
          path,
          status: response.status,
        })
      }
      return response.json()
    }
    return cache ? cache.wrap(`cg:${url.pathname}?${url.searchParams}`, ttlMs, load) : load()
  }

  /** Onchain prices, 24h change, liquidity and volume. Paid plans take 100 mints per call, Demo takes 30. */
  async function tokenPrices(mints) {
    const result = new Map()
    for (const chunk of chunks(mints, plan === 'pro' ? 100 : 30)) {
      const json = await get(
        `/onchain/simple/networks/solana/token_price/${chunk.join(',')}`,
        {
          include_24hr_price_change: true,
          include_24hr_vol: true,
          include_market_cap: true,
          include_total_reserve_in_usd: true,
          mcap_fdv_fallback: true,
        },
        { ttlMs: 30_000 },
      )
      const a = json?.data?.attributes ?? {}
      for (const mint of chunk) {
        const price = toNumber(a.token_prices?.[mint])
        if (price === null) continue
        result.set(mint, {
          change24hPct: toNumber(a.h24_price_change_percentage?.[mint]),
          liquidityUsd: toNumber(a.total_reserve_in_usd?.[mint]),
          marketCapUsd: toNumber(a.market_cap_usd?.[mint]),
          priceUsd: price,
          volume24hUsd: toNumber(a.h24_volume_usd?.[mint]),
        })
      }
    }
    return result
  }

  /** Name, symbol, decimals, image and Coingecko coin id for up to 30 mints per call. Cached for a day. */
  async function tokenMetadata(mints) {
    const result = new Map()
    const missing = []
    for (const mint of mints) {
      const hit = cache?.get(`cg:meta:${mint}`)
      if (hit) result.set(mint, hit)
      else missing.push(mint)
    }
    for (const chunk of chunks(missing, 30)) {
      const json = await get(`/onchain/networks/solana/tokens/multi/${chunk.join(',')}`, {}, { ttlMs: 60_000 })
      for (const item of json?.data ?? []) {
        const a = item.attributes ?? {}
        if (!a.address) continue
        const meta = {
          coingeckoCoinId: a.coingecko_coin_id ?? null,
          decimals: a.decimals ?? null,
          imageUrl: isUrl(a.image_url) ? a.image_url : null,
          name: a.name ?? null,
          symbol: a.symbol ?? null,
        }
        result.set(a.address, meta)
        cache?.set(`cg:meta:${a.address}`, meta, 24 * 60 * 60_000)
      }
    }
    return result
  }

  /** Token Info: GT score, holders, mint and freeze authority, honeypot flag. */
  async function tokenInfo(mint) {
    const json = await get(`/onchain/networks/solana/tokens/${mint}/info`, {}, { ttlMs: 10 * 60_000 })
    return json?.data?.attributes ?? null
  }

  /** Wallet PnL (Analyst plan and above). Returns null when the plan does not include it. */
  async function walletPnl(wallet) {
    try {
      const json = await get(
        `/onchain/wallets/${wallet}/pnl`,
        { networks: 'solana', per_page: 300, sort: 'unrealized_pnl_usd_desc' },
        { ttlMs: 5 * 60_000 },
      )
      return json?.data?.attributes ?? null
    } catch (error) {
      if (isPlanOrMissing(error)) return null
      throw error
    }
  }

  /** AI Coin Insights for one coin (Analyst plan and above). Returns [] when unavailable. */
  async function coinInsights(coinId, perPage = 2) {
    try {
      const json = await get('/insights', { coin_id: coinId, per_page: perPage }, { ttlMs: 30 * 60_000 })
      return Array.isArray(json) ? json : []
    } catch (error) {
      if (isPlanOrMissing(error)) return []
      throw error
    }
  }

  async function ping() {
    return get('/ping', {}, { ttlMs: 0 })
  }

  return { coinInsights, get, ping, plan, tokenInfo, tokenMetadata, tokenPrices, walletPnl }
}

function isPlanOrMissing(error) {
  return error instanceof CoinGeckoError && [400, 401, 403, 404].includes(error.status)
}

export function toNumber(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

function isUrl(value) {
  return typeof value === 'string' && value.startsWith('https://')
}

function chunks(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}
