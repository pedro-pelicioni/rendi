import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createCoinGecko } from '../src/coingecko.mjs'

function recorder() {
  const calls = []
  const fetchImpl = async (url, options) => {
    calls.push({ headers: options.headers, url: String(url) })
    return { json: async () => ({ data: [] }), ok: true }
  }
  return { calls, fetchImpl }
}

test('keyless: without a key, onchain paths go to the public onchain API and the rest to the public coin API', async () => {
  const { calls, fetchImpl } = recorder()
  const coingecko = createCoinGecko({ fetchImpl, plan: 'pro' })
  assert.equal(coingecko.keyless, true)

  await coingecko.get('/onchain/networks/solana/tokens/MINT/pools', { page: 1 })
  await coingecko.get('/simple/price', { ids: 'solana', vs_currencies: 'usd' })

  assert.equal(calls[0].url, 'https://api.geckoterminal.com/api/v2/networks/solana/tokens/MINT/pools?page=1')
  assert.equal(calls[1].url, 'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd')
  for (const call of calls) assert.deepEqual(Object.keys(call.headers), ['accept'])
})

test('keyless: with a key, every path goes to the plan address with the key header', async () => {
  const { calls, fetchImpl } = recorder()
  const coingecko = createCoinGecko({ apiKey: 'test-key', fetchImpl, plan: 'demo' })
  assert.equal(coingecko.keyless, false)

  await coingecko.get('/onchain/networks/solana/tokens/MINT/pools')

  assert.equal(calls[0].url, 'https://api.coingecko.com/api/v3/onchain/networks/solana/tokens/MINT/pools')
  assert.equal(calls[0].headers['x-cg-demo-api-key'], 'test-key')
})

test('keyless: an address given on purpose (tests, a stub) is never rewritten', async () => {
  const { calls, fetchImpl } = recorder()
  const coingecko = createCoinGecko({ baseUrl: 'http://stub', fetchImpl, plan: 'demo' })
  assert.equal(coingecko.keyless, false)

  await coingecko.get('/onchain/simple/networks/solana/token_price/MINT')

  assert.equal(calls[0].url, 'http://stub/onchain/simple/networks/solana/token_price/MINT')
})
