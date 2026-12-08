// BTC Ledger bot (agent-fun/btc-ledger/v1): reads one BTC-quoted 15-minute candle per line on stdin and answers
// each with one decision line. Run by the grader as `node /bot/main.ts`. No imports, no network, no randomness:
// the same lines always give the same answers. STRATEGY.md explains how it decides.

const STEP_MS = 900_000;
const SCALE = 1_000_000_000_000n;
const STEPS = 288; // the window's length; the last step's orders never fill

export interface Params {
  mode: 'trend' | 'revert';
  fast: number; // EMA span (steps) of the fast trend line
  slow: number; // EMA span (steps) of the slow trend line
  volN: number; // steps of 1-step log returns in the volatility estimate
  warm: number; // steps of history before any signal trades
  entry: number; // signal level that opens a position
  exit: number; // signal level that closes it
  weight: number; // target percent of total holdings per open position (>= 20)
  maxPos: number; // most positions open at once
  ddStop: number; // equity drawdown (fraction) that closes everything
  cool: number; // steps to stay flat after a drawdown stop
  minHold: number; // steps a position is kept before a signal exit
  stopLoss: number; // per-position loss (fraction from entry) that closes it
}

export const DEFAULT: Params = {
  mode: 'trend', fast: 16, slow: 96, volN: 48, warm: 96, entry: 3, exit: 0, weight: 20, maxPos: 2,
  ddStop: 0.04, cool: 48, minHold: 4, stopLoss: 0.01,
};

interface Asset {
  qty: bigint; // our position, in 10^-12 units
  close: bigint; // latest close, pBTC per unit
  lastT: number;
  pend: { side: 'buy' | 'sell'; t: number; spend: bigint; qty: bigint } | null;
  logs: number[]; // log closes
  ef: number; // fast EMA of log close
  es: number; // slow EMA of log close
  n: number;
  entryPx: number; // log price at our entry
  heldSince: number; // step index of entry
}

const HOLD = '{"action":"hold"}';

export function createBot(p: Params = DEFAULT) {
  const assets = new Map<string, Asset>();
  let btc = SCALE; // our BTC balance as we know it
  let t0 = -1;
  let peak = SCALE;
  let coolUntil = -1;
  let trades = 0;
  let qualifyAsset: string | null = null;

  const af = 2 / (p.fast + 1);
  const as_ = 2 / (p.slow + 1);

  const equity = (): bigint => {
    let e = btc;
    for (const a of assets.values()) if (a.qty > 0n) e += (a.qty * a.close) / SCALE;
    return e;
  };
  const pendingBuys = (): bigint => {
    let s = 0n;
    for (const a of assets.values()) if (a.pend?.side === 'buy') s += a.pend.spend;
    return s;
  };
  const openCount = (): number => {
    let n = 0;
    for (const a of assets.values()) if (a.qty > 0n || a.pend?.side === 'buy') n++;
    return n;
  };

  function vol(a: Asset): number {
    const L = a.logs;
    const k = Math.min(p.volN, L.length - 1);
    if (k < 4) return 0;
    let s = 0;
    let s2 = 0;
    for (let i = L.length - k; i < L.length; i++) {
      const r = L[i] - L[i - 1];
      s += r;
      s2 += r * r;
    }
    const m = s / k;
    return Math.sqrt(Math.max(s2 / k - m * m, 1e-12));
  }

  function buy(a: Asset, t: number, pct: number): string {
    const e = equity();
    const spend = (e * BigInt(pct)) / 100n;
    // Keep a small margin: other assets' fills this step are not yet known to us.
    if (spend > btc - pendingBuys() - e / 200n) return HOLD;
    a.pend = { side: 'buy', t, spend, qty: 0n };
    return `{"action":"buy","pct":${pct}}`;
  }
  function sellAll(a: Asset, t: number): string {
    if (a.qty <= 0n || a.pend) return HOLD;
    a.pend = { side: 'sell', t, spend: 0n, qty: a.qty };
    return '{"action":"sell","pct":100}';
  }

  function decide(line: string): string {
    let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
    try {
      c = JSON.parse(line);
    } catch {
      return HOLD;
    }
    if (c === null || typeof c !== 'object') return HOLD;
    const { asset, t, open, close } = c;
    if (typeof asset !== 'string' || typeof t !== 'number' || typeof open !== 'string' || typeof close !== 'string') return HOLD;
    if (!/^[0-9]{1,30}$/.test(open) || !/^[0-9]{1,30}$/.test(close)) return HOLD;
    const o = BigInt(open);
    const k = BigInt(close);
    if (o <= 0n || k <= 0n) return HOLD;
    if (t0 < 0) t0 = t;
    const step = Math.round((t - t0) / STEP_MS);
    for (const b of assets.values()) {
      if (b.pend && t > b.pend.t + STEP_MS) b.pend = null;
    }

    let a = assets.get(asset);
    if (!a) {
      a = { qty: 0n, close: k, lastT: t, pend: null, logs: [], ef: 0, es: 0, n: 0, entryPx: 0, heldSince: -1 };
      assets.set(asset, a);
    }
    // Our order on this asset's previous line filled at this open only if this is the very next step.
    if (a.pend) {
      if (t === a.pend.t + STEP_MS) {
        if (a.pend.side === 'buy') {
          const q = ((a.pend.spend * 9970n) / 10000n) * SCALE / o;
          if (q > 0n) {
            btc -= a.pend.spend;
            a.qty += q;
            trades++;
            a.entryPx = Math.log(Number(o));
            a.heldSince = step;
          }
        } else {
          const q = a.pend.qty > a.qty ? a.qty : a.pend.qty;
          btc += (((q * o) / SCALE) * 9970n) / 10000n;
          a.qty -= q;
          trades++;
        }
      }
      a.pend = null;
    }
    a.close = k;
    a.lastT = t;

    const lp = Math.log(Number(k));
    a.logs.push(lp);
    if (a.logs.length > 400) a.logs.shift();
    if (a.n === 0) {
      a.ef = lp;
      a.es = lp;
    } else {
      a.ef += af * (lp - a.ef);
      a.es += as_ * (lp - a.es);
    }
    a.n++;

    const e = equity();
    if (e > peak) peak = e;
    const last = step >= STEPS - 1;
    if (last) return HOLD;

    // Drawdown guard: close everything and stay flat for a while.
    const dd = Number(peak - e) / Number(peak);
    if (dd >= p.ddStop && coolUntil < step) coolUntil = step + p.cool;
    if (step <= coolUntil) return a.qty > 0n ? sellAll(a, t) : HOLD;

    // The bar: at least one filled trade. If none by near the end, a 20% round trip on the calmest asset.
    const qa = qualifyAsset === null ? null : assets.get(qualifyAsset)!;
    if (trades === 0 && step >= STEPS - 16 && step < STEPS - 1 && openCount() === 0 && (qa === null || (qa.qty === 0n && !qa.pend))) {
      const myVol = vol(a);
      let calmest = true;
      for (const [name, b] of assets) if (name !== asset && b.lastT >= t - STEP_MS && vol(b) > 0 && vol(b) < myVol) calmest = false;
      if ((calmest && myVol > 0) || step >= STEPS - 6) {
        qualifyAsset = asset;
        return buy(a, t, 20);
      }
    }
    if (qualifyAsset === asset && a.qty > 0n && step >= STEPS - 15) return sellAll(a, t);
    const late = step >= STEPS - 16; // no new entries late: the fees would not pay back

    if (a.n < p.warm) return HOLD;
    const v = vol(a);
    if (v <= 0) return HOLD;
    const sig = p.mode === 'trend' ? (a.ef - a.es) / (v * Math.sqrt(p.fast)) : (lp - a.es) / (v * Math.sqrt(p.fast));

    if (a.qty > 0n) {
      const loss = a.entryPx - lp;
      const exitNow = p.mode === 'trend' ? sig < p.exit : sig > p.exit;
      if (loss >= p.stopLoss || (exitNow && step - a.heldSince >= p.minHold)) return sellAll(a, t);
      return HOLD;
    }
    if (a.pend) return HOLD;
    const enter = p.mode === 'trend' ? sig > p.entry : sig < -p.entry;
    if (enter && !late && openCount() < p.maxPos) return buy(a, t, p.weight);
    return HOLD;
  }

  return { decide, stats: () => ({ trades, btc, equity: equity() }) };
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

if (import.meta.main ?? process.argv[1]?.endsWith('main.ts')) {
  const bot = createBot();
  for await (const line of stdinLines()) {
    let out: string;
    try {
      out = bot.decide(line);
    } catch {
      out = HOLD;
    }
    if (!process.stdout.write(out + '\n')) await new Promise<void>((r) => process.stdout.once('drain', r));
  }
}
