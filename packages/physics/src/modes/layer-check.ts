// SPDX-License-Identifier: GPL-3.0-or-later
// Check of the absorbing layers of em-modes (settings.pmlCheck, DevLog-071).
// The tail of a guided mode that is cut off inside an imaginary stretch gives the index a false imaginary part. A side of
// the window where every medium has a local index below n_eff (index times Re h in a bend) carries no wave away: there the
// transverse wavenumber is imaginary, so a real stretch is enough and adds no loss. The run is
//   1. solved as given,
//   2. solved with a real stretch on such sides: these are the reported modes,
//   3. solved twice more with the absorbing sides stronger, and starting farther out: the change is the reported error.
// A guide without any absorbing side left has no radiation loss, and the number that remains is the floor of the solver.

import type { Solution } from '@amp/spec/types';
import { NPC, nCells } from '../common/mesh.ts';
import { scalar } from '../common/solution.ts';
import type { DomainEps, ModesOutput, ModesProblem } from './index.ts';
import type { LayerChange, Side } from './transform.ts';

const SIDES: Side[] = ['left', 'right', 'bottom', 'top'];
/** Changes of the absorbing sides whose effect on the loss is the reported error. */
export const LAYER_CHECKS: ReadonlyArray<Omit<LayerChange, 'real'> & { text: string }> = [{ strength: 1.5, text: 'layer 1.5 times stronger' }, { start: 0.25, text: 'layer starting a quarter of its thickness farther out' }];
/** Share of the loss above which the layer error gives a warning. */
export const LAYER_ERROR_WARN = 0.05;

const indexOf = (e: DomainEps) => Math.sqrt(Math.max(0, ...(typeof e === 'number' ? [e] : [e[0], e[2], e[3]])));

/** Largest local index (index times Re h) of the stretched cells per side; null = no layer there. */
export function sideIndices(p: ModesProblem): Record<Side, number | null> {
  const { mesh } = p, T = p.transform!, k = NPC[mesh.cells.type], nc = nCells(mesh), layer = new Set(p.pmlDomains ?? []);
  const cx = new Float64Array(nc), cy = new Float64Array(nc);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let c = 0; c < nc; c++) {
    for (let a = 0; a < 3; a++) { const n = mesh.cells.conn[k * c + a]!; cx[c]! += mesh.nodes[2 * n]! / 3; cy[c]! += mesh.nodes[2 * n + 1]! / 3; }
    if ((p.cellMask && !p.cellMask[c]) || layer.has(mesh.cells.domain[c]!)) continue;
    x0 = Math.min(x0, cx[c]!); x1 = Math.max(x1, cx[c]!); y0 = Math.min(y0, cy[c]!); y1 = Math.max(y1, cy[c]!);
  }
  const out: Record<Side, number | null> = { left: null, right: null, bottom: null, top: null };
  const put = (s: Side, n: number) => { out[s] = Math.max(out[s] ?? 0, n); };
  for (let c = 0; c < nc; c++) {
    if ((p.cellMask && !p.cellMask[c]) || !layer.has(mesh.cells.domain[c]!)) continue;
    const n = indexOf(p.eps[mesh.cells.domain[c]!]!) * (T.h ? T.h[2 * c]! : 1);
    if (T.sx && T.sx[2 * c + 1] !== 0) put(cx[c]! > (x0 + x1) / 2 ? 'right' : 'left', n);
    if (T.sy && T.sy[2 * c + 1] !== 0) put(cy[c]! > (y0 + y1) / 2 ? 'top' : 'bottom', n);
  }
  return out;
}

const num = (v: number, d = 3) => String(Number(v.toPrecision(d)));

/** Modes that are not guided get no loss: what the layers take from them says nothing about a guide. */
function noLoss(sol: Solution & { notes?: string[] }, ks: number[]): void {
  if (!ks.length) return;
  for (const k of ks) for (const s of ['lossDbPerM', 'kappaEff', 'Lprop', 'bendLossDbPer90']) delete sol.scalars[`${s}_${k}`];
  sol.notes = [...(sol.notes ?? []), `em-modes layer check: no loss is given for mode ${ks.join(', ')}: not guided, a radiation mode or a mode of the layer`];
}

export async function checkedModes(p: ModesProblem, solve: (p: ModesProblem) => Promise<ModesOutput>): Promise<ModesOutput> {
  const first = await solve({ ...p, layersChecked: true });
  const guided = (first.result.modes as Array<{ neff: number; pmlFraction?: number }>).filter((m) => !((m.pmlFraction ?? 0) > 0.5));
  if (!guided.length) { noLoss(first.solution, (first.result.modes as unknown[]).map((_, k) => k)); return first; }
  const nMin = Math.min(...guided.map((m) => m.neff)), idx = sideIndices(p), have = SIDES.filter((s) => idx[s] !== null);
  // the outer side of a bend always radiates beyond the turning point, also when that lies outside the window
  const outer: Side | null = p.bendRadius !== undefined ? (p.bendRadius > 0 ? 'right' : 'left') : null;
  const real = new Set(have.filter((s) => s !== outer && idx[s]! < nMin * (1 - 1e-6))), open = have.filter((s) => !real.has(s));
  const run = (change: LayerChange, last: boolean) => solve({ ...p, model: first.model, transform: p.relayer!({ real, ...change }), layersChecked: true, fields: last && p.fields !== false });
  const out = real.size ? await run({}, true) : first;
  const changed = open.length ? [await run(LAYER_CHECKS[0]!, false), await run(LAYER_CHECKS[1]!, false)] : [];
  const sol = out.solution as Solution & { notes?: string[] }, lines: string[] = [], warn: string[] = [];
  type M = { neff: number; kappa: number; lossDbPerCm: number; pmlFraction?: number };
  const near = (ms: M[], m: M): M | null => { const b = ms.slice().sort((x, y) => Math.hypot(x.neff - m.neff, x.kappa - m.kappa) - Math.hypot(y.neff - m.neff, y.kappa - m.kappa))[0]; return b && Math.hypot(b.neff - m.neff, b.kappa - m.kappa) < 1e-3 + 0.5 * Math.abs(m.kappa) ? b : null; };
  // modes that radiate through a side closed for the guided ones, or live in a layer: a real stretch says nothing about their loss
  const nReal = Math.max(0, ...[...real].map((s) => idx[s]!)), radiating: number[] = [];
  (out.result.modes as M[]).forEach((m, k) => {
    if ((m.pmlFraction ?? 0) > 0.5 || m.neff <= nReal) { radiating.push(k); return; }
    const g = near(first.result.modes, m), vs = changed.map((o) => near(o.result.modes, m)), dB = (x: number) => `${num(x)} dB/cm`;
    if (vs.some((v) => !v)) { warn.push(`mode ${k} was not found again when the layer was changed, so it may be a mode of the layer`); return; }
    const err = vs.length ? Math.max(...vs.map((v) => Math.abs(v!.lossDbPerCm - m.lossDbPerCm))) : p.epsIm ? 0 : Math.abs(m.lossDbPerCm);
    sol.scalars[`lossErrorDbPerM_${k}`] = scalar(err * 100, 'dB/m');
    lines.push(`mode ${k}: ${dB(m.lossDbPerCm)}, error of the layer ${dB(err)}${real.size && g ? ` (with the layers as given ${dB(g.lossDbPerCm)})` : ''}`);
    if (open.length && err > LAYER_ERROR_WARN * Math.abs(m.lossDbPerCm)) warn.push(`mode ${k}: the loss still moves with the layer by ${num((100 * err) / Math.abs(m.lossDbPerCm), 2)} %; ${Math.abs(m.lossDbPerCm) <= 2 * err ? `read it as below about ${dB(2 * Math.max(err, Math.abs(m.lossDbPerCm)))}` : 'move the layer outward, make it thicker or refine it'}`);
  });
  const name = (s: Side) => `${s} (largest local index ${num(idx[s]!, 5)})`;
  sol.notes = [...(sol.notes ?? []),
    `em-modes layer check, lowest n_eff ${num(nMin, 6)}: ${real.size ? `no wave can leave on the sides ${[...real].map(name).join(', ')}; the stretch there is real and adds no loss` : 'no side is closed to radiation'}. ${open.length ? `Absorbing sides: ${open.map(name).join(', ')}` : `No side can carry light away, so the guide has no radiation loss${p.epsIm ? '' : '; the loss shown is the floor of the solver'}`}. ${lines.join('; ')}`,
    ...(warn.length ? [`em-modes layer check: ${warn.join('. ')}`] : [])];
  noLoss(sol, radiating);
  // timing of the whole check
  for (const o of [...(out !== first ? [first] : []), ...changed]) for (const [k, v] of Object.entries(o.solution.timing)) sol.timing[k] = (sol.timing[k] ?? 0) + v;
  return out;
}
