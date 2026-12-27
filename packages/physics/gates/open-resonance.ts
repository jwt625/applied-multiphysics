// SPDX-License-Identifier: GPL-3.0-or-later
// Resonances of an open disc (radius 1, index 2.5, air) against the exact roots of validation/optics/disc_roots.json
// (DevLog-071). Part 1: all modes near three search frequencies, TM and TE; gate f 1e-4 and Q 1e-2 for exact Q >= 10,
// each exact root of the list found, twice for orders above 0. Part 2 (--study): one mode at a time, change of mesh, distance, thickness
// and strength of the absorbing layer; information only.
// Run: cd packages/physics && nice -n 10 node --max-old-space-size=1536 gates/open-resonance.ts [--study]
import { readFileSync } from 'node:fs';
import { prepareRun, registry } from '../src/index.ts';
import { C0 } from '../src/wave2d/index.ts';

type Any = any;
const D: Any = JSON.parse(readFileSync(new URL('../../../validation/optics/disc_roots.json', import.meta.url), 'utf8'));
const q = (value: number | number[], unit = 'm') => ({ value, unit });
const kOf = (f: number) => (2 * Math.PI * f) / C0;
/** Lengths in wavelengths of the search frequency; nh, nc = elements per wavelength outside and inside. */
interface Opt { nModes: number; nh: number; nc: number; gap: number; d: number; R0: number }
const BASE: Opt = { nModes: 2, nh: 6, nc: 6, gap: 0.5, d: 0.5, R0: 1e-6 };

async function run(pol: string, k: number, o: Partial<Opt>): Promise<Any> {
  const a = { ...BASE, ...o }, lam = (2 * Math.PI) / k, L = 1 + a.gap * lam;
  const sq = (id: string, h: number) => ({ id, type: 'rect', settings: { center: q([0, 0]), size: q([2 * h, 2 * h]) } });
  const spec: Any = {
    schema: 'amp-spec/0', id: 'disc', title: 'open disc',
    geometry: { dim: 2, features: [sq('outer', L + a.d * lam), sq('inner', L), sq('inner2', L), { id: 'co', type: 'circle', settings: { center: q([0, 0]), radius: q(1) } },
      { id: 'pml', type: 'difference', settings: { base: 'outer', tools: ['inner2'] } }, { id: 'air', type: 'difference', settings: { base: 'inner', tools: ['co'], keepTools: true } }] },
    materials: [{ id: 'bg', override: { n: 1 }, select: ['dom:pml', 'dom:air'] }, { id: 'core', override: { n: D.n }, select: ['dom:co'] }],
    physics: [{ id: 'w', type: 'emw-2d', select: ['dom:pml', 'dom:air', 'dom:co'], settings: { polarization: pol }, bcs: [{ id: 'absorb', type: 'pml', select: ['dom:pml'], settings: { R0: a.R0 } }] }],
    mesh: { size: { hmax: q(lam / a.nh) }, refine: [{ select: ['dom:co'], h: q(lam / D.n / a.nc) }] },
    studies: [{ id: 's', type: 'eigen', physics: ['w'], settings: { nModes: a.nModes, shift: q((k * C0) / (2 * Math.PI), 'Hz') } }],
  };
  return registry['emw-2d']!.run(await prepareRun(spec, {}));
}
const e1 = (v: number | null | undefined) => (v === null || v === undefined ? 'none' : v.toExponential(1));

let fail = 0;
if (!process.argv.includes('--study')) for (const pol of ['TM', 'TE']) for (const k of [2.5, 4.5, 6.4]) {
  const s = await run(pol, k, { nModes: 16, nh: 12, nc: 12 }), roots: Any[] = D.roots.filter((r: Any) => r.pol === pol);
  const M = s.wave2d.resonances.modes.map((m: Any) => ({ ...m, re: kOf(m.f), im: kOf(m.fIm) })), count = new Map<Any, number>();
  let df = 0, dQ = 0, lowQ = 0, spread = 0;
  const beyond = M.filter((m: Any) => m.im > Math.abs(D.im_window[0]));   // strongly damped, not in the list of exact roots
  for (const m of M) {
    if (beyond.includes(m)) continue;
    const r = roots.reduce((a, b) => (Math.hypot(b.x_re - m.re, b.x_im - m.im) < Math.hypot(a.x_re - m.re, a.x_im - m.im) ? b : a));
    count.set(r, (count.get(r) ?? 0) + 1);
    if (r.Q >= 10) { df = Math.max(df, Math.abs(m.re / r.x_re - 1)); dQ = Math.max(dQ, Math.abs(m.Q / r.Q - 1)); } else lowQ = Math.max(lowQ, Math.hypot(m.re - r.x_re, m.im - r.x_im) / Math.hypot(r.x_re, r.x_im));
    spread = Math.max(spread, m.qSpread ?? Infinity);
  }
  const dist = (re: number, im: number) => Math.hypot(re * re - im * im - k * k, 2 * re * im), reach = Math.max(...M.map((m: Any) => dist(m.re, m.im)));
  const wrong = roots.filter((r) => dist(r.x_re, r.x_im) < 0.99 * reach && (count.get(r) ?? 0) !== (r.m ? 2 : 1));
  const ok = df <= 1e-4 && dQ <= 1e-2 && !wrong.length; if (!ok) fail = 2;
  const Q = [...count.keys()].map((r) => r.Q);
  console.log(`${ok ? 'pass' : 'MISS'} ${pol} kR ${k}: ${count.size} exact roots, Q ${Math.min(...Q).toPrecision(3)} to ${Math.max(...Q).toPrecision(3)}; Q >= 10: f ${e1(df)}, Q ${e1(dQ)}; lower Q: complex frequency ${e1(lowQ)}; largest spread ${e1(spread)}; layer modes left out ${s.wave2d.resonances.layerModes.length}; dof ${s.stats.dof}`);
  for (const m of beyond) console.log(`  not in the reference list (imaginary part above ${Math.abs(D.im_window[0])}): kR ${m.re.toFixed(4)} + ${m.im.toFixed(4)}i`);
  for (const r of wrong) console.log(`  order ${r.m} at kR ${r.x_re}, Q ${r.Q}: found ${count.get(r) ?? 0} times`);
}
else for (const [pol, m] of [['TM', 12], ['TM', 9], ['TM', 5], ['TM', 3], ['TE', 11]] as const) {
  const r = D.roots.find((r: Any) => r.pol === pol && r.m === m);
  console.log(`== ${pol} order ${m}, kR ${r.x_re.toFixed(4)}, Q ${r.Q.toPrecision(5)}`);
  const one = async (name: string, o: Partial<Opt>) => {
    const s = await run(pol, r.x_re, o), b = s.wave2d.resonances.modes[0];
    console.log(name.padEnd(24), String(s.stats.dof).padEnd(8), b ? `f ${e1(kOf(b.f) / r.x_re - 1)}  Q ${e1(b.Q / r.Q - 1)}  spread ${e1(b.qSpread)}` : 'no resonance');
  };
  await one('base', {});
  for (const n of [4, 8, 12]) await one(`mesh lambda/${n}`, { nh: n, nc: n });
  for (const gap of [0.05, 0.125, 0.25, 1]) await one(`distance ${gap} lambda`, { gap });
  for (const d of [0.125, 0.25, 1]) await one(`thickness ${d} lambda`, { d });
  for (const R0 of [1e-2, 1e-4, 1e-8, 1e-12]) await one(`reflection ${R0}`, { R0 });
}
process.exit(fail);
