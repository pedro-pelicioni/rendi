import { toNumber } from './coingecko.mjs'
import { compactUsd } from './format.mjs'
import { SOL_MINT, WELL_KNOWN } from './tokens.mjs'

/**
 * Pure: turns Coingecko Token Info and market data into plain-language flags.
 * level "block" means the app refuses to sign, "warn" asks the user to look, "ok" and "info" are reassurance.
 */
export function assessToken({ mint, info, market }) {
  const flags = []
  const known = Boolean(info?.gt_verified || info?.coingecko_coin_id)
  const liquidityUsd = market?.liquidityUsd ?? null

  if (mint === SOL_MINT) {
    const flags = [{ code: 'native', level: 'ok', text: 'SOL is the native coin of Solana.' }]
    return { flags, headline: headline({ flags, known: true, verdict: 'ok' }), verdict: 'ok' }
  }

  const copied = known ? null : impersonated({ mint, name: info?.name, symbol: info?.symbol })
  if (copied) {
    flags.push({
      code: 'impostor',
      copies: copied.symbol,
      level: 'block',
      text: `Uses the name ${copied.symbol}, but the real ${copied.symbol} is a different token (${short(copied.mint)}). This one is a copy.`,
    })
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
    flags.push({ code: 'holders', level: 'warn', text: `The 10 biggest wallets hold ${Math.min(100, top10).toFixed(0)}% of the supply.` })
  }
  const holderCount = toNumber(info?.holders?.count)
  if (holderCount !== null && holderCount < 100 && !known) {
    flags.push({ code: 'few-holders', level: 'warn', text: `Only ${holderCount.toFixed(0)} ${holderCount === 1 ? 'wallet holds' : 'wallets hold'} it.` })
  }

  // Trading many times the money in the pools, by few wallets, is how fake tokens make a chart look alive.
  const volume = market?.volume24hUsd ?? null
  if (!known && volume !== null && liquidityUsd !== null && liquidityUsd > 0 && liquidityUsd < 1_000_000 && volume / liquidityUsd >= 10) {
    flags.push({
      code: 'volume',
      level: 'warn',
      text: `Traded ${compactUsd(volume)} in a day against ${compactUsd(liquidityUsd)} of liquidity. Volume like that is often faked.`,
    })
  }

  const gtScore = toNumber(info?.gt_score)
  if (gtScore !== null && gtScore < 30) {
    flags.push({ code: 'score', level: 'warn', text: `Low trust score on Coingecko (${gtScore.toFixed(0)} out of 100).` })
  }
  if (info?.gt_verified) {
    flags.push({ code: 'verified', level: 'ok', text: 'Verified on GeckoTerminal.' })
  }

  const verdict = flags.some((flag) => flag.level === 'block') ? 'block' : flags.some((flag) => flag.level === 'warn') ? 'warn' : 'ok'
  return { flags, headline: headline({ flags, known, verdict }), verdict }
}

/**
 * Pure: the well-known token this one pretends to be. The symbol counts word by word ("USDC-SOL", "$WIF"), the
 * name only as a whole ("USDC"), so "syrupUSDC", "JitoSOL" or "Ray of Light" are not taken for copies. "SOL" next
 * to another known name usually marks the chain, so the other name wins: "USDC-SOL" poses as USDC.
 */
export function impersonated({ mint, name, symbol }) {
  const words = typeof symbol === 'string' ? symbol.toUpperCase().split(/[^A-Z0-9]+/) : []
  if (typeof name === 'string') words.push(name.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  const matches = [...new Set(words)]
    .map((word) => ({ mint: WELL_KNOWN.get(word), word }))
    .filter((match) => match.mint && match.mint !== mint)
  const best = matches.find((match) => match.mint !== SOL_MINT) ?? matches[0]
  return best ? { mint: best.mint, symbol: canonical(best.word) } : null
}

/** Pure: the one line a person reads first. */
export function headline({ flags, known, verdict }) {
  const impostor = flags.find((flag) => flag.code === 'impostor')
  if (impostor) {
    return {
      label: `Fake ${impostor.copies}`,
      text: `This token copies the name of ${impostor.copies}. It is almost certainly a scam.`,
      tone: 'danger',
    }
  }
  if (flags.some((flag) => flag.code === 'honeypot')) {
    return { label: 'Likely a scam', text: 'It is flagged as a trap: once bought, it may never sell.', tone: 'danger' }
  }
  if (verdict === 'block') {
    return { label: 'High risk', text: 'There is almost no real market for it. Rendi will not buy it.', tone: 'danger' }
  }
  const warnings = flags.filter((flag) => flag.level === 'warn').length
  if (warnings >= 2 && !known) {
    return {
      label: 'Looks like a scam',
      text: `${warnings} warning signs and not listed on CoinGecko. Most tokens like this are scams.`,
      tone: 'danger',
    }
  }
  if (verdict === 'warn') {
    return { label: 'Be careful', text: 'It can be bought, but read the warning before you choose it.', tone: 'warn' }
  }
  return known
    ? { label: 'Looks legitimate', text: 'Listed on CoinGecko, with no warning signs.', tone: 'ok' }
    : { label: 'No red flags found', text: 'Not listed on CoinGecko, so check who made it before you buy.', tone: 'neutral' }
}

function canonical(word) {
  return { BONK: 'Bonk', JITOSOL: 'JitoSOL', MSOL: 'mSOL', WSOL: 'SOL' }[word] ?? word
}

function short(address) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`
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
  const assessed = assessToken({ info, market, mint })
  const { flags, verdict } = assessed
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
    headline: assessed.headline,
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
