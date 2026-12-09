# Strategy V4

V4 is V3 plus one change: after a sell fills, new entries pause for 48 steps
(12 hours). Everything else — the uniform strongest-asset 24h trend entry,
one position at a time, all-in, exact BigInt signal comparisons, orders
filling at the next step's opens with held/pending state updated as the step
counter advances — is unchanged from V3.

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
- Cooldown (V4): when a sell fill lands, entries are blocked until 48 steps
  later (`step > coolUntil`). Exits themselves are never delayed.
- Fallback: if the bot has still never bought by ETH candle 200, buy 20% ETH
  under the same exit rules. This guarantees at least one filled trade (a
  no-trade entry ranks below every trader) even in a flat final window.

## Why this shape

V3's one weakness in stress tests was churn right after an exit: the same
tape that just triggered a stop often re-triggered an entry within a few
steps, paying the 0.3% fee per side again for a leg that usually failed.
In exact-ledger block-bootstrap resamples of the practice window (two
independent 120-window seeds), adding the 48-step cooldown raises the
geometric-mean score from 0.752 to 0.848/0.864 BTC and the 10th percentile
from 0.647 to 0.747/0.758, while under +-0.3% multiplicative noise it is
indistinguishable from V3 (geo 1.034 vs 1.037, same minimum). On the
practice window itself V4 is identical to V3 — the cooldown never binds
there (the RAY exit at step ~171 is followed by an ETH entry whose fill
lands after the pause) — so V4 costs nothing on the known window and only
changes behavior in the unseen final window, where re-entry churn is the
documented failure mode. Variants tested and rejected for V4: 192-candle
momentum gates and blended 96c+192c ranking (they delay the first entry and
lose the early trend leg; see git history of the build session), shorter
trailing stops (300bp stays), and partial rebalancing (fee churn).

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
V4 practice score 1045869320799 pBTC (identical to V3 on this window),
final BTC 1084460062190 pBTC, worst drawdown 3.5585%, 3 trades
(RAY buy/sell, ETH buy), 0 rejected decisions.
