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

const ASSETS = new Map([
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
    const rewardShare = apyReward / apy
    let risk
    let why
    if (asset === 'SOL') {
      risk = 'medium'
      why =
        project.kind === 'stake'
          ? `Staked SOL. It earns about ${pct(apy)} a year in SOL, and its dollar value moves with the price of SOL.`
          : `SOL lent to borrowers. It earns in SOL, and its dollar value moves with the price of SOL.`
    } else if (rewardShare >= 0.3) {
      risk = 'high'
      why = `${pct(apyReward)} of the ${pct(apy)} is paid in reward tokens, which can stop at any time.`
    } else if (apy > 6) {
      risk = 'high'
      why = `A dollar yield this high comes from riskier borrowers or real-world loans, chosen by a curator.`
    } else {
      risk = 'low'
      why = `Dollars lent on one of Solana's largest markets. The rate moves with demand for loans.`
    }

    pools.push({
      apy,
      apyBase,
      apyReward,
      asset,
      assetMint,
      // Rendi can already buy JitoSOL as the daily buy, so that pool can be chosen in one tap.
      buyMint: row.symbol === 'JITOSOL' ? JITOSOL_MINT : null,
      detail: row.poolMeta && row.poolMeta !== 'Earn' ? row.poolMeta : project.kind === 'stake' ? 'Liquid staking' : 'Earn',
      id: row.pool,
      project: project.name,
      risk,
      symbol: row.symbol,
      tvlUsd,
      url: `https://defillama.com/yields/pool/${row.pool}`,
      why,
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
  const pools = await deps.cache.wrap('llama-pools', 30 * 60_000, async () => {
    const response = await (deps.fetch ?? fetch)(LLAMA_POOLS_URL, { signal: AbortSignal.timeout(25_000) })
    if (!response.ok) throw new Error(`Yield data answered ${response.status}.`)
    const body = await response.json()
    return pickPools(body?.data)
  })
  const { pick, pools: ranked } = rankForProfile(pools, profile)
  const mints = [...new Set(ranked.map((pool) => pool.assetMint))]
  const metadata = await deps.coingecko.tokenMetadata(mints).catch(() => new Map())
  return {
    asOf: new Date().toISOString(),
    attribution: 'Yields from DefiLlama. Token data from CoinGecko.',
    pick,
    pools: ranked.map((pool) => ({ ...pool, imageUrl: metadata.get(pool.assetMint)?.imageUrl ?? null })),
    profile,
  }
}
