// BTC Ledger bot v5 - Multi-position momentum with tight risk management
// Tracks each asset independently, allows concurrent positions up to 3 (one per asset)
// Uses 24-candle (6h) momentum for entry, tight trailing stops for exit
// Position sizing: 25% per asset (min 20%), max 3 concurrent

const ASSETS: AssetName[] = ["ETH", "SOL", "RAY"];
const LOOKBACK = 24;
const ENTRY_BPS = 30;
const EXIT_BPS = 60;
const TRAIL_BPS = 200;
const TIME_EXIT_STEPS = 48;
const POSITION_PCT = 25;
const MIN_HOLD_STEPS = 2;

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
type Position = {
  side: "long";
  entryStep: number;
  entryPrice: bigint;
  peakPrice: bigint;
};
const closesByAsset: Record<AssetName, bigint[]> = { ETH: [], SOL: [], RAY: [] };
const positions: Record<AssetName, Position | null> = { ETH: null, SOL: null, RAY: null };
const pendingOrders: Record<AssetName, { side: "buy" | "sell"; atStep: number; pct: number } | null> = { ETH: null, SOL: null, RAY: null };
let currentStep = -1;
let lastTimestamp = null;

async function emit(text: string): Promise<void> {
  if (!process.stdout.write(text)) {
    await new Promise((done) => process.stdout.once("drain", done));
  }
}

function countOpenPositions(): number {
  let count = 0;
  for (const asset of ASSETS) if (positions[asset] !== null) count++;
  return count;
}

for await (const rawLine of readLines()) {
  let decision = HOLD_LINE;
  let candle = null;
  try { candle = JSON.parse(rawLine); } catch { candle = null; }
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
        const order = pendingOrders[name];
        if (order !== null && order.atStep < currentStep) {
          if (order.side === "buy") {
            positions[name] = { side: "long", entryStep: currentStep, entryPrice: 0n, peakPrice: 0n };
          } else {
            positions[name] = null;
          }
          pendingOrders[name] = null;
        }
      }
    }
    const asset = candle.asset;
    const close = BigInt(candle.close);
    const history = closesByAsset[asset];
    history.push(close);
    if (history.length > 200) history.shift();

    const pos = positions[asset];
    if (pos) {
      if (pos.peakPrice === 0n || close > pos.peakPrice) pos.peakPrice = close;
      if (pos.entryPrice === 0n) pos.entryPrice = close;
      const holdDuration = currentStep - pos.entryStep;
      const reference = history.length > LOOKBACK ? history[history.length - 1 - LOOKBACK] : null;
      const fellRef = reference !== null && close * MINUS < reference * BigInt(10000 - EXIT_BPS);
      const fellTrail = pos.peakPrice !== 0n && close * MINUS < pos.peakPrice * BigInt(10000 - TRAIL_BPS);
      const timeExit = holdDuration >= TIME_EXIT_STEPS;
      if ((fellRef || fellTrail || timeExit) && holdDuration >= MIN_HOLD_STEPS) {
        pendingOrders[asset] = { side: "sell", atStep: currentStep, pct: 100 };
        decision = '{"action":"sell","pct":100}\n';
      }
    } else {
      const hasPending = pendingOrders[asset] !== null;
      if (!hasPending && countOpenPositions() < 3) {
        if (history.length > LOOKBACK) {
          const latest = history[history.length - 1];
          const base = history[history.length - 1 - LOOKBACK];
          const momentum = (latest * MINUS - base * MINUS) * 10000n / base;
          if (momentum > BigInt(ENTRY_BPS)) {
            pendingOrders[asset] = { side: "buy", atStep: currentStep, pct: POSITION_PCT };
            decision = `{"action":"buy","pct":${POSITION_PCT}}\n`;
          }
        }
      }
    }
  }
  await emit(decision);
}
