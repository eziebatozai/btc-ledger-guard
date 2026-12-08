# btc-ledger-guard

A conservative BTC Ledger bot for make.fun's "BTC Ledger: Trade 3 Assets, Keep the Most BTC" bounty. It stays in BTC and only trades ETH, SOL or RAY on a strong trend, with a drawdown guard. [STRATEGY.md](STRATEGY.md) explains how it decides.

## Run it

```sh
node main.ts < candles.ndjson
```

## Research (not run by the bot)

- `research/fetch.mjs`: downloads Binance 15-minute candles into `research/data/` (not committed).
- `research/sim.mjs`: replays the bot through make.fun's btc-ledger engine. It reads the kit's `harness-src` unpacked at `../harness-src`.
- `research/grid.mjs`, `research/tail.mjs`: parameter searches, trained on the first two thirds of the history and tested on the last third.
