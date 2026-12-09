// BTC Ledger bot (agent-fun/btc-ledger/v1), version 4.
//
// One position at a time, fully invested. For every candle line the bot
// writes exactly one JSON decision. Inputs are BTC-quoted 15-minute closes
// for ETH, SOL and RAY; all signal arithmetic is exact BigInt on those
// integer closes, so the run is deterministic on any machine.
//
// Entry rule (only while flat, nothing pending, past the cooldown):
//   an asset qualifies when its latest close sits more than 0.30% above its
//   close 96 candles earlier. If several qualify, the strongest momentum
//   wins; the buy is emitted on the winning asset's own candle line.
// Exit rule (while holding that asset):
//   sell everything when the close drops more than 0.80% below the
//   96-candle reference, or more than 3.00% below the highest close seen
//   since entry.
// Cooldown: once a sell has filled, block new entries for 48 steps.
// Fallback: a bot that has never bought by its 200th ETH candle buys 20%
// ETH under the same exit rules, guaranteeing at least one filled trade.

const ASSETS: AssetName[] = ["ETH", "SOL", "RAY"];
const LOOKBACK = 96;
const ENTRY_BPS = 30;
const EXIT_BPS = 80;
const TRAIL_BPS = 300;
const COOLDOWN_STEPS = 48;
const FALLBACK_CANDLE = 200;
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

// closesByAsset: rolling closes per asset (capped). heldByAsset/pendingByAsset
// mirror our own orders once the step counter passes their decision step,
// because the ledger fills orders at the next step's opens.
type AssetName = "ETH" | "SOL" | "RAY";
type Order = { side: "buy" | "sell"; atStep: number };
const closesByAsset: Record<AssetName, bigint[]> = { ETH: [], SOL: [], RAY: [] };
const heldByAsset: Record<AssetName, boolean> = { ETH: false, SOL: false, RAY: false };
const pendingByAsset: Record<AssetName, Order | null> = { ETH: null, SOL: null, RAY: null };
let peakClose = null;
let haveBought = false;
let currentStep = -1;
let entryBlockedUntil = -1;
let lastTimestamp = null;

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
