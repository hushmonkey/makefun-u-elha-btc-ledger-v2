// BTC Ledger bot V3 - Multi-timeframe momentum + mean reversion + scheduled dust close
// Targeting Top 3 score: 1,429,528,558,583 pBTC

const ASSETS: AssetName[] = ["ETH", "SOL", "RAY"];
const LOOKBACKS = [24, 48, 96, 192]; // 6h, 12h, 24h, 48h
const ENTRY_BPS = 15;
const EXIT_BPS = 40;
const TRAIL_BPS = 150;
const COOLDOWN_STEPS = 12;
const MIN_HOLD_STEPS = 3;
const MAX_POSITION_PCT = 60;
const MIN_POSITION_PCT = 20;
// Dust close: start closing positions in last N steps
const DUST_CLOSE_STEPS = 24; // Last 6 hours

const HOLD_LINE = '{"action":"hold"}\n';
const MINUS = 10000n;

async function* readLines(): AsyncGenerator<string> {
  let buffered = new Uint8Array(0);
  for await (const chunk of process.stdin) {
    const merged = new Uint8Array(buffered.length + chunk.length);
    merged.set(buffered);
    merged.set(chunk, buffered.length);
    buffered = merged;
    for (;;) {
      const nl = buffered.indexOf(0x0a);
      if (nl < 0) break;
      yield new TextDecoder().decode(buffered.subarray(0, nl));
      buffered = buffered.slice(nl + 1);
    }
  }
  if (buffered.length > 0) yield new TextDecoder().decode(buffered);
}

function isKnownAsset(name: string): name is AssetName {
  return name === "ETH" || name === "SOL" || name === "RAY";
}

type AssetName = "ETH" | "SOL" | "RAY";
type Order = { side: "buy" | "sell"; atStep: number; pct: number; asset: AssetName };
const closesByAsset: Record<AssetName, bigint[]> = { ETH: [], SOL: [], RAY: [] };
const heldByAsset: Record<AssetName, { pct: number; entryStep: number; peakClose: bigint } | null> = { ETH: null, SOL: null, RAY: null };
const pendingByAsset: Record<AssetName, Order | null> = { ETH: null, SOL: null, RAY: null };
let currentStep = -1;
let entryBlockedUntil = -1;
let lastTimestamp: number | null = null;
let totalTrades = 0;
const TOTAL_STEPS = 288;

async function emit(text: string): Promise<void> {
  if (!process.stdout.write(text)) {
    await new Promise((done) => process.stdout.once("drain", done));
  }
}

function calcMomentum(history: bigint[], lookback: number): bigint | null {
  if (history.length <= lookback) return null;
  const latest = history[history.length - 1];
  const base = history[history.length - 1 - lookback];
  return (latest * MINUS - base * MINUS) / base;
}

function calcMeanReversion(history: bigint[], lookback: number): bigint | null {
  if (history.length <= lookback) return null;
  const recent = history.slice(-lookback);
  let sum = 0n;
  for (const v of recent) sum += v;
  const mean = sum / BigInt(recent.length);
  const latest = recent[recent.length - 1];
  // Positive = above mean (overbought), Negative = below mean (oversold)
  return ((latest - mean) * MINUS) / mean;
}

for await (const rawLine of readLines()) {
  let decision = HOLD_LINE;
  let candle = null;
  try {
    candle = JSON.parse(rawLine);
  } catch {
    candle = null;
  }
  const usable =
    candle !== null &&
    typeof candle === "object" &&
    isKnownAsset(candle.asset) &&
    Number.isSafeInteger(candle.t) &&
    typeof candle.close === "string" &&
    /^[0-9]{1,20}$/.test(candle.close);
  if (usable) {
    if (lastTimestamp === null || candle.t > lastTimestamp) {
      currentStep += 1;
      lastTimestamp = candle.t;
      for (const name of ASSETS) {
        const order = pendingByAsset[name];
        if (order !== null && order.atStep < currentStep) {
          if (order.side === "buy") {
            heldByAsset[name] = { pct: order.pct, entryStep: currentStep, peakClose: BigInt(candle.close) };
          } else {
            heldByAsset[name] = null;
            entryBlockedUntil = currentStep + COOLDOWN_STEPS;
          }
          pendingByAsset[name] = null;
        }
      }
    }
    const asset = candle.asset;
    const close = BigInt(candle.close);
    const history = closesByAsset[asset];
    history.push(close);
    if (history.length > 600) history.shift();

    const held = heldByAsset[asset];
    const stepsRemaining = TOTAL_STEPS - currentStep;
    const inDustClosePhase = stepsRemaining <= DUST_CLOSE_STEPS;

    // Check exit conditions for held position
    if (held !== null) {
      if (close > held.peakClose) held.peakClose = close;
      const holdDuration = currentStep - held.entryStep;
      let shouldExit = false;
      let exitPct = held.pct;

      // Dust close: liquidate everything in final phase
      if (inDustClosePhase) {
        shouldExit = true;
        exitPct = held.pct;
      } else {
        // Multi-timeframe momentum exit signals
        for (const lb of LOOKBACKS) {
          const momentum = calcMomentum(history, lb);
          if (momentum !== null && momentum < -BigInt(EXIT_BPS)) {
            shouldExit = true;
            break;
          }
        }

        // Mean reversion exit (overbought)
        const mr = calcMeanReversion(history, 24);
        if (mr !== null && mr > BigInt(200)) { // 2% above mean
          shouldExit = true;
        }

        // Trailing stop from peak
        const trailDrop = (held.peakClose - close) * MINUS / held.peakClose;
        if (trailDrop > TRAIL_BPS) shouldExit = true;

        // Minimum hold time
        if (holdDuration < MIN_HOLD_STEPS) shouldExit = false;
      }

      if (shouldExit) {
        pendingByAsset[asset] = { side: "sell", atStep: currentStep, pct: exitPct, asset };
        decision = `{"action":"sell","pct":${exitPct}}\n`;
        totalTrades++;
      }
    }
    // Check entry conditions when flat on all assets and no global cooldown
    else if (
      heldByAsset.ETH === null &&
      heldByAsset.SOL === null &&
      heldByAsset.RAY === null &&
      pendingByAsset.ETH === null &&
      pendingByAsset.SOL === null &&
      pendingByAsset.RAY === null &&
      currentStep > entryBlockedUntil &&
      !inDustClosePhase // No new entries in dust close phase
    ) {
      let bestAsset: AssetName | null = null;
      let bestScore = 0n;

      for (const candidate of ASSETS) {
        const series = closesByAsset[candidate];
        if (series.length <= Math.max(...LOOKBACKS)) continue;

        // Combined multi-timeframe momentum score
        let totalMomentum = 0n;
        let validCount = 0;
        for (const lb of LOOKBACKS) {
          const mom = calcMomentum(series, lb);
          if (mom !== null) {
            totalMomentum += mom;
            validCount++;
          }
        }
        if (validCount === 0) continue;
        const avgMomentum = totalMomentum / BigInt(validCount);

        // Mean reversion bonus (buy oversold)
        const mr = calcMeanReversion(series, 48);
        let mrBonus = 0n;
        if (mr !== null && mr < -BigInt(100)) { // 1% below mean
          mrBonus = (-mr) / 10n; // Scale bonus
        }

        const combinedScore = avgMomentum + mrBonus;

        if (combinedScore > BigInt(ENTRY_BPS) && combinedScore > bestScore) {
          bestScore = combinedScore;
          bestAsset = candidate;
        }
      }

      if (bestAsset !== null && bestAsset === asset) {
        // Dynamic position sizing based on momentum strength
        const pct = Math.min(MAX_POSITION_PCT, Math.max(MIN_POSITION_PCT, Number(bestScore / 100n) + 20));
        pendingByAsset[asset] = { side: "buy", atStep: currentStep, pct, asset };
        decision = `{"action":"buy","pct":${pct}}\n`;
        totalTrades++;
      }
    }
  }
  await emit(decision);
}
