# APK

**[Download rendi-0.2.3.apk](https://github.com/pedro-pelicioni/rendi/raw/main/apk/rendi-0.2.3.apk)** (62 MB, arm64)

The same file is attached to the [v0.2.3 release](https://github.com/pedro-pelicioni/rendi/releases/tag/v0.2.3).

## Install

1. Open the link above on the phone and download the file.
2. Open it. If Android asks, allow installs from your browser or file manager.
3. Open Rendi. A short tour shows the game, four questions give you a class, then tap **Connect wallet**.

Needs Android 7 or newer on a 64-bit ARM phone (the Seeker and every current Android phone), and a
wallet that supports Mobile Wallet Adapter: Seed Vault on the Seeker, or Phantom or Solflare elsewhere.

## What to try

- **The tour and your class.** Three cards show the world map, the one quest a day and the shield on real
  money. Four questions make you a Keeper, Ranger or Explorer, which decides which yields Rendi shows you
  first. Both come back from Profile: **How to play** and the class.
- **Connect, then prove the wallet is yours.** Right after connecting, Ren's quest is a free signature.
  No funds move, so an empty wallet works, and it gives 20 XP.
- **Today's quest and the chest.** Ren asks for one thing at a time on the World tab. Do any quest and the
  daily chest in Quests opens for 5 to 25 XP. The Quests tab also has the path, the week's missions,
  achievements and where every point of XP came from.
- **Radar Tower.** Paste any token address to check it with CoinGecko data. A copy of a known token is
  called out as fake: try `G557w7eM3TzJ8aQtWfKzDe5DrfYRWh65NRtZJ8EuAcJv`.
- **Forge Hills and the review.** Pick a token and a small daily amount, then review the buy. Rendi runs
  the transaction first and shows what would really leave and enter the wallet. With too little balance or
  a price that does not check out, it refuses and nothing reaches the wallet.
- **Widgets.** In Profile, tap **Add small** or **Add wide**, or long-press the home screen, tap Widgets and
  find Rendi. The chest opens right on the widget once a quest is done.

Prices, token checks and wallet data: [CoinGecko](https://www.coingecko.com/en/api). Yields: DefiLlama.

## Verify the file

| | |
|---|---|
| Package | `app.rendi.mobile`, version 0.2.3 (5) |
| Signing certificate SHA-256 | `A7:CB:34:D6:92:F1:7A:FD:9A:66:09:FE:06:E5:87:DB:7E:15:11:64:BF:C6:54:CE:90:BD:21:D0:57:2D:35:DD` |
| File SHA-256 | `31b92902ae7a006e71fd28ec00057d9a937a07ac0326e29c2edcb56672a7e13b` |

```bash
apksigner verify --print-certs rendi-0.2.3.apk
```

Every version is signed with the same certificate, so a newer one installs as an update.
