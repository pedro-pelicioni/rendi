import { SOL_MINT } from './tokens.mjs'

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'

export function createSolana({ rpcUrl, cache, fetchImpl = fetch }) {
  let nextId = 1

  async function rpc(method, params) {
    const response = await fetchImpl(rpcUrl, {
      body: JSON.stringify({ id: nextId++, jsonrpc: '2.0', method, params }),
      headers: { 'content-type': 'application/json' },
      method: 'POST',
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error(`Solana RPC ${response.status} on ${method}`)
    const json = await response.json()
    if (json.error) throw new Error(`Solana RPC ${method}: ${json.error.message}`)
    return json.result
  }

  /**
   * Real balances read from chain: SOL plus every fungible token, summed per mint.
   * NFTs (0 decimals) and empty accounts are left out.
   */
  async function walletHoldings(wallet) {
    const load = async () => {
      const [balance, legacy, token2022] = await Promise.all([
        rpc('getBalance', [wallet, { commitment: 'confirmed' }]),
        rpc('getTokenAccountsByOwner', [wallet, { programId: TOKEN_PROGRAM }, { commitment: 'confirmed', encoding: 'jsonParsed' }]),
        rpc('getTokenAccountsByOwner', [wallet, { programId: TOKEN_2022_PROGRAM }, { commitment: 'confirmed', encoding: 'jsonParsed' }]),
      ])
      return mergeHoldings(balance.value, [...legacy.value, ...token2022.value])
    }
    return cache ? cache.wrap(`sol:holdings:${wallet}`, 20_000, load) : load()
  }

  return { rpc, walletHoldings }
}

/** Pure: turns RPC results into one row per mint. Exported for tests. */
export function mergeHoldings(lamports, tokenAccounts) {
  const byMint = new Map()
  byMint.set(SOL_MINT, { amount: Number(lamports) / 1e9, decimals: 9, mint: SOL_MINT, native: true })

  for (const item of tokenAccounts) {
    const info = item.account?.data?.parsed?.info
    const tokenAmount = info?.tokenAmount
    if (!info?.mint || !tokenAmount) continue
    const amount = Number(tokenAmount.uiAmountString ?? tokenAmount.uiAmount ?? 0)
    if (!(amount > 0) || tokenAmount.decimals === 0) continue
    const existing = byMint.get(info.mint)
    if (existing) {
      // Wrapped SOL in a token account is still SOL to the person holding it.
      existing.amount += amount
    } else {
      byMint.set(info.mint, { amount, decimals: tokenAmount.decimals, mint: info.mint, native: false })
    }
  }
  return [...byMint.values()]
}
