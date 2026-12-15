import { assessToken } from './tokencheck.mjs'
import { PAY_WITH, SOL_MINT, TARGETS } from './tokens.mjs'

const KNOWN_DECIMALS = new Map([...PAY_WITH, ...TARGETS].map((token) => [token.mint, token.decimals]))
const KNOWN_SYMBOLS = new Map([...PAY_WITH, ...TARGETS].map((token) => [token.mint, token.symbol]))

export class BadRequest extends Error {}

export function createJupiter({ apiKey, baseUrl, fetchImpl = fetch }) {
  const headers = { accept: 'application/json', 'content-type': 'application/json' }
  if (apiKey) headers['x-api-key'] = apiKey

  async function call(path, init) {
    const response = await fetchImpl(baseUrl + path, { ...init, headers, signal: AbortSignal.timeout(15_000) })
    const text = await response.text()
    if (!response.ok) throw new Error(`Jupiter ${response.status}: ${text.slice(0, 200)}`)
    return JSON.parse(text)
  }

  return {
    quote({ amount, inputMint, outputMint, slippageBps }) {
      const params = new URLSearchParams({
        amount: String(amount),
        inputMint,
        outputMint,
        restrictIntermediateTokens: 'true',
        slippageBps: String(slippageBps),
        swapMode: 'ExactIn',
      })
      return call(`/quote?${params}`, { method: 'GET' })
    },
    swap({ quoteResponse, wallet }) {
      return call('/swap', {
        body: JSON.stringify({ dynamicComputeUnitLimit: true, quoteResponse, userPublicKey: wallet, wrapAndUnwrapSol: true }),
        method: 'POST',
      })
    },
  }
}

/**
 * Pure: how far the quoted swap is from Coingecko's market price.
 * Positive deviationPct means the user gets less value than they give.
 */
export function compareWithMarket({ inAmountRaw, inDecimals, inPriceUsd, outAmountRaw, outDecimals, outPriceUsd }) {
  const inValueUsd = (Number(inAmountRaw) / 10 ** inDecimals) * inPriceUsd
  const outValueUsd = (Number(outAmountRaw) / 10 ** outDecimals) * outPriceUsd
  const deviationPct = inValueUsd > 0 ? ((inValueUsd - outValueUsd) / inValueUsd) * 100 : 0
  return { deviationPct, inValueUsd, outValueUsd }
}

/** Pure: dollars to raw input units, rounded down so we never spend more than asked. */
export function usdToRaw(amountUsd, priceUsd, decimals) {
  if (!(amountUsd > 0) || !(priceUsd > 0)) throw new BadRequest('Amount and price must be positive.')
  return BigInt(Math.floor((amountUsd / priceUsd) * 10 ** decimals))
}

/**
 * Builds an unsigned Jupiter swap for the wallet and attaches Coingecko's view of both tokens,
 * so the phone can check the transaction against the market before asking for a signature.
 */
export async function getQuote({ coingecko, jupiter }, { amountUsd, inputMint, outputMint, slippageBps, wallet }) {
  if (inputMint === outputMint) throw new BadRequest('Pick two different tokens.')

  const [prices, metadata, outputInfo] = await Promise.all([
    coingecko.tokenPrices([inputMint, outputMint]),
    coingecko.tokenMetadata([inputMint, outputMint]),
    outputMint === SOL_MINT ? null : coingecko.tokenInfo(outputMint).catch(() => null),
  ])
  const inMarket = prices.get(inputMint)
  const outMarket = prices.get(outputMint)
  if (!inMarket) throw new BadRequest('Coingecko has no price for the token you pay with.')
  if (!outMarket) throw new BadRequest('Coingecko has no price for the token you want to buy.')

  const inDecimals = KNOWN_DECIMALS.get(inputMint) ?? metadata.get(inputMint)?.decimals
  const outDecimals = KNOWN_DECIMALS.get(outputMint) ?? metadata.get(outputMint)?.decimals ?? outputInfo?.decimals
  if (!Number.isInteger(inDecimals) || !Number.isInteger(outDecimals)) {
    throw new BadRequest('Could not read token decimals from Coingecko.')
  }

  const inAmountRaw = usdToRaw(amountUsd, inMarket.priceUsd, inDecimals)
  if (inAmountRaw <= 0n) throw new BadRequest('Amount is too small.')

  const quoteResponse = await jupiter.quote({ amount: inAmountRaw, inputMint, outputMint, slippageBps })
  const swap = await jupiter.swap({ quoteResponse, wallet })
  if (!swap?.swapTransaction) throw new Error('Jupiter returned no transaction.')

  const check = assessToken({ info: outputInfo, market: outMarket, mint: outputMint })
  return {
    asOf: new Date().toISOString(),
    attribution: 'Data provided by CoinGecko',
    input: {
      decimals: inDecimals,
      mint: inputMint,
      priceUsd: inMarket.priceUsd,
      symbol: KNOWN_SYMBOLS.get(inputMint) ?? metadata.get(inputMint)?.symbol ?? null,
    },
    lastValidBlockHeight: swap.lastValidBlockHeight ?? null,
    output: {
      change24hPct: outMarket.change24hPct,
      check,
      decimals: outDecimals,
      liquidityUsd: outMarket.liquidityUsd,
      mint: outputMint,
      priceUsd: outMarket.priceUsd,
      symbol: KNOWN_SYMBOLS.get(outputMint) ?? metadata.get(outputMint)?.symbol ?? outputInfo?.symbol ?? null,
    },
    quote: {
      inAmount: quoteResponse.inAmount,
      minOutAmount: quoteResponse.otherAmountThreshold,
      outAmount: quoteResponse.outAmount,
      priceImpactPct: Number(quoteResponse.priceImpactPct ?? 0) * 100,
      route: (quoteResponse.routePlan ?? []).map((step) => step.swapInfo?.label).filter(Boolean),
      slippageBps,
    },
    reference: compareWithMarket({
      inAmountRaw: quoteResponse.inAmount,
      inDecimals,
      inPriceUsd: inMarket.priceUsd,
      outAmountRaw: quoteResponse.outAmount,
      outDecimals,
      outPriceUsd: outMarket.priceUsd,
    }),
    transaction: swap.swapTransaction,
  }
}
