# Rendi

**One small buy a day, signed by you, played like a base you build.** Rendi is a native Android app for the
Solana Seeker. It turns a daily habit in your own wallet into progress you can see:

1. **Home.** What your wallet is worth, how it moved in 24 hours and over 7 days, and today's mission: one
   small buy of a token you chose (SOL, SKR, JUP, a tokenized stock, or any address you paste), from $1.
2. **Review before you sign.** Before the wallet opens, Rendi runs the exact transaction against the network
   and shows what really leaves and enters your wallet, compares the price you get with Coingecko's market
   price, and checks the token. If something is wrong, it refuses to send the transaction for signing.
3. **Missions.** The daily buy, plus weekly missions about consistency and safety, never about buying more.
4. **Base.** An isometric map where each building is a real function. The Forge is your daily buy and the
   Shield is the review; both level up with use. Radar, Vault and Autopilot are marked "Soon", because
   they are not built yet.
5. **A morning briefing.** A notification at the time you choose, with a button that opens the review.

Rendi never holds keys or funds. Every transaction is signed by the user in their own wallet through Mobile
Wallet Adapter.

Built for *Long Tail: a Coingecko API Hackathon on Solana*, Seeker Mobile Apps track.

<p>
  <img src="docs/screens/home.png" width="24%" alt="Home: wallet value, 7-day chart, level and today's mission" />
  <img src="docs/screens/review.png" width="24%" alt="Review: the transaction is simulated and refused because the wallet cannot pay for it" />
  <img src="docs/screens/missions.png" width="24%" alt="Missions: the daily-buy token list with Coingecko prices" />
  <img src="docs/screens/base.png" width="24%" alt="Base: the Forge and the Shield on an isometric map, with three plots marked Soon" />
</p>

Captured from a development build on the Android emulator, connected to the Fake Wallet. The balances on
Home are a public mainnet wallet used as sample data, and the review shows the refusal an empty wallet gets.

### The rules of the game

- XP comes only from things that happened: a daily buy you signed (50), a 7-day and a 30-day streak, a
  review that stopped a bad transaction, verifying your wallet with a free signature, setting up the daily
  buy, turning on the briefing, checking a token before picking it (capped per day), and opening the app
  (once a day).
- Nothing rewards volume, a bigger amount or a riskier token.
- XP has no money value and cannot be transferred. It is recomputed from your signed buys and a local
  event log, and today it lives on the device.
- A Seeker Genesis Token holder gets one free missed day a week before a streak breaks.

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
| `GET /onchain/networks/solana/tokens/{address}/pools` and `GET /onchain/networks/solana/pools/{pool}/ohlcv/day` | The 7-day chart on Home: today's holdings valued at each day's closing price. The pool is picked by pair and age, not by reported size, because anyone can open a pool against SOL with a made-up token and a huge "reserve". |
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

- **When Coingecko is briefly unavailable.** If a request hits the per-minute limit, the proxy shows the
  last good briefing, chart or token list again (for up to 10 minutes), and each of them states its own
  time. A swap quote and a token safety check are never replayed: they are fresh or they fail.

Data is attributed in the app on every screen that shows it ("Data provided by CoinGecko", linked).

## How Solana is used

- **Mobile Wallet Adapter.** Connect, Sign in with Solana, and `signAndSendTransaction` through
  `@wallet-ui/react-native-kit`, with Seed Vault Wallet on Seeker or any MWA wallet. Right after
  connecting, Home offers a free signature ("Sign in with wallet") that proves the wallet is yours and
  sends nothing to the network, so the wallet flow can be tried with an empty wallet.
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
- **No RPC key in the APK.** The app's Solana reads go through the proxy's read-only relay
  (`POST /v1/rpc`, a fixed list of read methods). Sending is done by the wallet.

## Setup

Requirements: Node 22+, the Android SDK (with an emulator) or a Seeker / Android phone with an MWA wallet,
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

Without `COINGECKO_API_KEY` the proxy still answers: it reads Coingecko's keyless public endpoints
(GeckoTerminal for onchain data), which return the same JSON at a much lower rate limit, and `/health`
reports `"marketData": "public"`. That keeps a fresh deploy usable; set the key for real use.
`ANDROID_CERT_SHA256` (optional) is the release key's fingerprint, served at `/.well-known/assetlinks.json`
together with `/icon.png`, so a wallet can show the app's icon and treat it as verified.

| Route | Returns |
| --- | --- |
| `GET /v1/briefing?wallet=` | Wallet value, 24h change, holdings, movers, briefing text, notification text. |
| `GET /v1/targets` | The curated daily-buy list with live prices. |
| `GET /v1/token/{mint}` | The token check. |
| `GET /v1/history?wallet=` | Seven daily points of the wallet's value, for the chart. |
| `GET /v1/quote?wallet=&inputMint=&outputMint=&amountUsd=` | An unsigned swap transaction, the Coingecko reference prices and the token check. |
| `POST /v1/rpc` | Read-only Solana JSON-RPC relay (balances, simulation, confirmation). It refuses `sendTransaction` and everything else not on its list. |

For a phone or a release build, deploy the proxy anywhere that runs Node over HTTPS and set
`EXPO_PUBLIC_PROXY_URL` to it. [`render.yaml`](render.yaml) deploys it on Render; the keys are typed into
the Render dashboard, never into a file.

### 2. App

```bash
cd rendi
cp .env.example .env
npm install
npm run android
```

`.env.example` holds only public settings (`EXPO_PUBLIC_PROXY_URL` and two optional ones). None is a
secret.

### 3. Try it

1. On Home, tap **Connect wallet**, then **Sign in with wallet**. Both are free.
2. Open Missions, choose a token, an amount and a time, and tap **Start daily buy**.
3. Back on Home, tap **Review and sign** and read the checks. With an empty wallet the review refuses the
   buy and says why; with $1 of USDC and a little SOL it opens your wallet to sign.
4. Open Base to see the Forge and the Shield, your level and what earned it.
5. In Profile, tap **Send a test briefing** to get the morning notification immediately. **Wallet tools**
   has free signing actions (sign in, sign a message, sign a transaction without sending it).

### 4. Release build

```bash
cd rendi
npx expo prebuild --platform android
(cd android && EXPO_PUBLIC_PROXY_URL=https://your-proxy.example ./gradlew :app:assembleRelease)
```

The release build is signed with the keystore named in `~/.gradle/gradle.properties`
(`RENDI_RELEASE_STORE_FILE`, `RENDI_RELEASE_STORE_PASSWORD`, `RENDI_RELEASE_KEY_ALIAS`,
`RENDI_RELEASE_KEY_PASSWORD`); see [`rendi/plugins/with-release-signing.js`](rendi/plugins/with-release-signing.js).
`bash rendi/scripts/make-release-key.sh` creates that keystore in `~/.rendi` with a random password and
adds the four lines for you. The keystore is never in this repository. Without those lines the build
falls back to the debug key, which is fine for trying a release build on an emulator.

Code shrinking (R8) is off for release builds: with it on, the app crashed at launch because the
constructor WorkManager needs was removed.

## Tests

```bash
cd proxy && npm test        # briefing, 7-day history, pool choice, token check, price rules, RPC relay
cd rendi && npm test        # streak, XP and missions, review verdict and notification rules
cd rendi && npx tsc --noEmit && npm run lint:check
```

The review can also be exercised from a terminal against mainnet, without signing anything:

```bash
cd rendi && npx tsx scripts/review-live.mts <wallet-address>
```

## Limits, stated plainly

- Rendi prepares one buy a day and reminds you. It does not trade on its own: you sign every transaction.
  The Autopilot building in the Base is marked "Soon" for that reason.
- There is no yield product yet. The Vault building is marked "Soon".
- The 7-day chart values what you hold today at past prices. It is not a record of what the wallet held
  on those days, and the app says so under the chart.
- The notification text is refreshed when the app is opened and by an Android background task roughly once an
  hour. Android decides when background work runs, so on a phone with aggressive battery saving the numbers
  in the notification can be a few hours old. Opening it always shows live numbers.
- Buy history, XP and the streak are stored on the device. A new phone starts from zero.
- Nothing here is financial advice.

## License

Apache 2.0. See [`rendi/LICENSE`](rendi/LICENSE).
