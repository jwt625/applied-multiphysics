// SPDX-License-Identifier: GPL-3.0-or-later
// Coupling of the blazed grating to a vertical fibre beam: middle and width of the 3 dB band.

import type { Mesh, Solution, Spec } from '@amp/spec/types';
import { balance, aside, band, bestPlace, coupling, Grating, layerIndex, listPoints, readPoint, writeBeam, type Band } from '../shared-gratings/scan.ts';

type Json = Record<string, any>;
let model: Json, g: Grating | null = null, b: Band | null = null;
const PERIODS = 20;
export function edit(m: Json, c: { change: string | null }): void {
  model = m; g = null; b = null;
  const other = /^(\d+) periods$/.exec(c.change ?? '');
  if (!other) return;
  const n = Number(other[1]), core = m.geometry.features.find((f: Json) => f.id === 'core'), p: string[][] = [['0 um', 't_si'], ['0 um', '0 um'], ['X', '0 um'], ['X', 't_si']];
  const trench = (a: string, z: string): void => { p.push([z, 't_si'], [z, 't_si - etch'], [a, 't_si - etch'], [a, 't_si']); };
  for (let i = n - 1; i >= 0; i--) { const s = `xg0 + T/2 - W2 + ${i}*T`; trench(`${s} + T/2 + W2`, `${s} + T`); trench(`${s} + W1`, `${s} + T/2`); }
  trench('xg0', 'xg0 + T/2 - W2');
  core.settings.points = p;
  m.params.X.value = m.params.X.value.replace(`${PERIODS}*T`, `${n}*T`);
}
const num = (k: string): number => { const p = model.params[k], v = Number(p.value ?? p); if (!Number.isFinite(v)) throw new Error(`${k} is not a number`); return v; };
export async function extract(sol: Solution, c: { id: string; mesh: Mesh }): Promise<number> {
  const beam = { mfd: num('mfd') * 1e-6, tilt: num('tilt') };
  if (c.id.startsWith('beam')) {
    writeBeam(sol, c.mesh, model as unknown as Spec, 1.55e-6, { mfd: 7e-6, tilt: beam.tilt }, 13e-6);
    const p = readPoint(sol, model as unknown as Spec, c.mesh, 1.55e-6), r = bestPlace(p, beam);
    return c.id.includes('place') ? r.at * 1e6 : coupling(p.spectrum, beam, r.at, 1.55e-6);
  }
  g ??= new Grating(model, c.mesh);
  if (c.id.startsWith('plain')) return (await g.at(1550)).box.right;
  if (c.id.startsWith('power')) return balance(await g.at(1550));
  if (!b) {
    b = await band(g, beam, 1400, 1700, 3);
    const p = await g.at(b.nm), notes = ((sol as Json).notes ??= []) as string[];
    notes.push(`period ${num('T')} nm, best at ${b.nm} nm: fibre ${((b.at * 1e6) - num('xg0')).toFixed(2)} um behind the start of the grating, up ${p.up.toFixed(4)}, down ${p.down.toFixed(4)}, back ${p.R.toFixed(4)}, passed on ${p.T.toFixed(4)}, sideways ${aside(p).toFixed(4)}`);
    notes.push(`coupling in dB, fibre fixed: ${b.curve.map(([x, y]) => `${x} ${y.toFixed(3)}`).join('; ')}`, listPoints(await g.points()));
  }
  const [l, h] = b.edges(3);
  if (c.id.startsWith('centre')) return (l + h) / 2;
  if (c.id.startsWith('width')) return h - l;
  if (c.id.startsWith('peak')) return b.peak;
  if (c.id.startsWith('balance')) return balance(await g.at(b.nm));
  throw new Error(`no rule for '${c.id}'`);
}
/** Wavelength at which one period holds one wave of the guided light: slab index, mean of ridge and trench by length. */
function match(p: Record<string, number>, T: number): number {
  const f = (p.W1! + p.W2!) / T, n = (l: number, t: number): number => layerIndex(l, 1.444, [[3.48, t]], 1);
  let l = 1.55e-6;
  for (let i = 0; i < 60; i++) l = 0.5 * l + 0.5 * T * (f * n(l, p.t_si!) + (1 - f) * n(l, p.t_si! - p.etch!));
  return 1e9 * l;
}
export function simple(id: string, p: Record<string, number>): number | null {
  if (id.startsWith('centre')) return match(p, p.T!);
  return id === 'slope' ? (match(p, 608e-9) - match(p, 568e-9)) / 40 : null;
}
