// Research only: replay the bot over many 288-step windows with make.fun's own btc-ledger engine
// (harness/harness-src.tar.gz, sim/btc-ledger/ledger.ts, unpacked beside the repo) and summarise the scores.
//   node research/sim.mjs [paramsJSON]        -> historical windows (research/data, from fetch.mjs)
//   node research/sim.mjs --practice [json]   -> the kit's practice window
import fs from 'node:fs';
import zlib from 'node:zlib';
import { LedgerEngine, scoreOf } from '../../harness-src/sim/btc-ledger/ledger.ts';
import { createBot, DEFAULT } from '../main.ts';

const HERE = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const KIT = HERE + '../../kit/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4-kit/';
const U = ['ETH', 'SOL', 'RAY'];
const STEP = 900_000;

const big = (x) => BigInt(Math.max(1, Math.round(x * 1e12)));

export function loadHistory() {
  const rows = Object.fromEntries(U.map((a) => [a, JSON.parse(fs.readFileSync(HERE + `data/${a}.json`, 'utf8'))]));
  const byT = new Map();
  for (const a of U) for (const r of rows[a]) {
    if (!byT.has(r.t)) byT.set(r.t, {});
    byT.get(r.t)[a] = r;
  }
  const ts = [...byT.keys()].sort((x, y) => x - y);
  // contiguous series of steps; a missing step is left empty
  const steps = [];
  for (let t = ts[0]; t <= ts.at(-1); t += STEP) {
    const m = byT.get(t) ?? {};
    steps.push(U.filter((a) => m[a]).map((a) => ({ asset: a, t, o: big(m[a].o), h: big(m[a].h), l: big(m[a].l), c: big(m[a].c), v: 0n })));
  }
  return steps;
}

export function loadPractice() {
  const read = (a) => zlib.gunzipSync(fs.readFileSync(KIT + `dataset/candles/${a}.ndjson.gz`)).toString().trim().split('\n').map((l) => JSON.parse(l));
  const btc = new Map(read('BTC').map((r) => [r.t, r]));
  const per = Object.fromEntries(U.map((a) => [a, new Map(read(a).map((r) => [r.t, r]))]));
  const ts = [...btc.keys()].sort((x, y) => x - y);
  return ts.map((t) => {
    const b = btc.get(t);
    return U.filter((a) => per[a].has(t)).map((a) => {
      const r = per[a].get(t);
      const o = (BigInt(r.o) * 10n ** 12n) / BigInt(b.o);
      const c = (BigInt(r.c) * 10n ** 12n) / BigInt(b.c);
      return { asset: a, t, o, h: o > c ? o : c, l: o < c ? o : c, c, v: 0n };
    });
  });
}

export function runWindow(steps, params) {
  const bot = createBot(params);
  const eng = new LedgerEngine(U, steps);
  eng.run((k, cd) => bot.decide(`{"asset":"${cd.asset}","t":${cd.t},"open":"${cd.o}","high":"${cd.h}","low":"${cd.l}","close":"${cd.c}","volume":"0"}`));
  const s = scoreOf(eng.curve, eng.trades);
  return { score: Number(s.score) / 1e12, final: Number(s.final) / 1e12, dd: Number(s.drawdown_ppm) / 1e6, trades: s.trades };
}

export function evaluate(all, params, stride = 48) {
  const res = [];
  for (let i = 0; i + 288 <= all.length; i += stride) res.push(runWindow(all.slice(i, i + 288), params));
  const sc = res.map((r) => r.score).sort((x, y) => x - y);
  const q = (f) => sc[Math.min(sc.length - 1, Math.floor(f * sc.length))];
  const mean = sc.reduce((s, x) => s + x, 0) / sc.length;
  return {
    n: sc.length, mean: +mean.toFixed(5), p10: +q(0.1).toFixed(5), med: +q(0.5).toFixed(5), p90: +q(0.9).toFixed(5), max: +sc.at(-1).toFixed(5),
    above1: +(sc.filter((x) => x > 1).length / sc.length).toFixed(3), above102: +(sc.filter((x) => x > 1.02).length / sc.length).toFixed(3),
    trades: +(res.reduce((s, r) => s + r.trades, 0) / res.length).toFixed(1),
  };
}

if (process.argv[1] && process.argv[1].endsWith('sim.mjs')) {
  const practice = process.argv.includes('--practice');
  const json = process.argv.slice(2).find((x) => x.startsWith('{'));
  const params = { ...DEFAULT, ...(json ? JSON.parse(json) : {}) };
  if (practice) console.log(runWindow(loadPractice(), params));
  else console.log(evaluate(loadHistory(), params));
}
