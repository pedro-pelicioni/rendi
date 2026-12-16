# APK

**[Download rendi-0.2.0.apk](https://github.com/pedro-pelicioni/rendi/raw/main/apk/rendi-0.2.0.apk)** (57 MB, arm64)

The same file is attached to the [v0.2.0 release](https://github.com/pedro-pelicioni/rendi/releases/tag/v0.2.0).

## Install

1. Open the link above on the phone and download the file.
2. Open it. If Android asks, allow installs from your browser or file manager.
3. Open Rendi and tap **Connect wallet**.

Needs Android 7 or newer on a 64-bit ARM phone (the Seeker and every current Android phone), and a
wallet that supports Mobile Wallet Adapter: Seed Vault on the Seeker, or Phantom or Solflare elsewhere.

## What to try

- **Connect, then Sign in with wallet.** A free signature that proves the wallet is yours. No funds move,
  so an empty wallet works.
- **Ren.** The dragon on Home and Base wakes, waits and celebrates with your daily buy. Its mood and stats
  come only from what you did in the app.
- **Missions.** Pick a token, an amount and a time for the daily buy, or paste any token address to check it.
- **Review and sign.** Rendi runs the transaction first and shows what would really leave and enter the
  wallet. With too little balance or a price that does not check out, it refuses and nothing reaches the
  wallet.
- **Widgets.** On Base, tap **Put Ren on your home screen**, or long-press the home screen, tap Widgets and
  find Rendi.

Prices and wallet data: [CoinGecko](https://www.coingecko.com/en/api).

## Verify the file

| | |
|---|---|
| Package | `app.rendi.mobile`, version 0.2.0 (2) |
| Signing certificate SHA-256 | `A7:CB:34:D6:92:F1:7A:FD:9A:66:09:FE:06:E5:87:DB:7E:15:11:64:BF:C6:54:CE:90:BD:21:D0:57:2D:35:DD` |
| File SHA-256 | `b5bbddf3769d7b168853c3aabb7d1da984bb76a36ea8bcc3a4121e392e31414d` |

```bash
apksigner verify --print-certs rendi-0.2.0.apk
```

Every later version is signed with the same certificate, so it installs as an update.
