/**
 * Public, non-secret configuration. The Coingecko key is NOT here: it lives in the proxy (../proxy),
 * so nothing extractable ships inside the APK.
 */
export const PROXY_URL = (process.env.EXPO_PUBLIC_PROXY_URL ?? 'http://10.0.2.2:8788').replace(/\/+$/, '')

/**
 * Balances, prices and swaps are mainnet data, so the app defaults to mainnet.
 * Reads go through the Rendi server's read-only relay, so the RPC provider's key never ships in the APK.
 * Sending is done by the wallet itself, not through this URL.
 */
export const MAINNET_RPC_URL = process.env.EXPO_PUBLIC_SOLANA_RPC_URL || `${PROXY_URL}/v1/rpc`

/**
 * Who the app says it is when it asks a wallet for something. With a deployed server the address is
 * its HTTPS URL, where the wallet finds the icon and the file that links the address to this app.
 * A local development server has no such address, so the app's own scheme is used.
 */
export const APP_IDENTITY: { icon?: string; name: string; uri: string } = PROXY_URL.startsWith('https://')
  ? { icon: 'icon.png', name: 'Rendi', uri: PROXY_URL }
  : { name: 'Rendi', uri: 'rendi://rendi' }

export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'

export const COINGECKO_ATTRIBUTION_URL = 'https://www.coingecko.com/en/api?utm_source=rendi&utm_medium=referral'
