import { toNumber } from './coingecko.mjs'
import { compactUsd } from './format.mjs'
import { SOL_MINT } from './tokens.mjs'

/**
 * Pure: turns Coingecko Token Info and market data into plain-language flags.
 * level "block" means the app refuses to sign, "warn" asks the user to look, "ok" and "info" are reassurance.
 */
export function assessToken({ mint, info, market }) {
  const flags = []
  const known = Boolean(info?.gt_verified || info?.coingecko_coin_id)
  const liquidityUsd = market?.liquidityUsd ?? null

  if (mint === SOL_MINT) {
    return { flags: [{ code: 'native', level: 'ok', text: 'SOL is the native coin of Solana.' }], verdict: 'ok' }
  }
  if (!market) {
    flags.push({ code: 'no-price', level: 'block', text: 'Coingecko has no market price for this token.' })
  }

  const honeypot = yesNo(info?.is_honeypot)
  if (honeypot === 'yes') {
    flags.push({ code: 'honeypot', level: 'block', text: 'Flagged as a honeypot: you may not be able to sell it.' })
  }

  if (liquidityUsd !== null) {
    if (liquidityUsd < 10_000) {
      flags.push({ code: 'liquidity', level: 'block', text: `Only ${compactUsd(liquidityUsd)} of liquidity. Selling later could be impossible.` })
    } else if (liquidityUsd < 100_000) {
      flags.push({ code: 'liquidity', level: 'warn', text: `Thin liquidity (${compactUsd(liquidityUsd)}). Prices can move a lot when you sell.` })
    } else {
      flags.push({ code: 'liquidity', level: 'ok', text: `${compactUsd(liquidityUsd)} of liquidity across its pools.` })
    }
  }

  const freeze = yesNo(info?.freeze_authority)
  if (freeze === 'yes') {
    flags.push(
      known
        ? { code: 'freeze', level: 'info', text: 'The issuer can freeze this token. That is normal for regulated stablecoins and tokenized stocks.' }
        : { code: 'freeze', level: 'warn', text: 'Someone can freeze this token in your wallet.' },
    )
  }
  const mintAuthority = yesNo(info?.mint_authority)
  if (mintAuthority === 'yes') {
    flags.push(
      known
        ? { code: 'mint', level: 'info', text: 'The issuer can create more of this token.' }
        : { code: 'mint', level: 'warn', text: 'Someone can create more of this token at any time, which can crash the price.' },
    )
  }
  if (freeze === 'no' && mintAuthority === 'no') {
    flags.push({ code: 'authorities', level: 'ok', text: 'Nobody can freeze it or create more of it.' })
  }

  const top10 = toNumber(info?.holders?.distribution_percentage?.top_10)
  if (top10 !== null && top10 >= 60 && !known) {
    flags.push({ code: 'holders', level: 'warn', text: `The 10 biggest wallets hold ${top10.toFixed(0)}% of the supply.` })
  }

  const gtScore = toNumber(info?.gt_score)
  if (gtScore !== null && gtScore < 30) {
    flags.push({ code: 'score', level: 'warn', text: `Low trust score on Coingecko (${gtScore.toFixed(0)} out of 100).` })
  }
  if (info?.gt_verified) {
    flags.push({ code: 'verified', level: 'ok', text: 'Verified on GeckoTerminal.' })
  }

  const verdict = flags.some((flag) => flag.level === 'block') ? 'block' : flags.some((flag) => flag.level === 'warn') ? 'warn' : 'ok'
  return { flags, verdict }
}

export async function getTokenCheck({ coingecko }, mint) {
  const [info, prices] = await Promise.all([
    coingecko.tokenInfo(mint).catch((error) => {
      if (error?.status === 404) return null
      throw error
    }),
    coingecko.tokenPrices([mint]),
  ])
  const market = prices.get(mint) ?? null
  const { flags, verdict } = assessToken({ info, market, mint })
  return {
    attribution: 'Data provided by CoinGecko',
    change24hPct: market?.change24hPct ?? null,
    decimals: info?.decimals ?? null,
    flags,
    gtScore: toNumber(info?.gt_score),
    holders: info?.holders
      ? { count: info.holders.count ?? null, top10Pct: toNumber(info.holders.distribution_percentage?.top_10) }
      : null,
    imageUrl: typeof info?.image_url === 'string' && info.image_url.startsWith('https://') ? info.image_url : null,
    liquidityUsd: market?.liquidityUsd ?? null,
    mint,
    name: info?.name ?? null,
    priceUsd: market?.priceUsd ?? null,
    symbol: mint === SOL_MINT ? 'SOL' : (info?.symbol ?? null),
    verdict,
    volume24hUsd: market?.volume24hUsd ?? null,
  }
}

function yesNo(value) {
  if (value === true) return 'yes'
  if (value === false) return 'no'
  if (typeof value !== 'string') return 'unknown'
  const normalized = value.toLowerCase()
  if (normalized === 'yes' || normalized === 'no') return normalized
  if (normalized === 'unknown' || normalized === '') return 'unknown'
  // Some responses carry the authority address instead of "yes".
  return 'yes'
}
