# makefun-u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/hushmonkey/makefun-u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/hushmonkey/makefun-u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

BTC Ledger bot V2: slow ETH trend core (buy >+0.30% over 96x15m, exit
<-0.80% vs that reference or -3.00% trailing from the holding peak, 20%
fallback buy at candle 200) plus a strict late fast sleeve for SOL/RAY
(from step 160, 16-candle breakout with +1.00%/+0.50% momentum filters,
trailing/momentum/max-hold exits). One position at a time. See STRATEGY.md.

Local grade (practice window, docker): score 1065757063423 pBTC,
final BTC 1085404726740 pBTC, worst drawdown 1.8101%, 1 trade.

## Run it

```sh
node main.ts
```

Reads BTC-quoted 15-minute candle lines on stdin, writes one JSON decision
per line on stdout (agent-fun/btc-ledger/v1).

---
<sub>Entered on [make.fun](https://make.fun/?ref=0wpdpz4w&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
