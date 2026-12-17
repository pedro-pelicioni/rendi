import { createServer } from 'node:http'

import { AskError, buildContext, createAsk, MAX_ASK_BODY_BYTES, parseAsk } from './src/ask.mjs'

import { getBriefing } from './src/briefing.mjs'
import { createCache } from './src/cache.mjs'
import { CoinGeckoError, createCoinGecko } from './src/coingecko.mjs'
import { getHistory } from './src/history.mjs'
import { appIcon, assetLinks, parseFingerprints } from './src/identity.mjs'
import { createLastGood } from './src/last-good.mjs'
import { BadRequest, createJupiter, getQuote } from './src/quote.mjs'
import { forwardRpc, MAX_RPC_BODY_BYTES, parseRpcRequest } from './src/rpc.mjs'
import { createSolana } from './src/solana.mjs'
import { getTokenCheck } from './src/tokencheck.mjs'
import { isSolanaAddress, PAY_WITH, TARGETS } from './src/tokens.mjs'
import { getYields, PROFILE_RISKS } from './src/yields.mjs'
import { createPods, PodsError } from './src/pods.mjs'

const env = process.env
const rpcUrl = env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com'
const cache = createCache()
const deps = {
  ask: createAsk({
    apiKey: env.ASK_API_KEY,
    dailyLimit: Number(env.ASK_DAILY_LIMIT) || undefined,
    model: env.ASK_MODEL || undefined,
    url: env.ASK_API_URL || undefined,
  }),
  cache,
  coingecko: createCoinGecko({
    apiKey: env.COINGECKO_API_KEY,
    baseUrl: env.COINGECKO_BASE_URL || undefined,
    cache,
    plan: env.COINGECKO_PLAN || 'pro',
  }),
  jupiter: createJupiter({
    apiKey: env.JUPITER_API_KEY,
    baseUrl: env.JUPITER_API_URL || 'https://lite-api.jup.ag/swap/v1',
  }),
  pods: createPods({
    apiKey: env.PODS_API_KEY,
    baseUrl: env.PODS_API_URL || undefined,
    cache,
    maxUsd: Number(env.PODS_MAX_USD) || undefined,
  }),
  solana: createSolana({ cache, rpcUrl }),
}
const rateLimit = Number(env.RATE_LIMIT_PER_MINUTE || 90)
const hits = new Map()

function allowed(ip) {
  const minute = Math.floor(Date.now() / 60_000)
  const entry = hits.get(ip)
  if (!entry || entry.minute !== minute) {
    if (hits.size > 10_000) hits.clear()
    hits.set(ip, { count: 1, minute })
    return true
  }
  entry.count++
  return entry.count <= rateLimit
}

function send(response, status, body) {
  response.writeHead(status, {
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
  })
  response.end(JSON.stringify(body))
}

/** Reads a small request body, refusing anything larger than the limit. */
function readBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > maxBytes) {
        reject(new BadRequest('Request body is too large.'))
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    request.on('error', reject)
  })
}

function requireAddress(value, label) {
  if (!isSolanaAddress(value)) throw new BadRequest(`${label} is not a valid Solana address.`)
  return value
}

async function route(url) {
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const query = url.searchParams

  if (path === '/' || path === '/health') {
    return {
      askHost: deps.ask.host,
      askModel: deps.ask.model,
      hasAskKey: deps.ask.enabled,
      hasCoingeckoKey: Boolean(env.COINGECKO_API_KEY),
      hasPodsKey: deps.pods.enabled,
      // "public" means no key is set and Coingecko's keyless endpoints are in use: same data, low rate limit.
      marketData: deps.coingecko.keyless ? 'public' : 'api',
      ok: true,
      plan: deps.coingecko.plan,
      service: 'rendi-proxy',
    }
  }
  if (path === '/v1/briefing') {
    return getBriefing(deps, requireAddress(query.get('wallet'), 'wallet'))
  }
  if (path === '/v1/history') {
    return getHistory(deps, requireAddress(query.get('wallet'), 'wallet'))
  }
  if (path === '/v1/targets') {
    const mints = TARGETS.map((target) => target.mint)
    // Logos are a nicety: the list still loads without them.
    const [prices, metadata] = await Promise.all([
      deps.coingecko.tokenPrices(mints),
      deps.coingecko.tokenMetadata(mints).catch(() => new Map()),
    ])
    return {
      asOf: new Date().toISOString(),
      attribution: 'Data provided by CoinGecko',
      payWith: PAY_WITH,
      targets: TARGETS.map((target) => ({
        ...target,
        ...(prices.get(target.mint) ?? {}),
        imageUrl: metadata.get(target.mint)?.imageUrl ?? null,
      })),
    }
  }
  if (path === '/v1/yields') {
    const profile = query.get('profile') ?? 'steady'
    if (!Object.hasOwn(PROFILE_RISKS, profile)) throw new BadRequest('profile must be steady, balanced or bold.')
    return getYields(deps, profile)
  }
  if (path === '/v1/earn/transaction') {
    // Built fresh for every request and never replayed: it carries a recent blockhash and is signed at once.
    if (!deps.pods.enabled) throw new BadRequest('Deposits are not set up on this server.')
    return deps.pods.transaction({
      action: query.get('action'),
      amount: query.get('amount'),
      strategyId: query.get('strategy') ?? '',
      wallet: requireAddress(query.get('wallet'), 'wallet'),
    })
  }
  const tokenMatch = path.match(/^\/v1\/token\/([^/]+)$/)
  if (tokenMatch) {
    return getTokenCheck(deps, requireAddress(tokenMatch[1], 'mint'))
  }
  if (path === '/v1/quote') {
    const amountUsd = Number(query.get('amountUsd'))
    if (!(amountUsd >= 0.1 && amountUsd <= 10_000)) throw new BadRequest('amountUsd must be between 0.1 and 10000.')
    const slippageBps = Math.round(Number(query.get('slippageBps') ?? 50))
    if (!(slippageBps >= 1 && slippageBps <= 300)) throw new BadRequest('slippageBps must be between 1 and 300.')
    return getQuote(deps, {
      amountUsd,
      inputMint: requireAddress(query.get('inputMint'), 'inputMint'),
      outputMint: requireAddress(query.get('outputMint'), 'outputMint'),
      slippageBps,
      wallet: requireAddress(query.get('wallet'), 'wallet'),
    })
  }
  return null
}

const lastGood = createLastGood()

const server = createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-origin': '*',
    })
    return response.end()
  }
  const url = new URL(request.url, 'http://localhost')
  const isRpc = request.method === 'POST' && url.pathname.replace(/\/+$/, '') === '/v1/rpc'
  const isAsk = request.method === 'POST' && url.pathname.replace(/\/+$/, '') === '/v1/ask'
  if (request.method !== 'GET' && !isRpc && !isAsk) {
    return send(response, 405, { error: { code: 'method', message: 'Only GET is supported here.' } })
  }

  // What a wallet fetches to show who is asking: the icon, and the link between this address and the app.
  const path = url.pathname.replace(/\/+$/, '')
  if (request.method === 'GET' && (path === '/icon.png' || path === '/favicon.ico')) {
    response.writeHead(200, {
      'access-control-allow-origin': '*',
      'cache-control': 'public, max-age=86400',
      'content-type': 'image/png',
    })
    return response.end(appIcon())
  }
  if (request.method === 'GET' && path === '/.well-known/assetlinks.json') {
    // Wallets check this with a strict reader: the type has to be exactly "application/json", with no
    // charset after it, or the app is shown as unverified.
    response.writeHead(200, {
      'access-control-allow-origin': '*',
      'cache-control': 'public, max-age=300',
      'content-type': 'application/json',
    })
    return response.end(JSON.stringify(assetLinks(parseFingerprints(env.ANDROID_CERT_SHA256))))
  }

  const ip = String(request.headers['x-forwarded-for'] ?? request.socket.remoteAddress ?? '').split(',')[0].trim()
  if (!allowed(ip)) return send(response, 429, { error: { code: 'rate-limit', message: 'Too many requests. Try again in a minute.' } })

  try {
    if (isRpc) {
      // The app's read-only Solana calls go through here, so the RPC provider's key stays on the server.
      const call = parseRpcRequest(await readBody(request, MAX_RPC_BODY_BYTES))
      return send(response, 200, await forwardRpc({ rpcUrl }, call))
    }
    if (isAsk) {
      // Ren's answers: the wallet and the yields are read here, never taken from the app, so the numbers are real.
      const ask = parseAsk(await readBody(request, MAX_ASK_BODY_BYTES))
      const [briefing, yields] = await Promise.all([
        getBriefing(deps, ask.wallet).catch(() => null),
        getYields(deps, ask.profile).catch(() => null),
      ])
      const context = buildContext({ briefing, game: ask.game, profile: ask.profile, yields })
      const reply = await deps.ask.answer({ context, messages: ask.messages, wallet: ask.wallet })
      return send(response, 200, { asOf: new Date().toISOString(), ...reply })
    }
    const body = await route(url)
    if (body === null) return send(response, 404, { error: { code: 'not-found', message: 'Unknown route.' } })
    lastGood.remember(url, body)
    send(response, 200, body)
  } catch (error) {
    if (error instanceof BadRequest) {
      return send(response, 400, { error: { code: 'bad-request', message: error.message } })
    }
    if (error instanceof AskError) {
      return send(response, error.status, { error: { code: error.code, message: error.message } })
    }
    if (error instanceof PodsError) {
      console.error(`pods ${error.status} ${error.code ?? ''}: ${error.message}`)
      if (error.status === 401 || error.status === 403) {
        return send(response, 503, { error: { code: 'pods-key', message: 'Deposits are not set up on this server.' } })
      }
      if (error.status >= 400 && error.status < 500) {
        return send(response, 400, { error: { code: 'pods', message: error.message } })
      }
      return send(response, 502, { error: { code: 'pods', message: 'The deposit service did not answer. Try again shortly.' } })
    }
    if (error instanceof CoinGeckoError && (error.status === 401 || error.status === 403)) {
      console.error(error.message)
      return send(response, 503, {
        error: { code: 'coingecko-key', message: 'The server has no working Coingecko API key for this request.' },
      })
    }
    // Market data or the network is briefly unavailable: show the last good answer, which states its own time.
    const previous = lastGood.recall(url)
    if (previous) return send(response, 200, previous)
    if (error instanceof CoinGeckoError && error.status === 429) {
      console.error(error.message.slice(0, 160))
      return send(response, 429, { error: { code: 'coingecko-rate-limit', message: 'Market data is rate limited. Try again shortly.' } })
    }
    console.error(error)
    send(response, 502, { error: { code: 'upstream', message: 'Could not reach market data or the Solana network.' } })
  }
})

const port = Number(env.PORT || 8788)
server.listen(port, () => {
  console.log(`rendi-proxy listening on :${port} (Coingecko plan: ${deps.coingecko.plan}, key set: ${Boolean(env.COINGECKO_API_KEY)})`)
  if (deps.coingecko.keyless) {
    console.log('No COINGECKO_API_KEY: using the keyless public endpoints, which are heavily rate limited. Set the key.')
  }
})
