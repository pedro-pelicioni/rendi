# Rendi

**Raise a dragon with good money habits.** Rendi is a native Android app for the Solana Seeker. Your
wallet becomes a small pixel world guarded by Ren, a dragon. Each day Ren asks for one small quest, and
every quest is a real money habit done in your own wallet: a daily buy you sign, a token checked before
you touch it, dollars that earn instead of sitting still. Do the quest, open the daily chest, level up,
and new parts of the map open.

Rendi never holds keys or funds. Every transaction is simulated first and signed by you, in your own
wallet, through Mobile Wallet Adapter.

Built for *Long Tail: a CoinGecko API Hackathon on Solana*, Seeker Mobile Apps track.

**[Download the APK](apk/)** · version 0.2.3, signed, 64-bit ARM

<p>
  <img src="docs/screens/world.png" width="24%" alt="World: the map is the home screen, with the game bar on top and Ren's quest for today below" />
  <img src="docs/screens/quests.png" width="24%" alt="Quests: today's chest, today's quests and the path, each ticked when done" />
  <img src="docs/screens/keep.png" width="24%" alt="Your Keep: what the wallet is worth, what moved it, the holdings and AI Coin Insights from CoinGecko" />
  <img src="docs/screens/radar.png" width="24%" alt="Radar Tower: paste any token address and it is checked with CoinGecko data" />
</p>
<p>
  <img src="docs/screens/forge.png" width="24%" alt="Forge Hills: the daily buy, picked from tokens priced by CoinGecko" />
  <img src="docs/screens/shore.png" width="24%" alt="Markets, opened from Stable Shore: where idle dollars can earn, ranked for the player's class, with the risk in plain words" />
  <img src="docs/screens/tour.png" width="24%" alt="How to play: one quest a day and the daily chest" />
</p>

Captured on a Seeker running the APK in [`apk/`](apk/), connected to a real mainnet wallet. Its balances
were replaced with sample numbers before publishing.

## How it plays

Three tabs:

- **World.** The map is the home screen. The bar on top shows Ren, the level, XP to the next region, the
  wallet's value and the days in a row. Below it Ren asks for one quest at a time. Every place on the map is
  a real tool:

  | Place | What it does |
  | --- | --- |
  | Your Keep | What you hold, what it is worth, the last 7 days and why it moved. |
  | Forge Hills | The daily buy: a token and a small amount a day, reviewed and signed by you. |
  | Radar Tower | Check any token before it gets near your wallet: liquidity, age, holders, scam signs. |
  | Stable Shore | Dollars that earn interest in lending markets, ranked for your class; deposit into Kamino from the app. |
  | Rug Marsh | Where scam tokens hide: tokens in your wallet with almost no buyers, left out of your total, and the count of transactions the Shield refused. |
  | Sol Highlands | Staked and lent SOL. Opens at level 2. |
  | Ember Peaks | The highest yields and the most risk. Opens at level 4. |

- **Quests.** Today's chest, today's quests, the path from the first free steps to the first buy and the
  vault, the week's missions, achievements, and where every point of XP came from.
- **Ren.** Ask Ren about your own wallet, in any language: why it moved, what is risky. Answers use your
  holdings and CoinGecko prices.

The first open is a short tour of the game, four questions that give you a class (Keeper, Ranger or
Explorer, which decides which yields Rendi shows you first) and the wallet connection. The tour is in
Profile, **How to play**.

### Home screen widgets

Two widgets in the same pixel look: a small one (Ren, level, streak and today's quest) and a wide one that
adds the wallet's value, the next region and the daily chest. The chest opens right on the widget once a
quest is done; any other tap opens the screen that does the quest. Make the wide one taller and it lists
the day's repeating quests. Profile shows both live, with a button to add each one.

<img src="docs/screens/widgets.png" width="70%" alt="The wide and the small widget: Ren, the level, the streak, today's quest and the daily chest" />

### The rules of the game

- XP comes only from things you did: a daily buy you signed (50), 7 and 30 days in a row (100 and 400), a
  five-day week (60), a transaction the Shield refused (15), proving the wallet is yours with a free
  signature (20), choosing your class (15), lighting the forge (30), opening the vault (30), a vault that
  earned back what its key cost (40), turning on the morning briefing (10), checking a token (5, three a
  day), asking Ren (5, once a day), the daily visit (5) and the daily chest (5 to 25).
- Any quest done in a day opens that day's chest. Levels open regions; Ren grows from Hatchling to Drake
  (level 5), Wyrm (10) and Elder (20).
- Nothing rewards volume, a bigger amount or a riskier token. Ren never asks for a bigger buy or a new token.
- XP has no money value and cannot be traded. It is recomputed from your signed buys and a log on the phone.
- A Seeker Genesis Token holder gets one free missed day a week before a streak breaks.

## How the CoinGecko API is used

Every number the app shows about price, value, liquidity and token safety comes from CoinGecko, through the
proxy. The API key lives in the proxy's environment and is never in the APK.

| Endpoint | Used for |
| --- | --- |
| `GET /onchain/simple/networks/solana/token_price/{addresses}` | Price, 24h change, liquidity and market cap of everything in the wallet (batched), of the daily-buy list, and the reference price in every review. |
| `GET /simple/price` | Market price of the tokens you pay with, when the onchain answer has none. |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Names, symbols and images of the holdings. |
| `GET /onchain/networks/solana/tokens/{address}/info` | The Radar's token check: GT Score, verification, top-10 holder share, mint and freeze authority, honeypot flag. |
| `GET /onchain/networks/solana/tokens/{address}/pools` and `GET /onchain/networks/solana/pools/{pool}/ohlcv/day` | The 7-day chart in the Keep: today's holdings valued at each day's close. The pool is picked by pair and age, not by reported size, because anyone can open a pool against SOL with a made-up token and a huge "reserve". |
| `GET /onchain/wallets/{address}/pnl` | The wallet's profit and loss in the morning briefing. |
| `GET /insights` | AI Coin Insights for the wallet's biggest movers, shown as "why it moved" in the Keep. |

How the data drives the game:

- **The Keep and the briefing.** Balances come from Solana RPC (what the wallet really holds) and are priced
  with CoinGecko. Tokens with under $1,000 of liquidity are left out of the total and listed apart: a price
  nobody can sell at is not money. Those tokens are the creatures of the Rug Marsh.
- **The Shield.** Every buy is simulated and valued at CoinGecko prices. More than 1% worse than market
  warns; more than 3% refuses. A missing market price, a honeypot flag or near-zero liquidity blocks a
  token. Each refusal is a battle the Shield won, with XP for it.
- **The Radar.** Paste any address and it is checked the same way. A copy of a known token is called out as
  fake: try `G557w7eM3TzJ8aQtWfKzDe5DrfYRWh65NRtZJ8EuAcJv`.
- **When CoinGecko is briefly unavailable,** the proxy shows the last good briefing, chart or token list
  (for up to 10 minutes) with its own time. A swap quote and a token check are never replayed.

Data is attributed on every screen that shows it, and on the wide widget ("Data provided by CoinGecko").

Other sources: swap routes and transactions from the Jupiter Swap API; lending and staking rates from
DefiLlama; Kamino deposit transactions from Pods; Ren's answers from OpenAI's open-weight model
gpt-oss-120b, served by Groq (the server sends the conversation, the wallet's holdings and value, the rates
for the player's class and the game state; never the wallet address).

## How Solana and the Seeker are used

- **Mobile Wallet Adapter.** Connect, Sign in with Solana and `signAndSendTransaction` through
  `@wallet-ui/react-native-kit`, with Seed Vault on the Seeker or any MWA wallet. Proving the wallet is
  yours is a free signature that sends nothing, so the wallet flow works with an empty wallet.
- **Simulation as the source of truth.** The app runs `simulateTransaction` on the unsigned transaction with
  the user's own accounts attached and shows the balance difference, not the quote. It covers Token and
  Token-2022 accounts and accounts that do not exist yet, and refuses a transaction that touches the
  wallet's other valuable holdings.
- **Seeker.** The Genesis Token gives the streak's free day, a "Seeker verified" badge and an achievement;
  a `.skr` name is shown as your name in Profile; SKR is a daily-buy target; the widgets live on the Seeker's home screen. The app is
  native Android, not a wrapped web page.
- **No RPC key in the APK.** Reads go through the proxy's read-only relay (`POST /v1/rpc`, a fixed list of
  read methods). Sending is done by the wallet.

## Repository layout

| Folder | What it is |
| --- | --- |
| [`rendi/`](rendi) | The Android app. Expo SDK 58, React Native, started from the official Solana Mobile template. |
| [`proxy/`](proxy) | A small Node 22 server with no dependencies. It holds the API keys and is the only thing that calls CoinGecko. |
| [`apk/`](apk) | The signed APK and how to install it. |

## Setup

Requirements: Node 22+, the Android SDK or an Android phone with an MWA wallet, and a CoinGecko API key
(a free Demo key works; wallet PnL and Coin Insights need an Analyst key).

### 1. Proxy

```bash
cd proxy
cp .env.example .env   # then put your keys in .env
npm start
```

`.env` is git-ignored. The variables are listed with comments in [`proxy/.env.example`](proxy/.env.example):
`COINGECKO_API_KEY`, `COINGECKO_PLAN`, `SOLANA_RPC_URL`, `JUPITER_API_URL`, `PODS_API_KEY`,
`ASK_API_KEY` (a Groq key; Groq has a free plan), `ASK_API_URL`, `ASK_MODEL` and more. Check it with
`curl http://localhost:8788/health`.

Without a CoinGecko key the proxy still answers from CoinGecko's keyless public endpoints, at a much lower
rate limit; `/health` then says `"marketData": "public"`. Without `ASK_API_KEY`, Ren's chat says it cannot
talk yet, and the quest that asks you to talk to Ren waits; everything else works.

| Route | Returns |
| --- | --- |
| `GET /v1/briefing?wallet=` | Wallet value, 24h change, holdings, movers, briefing and notification text. |
| `GET /v1/history?wallet=` | Seven daily points of the wallet's value, for the chart. |
| `GET /v1/targets` | The daily-buy list with live prices. |
| `GET /v1/token/{mint}` | The token check. |
| `GET /v1/quote?wallet=&inputMint=&outputMint=&amountUsd=` | An unsigned swap transaction, the CoinGecko reference prices and the token check. |
| `GET /v1/yields?profile=` | Lending and staking rates on Solana, ranked for the player's class. |
| `GET /v1/earn/transaction?wallet=&strategy=&amount=&action=` | An unsigned Kamino deposit or withdrawal. |
| `POST /v1/ask` | Ren's answer to a question about the wallet. |
| `POST /v1/rpc` | Read-only Solana JSON-RPC relay. It refuses `sendTransaction` and anything not on its list. |

[`render.yaml`](render.yaml) deploys the proxy on Render; the keys are typed into the Render dashboard, never
into a file.

### 2. App

```bash
cd rendi
cp .env.example .env
npm install
npm run android
```

`.env.example` holds only public settings. None is a secret.

### 3. Release build

```bash
cd rendi
npx expo prebuild --platform android
(cd android && EXPO_PUBLIC_PROXY_URL=https://your-proxy.example ./gradlew :app:assembleRelease)
```

The release build is signed with the keystore named in `~/.gradle/gradle.properties`
(`RENDI_RELEASE_STORE_FILE`, `RENDI_RELEASE_STORE_PASSWORD`, `RENDI_RELEASE_KEY_ALIAS`,
`RENDI_RELEASE_KEY_PASSWORD`); see [`rendi/plugins/with-release-signing.js`](rendi/plugins/with-release-signing.js).
`bash rendi/scripts/make-release-key.sh` creates it in `~/.rendi`. The keystore is never in this repository.

## Tests

```bash
cd proxy && npm test                          # 69 tests: briefing, history, token check, price rules, yields, Kamino, RPC relay, Ren's chat
cd rendi && npx tsx --test test/*.test.ts     # 76 tests: XP, levels, quests, chest, streak, map, review verdict, widgets
cd rendi && npx tsc --noEmit && npm run lint:check
```

## Limits, stated plainly

- Rendi prepares one buy a day and reminds you. It does not trade on its own: you sign every transaction.
- Buy history, XP and the streak live on the phone. A new phone starts from zero.
- The 7-day chart values what you hold today at past prices; it says so under the chart.
- Android decides when background work runs, so a widget or the morning notification can be a few hours
  old on a phone with strong battery saving. Opening the app always shows live numbers.
- Yields are variable and are shown as such. Nothing here is financial advice.

## License

Apache 2.0. See [`rendi/LICENSE`](rendi/LICENSE).
