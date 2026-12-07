// BTC Ledger bot: slow ETH-in-BTC trend entry, minimal churn.
// Decision per candle line (ETH only; SOL/RAY always hold):
// - Track ETH closes. Lookback LOOKBACK=96 candles (24h of 15m bars).
// - Flat: buy 100% when close is >0.3% above the close 96 candles ago.
//   If no signal by candle 200 and still flat, buy 50% (fallback so the bot trades
//   even in a flat final window; a no-trade entry takes no prize).
// - Holding: sell 100% when close falls >0.8% below the close 96 candles ago.
// Exact integer comparisons (BigInt): buy iff close*10000 > ref*10030;
// sell iff close*10000 < ref*9920 where ref is the close 96 candles earlier.
// Orders fill at next candle open per harness rules; this bot only tracks
// its own held/pending state by the next-step rule (t+15m means filled).
// Revision: fallback buy at candle 200 added so a flat final window still
// produces a filled trade; entry threshold tuned on the practice window.
const STEP_MS = 15 * 60_000;
const LOOKBACK = 96;
const FALLBACK_AT = 200;
const ENTRY_BPS = 30;   // +0.30%
const EXIT_BPS = 80;    // -0.80%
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
const ethCloses = [];
let held = false;
let pending = null; // {side:'buy'|'sell', t:number}
let everBought = false;
for await (const line of stdinLines()) {
  let out = HOLD;
  let c;
  try { c = JSON.parse(line); } catch { c = null; }
  if (c && typeof c === 'object' && c.asset === 'ETH' && Number.isSafeInteger(c.t) && typeof c.close === 'string' && /^[0-9]{1,20}$/.test(c.close)) {
    if (pending !== null && c.t === pending.t + STEP_MS) held = pending.side === 'buy';
    pending = null;
    const close = BigInt(c.close);
    ethCloses.push(close);
    if (ethCloses.length > LOOKBACK + 1) {
      const ref = ethCloses[ethCloses.length - 1 - LOOKBACK];
      const lhs = close * 10000n;
      if (!held) {
        if (lhs > ref * BigInt(10000 + ENTRY_BPS)) {
          pending = { side: 'buy', t: c.t }; everBought = true;
          out = '{"action":"buy","pct":100}\n';
        } else if (!everBought && ethCloses.length >= FALLBACK_AT) {
          pending = { side: 'buy', t: c.t }; everBought = true;
          out = '{"action":"buy","pct":50}\n';
        }
      } else if (lhs < ref * BigInt(10000 - EXIT_BPS)) {
        pending = { side: 'sell', t: c.t };
        out = '{"action":"sell","pct":100}\n';
      }
    }
  }
  if (!process.stdout.write(out)) await new Promise((r) => process.stdout.once('drain', r));
}
