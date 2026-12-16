import { BadRequest } from './quote.mjs'

/**
 * The only Solana RPC methods the app needs. All of them read state or simulate: nothing here can
 * send a transaction, so this relay cannot be used to broadcast on someone else's quota.
 */
export const RPC_METHODS = new Set([
  'getAccountInfo',
  'getBalance',
  'getFeeForMessage',
  'getLatestBlockhash',
  'getMultipleAccounts',
  'getProgramAccounts',
  'getSignatureStatuses',
  'getSignaturesForAddress',
  'getTokenAccountsByOwner',
  'getTransaction',
  'simulateTransaction',
])

export const MAX_RPC_BODY_BYTES = 64 * 1024

/** Pure: accepts one JSON-RPC call for an allowed method, rejects batches and everything else. */
export function parseRpcRequest(text) {
  let body
  try {
    body = JSON.parse(text)
  } catch {
    throw new BadRequest('Body must be JSON.')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequest('Send one JSON-RPC call per request.')
  }
  if (typeof body.method !== 'string' || !RPC_METHODS.has(body.method)) {
    throw new BadRequest('This RPC method is not available here.')
  }
  if (body.params !== undefined && !Array.isArray(body.params)) {
    throw new BadRequest('params must be an array.')
  }
  const id = typeof body.id === 'string' || typeof body.id === 'number' ? body.id : 1
  return { id, jsonrpc: '2.0', method: body.method, params: body.params ?? [] }
}

/** Forwards the call to the server's own RPC provider and returns its JSON untouched. */
export async function forwardRpc({ rpcUrl, fetchImpl = fetch }, call) {
  const response = await fetchImpl(rpcUrl, {
    body: JSON.stringify(call),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error(`Solana RPC ${response.status} on ${call.method}`)
  return response.json()
}
