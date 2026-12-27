// SPDX-License-Identifier: GPL-3.0-or-later
// Coupling of the two-layer grating to a tilted fibre beam: peak, its wavelength, and width of the band.

import type { Mesh, Solution, Spec } from '@amp/spec/types';
import { balance, aside, band, bestPlace, coupling, Grating, layerIndex, listPoints, readPoint, writeBeam, type Band } from '../shared-gratings/scan.ts';

type Json = Record<string, any>;
let model: Json, g: Grating | null = null, b: Band | null = null;
export function edit(m: Json): void { model = m; g = null; b = null; }
const num = (k: string): number => { const p = model.params[k], v = Number(p.value ?? p); if (!Number.isFinite(v)) throw new Error(`${k} is not a number`); return v; };
export async function extract(sol: Solution, c: { id: string; mesh: Mesh }): Promise<number> {
  const beam = { mfd: num('mfd') * 1e-6, tilt: num('tilt') };
  if (c.id.startsWith('beam')) {
    // a beam of another width, 16.5 um from the port, read with the fibre of the model
    writeBeam(sol, c.mesh, model as unknown as Spec, 1.55e-6, { mfd: 7e-6, tilt: beam.tilt }, 16.5e-6);
    const p = readPoint(sol, model as unknown as Spec, c.mesh, 1.55e-6), r = bestPlace(p, beam);
    return c.id.includes('place') ? r.at * 1e6 : coupling(p.spectrum, beam, r.at, 1.55e-6);
  }
  g ??= new Grating(model, c.mesh);
  if (c.id.startsWith('plain')) return (await g.at(1550)).box.right;
  if (c.id.startsWith('power')) return balance(await g.at(1550));
  if (!b) {
    b = await band(g, beam, 1400, 1700, 1);
    const p = await g.at(b.nm), notes = ((sol as Json).notes ??= []) as string[];
    notes.push(`best at ${b.nm} nm: fibre ${((b.at * 1e6) - num('xg0')).toFixed(2)} um behind the start of the grating, up ${p.up.toFixed(4)}, down ${p.down.toFixed(4)}, back ${p.R.toFixed(4)}, passed on ${p.T.toFixed(4)}, sideways ${aside(p).toFixed(4)}`);
    notes.push(`coupling in dB, fibre fixed: ${b.curve.map(([x, y]) => `${x} ${y.toFixed(3)}`).join('; ')}`, listPoints(await g.points()));
  }
  const mid = (d: number): number => { const [l, h] = b!.edges(d); return (l + h) / 2; };
  switch (c.id) {
    case 'peak': return 10 * Math.log10(b.peak);
    case 'wavelength': return mid(0.1);
    case 'width': { const [l, h] = b.edges(1); return h - l; }
    case 'up': return (await g.at(b.nm)).up;
    case 'balance': return balance(await g.at(b.nm));
    default: throw new Error(`no rule for '${c.id}'`);
  }
}
/** Phase matching of the outermost period with layers of mean permittivity. */
export function simple(id: string, p: Record<string, number>): number | null {
  if (id !== 'wavelength') return null;
  const L = 1.4e-6, mean = (n: number, f: number): number => Math.sqrt(f * n * n + (1 - f) * 1.444 ** 2);
  const f = (l: number): number => layerIndex(l, 1.444, [[mean(3.476, p.w_si! / L), p.t_si!], [1.4441, p.t_gap!], [mean(1.996, 675 / 1400), p.t_sin!]], 1.444) - l / L - 1.444 * Math.sin(p.tilt!);
  let a = 1.2e-6, c = 2e-6;
  try { for (let i = 0; i < 50; i++) { const m = (a + c) / 2; if (f(m) > 0) a = m; else c = m; } } catch { return null; }
  return 1e9 * a;
}
