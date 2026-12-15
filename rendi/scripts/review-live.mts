/**
 * Runs the phone's "explain before you sign" check from a terminal, against mainnet, without signing anything:
 *   PROXY_URL=http://localhost:8788 npx tsx scripts/review-live.mts <wallet> [payMint] [buyMint] [amountUsd]
 * It asks the proxy for a quote, simulates the unsigned transaction and prints the verdict the app would show.
 */
import { simulateForWallet } from '../src/features/review/data-access/review-engine'
import { judgeReview } from '../src/features/review/data-access/verdict'

const SOL = 'So11111111111111111111111111111111111111112'
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const [wallet, payMint = USDC, buyMint = SOL, amountUsd = '5'] = process.argv.slice(2)
const proxyUrl = process.env.PROXY_URL ?? 'http://localhost:8788'
const rpcUrl = process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com'

if (!wallet) {
  console.error('Usage: npx tsx scripts/review-live.mts <wallet> [payMint] [buyMint] [amountUsd]')
  process.exit(1)
}

const params = new URLSearchParams({ amountUsd, inputMint: payMint, outputMint: buyMint, wallet })
const response = await fetch(`${proxyUrl}/v1/quote?${params}`)
const quote = await response.json()
if (!response.ok) {
  console.error('Quote failed:', quote)
  process.exit(1)
}

const inSymbol = quote.input.symbol ?? 'token'
const outSymbol = quote.output.symbol ?? 'token'
const simulation = await simulateForWallet({
  inMint: payMint,
  outMint: buyMint,
  rpcUrl,
  tokens: new Map([
    [payMint, { decimals: quote.input.decimals, symbol: inSymbol }],
    [buyMint, { decimals: quote.output.decimals, symbol: outSymbol }],
  ]),
  transactionBase64: quote.transaction,
  wallet,
  watchMints: [],
})
const verdict = judgeReview({
  changes: simulation.changes,
  inMint: payMint,
  inPriceUsd: quote.input.priceUsd,
  inSymbol,
  outMint: buyMint,
  outPriceUsd: quote.output.priceUsd,
  outSymbol,
  plannedIn: Number(quote.quote.inAmount) / 10 ** quote.input.decimals,
  simulationError: simulation.error,
  solMint: SOL,
  tokenFlags: quote.output.check.flags,
})

console.log(`Asked: buy about $${amountUsd} of ${outSymbol} with ${inSymbol}`)
console.log('Simulated balance changes:', simulation.changes)
console.log(`Verdict: ${verdict.level.toUpperCase()}`)
for (const check of verdict.checks) console.log(`  [${check.level}] ${check.title}: ${check.detail}`)
if (verdict.costPct !== null) {
  console.log(
    `Paid $${verdict.paidUsd.toFixed(4)}, received $${verdict.receivedUsd.toFixed(4)} (${verdict.costPct.toFixed(2)}% vs Coingecko)`,
  )
}
