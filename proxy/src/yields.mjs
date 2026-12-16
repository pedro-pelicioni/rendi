import { podsPools } from './pods.mjs'
import { SOL_MINT, USDC_MINT, USDT_MINT } from './tokens.mjs'

/**
 * Where idle money can earn on Solana, ranked for an investor profile. DefiLlama's yields API is free and needs no
 * key; Coingecko has no yield data, so it only adds the token logos. Only large, single-asset pools of known
 * protocols are shown: lending markets and liquid staking, never liquidity pools (impermanent loss) or tokens
 * Rendi cannot check.
 */
export const LLAMA_POOLS_URL = 'https://yields.llama.fi/pools'
export const MIN_TVL_USD = 10_000_000
const PYUSD_MINT = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'
const JITOSOL_MINT = 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn'

export const ASSETS = new Map([
  [USDC_MINT, 'USDC'],
  [USDT_MINT, 'USDT'],
  [PYUSD_MINT, 'PYUSD'],
  [SOL_MINT, 'SOL'],
])

const PROJECTS = {
  'jito-liquid-staking': { kind: 'stake', name: 'Jito' },
  'jupiter-lend': { kind: 'lend', name: 'Jupiter Lend' },
  'jupiter-staked-sol': { kind: 'stake', name: 'Jupiter' },
  'kamino-lend': { kind: 'lend', name: 'Kamino' },
  'marinade-liquid-staking': { kind: 'stake', name: 'Marinade' },
  'sanctum-infinity': { kind: 'stake', name: 'Sanctum' },
}

/** Which risks each profile sees, and which one its featured pick comes from. */
export const PROFILE_RISKS = {
  balanced: { pick: 'medium', risks: ['low', 'medium'] },
  bold: { pick: 'high', risks: ['low', 'medium', 'high'] },
  steady: { pick: 'low', risks: ['low'] },
}
const PER_RISK = 3

const pct = (value) => `${value.toFixed(value >= 10 ? 0 : 1)}%`

/** Pure: the risk class of a pool and the plain reason for it. */
export function classify({ apy, apyReward = 0, asset, kind, market = null }) {
  if (asset === 'SOL') {
    return {
      risk: 'medium',
      why:
        kind === 'stake'
          ? `Staked SOL. It earns about ${pct(apy)} a year in SOL, and its dollar value moves with the price of SOL.`
          : 'SOL lent to borrowers. It earns in SOL, and its dollar value moves with the price of SOL.',
    }
  }
  if (apyReward / apy >= 0.3) {
    return { risk: 'high', why: `${pct(apyReward)} of the ${pct(apy)} is paid in reward tokens, which can stop at any time.` }
  }
  // Kamino's main market lends to everyone on the same terms: a high rate there means loan demand is
  // high today, not that a curator picked riskier borrowers, so the class does not follow the rate.
  if (market === 'main') {
    return {
      risk: 'low',
      why:
        apy > 6
          ? "Dollars lent on Kamino's main market, one of Solana's largest. The rate is high today because many want to borrow, and it moves with that demand."
          : "Dollars lent on Kamino's main market, one of Solana's largest. The rate moves with demand for loans.",
    }
  }
  if (apy > 6) {
    return { risk: 'high', why: 'A dollar yield this high comes from riskier borrowers or real-world loans, chosen by a curator.' }
  }
  return { risk: 'low', why: "Dollars lent on one of Solana's largest markets. The rate moves with demand for loans." }
}

/** Kamino's main lending market, as DefiLlama names it. The same reserves Pods deposits into. */
const KAMINO_MAIN = new Set(['SOL/BTC Market', 'Main Market'])

/**
 * Pure: DefiLlama's pools plus the ones Rendi can deposit into through Pods. A Pods strategy replaces
 * DefiLlama's row for the same Kamino main market reserve, keeping that row's page as its link.
 */
export function mergePools(llama, pods) {
  const merged = [...llama]
  for (const pool of pods) {
    const twin = merged.findIndex((row) => row.project === 'Kamino' && KAMINO_MAIN.has(row.detail) && row.asset === pool.asset)
    if (twin >= 0) {
      const [row] = merged.splice(twin, 1)
      merged.push({ ...pool, url: row.url })
    } else {
      merged.push(pool)
    }
  }
  return merged
}

/** Pure: the pools Rendi can show, each with a risk class and a plain reason for it. */
export function pickPools(rows) {
  const pools = []
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row?.chain !== 'Solana') continue
    const project = PROJECTS[row.project]
    if (!project) continue
    const apy = Number(row.apy)
    const tvlUsd = Number(row.tvlUsd)
    if (!(tvlUsd >= MIN_TVL_USD) || !(apy >= 0.5) || row.outlier || row.exposure !== 'single' || row.ilRisk !== 'no') continue
    const assetMint = row.underlyingTokens?.[0]
    const asset = ASSETS.get(assetMint)
    if (!asset) continue
    // Jupiter Lend lists every borrow market too; its Earn pools are the plain deposits.
    if (row.project === 'jupiter-lend' && !String(row.poolMeta ?? '').startsWith('Earn')) continue

    const apyBase = Number(row.apyBase) || 0
    const apyReward = Number(row.apyReward) || 0
    pools.push({
      ...classify({ apy, apyReward, asset, kind: project.kind }),
      apy,
      apyBase,
      apyReward,
      asset,
      assetMint,
      // Rendi can already buy JitoSOL as the daily buy, so that pool can be chosen in one tap.
      buyMint: row.symbol === 'JITOSOL' ? JITOSOL_MINT : null,
      deposit: null,
      detail: row.poolMeta && row.poolMeta !== 'Earn' ? row.poolMeta : project.kind === 'stake' ? 'Liquid staking' : 'Earn',
      id: row.pool,
      project: project.name,
      symbol: row.symbol,
      tvlUsd,
      url: `https://defillama.com/yields/pool/${row.pool}`,
    })
  }
  return pools
}

/** Rewards can end, so they count half when ranking. */
export const lastingApy = (pool) => pool.apyBase + pool.apyReward / 2

/** A bigger market has a steadier rate and is easier to leave, so size counts a little: +0.25 points per 10x. */
export const rankScore = (pool) => lastingApy(pool) + 0.25 * Math.log10(Math.max(pool.tvlUsd, MIN_TVL_USD) / MIN_TVL_USD)

/** Pure: the pools a profile sees, safest kind first, the best few of each kind, and its featured pick. */
export function rankForProfile(pools, profile) {
  const rule = PROFILE_RISKS[profile] ?? PROFILE_RISKS.steady
  const ranked = rule.risks.flatMap((risk) =>
    pools
      .filter((pool) => pool.risk === risk)
      .sort((a, b) => rankScore(b) - rankScore(a) || b.tvlUsd - a.tvlUsd)
      .slice(0, PER_RISK),
  )
  const pick = ranked.find((pool) => pool.risk === rule.pick) ?? ranked[0] ?? null
  return { pick: pick?.id ?? null, pools: ranked }
}

export async function getYields(deps, profile) {
  const [llama, pods] = await Promise.all([
    deps.cache.wrap('llama-pools', 30 * 60_000, async () => {
      const response = await (deps.fetch ?? fetch)(LLAMA_POOLS_URL, { signal: AbortSignal.timeout(25_000) })
      if (!response.ok) throw new Error(`Yield data answered ${response.status}.`)
      const body = await response.json()
      return pickPools(body?.data)
    }),
    // Pods only adds pools that can be deposited into from Rendi; without it the list still loads.
    deps.pods?.enabled
      ? deps.pods
          .strategies()
          .then((list) => {
            const found = podsPools(list, { maxUsd: deps.pods.maxUsd })
            if (found.length === 0) console.error(`pods: ${list.length} strategies, none usable for deposits`)
            return found
          })
          .catch((error) => {
            console.error(`pods strategies failed: ${error?.status ?? ''} ${error?.message ?? error}`)
            return []
          })
      : [],
  ])
  const pools = mergePools(llama, pods)
  const { pick, pools: ranked } = rankForProfile(pools, profile)
  const mints = [...new Set(ranked.map((pool) => pool.assetMint))]
  const metadata = await deps.coingecko.tokenMetadata(mints).catch(() => new Map())
  return {
    asOf: new Date().toISOString(),
    attribution: pools.some((pool) => pool.deposit)
      ? 'Yields from DefiLlama and Pods. Token data from CoinGecko.'
      : 'Yields from DefiLlama. Token data from CoinGecko.',
    pick,
    pools: ranked.map((pool) => ({ ...pool, imageUrl: metadata.get(pool.assetMint)?.imageUrl ?? null })),
    profile,
  }
}
