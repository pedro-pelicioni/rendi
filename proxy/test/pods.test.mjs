import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createCache } from '../src/cache.mjs'
import { createPods, planTransaction, podsMessage, podsPools } from '../src/pods.mjs'
import { BadRequest } from '../src/quote.mjs'
import { SOL_MINT, USDC_MINT } from '../src/tokens.mjs'
import { mergePools, pickPools } from '../src/yields.mjs'

// The shape of Pods' Solana strategies as listed on 2026-12-16, trimmed to the fields Rendi reads.
const strategy = (over) => ({
  availableActions: ['lend', 'withdraw', 'borrow'],
  id: 'Kamino-USDC-solana',
  isActive: true,
  marketData: { tvlUsd: 85_333_708 },
  netAPY: 0.044968,
  network: 'solana',
  paused: false,
  protocol: 'Kamino',
  protocolInfo: { name: 'Kamino' },
  underlyingAsset: USDC_MINT,
  underlyingDecimals: 6,
  ...over,
})
const SOL = strategy({ id: 'Kamino-SOL-solana', marketData: { tvlUsd: 145e6 }, netAPY: 0.0307, underlyingAsset: SOL_MINT, underlyingDecimals: 9 })
const BTC = strategy({ id: 'Kamino-cbBTC-solana', netAPY: 0.00005, underlyingAsset: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij', underlyingDecimals: 8 })

test('pods pools: known assets with a real rate, ready to deposit', () => {
  const pools = podsPools([strategy(), SOL, BTC, strategy({ id: 'paused', paused: true }), strategy({ id: 'evm', network: 'base' })])
  assert.deepEqual(
    pools.map((pool) => pool.id),
    ['pods:Kamino-USDC-solana', 'pods:Kamino-SOL-solana'],
  )
  const [usdc, sol] = pools
  assert.equal(usdc.risk, 'low')
  assert.equal(sol.risk, 'medium')
  assert.deepEqual(usdc.deposit, { maxUsd: 100, strategyId: 'Kamino-USDC-solana', via: 'Pods' })
  assert.ok(Math.abs(usdc.apy - 4.4968) < 1e-9)
})

test('merge: a Pods strategy replaces DefiLlama row for the same Kamino main market reserve', () => {
  const llama = pickPools([
    {
      apy: 3.07,
      apyBase: 3.07,
      chain: 'Solana',
      exposure: 'single',
      ilRisk: 'no',
      pool: 'llama-kamino-sol',
      poolMeta: 'SOL/BTC Market',
      project: 'kamino-lend',
      symbol: 'SOL',
      tvlUsd: 25e6,
      underlyingTokens: [SOL_MINT],
    },
    {
      apy: 4.27,
      apyBase: 4.27,
      chain: 'Solana',
      exposure: 'single',
      ilRisk: 'no',
      pool: 'steakhouse',
      poolMeta: 'Steakhouse USDC',
      project: 'kamino-lend',
      symbol: 'USDC',
      tvlUsd: 12.5e6,
      underlyingTokens: [USDC_MINT],
    },
  ])
  const merged = mergePools(llama, podsPools([strategy(), SOL]))
  assert.deepEqual(merged.map((pool) => pool.id).sort(), ['pods:Kamino-SOL-solana', 'pods:Kamino-USDC-solana', 'steakhouse'])
  assert.equal(merged.find((pool) => pool.id === 'pods:Kamino-SOL-solana').url, 'https://defillama.com/yields/pool/llama-kamino-sol')
})

test('plan: amounts become the token smallest unit, never rounded up, within limits', () => {
  assert.equal(planTransaction({ action: 'lend', amount: '1', strategy: strategy() }).amountRaw, '1000000')
  assert.equal(planTransaction({ action: 'lend', amount: '2.5', strategy: strategy() }).amountRaw, '2500000')
  assert.equal(planTransaction({ action: 'withdraw', amount: '0.1234567', strategy: strategy() }).amountRaw, '123456')
  assert.equal(planTransaction({ action: 'lend', amount: '0.05', strategy: SOL }).amountRaw, '50000000')
  for (const bad of ['0', '-1', 'abc', '1e3', '100.01', '0.0000001']) {
    assert.throws(() => planTransaction({ action: 'lend', amount: bad, strategy: strategy() }), BadRequest, bad)
  }
  assert.throws(() => planTransaction({ action: 'borrow', amount: '1', strategy: strategy() }), BadRequest)
  assert.throws(() => planTransaction({ action: 'lend', amount: '1', strategy: undefined }), BadRequest)
  assert.throws(() => planTransaction({ action: 'lend', amount: '1', strategy: BTC }), BadRequest)
})

test('client: sends the key in its header, asks for the transaction with the raw amount', async () => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ key: init.headers['x-api-key'], url: String(url) })
    const body = String(url).includes('/bytecode') ? { feeCharged: '0', id: 'a1', transaction: 'AQID' } : { data: [strategy()] }
    return { json: async () => body, ok: true, status: 200 }
  }
  const pods = createPods({ apiKey: 'test-key', cache: createCache(), fetchImpl })
  const built = await pods.transaction({ action: 'lend', amount: '3', strategyId: 'Kamino-USDC-solana', wallet: 'W' })
  assert.equal(built.transaction, 'AQID')
  assert.equal(built.amountRaw, '3000000')
  assert.equal(calls.every((call) => call.key === 'test-key'), true)
  const bytecode = new URL(calls.at(-1).url)
  assert.equal(bytecode.pathname, '/strategies/Kamino-USDC-solana/bytecode')
  assert.equal(bytecode.searchParams.get('amount'), '3000000')
  assert.equal(bytecode.searchParams.get('action'), 'lend')
  // The strategy list is cached: one list call for two transactions.
  await pods.transaction({ action: 'withdraw', amount: '1', strategyId: 'Kamino-USDC-solana', wallet: 'W' })
  assert.equal(calls.filter((call) => call.url.includes('/strategies?')).length, 1)
  await assert.rejects(pods.transaction({ action: 'lend', amount: '1', strategyId: 'nope', wallet: 'W' }), BadRequest)
})

test('client: no key, no Pods', () => {
  assert.equal(createPods({ apiKey: '', cache: createCache() }).enabled, false)
})

test('limits: $100 for dollars by default, configurable, and Pods refusals in plain words', () => {
  assert.equal(planTransaction({ action: 'lend', amount: '100', strategy: strategy() }).amountRaw, '100000000')
  assert.throws(() => planTransaction({ action: 'lend', amount: '101', strategy: strategy() }), /limited to \$100/)
  assert.equal(planTransaction({ action: 'lend', amount: '250', maxUsd: 500, strategy: strategy() }).amountRaw, '250000000')
  assert.match(
    podsMessage({ code: 'PLG_TRANSACTION_LIMIT_EXCEEDED', message: 'Transaction exceeds the PLG USD limit' }),
    /limited to \$100/,
  )
  assert.equal(
    podsMessage({ code: null, message: 'Vanilla type Kamino Lend obligation does not exist for wallet X.' }),
    'There is nothing in this market to withdraw yet.',
  )
})

test('client: a Pods refusal keeps its code and reads plainly', async () => {
  const refusal = { error: { code: 'PLG_TRANSACTION_LIMIT_EXCEEDED', message: 'Transaction exceeds the PLG USD limit' } }
  const fetchImpl = async (url) =>
    String(url).includes('/bytecode')
      ? { json: async () => refusal, ok: false, status: 400 }
      : { json: async () => ({ data: [SOL] }), ok: true, status: 200 }
  const pods = createPods({ apiKey: 'k', cache: createCache(), fetchImpl })
  await assert.rejects(pods.transaction({ action: 'lend', amount: '5', strategyId: 'Kamino-SOL-solana', wallet: 'W' }), (error) => {
    assert.equal(error.code, 'PLG_TRANSACTION_LIMIT_EXCEEDED')
    assert.equal(error.status, 400)
    assert.match(error.message, /limited to \$100/)
    return true
  })
})

test('a main-market dollar deposit stays lower risk when its rate spikes with loan demand', () => {
  const [usdc] = podsPools([strategy({ netAPY: 0.0779 })])
  assert.equal(usdc.risk, 'low')
  assert.match(usdc.why, /high today/)
  const [calm] = podsPools([strategy()])
  assert.equal(calm.risk, 'low')
  assert.doesNotMatch(calm.why, /high today/)
})
