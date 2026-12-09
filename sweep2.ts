// Quick parameter sweep - refined around best params

import { execSync } from 'child_process';
import { writeFileSync, readFileSync } from 'fs';

const template = readFileSync('/home/celi572/makefun-workspace/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/repo/main.ts', 'utf8');

const paramSets = [
  // Best so far: LB=84 EN=22 EX=65 TR=220 CD=30
  { LOOKBACK: 84, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 80, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 28, FALLBACK_CANDLE: 170, FALLBACK_PCT: 20 },
  { LOOKBACK: 80, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 28, FALLBACK_CANDLE: 170, FALLBACK_PCT: 20 },
  { LOOKBACK: 80, ENTRY_BPS: 24, EXIT_BPS: 70, TRAIL_BPS: 240, COOLDOWN_STEPS: 28, FALLBACK_CANDLE: 170, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 84, ENTRY_BPS: 24, EXIT_BPS: 70, TRAIL_BPS: 240, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 88, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 32, FALLBACK_CANDLE: 190, FALLBACK_PCT: 20 },
  { LOOKBACK: 88, ENTRY_BPS: 24, EXIT_BPS: 70, TRAIL_BPS: 240, COOLDOWN_STEPS: 32, FALLBACK_CANDLE: 190, FALLBACK_PCT: 20 },
  { LOOKBACK: 90, ENTRY_BPS: 25, EXIT_BPS: 75, TRAIL_BPS: 250, COOLDOWN_STEPS: 34, FALLBACK_CANDLE: 200, FALLBACK_PCT: 20 },
  { LOOKBACK: 78, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 26, FALLBACK_CANDLE: 160, FALLBACK_PCT: 20 },
  { LOOKBACK: 78, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 26, FALLBACK_CANDLE: 160, FALLBACK_PCT: 20 },
  { LOOKBACK: 82, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 29, FALLBACK_CANDLE: 175, FALLBACK_PCT: 20 },
  { LOOKBACK: 86, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 31, FALLBACK_CANDLE: 185, FALLBACK_PCT: 20 },
  // Try different fallback
  { LOOKBACK: 84, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 150, FALLBACK_PCT: 25 },
  { LOOKBACK: 84, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 200, FALLBACK_PCT: 15 },
  { LOOKBACK: 84, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 30 },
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