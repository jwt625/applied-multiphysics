// SPDX-License-Identifier: GPL-3.0-or-later
// Exact index and loss of the infinitely high slot metal / insulator / silicon / insulator / metal at 1550 nm (field across
// the layers): known answers and simple estimates of zhu2011. n(Si) 3.4766 as the library gives it (vacuum). Run from the repo root:
//   node DevLog/research/paper-pool/runs/shared-optics/slot-check.ts
import { slabIndex } from './slab.ts';
const Al: [number, number] = [-232, -47], Cu: [number, number] = [-109, -9.8], nSi = Number(process.argv[2]);
const slot = (w: number, t: number, ni: number, m: [number, number]): string => {
  const n = slabIndex({ eps: [[nSi ** 2, 0], [ni ** 2, 0], m], halfCore: w * 5e-10, gap: t * 1e-9, lambda: 1.55e-6, pol: 'TM' }, 8, 1.6);
  return `index ${n[0].toFixed(7)} loss ${(-n[1] * 4 * Math.PI / 1.55 * 10 / Math.LN10).toFixed(6)} dB/um`;
};
for (const [name, ws, t, ni, m] of [['Al, 12 nm oxide', [134, 80, 50, 21], 12, 1.44, Al], ['Al, 7 nm oxide', [136, 82, 52, 23], 7, 1.44, Al], ['Al, 7 nm hafnia', [139, 85, 55, 26], 7, 1.9, Al], ['Cu, 12 nm oxide', [134, 80, 50, 21], 12, 1.44, Cu]] as const)
  for (const w of ws) console.log(name, w, 'nm:', slot(w, t, ni, m as [number, number]));
