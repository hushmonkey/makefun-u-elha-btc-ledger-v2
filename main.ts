// BTC Ledger bot V4: single-position slow trend on the strongest asset,
// with a 48-step (12h) entry cooldown after each sell fills.
// One position at a time (all-in). Protocol agent-fun/btc-ledger/v1: one JSON
// decision per input line. Deterministic, integer (BigInt) signal comparisons
// on closes; floats never used for decisions. State per asset is tracked from
// the bot's own orders: an order decided at step s fills at the opens of step
// s+1, before that step's first line, so held/pending update as soon as the
// step counter advances past the decision step. (If an asset has no candle at
// s+1 its order does not fill in the ledger; the bot then believes it held
// until its own exit logic next fires on that asset. Such gaps are capped at
// 2% of steps by the competition rules, and the practice/final windows are
// complete in practice.)
// Signal (24h momentum, LB=96 candles): when flat with nothing pending, on
// each line the bot compares every asset whose latest close is >0.30% above
// its close 96 candles earlier and buys 100% of the strongest such asset (the
// decision must be made on that asset's own line). Held exit: sell all when
// the held close falls >0.80% below its 96-candle reference OR >3.00% below
// close since the buy. After a sell fills, entries pause for COOLDOWN steps:
// in stress tests (block bootstrap of the practice window, +-0.3% noise),
// immediate re-entry after an exit was the main churn source. Fallback: if
// the bot has still never bought
// by ETH candle 200, buy 20% ETH (same exit rules) so a flat final window
// still records a filled trade.
const LB = 96;
const ENTRY_BPS = 30;
const EXIT_BPS = 80;
const TRAIL_BPS = 300;
const COOLDOWN = 48;
const FALLBACK_AT = 200;
const FALLBACK_PCT = 20;
const HOLD = '{"action":"hold"}\n';
async function* stdinLines() {
  let rest = Buffer.alloc(0);
  for await (const chunk of process.stdin) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}
const closes = { ETH: [], SOL: [], RAY: [] };
const heldOf = { ETH: false, SOL: false, RAY: false };
const pendingOf = { ETH: null, SOL: null, RAY: null };
let peak = null;
let everBought = false;
let step = -1;
let coolUntil = -1;
let lastT = null;
function isAsset(a) { return a === 'ETH' || a === 'SOL' || a === 'RAY'; }
for await (const line of stdinLines()) {
  let out = HOLD;
  let c;
  try { c = JSON.parse(line); } catch { c = null; }
  if (c && typeof c === 'object' && isAsset(c.asset) && Number.isSafeInteger(c.t) && typeof c.close === 'string' && /^[0-9]{1,20}$/.test(c.close)) {
    if (lastT === null || c.t > lastT) {
      step += 1;
      lastT = c.t;
      // Orders decided in earlier steps filled at this step's opens.
      for (const x of ['ETH', 'SOL', 'RAY']) {
        const p = pendingOf[x];
        if (p !== null && p.s < step) {
          heldOf[x] = p.side === 'buy';
          pendingOf[x] = null;
          if (heldOf[x]) peak = null;
          if (p.side === 'sell') coolUntil = step + COOLDOWN;
        }
      }
    }
    const a = c.asset;
    const close = BigInt(c.close);
    closes[a].push(close);
    if (closes[a].length > 200) closes[a].shift();
    if (heldOf[a]) {
      if (peak === null || close > peak) peak = close;
      let doExit = false;
      const arr = closes[a];
      if (arr.length > LB && close * 10000n < arr[arr.length - 1 - LB] * BigInt(10000 - EXIT_BPS)) doExit = true;
      if (peak !== null && close * 10000n < peak * BigInt(10000 - TRAIL_BPS)) doExit = true;
      if (doExit) {
        pendingOf[a] = { side: 'sell', s: step };
        out = '{"action":"sell","pct":100}\n';
      }
    } else if (!heldOf.ETH && !heldOf.SOL && !heldOf.RAY && pendingOf.ETH === null && pendingOf.SOL === null && pendingOf.RAY === null && step > coolUntil) {
      let best = null;
      let bestNum = null;
      let bestDen = null;
      for (const cand of ['ETH', 'SOL', 'RAY']) {
        const cc = closes[cand];
        if (cc.length <= LB) continue;
        const cur = cc[cc.length - 1];
        const ref = cc[cc.length - 1 - LB];
        const num = cur * 10000n - ref * 10000n;
        if (num <= ref * BigInt(ENTRY_BPS)) continue;
        if (best === null || num * bestDen > bestNum * ref) {
          best = cand;
          bestNum = num;
          bestDen = ref;
        }
      }
      if (best !== null && best === a) {
        pendingOf[a] = { side: 'buy', s: step };
        everBought = true;
        out = '{"action":"buy","pct":100}\n';
      }
      if (out === HOLD && !everBought && a === 'ETH' && closes.ETH.length >= FALLBACK_AT) {
        pendingOf.ETH = { side: 'buy', s: step };
        everBought = true;
        out = '{"action":"buy","pct":20}\n';
      }
    }
  }
  if (!process.stdout.write(out)) await new Promise((r) => process.stdout.once('drain', r));
}
