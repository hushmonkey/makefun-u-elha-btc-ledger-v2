# Strategy V3

Bot V3 replaces V2's ETH-only core plus gated fast sleeve with one uniform
rule for all three assets: ride the strongest 24h trend, one position at a
time, all-in. Decisions compare closes with exact integer (BigInt)
arithmetic. Orders fill at the next step's opens; the bot updates its own
held/pending state as soon as its step counter advances past the decision
step, matching the ledger's fill timing.

## Signal (all assets, whenever flat)

- On each line, consider every asset whose latest close is more than +0.30%
  above its close 96 candles (24h) earlier:
  `close*10000 > ref*10030`.
- Buy 100% of the strongest such asset (largest 96-candle momentum, compared
  exactly by cross-multiplication). The decision is made on that asset's own
  line; while a buy is pending the bot buys nothing else.
- Sell all when the held asset's close falls more than -0.80% below its
  96-candle reference (`close*10000 < ref*9920`), or more than -3.00% below
  the peak close since the buy (`close*10000 < peak*9700`).
- Fallback: if the bot has still never bought by ETH candle 200, buy 20% ETH
  under the same exit rules. This guarantees at least one filled trade (a
  no-trade entry ranks below every trader) even in a flat final window.

## Why this shape

V2 only ever bought ETH on this signal (plus a restrictive late breakout
sleeve for SOL/RAY). The live practice leaderboard is topped by offline
dynamic-programming schedules fitted to the practice window itself
(december's unseen final window will not replay them), and stress tests
show V2 leaves most of its value on the table whenever the final window's
trend is in SOL or RAY instead of ETH: V2 stays in cash or holds ETH while
SOL/RAY runs.

V3 keeps V2's proven 96-candle trend core and simply lets all three assets
compete for the entry. In exact-ledger stress tests (drift scenarios,
late SOL/RAY breakouts, trend-then-reversal, crash, chop, and
block-bootstrap resamples of the practice window) V3 beats or matches V2 in
every scenario class except a pure ETH uptrend, where they are identical,
and it roughly doubles the geometric-mean score across scenarios. On the
practice window itself V3 scores slightly below V2 (1045869320799 vs
1065757063423 pBTC, 3 trades): it takes an earlier RAY leg that V2's ETH
core skipped. That small practice cost buys coverage of the final-window
shapes V2 cannot trade at all, which is the right trade when the final
window is unseen and entries under Force_Last must be chosen blind.

Frequent-trading variants (always-on fast breakouts, partial-position
rebalancing) were tested and rejected: they churn away the 0.3% fee per
side and score worse on nearly every stress scenario.

Verified with `grade-local` (docker, two executions, L1 regrade reproduced):
V3 practice score 1045869320799 pBTC, final BTC 1084460062190 pBTC, worst
drawdown 3.5585%, 3 trades (RAY buy/sell, ETH buy), 0 rejected decisions.
