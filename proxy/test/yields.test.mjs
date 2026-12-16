import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SOL_MINT, USDC_MINT } from '../src/tokens.mjs'
import { lastingApy, pickPools, rankForProfile, rankScore } from '../src/yields.mjs'

const row = (over) => ({
  apy: 4,
  apyBase: 4,
  apyReward: 0,
  chain: 'Solana',
  exposure: 'single',
  ilRisk: 'no',
  outlier: false,
  pool: Math.random().toString(36).slice(2),
  poolMeta: 'Earn',
  project: 'jupiter-lend',
  symbol: 'USDC',
  tvlUsd: 400e6,
  underlyingTokens: [USDC_MINT],
  ...over,
})

test('only large single-asset pools of known protocols, on known tokens', () => {
  const pools = pickPools([
    row({ pool: 'ok' }),
    row({ chain: 'Ethereum' }),
    row({ project: 'raydium-amm' }),
    row({ tvlUsd: 2e6 }),
    row({ exposure: 'multi', ilRisk: 'yes' }),
    row({ underlyingTokens: ['SomeOtherMint111111111111111111111111111111'] }),
    row({ poolMeta: 'WSOL/USDC' }),
    row({ outlier: true }),
  ])
  assert.deepEqual(
    pools.map((pool) => pool.id),
    ['ok'],
  )
  assert.equal(pools[0].url, 'https://defillama.com/yields/pool/ok')
})

test('risk: plain dollar lending is low, SOL is medium, high dollar yields or rewards are high', () => {
  const [plain, staked, rich, rewarded] = pickPools([
    row({}),
    row({ apy: 5.1, apyBase: 5.1, poolMeta: null, project: 'jito-liquid-staking', symbol: 'JITOSOL', underlyingTokens: [SOL_MINT] }),
    row({ apy: 8, apyBase: 8, poolMeta: 'RWA USDC', project: 'kamino-lend' }),
    row({ apy: 8.5, apyBase: 4.1, apyReward: 4.4, poolMeta: 'Sentora PYUSD', project: 'kamino-lend' }),
  ])
  assert.equal(plain.risk, 'low')
  assert.equal(staked.risk, 'medium')
  assert.equal(staked.buyMint, 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn')
  assert.equal(rich.risk, 'high')
  assert.equal(rewarded.risk, 'high')
  assert.match(rewarded.why, /reward tokens/)
  assert.equal(lastingApy(rewarded), 4.1 + 2.2)
})

test('ranking: a profile sees only its risks, safest first, and its pick', () => {
  const pools = pickPools([
    row({ apy: 3.2, apyBase: 3.2, pool: 'jup-usdc' }),
    row({ apy: 4.3, apyBase: 4.3, pool: 'kamino-usdc', poolMeta: 'Steakhouse USDC', project: 'kamino-lend' }),
    row({ apy: 5.1, apyBase: 5.1, pool: 'jito', poolMeta: null, project: 'jito-liquid-staking', symbol: 'JITOSOL', underlyingTokens: [SOL_MINT] }),
    row({ apy: 8, apyBase: 8, pool: 'rwa', poolMeta: 'RWA USDC', project: 'kamino-lend' }),
  ])
  const steady = rankForProfile(pools, 'steady')
  assert.deepEqual(
    steady.pools.map((pool) => pool.id),
    ['kamino-usdc', 'jup-usdc'],
  )
  assert.equal(steady.pick, 'kamino-usdc')
  const balanced = rankForProfile(pools, 'balanced')
  assert.deepEqual(
    balanced.pools.map((pool) => pool.id),
    ['kamino-usdc', 'jup-usdc', 'jito'],
  )
  assert.equal(balanced.pick, 'jito')
  const bold = rankForProfile(pools, 'bold')
  assert.equal(bold.pools.length, 4)
  assert.equal(bold.pick, 'rwa')
  // Near-equal rates: the much bigger market wins.
  const [big, small] = pickPools([row({ apy: 3.17, apyBase: 3.17, tvlUsd: 445e6 }), row({ apy: 3.18, apyBase: 3.18, tvlUsd: 15e6 })])
  assert.ok(rankScore(big) > rankScore(small))
  // An unknown profile falls back to the safest.
  assert.equal(rankForProfile(pools, 'whatever').pick, 'kamino-usdc')
})
