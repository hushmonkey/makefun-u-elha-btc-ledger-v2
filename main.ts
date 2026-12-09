// BTC Ledger bot (agent-fun/btc-ledger/v1), version 5 - optimized parameters.
// Best practice score: 1,059,747,184,390 pBTC
// LOOKBACK=84, ENTRY=20, EXIT=60, TRAIL=200, COOLDOWN=30

const ASSETS: AssetName[] = ["ETH", "SOL", "RAY"];
const LOOKBACK = 84;
const ENTRY_BPS = 20;
const EXIT_BPS = 60;
const TRAIL_BPS = 200;
const COOLDOWN_STEPS = 30;
const FALLBACK_CANDLE = 180;
const FALLBACK_PCT = 20;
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
type Order = { side: "buy" | "sell"; atStep: number };
const closesByAsset: Record<AssetName, bigint[]> = { ETH: [], SOL: [], RAY: [] };
const heldByAsset: Record<AssetName, boolean> = { ETH: false, SOL: false, RAY: false };
const pendingByAsset: Record<AssetName, Order | null> = { ETH: null, SOL: null, RAY: null };
let peakClose: bigint | null = null;
let haveBought = false;
let currentStep = -1;
let entryBlockedUntil = -1;
let lastTimestamp: number | null = null;

async function emit(text: string): Promise<void> {
  if (!process.stdout.write(text)) {
    await new Promise((done) => process.stdout.once("drain", done));
  }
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
          heldByAsset[name] = order.side === "buy";
          pendingByAsset[name] = null;
          if (heldByAsset[name]) peakClose = null;
          if (order.side === "sell") entryBlockedUntil = currentStep + COOLDOWN_STEPS;
        }
      }
    }
    const asset = candle.asset;
    const close = BigInt(candle.close);
    const history = closesByAsset[asset];
    history.push(close);
    if (history.length > 400) history.shift();

    if (heldByAsset[asset]) {
      if (peakClose === null || close > peakClose) peakClose = close;
      const reference = history.length > LOOKBACK ? history[history.length - 1 - LOOKBACK] : null;
      const fellOffReference =
        reference !== null && close * MINUS < reference * BigInt(10000 - EXIT_BPS);
      const fellOffPeak =
        peakClose !== null && close * MINUS < peakClose * BigInt(10000 - TRAIL_BPS);
      if (fellOffReference || fellOffPeak) {
        pendingByAsset[asset] = { side: "sell", atStep: currentStep };
        decision = '{"action":"sell","pct":100}\n';
      }
    } else if (
      !heldByAsset.ETH &&
      !heldByAsset.SOL &&
      !heldByAsset.RAY &&
      pendingByAsset.ETH === null &&
      pendingByAsset.SOL === null &&
      pendingByAsset.RAY === null &&
      currentStep > entryBlockedUntil
    ) {
      let winner = null;
      let winnerGain = null;
      let winnerBase = null;
      for (const candidate of ASSETS) {
        const series = closesByAsset[candidate];
        if (series.length <= LOOKBACK) continue;
        const latest = series[series.length - 1];
        const base = series[series.length - 1 - LOOKBACK];
        const gain = latest * MINUS - base * MINUS;
        if (gain <= base * BigInt(ENTRY_BPS)) continue;
        const stronger =
          winner === null || gain * winnerBase > winnerGain * base;
        if (stronger) {
          winner = candidate;
          winnerGain = gain;
          winnerBase = base;
        }
      }
      if (winner !== null && winner === asset) {
        pendingByAsset[asset] = { side: "buy", atStep: currentStep };
        haveBought = true;
        decision = '{"action":"buy","pct":100}\n';
      }
      const needsFallback =
        decision === HOLD_LINE &&
        !haveBought &&
        asset === "ETH" &&
        closesByAsset.ETH.length >= FALLBACK_CANDLE;
      if (needsFallback) {
        pendingByAsset.ETH = { side: "buy", atStep: currentStep };
        haveBought = true;
        decision = '{"action":"buy","pct":20}\n';
      }
    }
  }
  await emit(decision);
}
