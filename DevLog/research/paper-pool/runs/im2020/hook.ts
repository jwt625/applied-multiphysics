// SPDX-License-Identifier: GPL-3.0-or-later
// Angle, steering, and maxima and minima of the light sent upward by the nitride antenna.

import type { Mesh, Solution, Spec } from '@amp/spec/types';
import { balance, chosenExtremes, Grating, layerIndex, listPoints, mainLobe, peakToDip, writeBeam, readPoint } from '../shared-gratings/scan.ts';

type Json = Record<string, any>;
let model: Json, g: Grating | null = null;
const PERIODS = 60;
export function edit(m: Json, c: { change: string | null }): void {
  model = m; g = null;
  const more = /^(\d+) periods$/.exec(c.change ?? '');
  if (!more) return;
  const n = Number(more[1]), core = m.geometry.features.find((f: Json) => f.id === 'core'), p: string[][] = [['0 um', 't_sin'], ['0 um', '0 um'], ['X', '0 um'], ['X', 't_sin']];
  for (let i = n - 1; i >= 0; i--) {
    const a = `xg0 + ${i}*Lam`, b = `${a} + (1 - ff)*Lam`;
    p.push([b, 't_sin'], [b, 't_sin - etch'], [a, 't_sin - etch'], [a, 't_sin']);
  }
  core.settings.points = p;
  m.params.X.value = m.params.X.value.replace(`${PERIODS}*Lam`, `${n}*Lam`);
}
type C = { id: string; mesh: Mesh };
export async function extract(sol: Solution, c: C): Promise<number> {
  if (c.id.startsWith('beam')) {
    writeBeam(sol, c.mesh, model as unknown as Spec, 1.55e-6, { mfd: 30e-6, tilt: Math.PI / 18 }, 36e-6);
    return mainLobe(readPoint(sol, model as unknown as Spec, c.mesh, 1.55e-6));
  }
  g ??= new Grating(model, c.mesh);
  if (c.id.startsWith('plain')) return (await g.at(1550)).box.right;
  if (c.id.startsWith('power') || c.id.startsWith('balance')) return balance(await g.at(1550));
  if (c.id.startsWith('shallow') || c.id.startsWith('angle')) return mainLobe(await g.at(1550));
  if (c.id.startsWith('steer')) return mainLobe(await g.at(1530)) - mainLobe(await g.at(1630));
  const e = await chosenExtremes(g, [1480, 1680], [1530, 1630]), notes = ((sol as Json).notes ??= []) as string[];
  notes.push(`maxima and minima of the light sent upward: ${e.all.map((x) => `${x.kind} ${x.nm.toFixed(1)} nm (${x.up.toPrecision(4)})`).join(', ')}; used: ${e.used.map((x) => x.nm.toFixed(1)).join(', ')}`);
  if (c.id.startsWith('dip')) { notes.push(listPoints(await g.points())); return peakToDip(e.used); }
  if (c.id.startsWith('max')) return e.used.filter((x) => x.kind === 'max').sort((a, b) => b.up - a.up)[0]!.nm;
  throw new Error(`no rule for '${c.id}'`);
}

// Simple estimate: slab index with the mean core thickness, grating equation, and two beams (up, and down then back from the silicon).
function estimate(p: Record<string, number>, nm: number): { deg: number; up: number } {
  const l = nm * 1e-9, k = (2 * Math.PI) / l, n = layerIndex(l, 1.44, [[1.94, p.t_sin! - p.etch! * (1 - p.ff!)]], 1.44), s = n - l / p.Lam!;
  const cos = (m: number): number => Math.sqrt(m * m - s * s), nSi = 3.476;
  const phase = 2 * k * (p.t_sin! * cos(1.94) + p.t_box! * cos(1.44)), r = (cos(1.44) - cos(nSi)) / (cos(1.44) + cos(nSi));
  return { deg: (Math.asin(s) * 180) / Math.PI, up: 1 + r * r + 2 * r * Math.cos(phase) };
}
export function simple(id: string, p: Record<string, number>): number | null {
  if (id.startsWith('angle')) return estimate(p, 1550).deg;
  if (id.startsWith('steer')) return estimate(p, 1530).deg - estimate(p, 1630).deg;
  if (!/^(dip|max)/.test(id)) return null;
  const e: Array<{ nm: number; s: number }> = [];
  for (let x = 1350; x <= 1810; x++) { const [a, b, c] = [x - 1, x, x + 1].map((y) => estimate(p, y).up) as [number, number, number]; if (b >= a && b > c) e.push({ nm: x, s: 1 }); else if (b <= a && b < c) e.push({ nm: x, s: -1 }); }
  const used = e.filter((x) => x.nm >= 1530 && x.nm <= 1630), far = (x: number): number => Math.max(1530 - x, x - 1630);
  for (const s of [1, -1]) if (!used.some((x) => x.s === s)) used.push(e.filter((x) => x.s === s).sort((a, b) => far(a.nm) - far(b.nm))[0]!);
  used.sort((a, b) => a.nm - b.nm);
  if (id.startsWith('max')) return used.find((x) => x.s === 1)!.nm;
  return (used.at(-1)!.nm - used[0]!.nm) / (used.length - 1);
}
