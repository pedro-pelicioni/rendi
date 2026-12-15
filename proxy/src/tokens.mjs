export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB'
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'

/** Dollar stablecoins: counted as "idle cash" in the briefing. */
export const STABLE_MINTS = new Set([
  USDC_MINT,
  USDT_MINT,
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo', // PYUSD
  'USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA', // USDS
  '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH', // USDG
])

/**
 * Tokens offered in the daily-buy picker. Mint addresses were checked against Jupiter's verified token list on
 * 2026-12-14. Any other mint can be pasted in the app and goes through the same Coingecko token check.
 */
export const TARGETS = [
  { mint: SOL_MINT, symbol: 'SOL', name: 'Solana', decimals: 9, kind: 'crypto' },
  { mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', symbol: 'JitoSOL', name: 'Jito Staked SOL', decimals: 9, kind: 'crypto' },
  { mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP', name: 'Jupiter', decimals: 6, kind: 'crypto' },
  { mint: SKR_MINT, symbol: 'SKR', name: 'Seeker', decimals: 6, kind: 'seeker' },
  { mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W', symbol: 'SPYx', name: 'S&P 500 xStock', decimals: 8, kind: 'stock' },
  { mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', symbol: 'NVDAx', name: 'NVIDIA xStock', decimals: 8, kind: 'stock' },
]

/** What a daily buy can be paid with. */
export const PAY_WITH = [
  { mint: USDC_MINT, symbol: 'USDC', name: 'USD Coin', decimals: 6 },
  { mint: SOL_MINT, symbol: 'SOL', name: 'Solana', decimals: 9 },
]

const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

/** True when the string is a base58 encoding of exactly 32 bytes (a Solana address). */
export function isSolanaAddress(value) {
  if (typeof value !== 'string' || value.length < 32 || value.length > 44) return false
  let num = 0n
  for (const char of value) {
    const digit = BASE58.indexOf(char)
    if (digit < 0) return false
    num = num * 58n + BigInt(digit)
  }
  let bytes = 0
  while (num > 0n) {
    num >>= 8n
    bytes++
  }
  for (const char of value) {
    if (char !== '1') break
    bytes++
  }
  return bytes === 32
}
