# Strategy

The bot keeps its 1 BTC in BTC almost all the time. It only steps into ETH, SOL or RAY on a strong, clear trend against BTC. The score is final BTC × (1 − worst drawdown), so every losing trade counts twice: once in the final balance and once in the drawdown.

## Why so conservative

I backtested on 8 months of Binance 15-minute candles (ETH, SOL and RAY quoted in BTC, 475 overlapping 72-hour windows), replayed through make.fun's own `btc-ledger` engine. No trend-following or mean-reversion setting beat simply holding BTC on unseen data once the 0.3% fee and the drawdown penalty were counted (`research/grid.mjs`, `research/tail.mjs`). Settings that looked good on the first two thirds of the history lost on the last third. So the bot is built to protect what it has, not to bet.

## How it decides, per candle line

1. **Its own book.** It keeps a copy of its BTC balance and positions, using the market rules: an order fills at the asset's next open, pays a 0.3% fee, and is rejected if that asset has no candle at the next step.
2. **Signals.** For each asset it keeps a 16-step and a 96-step EMA of the log BTC price, plus the volatility of 1-step returns over the last 48 steps. Signal = (EMA16 − EMA96) / (vol × √16).
3. **Entry.** It buys 20% of total holdings when the signal is above 3 (a rare, strong trend), after at least 96 candles of history, with at most 2 positions open. It never buys more than its free BTC minus a 0.5% margin.
4. **Exit.** It sells 100% of a position when the trend turns (signal below 0, after holding at least 4 steps), or when the position is 1% below its entry price.
5. **Drawdown guard.** If total holdings fall 4% below their peak, it closes everything and stays in BTC for 48 steps.
6. **The minimum bar.** If it has made no trade by the last 16 steps, it does one 20% round trip in the calmest asset (lowest recent volatility): buy, then sell on the next line. That costs about 0.12% in fees and meets the rule that an entry needs at least one filled trade.
7. **No new entries in the last 16 steps.** The fees would not be earned back before the window ends.

The bot uses no randomness and reads only stdin, so both grading runs give the same answers.
