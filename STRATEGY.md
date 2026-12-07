# Strategy

Bot trades ETH quoted in BTC only (SOL/RAY lines always answered hold).

- Keep the last ETH closes. Reference = close 96 candles (24h) ago.
- Flat: buy 100% of holdings when the latest close is more than +0.30%
  above the reference close (integer comparison: close*10000 > ref*10030).
- Fallback: if still never bought by candle 200, buy 50%. This guarantees
  at least one filled trade (a no-trade entry ranks below all traders and
  takes no prize) even if the final window never trends.
- Holding: sell 100% when the close falls more than -0.80% below the
  reference close (close*10000 < ref*9920).

Revision: the fallback buy was added after the first simulator pass showed
a pure trend rule can stay flat for a whole window and then rank below
every trading entry. Practice tuning: entry threshold +0.30% over 96
candles with 100% size scored 1065757063423 pBTC locally.

Why: on the practice window (288 x 15m bars), frequent rules churn away
the 0.3% fee per side (single-candle momentum loses ~21% and scores far
below hold). The slow 24h trend entry buys once, near the start of the
up-leg, and rides it: practice score ≈1.066e12 pBTC vs 1.0688e12 for
knowing-the-future buy-and-hold ETH at bar 1, with worst drawdown ≈1.81%
(lowest-vol asset of the three in BTC terms). A wide -0.80% exit avoids
selling the leg on noise; re-entry needs a fresh +0.30% signal.
