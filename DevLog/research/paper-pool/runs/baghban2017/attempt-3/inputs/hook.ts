// SPDX-License-Identifier: GPL-3.0-or-later
// Stop band of a side-wall grating: index of the fundamental TE mode on a grid of top widths (550 to 900 nm) and wavelengths
// (1350 to 1750 nm) from the mode solver, then a transfer matrix over all periods. Widths in nm, wavelengths in um.
// Ids: <what>_<shape>_<L>_<dw>: what = width, depth, centre; shape = rect, sine; L = 500 or 1000 periods; dw in nm.
// index_...: index at a grid-free point, interpolated minus solved; known_...: tests.
import type { Mesh, Solution } from '@amp/spec/types';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { nLNe, nSiO2, slabIndex } from '../shared-optics/slab.ts';
import { coupledMode, film, halfDetuning, lagrange, stopBand, transmission, type Band, type Grating } from './grating.ts';

type Json = Record<string, any>;
export const WIDTHS = [550, 600, 650, 700, 750, 800, 850, 900], LAMS = [1.35, 1.45, 1.55, 1.65, 1.75];
const PERIOD = 0.505, W0: Record<string, number> = { rect: 700, sine: 760 };
let model: Json, table: Promise<number[][]> | null = null;
const bands = new Map<string, Band>();
export function edit(m: Json): void { model = m; table = null; bands.clear(); }

async function neff(level: number, w: number, lam: number): Promise<number> {
  const spec = structuredClone(model);
  spec.params.w_top = { value: w, unit: 'nm' }; spec.params.lambda0 = { value: lam, unit: 'um' };
  const s = (await runStudy(await prepareRun({ spec, studyId: 'modes', hFactor: level }))).scalars as Record<string, { value: number }>;
  // fundamental TE: highest index with more than half of the transverse field along the film
  const n = [0, 1].filter((k) => (s[`teFraction_${k}`]?.value ?? 0) > 0.5).map((k) => s[`neff_${k}`]!.value);
  // narrow tops of the variation at half etch depth are not guided at the longest wavelengths, far from their stop band
  if (!n.length || (model.params.w_offset.value === 0 && !(Math.max(...n) > nSiO2(lam * 1e-6)))) throw new Error(`no guided TE mode at ${w} nm, ${lam} um`);
  return Math.max(...n);
}
async function map(level: number): Promise<number[][]> {
  table ??= (async () => { const t: number[][] = []; for (const w of WIDTHS) { const r: number[] = []; for (const l of LAMS) r.push(await neff(level, w, l)); t.push(r); } return t; })();
  return table;
}
/** Fourth order in wavelength, cubic through the four nearest widths. */
export function interpolator(t: number[][]): (w: number, lam: number) => number {
  return (w, lam) => {
    if (w < WIDTHS[0]! || w > WIDTHS.at(-1)!) throw new Error(`width ${w} nm is outside the grid`);
    const s = Math.min(WIDTHS.length - 4, Math.max(0, Math.floor((w - WIDTHS[0]!) / 50) - 1));
    return lagrange(WIDTHS.slice(s, s + 4), t.slice(s, s + 4).map((r) => lagrange(LAMS, r, lam)), w);
  };
}
/** Slices per period: 40; the rectangle is exact with any even number. */
export const grating = (n: (w: number, lam: number) => number, shape: string, dw: number, periods: number, slices = 40): Grating =>
  ({ period: PERIOD, periods, slices, n: (x, lam) => n(W0[shape]! + dw * (shape === 'rect' ? (x < 0.5 ? 1 : -1) : Math.sin(2 * Math.PI * x)), lam), nEnd: (lam) => n(W0[shape]!, lam) });

export async function extract(_: Solution, c: { id: string; level: number; mesh: Mesh }): Promise<number> {
  const [what, shape, per, dw] = c.id.split('_') as [string, string, string, string];
  if (what === 'known') {
    if (shape === 'quarter') { const g: Grating = { period: 0.5, periods: 100, slices: 201, n: (x) => (x < 100 / 201 ? 1.616 : 1.6), nEnd: () => 1.6 }; return transmission(g, 4 * 1.616 * 0.5 * 100 / 201); }
    const a = shape === 'strong' ? 0.02 : 0.002, g: Grating = { period: PERIOD, periods: 1000, slices: 40, n: (x) => 1.55 + a * (shape === 'rect' ? (x < 0.5 ? 1 : -1) : Math.sin(2 * Math.PI * x)), nEnd: () => 1.55 };
    const b = stopBand((l) => transmission(g, l), 1.5, 1.63);
    return per === 'depth' ? b.depth : 1000 * b.width;
  }
  const n = interpolator(await map(c.level));
  if (what === 'index') return n(Number(shape), Number(per) / 1000) - await neff(c.level, Number(shape), Number(per) / 1000);
  if (what === 'at') return n(Number(shape), Number(per) / 1000);
  const key = `${shape}_${per}_${dw}`;
  if (!bands.has(key)) { const g = grating(n, shape, Number(dw), Number(per)); bands.set(key, stopBand((l) => transmission(g, l), 1.35, 1.75)); }
  const b = bands.get(key)!;
  return what === 'width' ? 1000 * b.width : what === 'centre' ? 1000 * b.centre : b.depth;
}
/** Estimate without finite elements: effective-index method with the width at half the etch depth (film, then a slab of that width
 *  in oxide index), first Bragg order at w0, and coupled-mode theory with the first Fourier part of the index change. */
export function simple(id: string, p: Record<string, number>): number | null {
  const [what, shape, per, dw] = id.split('_') as [string, string, string, string];
  if (!['width', 'depth', 'centre'].includes(what)) return null;
  const est = (sh: string): number => {
    const n = (w: number, lam: number): number => { const s = nSiO2(lam), f = film(nLNe(lam), s, 1, p.t_film!, lam)!; return slabIndex({ eps: [[f * f, 0], [s * s, 0], [s * s, 0]], halfCore: (w * 1e-9 + p.w_offset! + (p.t_film! - p.t_slab!) * p.cot_wall!) / 2, gap: 0, lambda: lam, pol: 'TM' }, f, s)[0]; };
    const P = PERIOD * 1e-6, w0 = W0[sh]!, d = Number(dw);
    let l = 1.55e-6;
    for (let i = 0; i < 40; i++) l = 2 * P * n(w0, l);
    if (what === 'centre') return l * 1e9;
    const ng = n(w0, l) - l * (n(w0, l + 5e-9) - n(w0, l - 5e-9)) / 1e-8, dn = (n(w0 + d, l) - n(w0 - d, l)) / 2;
    const kappa = (sh === 'rect' ? 4 : Math.PI) * dn / l, L = Number(per) * P;
    return what === 'depth' ? -10 * Math.log10(coupledMode(kappa, L, 0)) : 1e9 * 2 * halfDetuning(kappa, L) * l * l / (2 * Math.PI * ng);
  };
  return id === 'centre_difference' ? est('sine') - est('rect') : est(shape);
}
