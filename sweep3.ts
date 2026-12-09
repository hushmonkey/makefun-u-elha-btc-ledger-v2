// Quick parameter sweep - more variations

import { execSync } from 'child_process';
import { writeFileSync, readFileSync } from 'fs';

const template = readFileSync('/home/celi572/makefun-workspace/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/repo/main.ts', 'utf8');

const paramSets = [
  // Best so far: LB=84 EN=20 EX=60 TR=200 CD=30
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  // Try no fallback (very high fallback candle)
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 500, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 1000, FALLBACK_PCT: 20 },
  // Try lower trail
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 150, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 180, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  // Try higher trail
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 250, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  // Try different cooldown
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 20, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 40, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 0, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  // Try different lookback around 84
  { LOOKBACK: 78, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 72, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 90, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 96, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  // Try different entry threshold
  { LOOKBACK: 84, ENTRY_BPS: 15, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 18, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 25, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  // Try different exit threshold
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 50, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 70, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  // Try different fallback pct
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 10 },
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 40 },
];

const kitDir = '/home/celi572/makefun-workspace/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/kit/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-kit';
const repoDir = '/home/celi572/makefun-workspace/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/repo';

let bestScore = 0;
let bestParams = null;

for (const params of paramSets) {
  let code = template
    .replace(/const LOOKBACK = \d+;/, `const LOOKBACK = ${params.LOOKBACK};`)
    .replace(/const ENTRY_BPS = \d+;/, `const ENTRY_BPS = ${params.ENTRY_BPS};`)
    .replace(/const EXIT_BPS = \d+;/, `const EXIT_BPS = ${params.EXIT_BPS};`)
    .replace(/const TRAIL_BPS = \d+;/, `const TRAIL_BPS = ${params.TRAIL_BPS};`)
    .replace(/const COOLDOWN_STEPS = \d+;/, `const COOLDOWN_STEPS = ${params.COOLDOWN_STEPS};`)
    .replace(/const FALLBACK_CANDLE = \d+;/, `const FALLBACK_CANDLE = ${params.FALLBACK_CANDLE};`)
    .replace(/const FALLBACK_PCT = \d+;/, `const FALLBACK_PCT = ${params.FALLBACK_PCT};`);
  
  writeFileSync(`${repoDir}/main.ts`, code);
  
  try {
    const output = execSync(
      `node cli/makefun.mjs grade-local --kit . --bot ${repoDir} --driver process --worktree`,
      { cwd: kitDir, encoding: 'utf8', timeout: 60000 }
    );
    
    const scoreMatch = output.match(/score\s+(\d+)\s+pBTC/);
    const finalBtcMatch = output.match(/final BTC\s+(\d+)\s+pBTC/);
    const drawdownMatch = output.match(/worst drawdown\s+(\d+)\s+millionths/);
    const tradesMatch = output.match(/trading\s+(\d+)\s+trades/);
    
    const score = scoreMatch ? parseInt(scoreMatch[1]) : 0;
    const finalBtc = finalBtcMatch ? finalBtcMatch[1] : 'N/A';
    const drawdown = drawdownMatch ? drawdownMatch[1] : 'N/A';
    const trades = tradesMatch ? tradesMatch[1] : 'N/A';
    
    console.log(`LB=${params.LOOKBACK} EN=${params.ENTRY_BPS} EX=${params.EXIT_BPS} TR=${params.TRAIL_BPS} CD=${params.COOLDOWN_STEPS} FB=${params.FALLBACK_CANDLE} FP=${params.FALLBACK_PCT} => Score: ${score}, FinalBTC: ${finalBtc}, DD: ${drawdown}, Trades: ${trades}`);
    
    if (score > bestScore) {
      bestScore = score;
      bestParams = params;
    }
  } catch (e: any) {
    console.log(`LB=${params.LOOKBACK} EN=${params.ENTRY_BPS} EX=${params.EXIT_BPS} TR=${params.TRAIL_BPS} CD=${params.COOLDOWN_STEPS} => ERROR: ${e.message}`);
  }
}

console.log(`\nBest: Score=${bestScore}, Params=`, bestParams);