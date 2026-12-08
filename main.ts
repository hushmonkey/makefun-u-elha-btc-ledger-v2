// BTC Ledger bot V2: slow ETH core trend + strict late fast sleeve (SOL/RAY).
// One position at a time (all-in). Protocol agent-fun/btc-ledger/v1: one JSON
// decision per input line. Deterministic, integer (BigInt) signal comparisons
// on closes; floats never used for decisions. State per asset is tracked from
// the bot's own orders: an order decided at candle t fills at the next candle
// of that asset, so held/pending update when that asset's next line arrives
// (its close time is t + 15m). Missing candles simply delay the update.
// Slow core (ETH only, priority whenever flat): buy 100% when the ETH close is
// >0.30% above the close 96 candles earlier; sell all when it falls >0.80%
// below that reference OR >3.00% below the peak close since the buy.
// Fallback: if the bot has still never bought by ETH candle 200, buy 20% ETH
// (slow mode) so a flat final window still records a filled trade.
// Fast sleeve (SOL/RAY, only from step 160 and only when flat): buy 100% of
// the stronger sleeve asset when its 16-candle momentum is >1.00%, its
// 48-candle momentum is >0.50%, and its close breaks above the prior 16
// closes. Exit on a >2.00% fall from the peak close since the buy, on a
// close below the close 16 candles earlier, or after 24 candles. After a
// fast exit, 16 candles of cooldown (step counted on any asset line) must
// pass before another fast buy; the slow core is exempt from the cooldown.
// Step counting: a step is one close time; the bot increments its step when
// it sees a new close time t larger than the last one seen.
const STEP_MS = 15 * 60_000;
const SLOW_LB = 96;
const SLOW_ENTRY_BPS = 30;
const SLOW_EXIT_BPS = 80;
const SLOW_TRAIL_BPS = 300;
const FALLBACK_AT = 200;
const FALLBACK_PCT = 20;
const FAST_FROM_STEP = 160;
const FAST_LB = 16;
const FAST_ENTRY16_BPS = 100;
const FAST_LB2 = 48;
const FAST_ENTRY48_BPS = 50;
const FAST_TRAIL_BPS = 200;
const FAST_MAXHOLD = 24;
const FAST_COOL = 16;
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
let mode = null;
let peak = null;
let buyStep = -1;
let lastExitStep = -1000000;
let everBought = false;
let step = -1;
let lastT = null;
function isAsset(a) { return a === 'ETH' || a === 'SOL' || a === 'RAY'; }
for await (const line of stdinLines()) {
  let out = HOLD;
  let c;
  try { c = JSON.parse(line); } catch { c = null; }
  if (c && typeof c === 'object' && isAsset(c.asset) && Number.isSafeInteger(c.t) && typeof c.close === 'string' && /^[0-9]{1,20}$/.test(c.close)) {
    if (lastT === null || c.t > lastT) { step += 1; lastT = c.t; }
    const a = c.asset;
    if (pendingOf[a] !== null && c.t === pendingOf[a].t + STEP_MS) {
      heldOf[a] = pendingOf[a].side === 'buy';
      pendingOf[a] = null;
      if (heldOf[a]) { buyStep = step; peak = null; }
      else { mode = null; peak = null; }
    }
    const close = BigInt(c.close);
    closes[a].push(close);
    if (closes[a].length > 200) closes[a].shift();
    if (heldOf[a]) {
      if (peak === null || close > peak) peak = close;
      let doExit = false;
      if (mode === 'slow') {
        const arr = closes[a];
        if (arr.length > SLOW_LB && close * 10000n < arr[arr.length - 1 - SLOW_LB] * BigInt(10000 - SLOW_EXIT_BPS)) doExit = true;
        if (peak !== null && close * 10000n < peak * BigInt(10000 - SLOW_TRAIL_BPS)) doExit = true;
      } else if (mode === 'fast') {
        if (peak !== null && close * 10000n < peak * BigInt(10000 - FAST_TRAIL_BPS)) doExit = true;
        if (step - buyStep >= FAST_MAXHOLD) doExit = true;
        const arr = closes[a];
        if (arr.length > FAST_LB && close < arr[arr.length - 1 - FAST_LB]) doExit = true;
      }
      if (doExit) {
        pendingOf[a] = { side: 'sell', t: c.t };
        lastExitStep = step;
        out = '{"action":"sell","pct":100}\n';
      }
    } else if (!heldOf.ETH && !heldOf.SOL && !heldOf.RAY && pendingOf.ETH === null && pendingOf.SOL === null && pendingOf.RAY === null) {
      const eth = closes.ETH;
      if (eth.length > SLOW_LB && close === eth[eth.length - 1] && a === 'ETH' && close * 10000n > eth[eth.length - 1 - SLOW_LB] * BigInt(10000 + SLOW_ENTRY_BPS)) {
        pendingOf.ETH = { side: 'buy', t: c.t };
        mode = 'slow';
        everBought = true;
        out = '{"action":"buy","pct":100}\n';
      } else if (step >= FAST_FROM_STEP && step - lastExitStep >= FAST_COOL && (a === 'SOL' || a === 'RAY')) {
        const arr = closes[a];
        let best = null;
        let bestMom16Num = null;
        let bestMom16Den = null;
        for (const cand of ['SOL', 'RAY']) {
          const cc = closes[cand];
          if (cc.length <= FAST_LB2) continue;
          const cur = cc[cc.length - 1];
          const mom16Num = cur * 10000n - cc[cc.length - 1 - FAST_LB] * 10000n;
          const mom16Den = cc[cc.length - 1 - FAST_LB];
          if (mom16Num <= mom16Den * BigInt(FAST_ENTRY16_BPS)) continue;
          const mom48Num = cur * 10000n - cc[cc.length - 1 - FAST_LB2] * 10000n;
          const mom48Den = cc[cc.length - 1 - FAST_LB2];
          if (mom48Num <= mom48Den * BigInt(FAST_ENTRY48_BPS)) continue;
          let priorMax = cc[cc.length - 2];
          for (let i = cc.length - 2; i >= cc.length - 1 - FAST_LB && i >= 0; i--) if (cc[i] > priorMax) priorMax = cc[i];
          if (!(cur > priorMax)) continue;
          if (best === null || mom16Num * bestMom16Den > bestMom16Num * mom16Den) {
            best = cand;
            bestMom16Num = mom16Num;
            bestMom16Den = mom16Den;
          }
        }
        if (best !== null && best === a) {
          pendingOf[a] = { side: 'buy', t: c.t };
          mode = 'fast';
          everBought = true;
          out = '{"action":"buy","pct":100}\n';
        }
      }
      if (out === HOLD && !everBought && a === 'ETH' && closes.ETH.length >= FALLBACK_AT) {
        pendingOf.ETH = { side: 'buy', t: c.t };
        mode = 'slow';
        everBought = true;
        out = '{"action":"buy","pct":20}\n';
      }
    }
  }
  if (!process.stdout.write(out)) await new Promise((r) => process.stdout.once('drain', r));
}
