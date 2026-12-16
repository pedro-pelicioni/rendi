import { BadRequest } from './quote.mjs'
import { ASSETS, classify, MIN_TVL_USD } from './yields.mjs'

/**
 * Pods (api.pods.finance) builds deposit and withdrawal transactions into lending protocols. On Solana it covers
 * Kamino's main market. Rendi uses it so a person can put idle dollars to work from the app: the server asks Pods
 * for the transaction, and the person's own wallet signs it after Rendi's review. Pods never holds the funds and
 * the key stays on the server.
 */
export const PODS_URL = 'https://api.pods.finance'
export class PodsError extends Error {
  constructor(status, message, code = null) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** A new Pods account may move at most this many dollars in one transaction until Pods approves it. */
export const DEFAULT_MAX_USD = 100
const DOLLARS = new Set(['PYUSD', 'USDC', 'USDT'])
/** SOL has no dollar price here; Pods' own dollar limit applies to it. */
const MAX_SOL = 50

/** Pure: what a person reads when Pods refuses a transaction. */
export function podsMessage({ code, message }, maxUsd = DEFAULT_MAX_USD) {
  if (code === 'PLG_TRANSACTION_LIMIT_EXCEEDED') return `Deposits through Rendi are limited to $${maxUsd} at a time for now.`
  if (/obligation does not exist/i.test(message ?? '')) return 'There is nothing in this market to withdraw yet.'
  return String(message ?? 'The deposit service refused this request.').slice(0, 200)
}

export function createPods({ apiKey, baseUrl = PODS_URL, cache, fetchImpl = fetch, maxUsd = DEFAULT_MAX_USD }) {
  async function call(path, params) {
    const url = new URL(path, baseUrl)
    for (const [key, value] of Object.entries(params ?? {})) url.searchParams.set(key, String(value))
    const response = await fetchImpl(url, {
      headers: { accept: 'application/json', 'x-api-key': apiKey },
      signal: AbortSignal.timeout(20_000),
    })
    const body = await response.json().catch(() => null)
    if (!response.ok) {
      const code = body?.error?.code ?? null
      const message = body?.error?.message ?? body?.message ?? `Pods answered ${response.status}.`
      throw new PodsError(response.status, podsMessage({ code, message }, maxUsd), code)
    }
    return body
  }

  /** The Solana strategies this account can use, for 15 minutes. */
  async function strategies() {
    return cache.wrap('pods-strategies', 15 * 60_000, async () => {
      const body = await call('/strategies', { limit: 100, network: 'solana' })
      return Array.isArray(body?.data) ? body.data : []
    })
  }

  /** An unsigned transaction for the person's wallet: deposit ("lend") or withdraw. */
  async function transaction({ action, amount, strategyId, wallet }) {
    const strategy = (await strategies()).find((item) => item.id === strategyId)
    const plan = planTransaction({ action, amount, maxUsd, strategy })
    const body = await call(`/strategies/${encodeURIComponent(strategy.id)}/bytecode`, {
      action,
      amount: plan.amountRaw,
      wallet,
    })
    if (typeof body?.transaction !== 'string') throw new PodsError(502, 'Pods returned no transaction.')
    return {
      ...plan,
      asOf: new Date().toISOString(),
      feeCharged: body.feeCharged ?? '0',
      strategyId: strategy.id,
      transaction: body.transaction,
      via: 'Pods',
    }
  }

  return { enabled: Boolean(apiKey), maxUsd, strategies, transaction }
}

/** Pure: checks a request against the strategy and turns the amount into the token's smallest unit. */
export function planTransaction({ action, amount, maxUsd = DEFAULT_MAX_USD, strategy }) {
  if (!strategy || strategy.network !== 'solana' || !strategy.isActive || strategy.paused) {
    throw new BadRequest('Unknown or paused strategy.')
  }
  if (action !== 'lend' && action !== 'withdraw') throw new BadRequest('action must be lend or withdraw.')
  if (!strategy.availableActions?.includes(action)) throw new BadRequest(`This strategy does not support ${action}.`)
  const asset = ASSETS.get(strategy.underlyingAsset)
  const decimals = Number(strategy.underlyingDecimals)
  if (!asset || !Number.isInteger(decimals)) throw new BadRequest('Rendi does not support this asset.')
  const text = String(amount ?? '')
  if (!/^\d+(\.\d+)?$/.test(text)) throw new BadRequest('amount must be a positive number.')
  const value = Number(text)
  const max = DOLLARS.has(asset) ? maxUsd : MAX_SOL
  if (!(value > 0)) throw new BadRequest('amount must be above 0.')
  if (value > max) {
    throw new BadRequest(
      DOLLARS.has(asset) ? `Deposits through Rendi are limited to $${max} at a time for now.` : `amount must be at most ${max} ${asset}.`,
    )
  }
  const [whole, fraction = ''] = text.split('.')
  // Extra digits beyond the token's precision are dropped, never rounded up.
  const amountRaw = (BigInt(whole) * 10n ** BigInt(decimals) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0')).toString()
  if (amountRaw === '0') throw new BadRequest('amount is too small.')
  return { action, amount: text, amountRaw, asset, assetMint: strategy.underlyingAsset, decimals }
}

/** Pure: Pods strategies as pools in Rendi's list, with what is needed to deposit from the app. */
export function podsPools(strategies, { maxUsd = DEFAULT_MAX_USD } = {}) {
  const pools = []
  for (const strategy of Array.isArray(strategies) ? strategies : []) {
    if (strategy?.network !== 'solana' || !strategy.isActive || strategy.paused) continue
    if (!strategy.availableActions?.includes('lend') || !strategy.availableActions.includes('withdraw')) continue
    const asset = ASSETS.get(strategy.underlyingAsset)
    const apy = Number(strategy.netAPY ?? strategy.apy) * 100
    const tvlUsd = Number(strategy.marketData?.tvlUsd)
    if (!asset || !(apy >= 0.5) || !(tvlUsd >= MIN_TVL_USD)) continue
    pools.push({
      // Pods deposits into the reserves of Kamino's main market.
      ...classify({ apy, asset, kind: 'lend', market: 'main' }),
      apy,
      apyBase: apy,
      apyReward: 0,
      asset,
      assetMint: strategy.underlyingAsset,
      buyMint: null,
      deposit: { maxUsd, strategyId: strategy.id, via: 'Pods' },
      detail: 'Main market',
      id: `pods:${strategy.id}`,
      project: strategy.protocolInfo?.name ?? strategy.protocol ?? 'Kamino',
      symbol: asset,
      tvlUsd,
      url: 'https://pods-strategies.pods.finance/',
    })
  }
  return pools
}
