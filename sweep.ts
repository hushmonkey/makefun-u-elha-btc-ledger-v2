// Quick parameter sweep for BTC Ledger bot
// Tests multiple parameter combinations and prints scores

import { execSync } from 'child_process';
import { writeFileSync, readFileSync } from 'fs';

const template = readFileSync('/home/celi572/makefun-workspace/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/repo/main.ts', 'utf8');

const paramSets = [
  { LOOKBACK: 96, ENTRY_BPS: 30, EXIT_BPS: 80, TRAIL_BPS: 300, COOLDOWN_STEPS: 48, FALLBACK_CANDLE: 200, FALLBACK_PCT: 20 }, // original
  { LOOKBACK: 48, ENTRY_BPS: 20, EXIT_BPS: 60, TRAIL_BPS: 200, COOLDOWN_STEPS: 24, FALLBACK_CANDLE: 100, FALLBACK_PCT: 20 },
  { LOOKBACK: 72, ENTRY_BPS: 25, EXIT_BPS: 70, TRAIL_BPS: 250, COOLDOWN_STEPS: 36, FALLBACK_CANDLE: 150, FALLBACK_PCT: 20 },
  { LOOKBACK: 120, ENTRY_BPS: 35, EXIT_BPS: 90, TRAIL_BPS: 350, COOLDOWN_STEPS: 60, FALLBACK_CANDLE: 250, FALLBACK_PCT: 20 },
  { LOOKBACK: 60, ENTRY_BPS: 15, EXIT_BPS: 50, TRAIL_BPS: 180, COOLDOWN_STEPS: 18, FALLBACK_CANDLE: 120, FALLBACK_PCT: 25 },
  { LOOKBACK: 84, ENTRY_BPS: 22, EXIT_BPS: 65, TRAIL_BPS: 220, COOLDOWN_STEPS: 30, FALLBACK_CANDLE: 180, FALLBACK_PCT: 20 },
  { LOOKBACK: 108, ENTRY_BPS: 28, EXIT_BPS: 75, TRAIL_BPS: 280, COOLDOWN_STEPS: 42, FALLBACK_CANDLE: 220, FALLBACK_PCT: 20 },
  { LOOKBACK: 144, ENTRY_BPS: 40, EXIT_BPS: 100, TRAIL_BPS: 400, COOLDOWN_STEPS: 72, FALLBACK_CANDLE: 300, FALLBACK_PCT: 20 },
  { LOOKBACK: 36, ENTRY_BPS: 10, EXIT_BPS: 40, TRAIL_BPS: 150, COOLDOWN_STEPS: 12, FALLBACK_CANDLE: 80, FALLBACK_PCT: 30 },
  { LOOKBACK: 168, ENTRY_BPS: 45, EXIT_BPS: 110, TRAIL_BPS: 450, COOLDOWN_STEPS: 84, FALLBACK_CANDLE: 350, FALLBACK_PCT: 20 },
];

const kitDir = '/home/celi572/makefun-workspace/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/kit/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-kit';
const repoDir = '/home/celi572/makefun-workspace/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/repo';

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
    
    const score = scoreMatch ? scoreMatch[1] : 'N/A';
    const finalBtc = finalBtcMatch ? finalBtcMatch[1] : 'N/A';
    const drawdown = drawdownMatch ? drawdownMatch[1] : 'N/A';
    const trades = tradesMatch ? tradesMatch[1] : 'N/A';
    
    console.log(`LB=${params.LOOKBACK} EN=${params.ENTRY_BPS} EX=${params.EXIT_BPS} TR=${params.TRAIL_BPS} CD=${params.COOLDOWN_STEPS} FB=${params.FALLBACK_CANDLE} FP=${params.FALLBACK_PCT} => Score: ${score}, FinalBTC: ${finalBtc}, DD: ${drawdown}, Trades: ${trades}`);
  } catch (e: any) {
    console.log(`LB=${params.LOOKBACK} EN=${params.ENTRY_BPS} EX=${params.EXIT_BPS} TR=${params.TRAIL_BPS} CD=${params.COOLDOWN_STEPS} => ERROR: ${e.message}`);
  }
}

console.log('Sweep complete');