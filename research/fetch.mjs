// Research only (never run by the bot): download 15-minute USDT klines from Binance's public data API
// and write BTC-quoted candles (asset USD / BTC USD) to research/data/<ASSET>.json for backtesting.
import fs from 'node:fs';
import path from 'node:path';

const DAYS = Number(process.argv[2] ?? 240);
const STEP = 15 * 60_000;
const end = Math.floor(Date.now() / STEP) * STEP;
const start = end - DAYS * 86_400_000;
const dir = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'data');
fs.mkdirSync(dir, { recursive: true });

async function klines(symbol) {
  const out = new Map();
  for (let t = start; t < end; ) {
    const url = `https://data-api.binance.vision/api/v3/klines?symbol=${symbol}&interval=15m&limit=1000&startTime=${t}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${symbol} ${res.status}`);
    const rows = await res.json();
    if (rows.length === 0) break;
    for (const r of rows) out.set(r[0] + STEP, { o: +r[1], h: +r[2], l: +r[3], c: +r[4] }); // keyed by close time
    t = rows[rows.length - 1][0] + STEP;
  }
  return out;
}

const btc = await klines('BTCUSDT');
for (const a of ['ETH', 'SOL', 'RAY']) {
  const k = await klines(`${a}USDT`);
  const rows = [];
  for (const [t, b] of btc) {
    const x = k.get(t);
    if (!x) continue;
    rows.push({ t, o: x.o / b.o, h: x.h / b.l, l: x.l / b.h, c: x.c / b.c });
  }
  rows.sort((p, q) => p.t - q.t);
  fs.writeFileSync(path.join(dir, `${a}.json`), JSON.stringify(rows));
  console.log(a, rows.length, new Date(rows[0].t).toISOString(), new Date(rows.at(-1).t).toISOString());
}
