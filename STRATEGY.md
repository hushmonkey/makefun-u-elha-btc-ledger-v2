# Strategy

Version 4 keeps the version 3 bot intact and adds a single guard: after a
sell has filled, the bot waits 48 steps (12 hours) before it may enter
again. The bot holds one position at a time, invests everything, and
compares closes with exact BigInt arithmetic. Its own held and pending
flags advance when the step counter passes the decision step, matching
the ledger rule that orders fill at the next step's opens.

## Entry

Whenever the bot is flat, has nothing pending, and the cooldown has
expired, every asset is a candidate. An asset qualifies when its latest
close is more than 0.30% above its close 96 candles (24 hours) earlier.
The bot buys 100% of the qualifier with the largest 96-candle momentum,
compared exactly by cross-multiplication, and the buy is emitted on that
asset's own candle line so the fill lands at its next open.

## Exit

While holding, the bot sells everything when the held asset's close
falls more than 0.80% below its 96-candle reference, or more than 3.00%
below the highest close since the buy. The trailing peak resets on every
new entry.

## Cooldown

When a sell fill lands, entries stay blocked until 48 steps later. Exits
are never delayed by the cooldown; it only gates new buys. In stress
tests the tape that triggered an exit frequently re-triggered an entry
within a few steps, paying the 0.3% fee on both sides for a leg that
usually failed. Waiting half a day removes most of that churn.

## Fallback

If the bot has still never bought by its 200th ETH candle it buys 20%
ETH under the same exit rules. An entry with no filled trade ranks below
every trader, so even a flat final window must record one trade.

## Evidence

An exact-integer simulator replica of the ledger reproduces the official
practice grade of the base bot to the unit. Against that replica:

- Block-bootstrap resamples of the practice window (120 windows, two
  independent seeds): geometric-mean score rises from 0.752 BTC to
  0.848 / 0.864 BTC with the cooldown, and the 10th percentile from
  0.647 to 0.747 / 0.758.
- Multiplicative noise of plus/minus 0.3% on every candle (40 seeds):
  geometric mean 1.034 with the cooldown versus 1.037 without, same
  minimum. The cooldown costs nothing under noise.
- Drift scenarios (single-asset plus 25%, all-asset plus 20%, late
  crash, flat): the cooldown changes none of these outcomes.
- On the practice window itself the cooldown does bind: it delays the
  post-exit ETH entry from step 172 to step 221, and the official
  `grade-local` score rises from V3's 1045869320799 to 1050003795328
  pBTC (drawdown 3.5585% to 3.0814%).

Rejected after testing: a 192-candle momentum gate and a blended
96c-plus-192c ranking (both delay or miss the first trend leg the base
bot catches), tighter trailing stops, looser references, partial-position
rebalancing, and lengthening or shortening the lookback. Each either
lowered the bootstrap scores or paid more in fees than it earned.

## Verification

`grade-local` under docker, two executions with byte-identical regrade:
score 1050003795328 pBTC (above V3's 1045869320799), final BTC
1083387722132 pBTC, worst drawdown 3.0814%, 3 trades
(RAY buy and sell, ETH buy), 0 rejected decisions.
