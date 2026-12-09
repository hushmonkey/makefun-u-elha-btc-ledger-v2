// Analyze price data for theoretical max returns

import { readFileSync } from 'fs';
import { gunzipSync } from 'zlib';

const assets = ['ETH', 'SOL', 'RAY'];
const kitDir = '/home/celi572/makefun-workspace/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/kit/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-kit';

for (const asset of assets) {
  const data = readFileSync(`${kitDir}/dataset/candles/${asset}.ndjson.gz`);
  const gunzip = gunzipSync(data);
  const lines = gunzip.toString().trim().split('\n');
  
  const candles = lines.map(l => JSON.parse(l));
  const opens = candles.map(c => BigInt(c.o));
  const closes = candles.map(c => BigInt(c.c));
  
  // Buy and hold return
  const firstOpen = opens[0];
  const lastClose = closes[closes.length - 1];
  const buyHoldReturn = Number((lastClose * 10000n - firstOpen * 10000n) / firstOpen);
  
  console.log(`${asset}: Buy&Hold=${buyHoldReturn.toFixed(2)}bps (${(buyHoldReturn/100).toFixed(2)}%), Candles=${candles.length}`);
  console.log(`  First open: ${firstOpen}, Last close: ${lastClose}`);
  console.log(`  Price range: ${Math.min(...closes.map(c => Number(c))).toLocaleString()} - ${Math.max(...closes.map(c => Number(c))).toLocaleString()}`);
}

console.log('\n--- BTC price (numeraire) ---');
const btcData = readFileSync(`${kitDir}/dataset/candles/BTC.ndjson.gz`);
const btcGunzip = gunzipSync(btcData);
const btcLines = btcGunzip.toString().trim().split('\n');
const btcCandles = btcLines.map(l => JSON.parse(l));
const btcCloses = btcCandles.map(c => BigInt(c.c));
console.log(`BTC close range: ${Math.min(...btcCloses.map(c => Number(c))).toLocaleString()} - ${Math.max(...btcCloses.map(c => Number(c))).toLocaleString()}`);