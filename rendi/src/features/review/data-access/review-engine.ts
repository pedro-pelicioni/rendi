import {
  address,
  getAddressEncoder,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getProgramDerivedAddress,
  getTransactionDecoder,
  type Transaction,
} from '@solana/kit'

import type { BalanceChange } from '@/features/review/data-access/verdict'

const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
const ASSOCIATED_TOKEN_PROGRAM = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'
const SOL_MINT = 'So11111111111111111111111111111111111111112'
const MAX_WATCHED_ACCOUNTS = 40

export interface KnownToken {
  decimals: number
  symbol: string
}

export interface SimulationResult {
  changes: BalanceChange[]
  /** Plain-language reason when the transaction would fail, otherwise null. */
  error: string | null
  slot: bigint
}

interface TokenAccount {
  address: string
  amount: bigint
  decimals: number
  mint: string
}

/** Plain JSON-RPC so the same code runs on the phone and in Node tests. */
export async function rpcCall<T>(rpcUrl: string, method: string, params: unknown[]): Promise<T> {
  const response = await fetch(rpcUrl, {
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
    headers: { 'content-type': 'application/json' },
    method: 'POST',
  })
  if (!response.ok) throw new Error(`Solana RPC returned ${response.status}.`)
  const json = (await response.json()) as { error?: { message: string }; result?: T }
  if (json.error) throw new Error(`Solana RPC: ${json.error.message}`)
  return json.result as T
}

export async function deriveAssociatedTokenAddress(owner: string, mint: string, tokenProgram: string) {
  const encoder = getAddressEncoder()
  const [derived] = await getProgramDerivedAddress({
    programAddress: address(ASSOCIATED_TOKEN_PROGRAM),
    seeds: [encoder.encode(address(owner)), encoder.encode(address(tokenProgram)), encoder.encode(address(mint))],
  })
  return derived as string
}

/**
 * Who pays for a transaction and which programs it calls, read from its own bytes. Programs a transaction
 * invokes are always in its static account list, never in a lookup table, so this list is complete.
 */
export function readTransaction(transactionBase64: string) {
  const message = getCompiledTransactionMessageDecoder().decode(decodeTransaction(transactionBase64).messageBytes)
  const keys = message.staticAccounts.map(String)
  const indexes =
    message.version === 1
      ? message.instructionHeaders.map((header) => header.programAccountIndex)
      : message.instructions.map((instruction) => instruction.programAddressIndex)
  return {
    feePayer: keys[0] ?? null,
    programs: [...new Set(indexes.map((index) => keys[index] ?? `missing-${index}`))],
    signers: message.header.numSignerAccounts,
  }
}

export function decodeTransaction(transactionBase64: string): Transaction {
  return getTransactionDecoder().decode(getBase64Encoder().encode(transactionBase64)) as Transaction
}

interface ParsedTokenAccount {
  account: { data: { parsed?: { info?: { mint?: string; tokenAmount?: { amount: string; decimals: number } } } } }
  pubkey: string
}

interface SimulatedAccount {
  data?: { parsed?: { info?: { tokenAmount?: { amount: string } } } } | unknown
  lamports: number
}

/**
 * Runs the unsigned transaction against current chain state and reports how the wallet's own balances
 * would change: SOL, the tokens being traded, and the holdings worth watching (`watchMints`).
 * This is the ground truth the review screen shows, independent of what any API claimed.
 */
export async function simulateForWallet({
  inMint,
  outMint,
  rpcUrl,
  tokens,
  transactionBase64,
  wallet,
  watchMints,
}: {
  inMint: string
  outMint: string
  rpcUrl: string
  tokens: Map<string, KnownToken>
  transactionBase64: string
  wallet: string
  watchMints: string[]
}): Promise<SimulationResult> {
  const tokenAccountsConfig = { commitment: 'confirmed', encoding: 'jsonParsed' }
  const [balance, legacy, token2022] = await Promise.all([
    rpcCall<{ value: number }>(rpcUrl, 'getBalance', [wallet, { commitment: 'confirmed' }]),
    rpcCall<{ value: ParsedTokenAccount[] }>(rpcUrl, 'getTokenAccountsByOwner', [
      wallet,
      { programId: TOKEN_PROGRAM },
      tokenAccountsConfig,
    ]),
    rpcCall<{ value: ParsedTokenAccount[] }>(rpcUrl, 'getTokenAccountsByOwner', [
      wallet,
      { programId: TOKEN_2022_PROGRAM },
      tokenAccountsConfig,
    ]),
  ])

  const watched = new Set([inMint, outMint, ...watchMints])
  const accounts: TokenAccount[] = []
  for (const item of [...legacy.value, ...token2022.value]) {
    const info = item.account.data.parsed?.info
    if (!info?.mint || !info.tokenAmount || !watched.has(info.mint)) continue
    accounts.push({
      address: item.pubkey,
      amount: BigInt(info.tokenAmount.amount),
      decimals: info.tokenAmount.decimals,
      mint: info.mint,
    })
  }
  accounts.sort(
    (a, b) => Number(b.mint === inMint || b.mint === outMint) - Number(a.mint === inMint || a.mint === outMint),
  )
  accounts.length = Math.min(accounts.length, MAX_WATCHED_ACCOUNTS)

  // A first buy lands in a token account that does not exist yet: watch where it will be created.
  if (outMint !== SOL_MINT && !accounts.some((account) => account.mint === outMint)) {
    const mintAccount = await rpcCall<{ value: { owner: string } | null }>(rpcUrl, 'getAccountInfo', [
      outMint,
      { commitment: 'confirmed', dataSlice: { length: 0, offset: 0 }, encoding: 'base64' },
    ])
    const tokenProgram = mintAccount.value?.owner
    if (tokenProgram === TOKEN_PROGRAM || tokenProgram === TOKEN_2022_PROGRAM) {
      accounts.push({
        address: await deriveAssociatedTokenAddress(wallet, outMint, tokenProgram),
        amount: 0n,
        decimals: tokens.get(outMint)?.decimals ?? 0,
        mint: outMint,
      })
    }
  }

  const simulation = await rpcCall<{
    context: { slot: number }
    value: { accounts: (SimulatedAccount | null)[] | null; err: unknown; logs: string[] | null }
  }>(rpcUrl, 'simulateTransaction', [
    transactionBase64,
    {
      accounts: { addresses: [wallet, ...accounts.map((account) => account.address)], encoding: 'jsonParsed' },
      commitment: 'confirmed',
      encoding: 'base64',
      replaceRecentBlockhash: true,
      sigVerify: false,
    },
  ])

  const slot = BigInt(simulation.context.slot)
  if (simulation.value.err) {
    return { changes: [], error: describeFailure(simulation.value.err, simulation.value.logs ?? []), slot }
  }

  const post = simulation.value.accounts ?? []
  const rawByMint = new Map<string, { decimals: number; delta: bigint }>()
  const add = (mint: string, decimals: number, delta: bigint) => {
    const entry = rawByMint.get(mint) ?? { decimals, delta: 0n }
    entry.delta += delta
    rawByMint.set(mint, entry)
  }

  add(SOL_MINT, 9, BigInt(post[0]?.lamports ?? balance.value) - BigInt(balance.value))
  accounts.forEach((account, index) => {
    const data = post[index + 1]?.data as { parsed?: { info?: { tokenAmount?: { amount: string } } } } | undefined
    // A missing account after simulation means it was closed (for example wrapped SOL being unwrapped).
    const after = BigInt(data?.parsed?.info?.tokenAmount?.amount ?? '0')
    add(account.mint, account.decimals, after - account.amount)
  })

  const changes: BalanceChange[] = []
  for (const [mint, { decimals, delta }] of rawByMint) {
    const required = mint === inMint || mint === outMint
    if (delta === 0n && !required) continue
    changes.push({
      decimals,
      delta: Number(delta) / 10 ** decimals,
      mint,
      symbol: mint === SOL_MINT ? 'SOL' : (tokens.get(mint)?.symbol ?? `${mint.slice(0, 4)}…`),
    })
  }
  return { changes, error: null, slot }
}

function describeFailure(err: unknown, logs: string[]) {
  const text = logs.join('\n').toLowerCase()
  if (text.includes('insufficient funds') || text.includes('insufficient lamports')) {
    return 'there is not enough balance in your wallet to pay for it.'
  }
  if (text.includes('slippage') || text.includes('exceedsdesiredslippagelimit')) {
    return 'the price moved more than the allowed slippage.'
  }
  // What Solana answers when the wallet paying the fee is empty or does not exist on chain yet.
  if (err === 'AccountNotFound' || err === 'InvalidAccountForFee') {
    return 'your wallet has no SOL to pay the network fee.'
  }
  return typeof err === 'string' ? err : JSON.stringify(err)
}

/** Polls until the cluster confirms the signature or the timeout passes. */
export async function waitForConfirmation(rpcUrl: string, signature: string, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const { value } = await rpcCall<{ value: ({ confirmationStatus?: string; err: unknown } | null)[] }>(
      rpcUrl,
      'getSignatureStatuses',
      [[signature], { searchTransactionHistory: false }],
    )
    const status = value[0]
    if (status?.err) return { confirmed: false, failed: true }
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
      return { confirmed: true, failed: false }
    }
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }
  return { confirmed: false, failed: false }
}

interface TokenBalanceEntry {
  mint: string
  owner?: string
  uiTokenAmount: { amount: string; decimals: number }
}

/** What the wallet really received, read from the confirmed transaction. Null when it cannot be read. */
export async function readReceivedAmount(rpcUrl: string, signature: string, wallet: string, outMint: string) {
  try {
    const transaction = await rpcCall<{
      meta: {
        fee: number
        postBalances: number[]
        postTokenBalances?: TokenBalanceEntry[]
        preBalances: number[]
        preTokenBalances?: TokenBalanceEntry[]
      } | null
    } | null>(rpcUrl, 'getTransaction', [
      signature,
      { commitment: 'confirmed', encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
    ])
    const meta = transaction?.meta
    if (!meta) return null
    if (outMint === SOL_MINT) {
      // The wallet is the fee payer, so it is account 0; add the fee back to isolate what the swap paid out.
      return (meta.postBalances[0] - meta.preBalances[0] + meta.fee) / 1e9
    }
    const total = (entries: TokenBalanceEntry[] = []) =>
      entries
        .filter((entry) => entry.owner === wallet && entry.mint === outMint)
        .reduce((sum, entry) => sum + BigInt(entry.uiTokenAmount.amount), 0n)
    const decimals =
      [...(meta.postTokenBalances ?? []), ...(meta.preTokenBalances ?? [])].find((entry) => entry.mint === outMint)
        ?.uiTokenAmount.decimals ?? 0
    return Number(total(meta.postTokenBalances) - total(meta.preTokenBalances)) / 10 ** decimals
  } catch {
    return null
  }
}
