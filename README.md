# btc-ledger-guard

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/eziebatozai/btc-ledger-guard/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/eziebatozai/btc-ledger-guard/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Conservative BTC Ledger trading bot for ETH, SOL, and RAY against BTC. Stays in BTC by default and only enters on strong volatility-normalized EMA trends, with a per-position stop loss, a portfolio drawdown guard, and a minimum-trade qualifying round trip. See [STRATEGY.md](STRATEGY.md).

## Run it

```sh
node main.ts < candles.ndjson
```

## Research (not run by the bot)

- `research/fetch.mjs`: downloads Binance 15-minute candles into `research/data/` (ignored by git).
- `research/sim.mjs`: replays the bot through make.fun's `btc-ledger` engine.
- `research/grid.mjs`, `research/tail.mjs`: train/test parameter searches over 8 months of history.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
