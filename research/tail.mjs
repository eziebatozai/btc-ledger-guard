// Research only: the upper tail. Which settings most often finish above 1.02 BTC-score on unseen windows?
import { loadHistory, evaluate } from './sim.mjs';
import { DEFAULT } from '../main.ts';

const all = loadHistory();
const cut = Math.floor(all.length * 2 / 3);
const train = all.slice(0, cut);
const test = all.slice(cut);

const grid = [];
for (const mode of ['trend', 'revert'])
  for (const [fast, slow] of [[4, 24], [8, 48], [16, 96]])
    for (const entry of mode === 'trend' ? [1, 2, 3] : [2, 3, 4])
      for (const weight of [50, 100])
        for (const [stopLoss, ddStop] of [[0.01, 0.02], [0.02, 0.04], [0.04, 0.08]])
          grid.push({ mode, fast, slow, volN: 48, warm: Math.min(slow, 48), entry, exit: 0, weight, maxPos: weight >= 100 ? 1 : 2, ddStop, cool: 48, minHold: 4, stopLoss });

const out = [];
for (const g of grid) out.push({ g, tr: evaluate(train, { ...DEFAULT, ...g }, 96) });
out.sort((a, b) => b.tr.above102 - a.tr.above102 || b.tr.mean - a.tr.mean);
for (const r of out.slice(0, 10)) {
  const te = evaluate(test, { ...DEFAULT, ...r.g }, 96);
  console.log(JSON.stringify(r.g), '\n  train', JSON.stringify(r.tr), '\n  test ', JSON.stringify(te));
}
