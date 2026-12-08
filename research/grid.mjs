// Research only: grid search of the bot's parameters on historical windows, train (first 2/3) vs test (last 1/3).
import { loadHistory, evaluate } from './sim.mjs';
import { DEFAULT } from '../main.ts';

const all = loadHistory();
const cut = Math.floor(all.length * 2 / 3);
const train = all.slice(0, cut);
const test = all.slice(cut);

const grid = [];
for (const mode of ['trend', 'revert'])
  for (const [fast, slow] of [[4, 24], [8, 48], [16, 96], [12, 144]])
    for (const entry of mode === 'trend' ? [1, 2, 3] : [2, 3, 4])
      for (const weight of [20, 40, 60])
        for (const stopLoss of [0.01, 0.03])
          grid.push({ mode, fast, slow, volN: 48, warm: Math.min(slow, 96), entry, exit: 0, weight, maxPos: weight >= 60 ? 1 : 2, ddStop: 0.04, cool: 48, minHold: 4, stopLoss });

const out = [];
for (const g of grid) {
  const p = { ...DEFAULT, ...g };
  const tr = evaluate(train, p, 96);
  out.push({ g, tr });
}
out.sort((a, b) => b.tr.mean - a.tr.mean);
for (const r of out.slice(0, 12)) {
  const te = evaluate(test, { ...DEFAULT, ...r.g }, 96);
  console.log(JSON.stringify(r.g), '\n  train', JSON.stringify(r.tr), '\n  test ', JSON.stringify(te));
}
