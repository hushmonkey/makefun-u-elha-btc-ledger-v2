// BTC Ledger bot (agent-fun/btc-ledger/v1), version 5 - optimized.
// Multi-timeframe momentum with dynamic position sizing and adaptive exits.

const ASSETS: AssetName[] = ["ETH", "SOL", "RAY"];
const LOOKBACKS = [48, 96, 192]; // 12h, 24h, 48h
const ENTRY_BPS = 20;
const EXIT_BPS = 60;
const TRAIL_BPS = 250;
const COOLDOWN_STEPS = 24;
const MIN_HOLD_STEPS = 4;
const MAX_POSITION_PCT = 80;
const MIN_POSITION_PCT = 20;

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
    if (history.length > 500) history.shift();

    // Check exit conditions for held position
    const held = heldByAsset[asset];
    if (held !== null) {
      if (close > held.peakClose) held.peakClose = close;
      const holdDuration = currentStep - held.entryStep;
      let shouldExit = false;
      let exitPct = held.pct;

      // Multi-timeframe exit signals
      for (const lb of LOOKBACKS) {
        const momentum = calcMomentum(history, lb);
        if (momentum !== null && momentum < -BigInt(EXIT_BPS)) {
          shouldExit = true;
          break;
        }
      }

      // Trailing stop from peak
      const trailDrop = (held.peakClose - close) * MINUS / held.peakClose;
      if (trailDrop > TRAIL_BPS) shouldExit = true;

      // Minimum hold time
      if (holdDuration < MIN_HOLD_STEPS) shouldExit = false;

      if (shouldExit) {
        pendingByAsset[asset] = { side: "sell", atStep: currentStep, pct: exitPct, asset };
        decision = `{"action":"sell","pct":${exitPct}}\n`;
        totalTrades++;
      }
    }
    // Check entry conditions when flat on this asset and no global cooldown
    else if (
      heldByAsset.ETH === null &&
      heldByAsset.SOL === null &&
      heldByAsset.RAY === null &&
      pendingByAsset.ETH === null &&
      pendingByAsset.SOL === null &&
      pendingByAsset.RAY === null &&
      currentStep > entryBlockedUntil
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

        if (avgMomentum > BigInt(ENTRY_BPS) && avgMomentum > bestScore) {
          bestScore = avgMomentum;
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