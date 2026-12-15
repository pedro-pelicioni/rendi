/**
 * Public, non-secret configuration. The Coingecko key is NOT here: it lives in the proxy (../proxy),
 * so nothing extractable ships inside the APK.
 */
export const PROXY_URL = (process.env.EXPO_PUBLIC_PROXY_URL ?? 'http://10.0.2.2:8788').replace(/\/+$/, '')

/** Balances, prices and swaps are mainnet data, so the app defaults to mainnet. */
export const MAINNET_RPC_URL = process.env.EXPO_PUBLIC_SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com'

export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'

export const COINGECKO_ATTRIBUTION_URL = 'https://www.coingecko.com/en/api?utm_source=rendi&utm_medium=referral'
