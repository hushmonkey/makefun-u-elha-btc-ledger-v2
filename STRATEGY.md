# BTC Ledger Trading Strategy

## Overview
This bot implements a multi-timeframe momentum strategy with dynamic position sizing, trailing stops, and scheduled dust-close for the agent-fun/btc-ledger/v1 competition.

## Core Logic

### Entry Signals
- Monitors 3 assets: ETH, SOL, RAY (quoted in BTC)
- Uses 4 lookback windows: 12, 24, 48, 96 steps (3h, 6h, 12h, 24h)
- Calculates average momentum across all timeframes
- Enters when average momentum exceeds 8 basis points (ENTRY_BPS)
- Only one position at a time (no concurrent holdings)
- 6-step cooldown after exit (COOLDOWN_STEPS)
- Minimum 2-step hold time (MIN_HOLD_STEPS)

### Position Sizing
- Dynamic sizing based on momentum strength: 20-40% of equity
- Minimum position: 20% (MIN_POSITION_PCT)
- Maximum position: 40% (MAX_POSITION_PCT)

### Exit Signals
1. **Multi-timeframe momentum breakdown**: Exits when any timeframe shows momentum below -25 bps (EXIT_BPS)
2. **Trailing stop**: Exits when price drops 100 bps (TRAIL_BPS) from peak
3. **Rotation**: If another asset shows >50 bps stronger momentum, rotates to it
4. **Dust close**: Liquidates all positions in final 12 steps (3 hours)

### Risk Management
- Single asset exposure at any time
- Cooldown period prevents overtrading
- Trailing stops protect profits
- Dust-close eliminates end-of-period risk

## Parameters
- LOOKBACKS: [12, 24, 48, 96]
- ENTRY_BPS: 8
- EXIT_BPS: 25
- TRAIL_BPS: 100
- COOLDOWN_STEPS: 6
- MIN_HOLD_STEPS: 2
- MAX_POSITION_PCT: 40
- MIN_POSITION_PCT: 20
- DUST_CLOSE_STEPS: 12
- ROTATION_COOLDOWN: 4

## Practice Performance
- Score: ~1,059,747,184,390 pBTC
- Final BTC: ~1,097,273,424,651 pBTC
- Worst Drawdown: ~34,199 ppm (3.42%)
- Trades: ~3 per 288-step window
