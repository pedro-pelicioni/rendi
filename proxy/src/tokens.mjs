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

/**
 * The real addresses of the tokens scammers copy most. A token whose symbol reuses one of these names at another
 * address, and that Coingecko does not list, is an impostor. Every address was checked on Coingecko's onchain
 * token info (listed coin id and GeckoTerminal verified) on 2026-12-16.
 */
export const WELL_KNOWN = new Map([
  ['SOL', SOL_MINT],
  ['WSOL', SOL_MINT],
  ['USDC', USDC_MINT],
  ['USDT', USDT_MINT],
  ['PYUSD', '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'],
  ['SKR', SKR_MINT],
  ['JUP', 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'],
  ['JITOSOL', 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn'],
  ['MSOL', 'mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So'],
  ['JTO', 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL'],
  ['BONK', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'],
  ['WIF', 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'],
  ['PYTH', 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3'],
  ['RAY', '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R'],
])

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
