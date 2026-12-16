const BASE_URLS = {
  demo: 'https://api.coingecko.com/api/v3',
  pro: 'https://pro-api.coingecko.com/api/v3',
}
const KEY_HEADERS = { demo: 'x-cg-demo-api-key', pro: 'x-cg-pro-api-key' }
/**
 * Coingecko's keyless public endpoints: the same JSON, a much lower rate limit. Used only when the
 * server has no key yet, so the app still shows a wallet instead of an error. Onchain data comes from
 * GeckoTerminal's public API, which is what the paid /onchain routes are built on.
 */
const PUBLIC_URLS = { coins: 'https://api.coingecko.com/api/v3', onchain: 'https://api.geckoterminal.com/api/v2' }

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
/**
 * Coingecko coin ids of the tokens every buy is paid with. When the onchain price endpoint has no price
 * for one of them (it happens, even for USDC), the coin's market price is used instead of failing.
 */
const COIN_IDS = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'usd-coin',
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'tether',
  So11111111111111111111111111111111111111112: 'solana',
}

const MAJOR_QUOTES = [
  'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', // USDC
  'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', // USDT
  'So11111111111111111111111111111111111111112', // SOL
]
const SETTLED_AFTER_MS = 8 * 86_400_000

/**
 * Pure: which pool to read a token's price history from.
 * Anyone can open a pool against SOL or USDC with a made-up token and report a huge reserve, so the
 * biggest pool on the list is not trusted. The other side has to be a major coin, a pool older than
 * a week wins over a new one, and only then does size decide.
 */
export function pickHistoryPool(pools, mint, now = Date.now()) {
  const candidates = []
  for (const pool of pools) {
    const base = pool?.relationships?.base_token?.data?.id?.replace(/^solana_/, '')
    const quote = pool?.relationships?.quote_token?.data?.id?.replace(/^solana_/, '')
    const other = base === mint ? quote : quote === mint ? base : null
    const address = pool?.attributes?.address
    if (!address || !other || other === mint || !MAJOR_QUOTES.includes(other)) continue
    const created = Date.parse(pool.attributes.pool_created_at ?? '')
    candidates.push({
      address,
      reserve: toNumber(pool.attributes.reserve_in_usd) ?? 0,
      settled: Number.isFinite(created) && now - created > SETTLED_AFTER_MS,
    })
  }
  const settled = candidates.filter((candidate) => candidate.settled)
  const best = (settled.length > 0 ? settled : candidates).sort((a, b) => b.reserve - a.reserve)[0]
  return best?.address ?? null
}

export function createCoinGecko({ apiKey, plan = 'pro', baseUrl, cache, fetchImpl = fetch }) {
  const root = baseUrl ?? BASE_URLS[plan]
  if (!root) throw new Error(`Unknown COINGECKO_PLAN "${plan}". Use "pro" or "demo".`)
  const keyless = !apiKey && !baseUrl

  /** Pure: where a path is asked for. With a key (or a test stub) everything goes to one root. */
  function address(path) {
    if (!keyless) return root + path
    return path.startsWith('/onchain/') ? PUBLIC_URLS.onchain + path.slice('/onchain'.length) : PUBLIC_URLS.coins + path
  }

  async function get(path, params = {}, { ttlMs = 30_000 } = {}) {
    const url = new URL(address(path))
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

  /**
   * Onchain prices, 24h change, liquidity and volume. Paid plans take 100 mints per call, Demo takes 30.
   * A long list takes several calls. With `partialOk`, a rate limit after the first call stops there:
   * the mints asked so far are returned and the rest are listed in `result.skipped`, so a wallet full of
   * airdropped tokens still gets its main balances instead of an error.
   */
  async function tokenPrices(mints, { partialOk = false } = {}) {
    const result = new Map()
    result.skipped = []
    const unpriced = new Map()
    const batches = chunks(mints, plan === 'pro' && !keyless ? 100 : 30)
    for (const [index, chunk] of batches.entries()) {
      let json
      try {
        json = await get(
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
      } catch (error) {
        if (partialOk && index > 0 && error instanceof CoinGeckoError && error.status === 429) {
          result.skipped = batches.slice(index).flat()
          break
        }
        throw error
      }
      const a = json?.data?.attributes ?? {}
      for (const mint of chunk) {
        const price = toNumber(a.token_prices?.[mint])
        const liquidityUsd = toNumber(a.total_reserve_in_usd?.[mint])
        if (price === null) {
          if (COIN_IDS[mint]) unpriced.set(mint, liquidityUsd)
          continue
        }
        result.set(mint, {
          change24hPct: toNumber(a.h24_price_change_percentage?.[mint]),
          liquidityUsd,
          marketCapUsd: toNumber(a.market_cap_usd?.[mint]),
          priceUsd: price,
          volume24hUsd: toNumber(a.h24_volume_usd?.[mint]),
        })
      }
    }
    if (unpriced.size > 0) await fillFromCoinPrices(result, unpriced)
    return result
  }

  /** Fills the price of a pay-with token from the coin's market price. The onchain answer stands if this fails. */
  async function fillFromCoinPrices(result, unpriced) {
    try {
      const ids = [...unpriced.keys()].map((mint) => COIN_IDS[mint])
      const json = await get(
        '/simple/price',
        { ids: ids.join(','), include_24hr_change: true, include_24hr_vol: true, include_market_cap: true, vs_currencies: 'usd' },
        { ttlMs: 30_000 },
      )
      for (const [mint, liquidityUsd] of unpriced) {
        const row = json?.[COIN_IDS[mint]]
        const price = toNumber(row?.usd)
        if (price === null) continue
        result.set(mint, {
          change24hPct: toNumber(row.usd_24h_change),
          liquidityUsd,
          marketCapUsd: toNumber(row.usd_market_cap),
          priceUsd: price,
          volume24hUsd: toNumber(row.usd_24h_vol),
        })
      }
    } catch {
      // Leave them unpriced: callers already handle a token with no price.
    }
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

  /**
   * Endpoints this key's plan turned down. They are not asked again for an hour, so a Demo key does not
   * spend its per-minute limit on calls that can only fail.
   */
  const offPlanUntil = new Map()
  const isOffPlan = (name) => (offPlanUntil.get(name) ?? 0) > Date.now()
  function noteOffPlan(name, error) {
    if (error instanceof CoinGeckoError && (error.status === 401 || error.status === 403)) {
      offPlanUntil.set(name, Date.now() + 60 * 60_000)
    }
  }

  /** Wallet PnL (Analyst plan and above). Returns null when the plan does not include it. */
  async function walletPnl(wallet) {
    if (keyless || isOffPlan('pnl')) return null
    try {
      const json = await get(
        `/onchain/wallets/${wallet}/pnl`,
        { networks: 'solana', per_page: 300, sort: 'unrealized_pnl_usd_desc' },
        { ttlMs: 5 * 60_000 },
      )
      return json?.data?.attributes ?? null
    } catch (error) {
      // Extra detail, never a reason to lose the briefing: any failure here means "no PnL this time".
      noteOffPlan('pnl', error)
      return null
    }
  }

  /** AI Coin Insights for one coin (Analyst plan and above). Returns [] when unavailable. */
  async function coinInsights(coinId, perPage = 2) {
    if (keyless || isOffPlan('insights')) return []
    try {
      const json = await get('/insights', { coin_id: coinId, per_page: perPage }, { ttlMs: 30 * 60_000 })
      return Array.isArray(json) ? json : []
    } catch (error) {
      noteOffPlan('insights', error)
      return []
    }
  }

  /**
   * Daily closing prices in USD, oldest first, read from a pool chosen by pickHistoryPool.
   * Returns [] when Coingecko has no trustworthy pool or no candles for the token.
   */
  async function tokenDailyCloses(mint, days = 7) {
    const pools = await get(`/onchain/networks/solana/tokens/${mint}/pools`, { page: 1 }, { ttlMs: 6 * 60 * 60_000 })
    const pool = pickHistoryPool(pools?.data ?? [], mint)
    if (!pool) return []
    const json = await get(
      `/onchain/networks/solana/pools/${pool}/ohlcv/day`,
      { currency: 'usd', limit: days, token: mint },
      { ttlMs: 60 * 60_000 },
    )
    return (json?.data?.attributes?.ohlcv_list ?? [])
      .map((candle) => ({ close: toNumber(candle?.[4]), time: Number(candle?.[0]) }))
      .filter((candle) => candle.close !== null && Number.isFinite(candle.time))
      .sort((a, b) => a.time - b.time)
  }

  async function ping() {
    return get('/ping', {}, { ttlMs: 0 })
  }

  return { coinInsights, get, keyless, ping, plan, tokenDailyCloses, tokenInfo, tokenMetadata, tokenPrices, walletPnl }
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
