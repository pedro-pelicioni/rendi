# Rendi

**Know your money before coffee.** Rendi is a native Android app for the Solana Seeker that turns a wallet
into a one-minute morning habit:

1. **A morning briefing.** A notification at the time you choose says what your wallet is worth, how much it
   moved in 24 hours and which holdings moved it.
2. **One small daily buy.** You pick a token (SOL, SKR, JUP, a tokenized stock, or any address you paste) and an
   amount from $1. Rendi prepares the buy every day.
3. **Explain before you sign.** Before the wallet opens, Rendi runs the exact transaction against the network
   and shows what really leaves and enters your wallet, compares the price you get with Coingecko's market
   price, and checks the token. If something is wrong, it refuses to send the transaction for signing.

Rendi never holds keys or funds. Every buy is signed by the user in their own wallet through Mobile Wallet
Adapter.

Built for *Long Tail: a Coingecko API Hackathon on Solana*, Seeker Mobile Apps track.

<!-- Screenshots: add 2 to 4 captures from a device here (Today, Review, Daily buy, the notification). -->

## Why it only makes sense on a phone

The product is the notification. The briefing arrives on the lock screen, its "Review today's buy" button
opens the review, and the wallet on the same device signs. There is nothing to do on a desktop.

## Repository layout

| Folder | What it is |
| --- | --- |
| [`rendi/`](rendi) | The Android app. Expo SDK 58, React Native, started from the official Solana Mobile template (`npx solana-mobile@latest create`, `expo-kit-wallet`). |
| [`proxy/`](proxy) | A small Node 22 server with no dependencies. It holds the Coingecko API key and is the only thing that calls Coingecko. |

## How Coingecko API is used

Every number the app shows about price, value, liquidity and token safety comes from Coingecko, through the
proxy. The API key is read from the proxy's environment and is never shipped in the APK.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | Price, 24h change, liquidity and market cap for everything in the wallet (batched), for the daily-buy list, and as the reference price in every review. |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Names, symbols and images of the holdings. |
| `GET /onchain/networks/solana/tokens/{address}/info` | Token check: GT Score, verification, top-10 holder share, mint and freeze authority, honeypot flag. |
| `GET /onchain/wallets/{address}/pnl` | Wallet profit and loss line in the briefing (Analyst plan and above; skipped when the plan does not include it). |
| `GET /insights` | AI Coin Insights for the wallet's biggest movers, shown as "Why it moved" (Analyst plan and above; skipped otherwise). |

How the data drives the product:

- **Briefing.** Balances are read from Solana RPC (the source of truth for what the wallet holds) and priced
  with Coingecko. The sentences are built by plain code from those numbers, with no language model, so the
  same data always gives the same text. Tokens with under $1,000 of liquidity are left out of the total and
  reported separately, because a quoted price nobody can sell at is not money.
- **Price check.** The review compares what the simulated transaction pays and receives, valued at
  Coingecko prices. Above 1% worse than market it warns; above 3% it refuses.
- **Token check.** A missing market price, a honeypot flag or near-zero liquidity blocks a token. Thin
  liquidity, a low GT Score, concentrated holders, or a mint or freeze authority on a token without a known
  issuer warn. For known issuers (stablecoins, tokenized stocks) those authorities are shown as plain facts.

Data is attributed in the app on every screen that shows it ("Data provided by CoinGecko", linked).

## How Solana is used

- **Mobile Wallet Adapter.** Connect and `signAndSendTransaction` through `@wallet-ui/react-native-kit`,
  with Seed Vault Wallet on Seeker or any MWA wallet.
- **Simulation as the source of truth.** The app calls `simulateTransaction` on the unsigned transaction with
  the user's own SOL and token accounts attached, then diffs balances before and after. The review shows
  that diff, not the quote. It covers Token and Token-2022 accounts, accounts that do not exist yet, and
  watches the wallet's other valuable holdings so a transaction that touches them is refused.
- **Swaps.** Routes and the unsigned transaction come from the Jupiter Swap API. After signing, the app waits
  for confirmation and records what was actually received from the confirmed transaction.
- **Seeker.** Holding a Seeker Genesis Token gives a streak perk (one missed day a week does not break the
  streak). SKR is a first-class daily-buy target. The app is native Android, not a wrapped web app.
- **Mainnet.** Prices and liquidity are mainnet data, so the app runs on mainnet by default. A $1 buy is
  enough to try the full flow.

## Setup

Requirements: Node 22+, Android Studio (SDK and an emulator) or a Seeker / Android phone with an MWA wallet,
and a Coingecko API key (a free Demo key works; wallet PnL and Coin Insights need an Analyst key).

### 1. Proxy

```bash
cd proxy
cp .env.example .env   # then put your Coingecko key in .env
npm start
```

`.env` is git-ignored. Variables: `COINGECKO_API_KEY`, `COINGECKO_PLAN` (`pro` or `demo`), `SOLANA_RPC_URL`,
`JUPITER_API_URL`, `JUPITER_API_KEY` (optional), `PORT` (default 8788), `RATE_LIMIT_PER_MINUTE`.

Check it: `curl http://localhost:8788/health`

| Route | Returns |
| --- | --- |
| `GET /v1/briefing?wallet=` | Wallet value, 24h change, holdings, movers, briefing text, notification text. |
| `GET /v1/targets` | The curated daily-buy list with live prices. |
| `GET /v1/token/{mint}` | The token check. |
| `GET /v1/quote?wallet=&inputMint=&outputMint=&amountUsd=` | An unsigned swap transaction, the Coingecko reference prices and the token check. |

For a phone or a release build, deploy the proxy anywhere that runs Node over HTTPS and set
`EXPO_PUBLIC_PROXY_URL` to it.

### 2. App

```bash
cd rendi
cp .env.example .env
npm install
npm run android
```

`.env.example` holds only `EXPO_PUBLIC_PROXY_URL` and `EXPO_PUBLIC_SOLANA_RPC_URL`. Neither is a secret.

### 3. Try it

1. Connect a wallet on the Today tab.
2. Open Daily buy, choose a token, an amount and a time, and start.
3. Back on Today, tap **Review and sign**, read the checks, and sign in your wallet.
4. In Settings, tap **Send a test briefing** to get the morning notification immediately.

## Tests

```bash
cd proxy && npm test        # briefing, token check and price comparison rules
cd rendi && npm test        # streak, review verdict and notification rules
cd rendi && npx tsc --noEmit && npm run lint:check
```

The review can also be exercised from a terminal against mainnet, without signing anything:

```bash
cd rendi && npx tsx scripts/review-live.mts <wallet-address>
```

## Limits, stated plainly

- Rendi prepares one buy a day and reminds you. It does not trade on its own: you sign every transaction.
- The notification text is refreshed when the app is opened and by an Android background task roughly once an
  hour. Android decides when background work runs, so on a phone with aggressive battery saving the numbers
  in the notification can be a few hours old. Opening it always shows live numbers.
- Buy history and the streak are stored on the device.
- Nothing here is financial advice.

## License

Apache 2.0. See [`rendi/LICENSE`](rendi/LICENSE).
