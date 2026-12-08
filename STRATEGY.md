# Strategy V2

Bot V2 keeps the proven slow ETH core from V1 and adds a strict late fast
sleeve for SOL/RAY plus one extra slow exit. One position at a time, all-in.
Decisions compare closes with exact integer (BigInt) arithmetic; orders fill
at the next candle of the same asset, and the bot tracks its own
held/pending state by that next-step rule. A step is one close time.

## Slow core (ETH, priority whenever flat)

- Buy 100% ETH when the latest ETH close is more than +0.30% above the close
  96 candles (24h) earlier: `close*10000 > ref*10030`.
- Sell all ETH when the close falls more than -0.80% below that 96-candle
  reference (`close*10000 < ref*9920`), or more than -3.00% below the peak
  close since the buy (`close*10000 < peak*9700`). The trailing exit is V2's
  addition: on the practice window it never triggers, so practice behaviour
  is identical to V1 (one buy, held to the end); in a final window that
  reverses after a peak it cuts the ride earlier than the slow reference.
- Fallback: if the bot has still never bought by ETH candle 200, buy 20% ETH
  in slow mode. This guarantees at least one filled trade (a no-trade entry
  ranks below every trader) even in a flat final window.

## Fast sleeve (SOL/RAY only, from step 160, only when flat)

The sleeve exists for final windows where ETH never trends but SOL or RAY
spikes late. It is deliberately strict so it stays silent on the practice
window and in choppy markets:

- Entry: buy 100% of the stronger of SOL/RAY when that asset's 16-candle
  momentum exceeds +1.00%, its 48-candle momentum exceeds +0.50%, and its
  close breaks above every one of the prior 16 closes.
- Exit: sell all on a close more than -2.00% below the peak close since the
  buy, on a close below the close 16 candles earlier, or after 24 candles.
- Cooldown: 16 steps after a fast exit before another fast buy. The slow
  core is exempt and always has priority when flat.

## Why this shape

On the practice window the slow core alone scores 1065757063423 pBTC
(final 1085404726740, worst drawdown 1.8101%, 1 trade), verified with
`grade-local` (docker, two executions, L1 regrade reproduced). Frequent
rules churn away the 0.3% fee per side on this window, so the fast sleeve
is gated late and strict rather than always-on: in block-bootstrap and
drift stress tests it only fires on sustained late moves, and it never
delays or replaces a slow-core ETH entry.
