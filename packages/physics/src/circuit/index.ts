// SPDX-License-Identifier: GPL-3.0-or-later
// Circuit physics (C4 type 'circuit'): the elements of the settings are solved per frequency (solve.ts); the mesh carries
// the picture only. Fields V_re, V_im, V_abs on the drawn parts (circuit-node: one voltage; circuit-line: the voltage
// along the line). Scalars per frequency: V_<node>, I_<element> (into the first end), the mean power P_<element> that an
// element takes in, P_in = power out of the sources, P_loss = power into resistors and lossy lines.

import type { Mesh, PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { NPC, nCells, nNodes, selectEntities } from '../common/mesh.ts';
import { cellOrder } from '../common/scalar.ts';
import { makeSolution, StageTimer, scalar, attachMesh, checkAbort } from '../common/solution.ts';
import { bcsOf, physicsNode, q as qty } from '../common/ctx.ts';
import { freqSteps, tellStep } from '../common/step-results.ts';
import type { Cx } from '../coupled/terminals.ts';
import { GROUND, lineVoltage, solveCircuit, wiringFaults, type CircuitElement, type CircuitState } from './solve.ts';

type Raw = { id: string; between: [string, string]; phase?: unknown; line?: Record<string, unknown> } & Partial<Record<'R' | 'L' | 'C' | 'V' | 'I', unknown>>;

export function circuitElements(spec: Spec, physicsId: string): CircuitElement[] {
  const raw = ((physicsNode(spec, physicsId) as { settings?: { elements?: Raw[] } }).settings?.elements ?? []), seen = new Set<string>();
  return raw.map((e) => {
    if (seen.has(e.id)) throw new Error(`two elements are called '${e.id}'`);
    seen.add(e.id);
    const val = (v: unknown, k: string): number => qty(spec, v, `${e.id}.${k}`), out: CircuitElement = { id: e.id, between: e.between };
    for (const k of ['R', 'L', 'C'] as const) if (e[k] !== undefined) out[k] = val(e[k], k);
    const turn = e.phase !== undefined ? val(e.phase, 'phase') : 0;
    for (const k of ['V', 'I'] as const) if (e[k] !== undefined) { const v = val(e[k], k); out[k] = [v * Math.cos(turn), v * Math.sin(turn)]; }
    if (e.line) out.line = { length: val(e.line.length, 'line.length'), L: val(e.line.L, 'line.L'), C: val(e.line.C, 'line.C'), ...(e.line.R !== undefined ? { R: val(e.line.R, 'line.R') } : {}), ...(e.line.G !== undefined ? { G: val(e.line.G, 'line.G') } : {}) };
    return out;
  });
}

/** Faults of the drawing and of the wiring that need no mesh. */
function faults(spec: Spec, physicsId: string): string[] {
  const el = circuitElements(spec, physicsId), out = wiringFaults(el), nodes = new Set(el.flatMap((e) => e.between)), lines = new Set(el.filter((e) => e.line).map((e) => e.id));
  for (const b of bcsOf(spec, physicsId)) {
    const s = (b.settings ?? {}) as { node?: string; line?: string };
    if (b.type === 'circuit-node') { if (!nodes.has(String(s.node))) out.push(`'${b.id}' shows node '${s.node}', which no element of the circuit touches (nodes: ${[...nodes].join(', ')})`); }
    else if (b.type === 'circuit-line') { if (!lines.has(String(s.line))) out.push(`'${b.id}' shows line '${s.line}', which is not a line of the circuit${lines.size ? ` (lines: ${[...lines].join(', ')})` : ''}`); }
    else out.push(`unsupported condition '${b.type}'`);
  }
  return out;
}

/** What a mesh node shows: a node of the circuit, or a place on a line. */
type Shown = { node: string } | { line: string; s: number };
function drawing(spec: Spec, physicsId: string, m: Mesh): Array<Shown | null> {
  const k = NPC[m.cells.type], out = Array.from({ length: nNodes(m) }, (): Shown | null => null), owner = new Map<number, string>();
  const ends = new Map(circuitElements(spec, physicsId).filter((e) => e.line).map((e) => [e.id, e.between]));
  /** node of the circuit at this place, null inside a line */
  const place = (x: Shown): string | null => ('node' in x ? x.node : x.s < 1e-9 ? ends.get(x.line)![0] : x.s > 1 - 1e-9 ? ends.get(x.line)![1] : null);
  for (const b of bcsOf(spec, physicsId)) {
    const doms = new Set(selectEntities(m.entities, 'domains', b.select)), s = b.settings as { node?: string; line?: string; along?: string }, mine = new Set<number>();
    for (const d of doms) { if (owner.has(d)) throw new Error(`circuit: ${m.entities.domains[d]!.id} is drawn twice, by '${owner.get(d)}' and '${b.id}'`); owner.set(d, b.id); }
    for (let c = 0; c < nCells(m); c++) if (doms.has(m.cells.domain[c]!)) for (let a = 0; a < k; a++) mine.add(m.cells.conn[k * c + a]!);
    const ax = s.along?.endsWith('y') ? 1 : 0, back = !!s.along?.startsWith('-');
    let lo = Infinity, hi = -Infinity; for (const v of mine) { const x = m.nodes[2 * v + ax]!; lo = Math.min(lo, x); hi = Math.max(hi, x); }
    for (const v of mine) {
      const t = (m.nodes[2 * v + ax]! - lo) / (hi - lo), now: Shown = s.line !== undefined ? { line: s.line, s: back ? 1 - t : t } : { node: s.node! }, old = out[v];
      if (old) { const a = place(old), c = place(now); if (a === null || a !== c) throw new Error(`circuit: the part drawn by '${b.id}' touches another part with a different voltage; leave a gap between them`); }
      out[v] = now;
    }
  }
  const bare = selectEntities(m.entities, 'domains', (physicsNode(spec, physicsId).select ?? []) as string[]).filter((d) => !owner.has(d)).map((d) => m.entities.domains[d]!.id);
  if (bare.length) throw new Error(`circuit: ${bare.join(', ')} show${bare.length > 1 ? '' : 's'} no voltage: add a circuit-node or circuit-line condition for it, or leave it out of the selection`);
  return out;
}

export const circuitModule: PhysicsModule = {
  type: 'circuit',
  dims: ['2d'],
  readiness(spec, physicsId) {
    const reasons: string[] = [];
    try {
      reasons.push(...faults(spec as Spec, physicsId));
      const g = (spec as Spec).geometry as { dim?: number; axisym?: boolean } | undefined;
      if (g && (g.dim !== 2 || g.axisym)) reasons.push('a circuit is drawn in a planar 2D geometry');
      for (const s of (spec as Spec).studies ?? []) if (s.type === 'frequency' && s.physics.includes(physicsId) && (s.settings as { wavelengths?: unknown } | undefined)?.wavelengths) reasons.push(`study '${s.id}': give values in Hz; wavelengths belong to waves in open space`);
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx: RunContext) {
    const timer = new StageTimer(), spec = ctx.spec as Spec, m = ctx.mesh, el = circuitElements(spec, ctx.physicsId), shown = drawing(spec, ctx.physicsId, m);
    const freqs = ((ctx.study.settings as { values?: unknown[] }).values ?? []).map((v, i) => qty(spec, v, `study ${ctx.study.id} values[${i}]`));
    const grid = freqSteps(freqs), space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1', fields: Solution['fields'] = [], scalars: Solution['scalars'] = {};
    const put = (name: string, v: Cx, unit: string, tag: string): void => { scalars[`${name}_re${tag}`] = scalar(v[0], unit); scalars[`${name}_im${tag}`] = scalar(v[1], unit); scalars[`${name}_abs${tag}`] = scalar(Math.hypot(v[0], v[1]), unit); scalars[`${name}_phase${tag}`] = scalar(Math.atan2(v[1], v[0]), 'rad'); };
    let residual = 0;
    for (const [i, f] of freqs.entries()) {
      checkAbort(ctx.signal); ctx.progress('solve', i / freqs.length, `frequency ${i + 1} of ${freqs.length}`, { of: freqs.length });
      const tag = freqs.length > 1 ? `_${i}` : '', s: CircuitState = timer.time('solve', () => solveCircuit(el, f));
      residual = Math.max(residual, s.residual);
      scalars[`freq${tag}`] = scalar(f, 'Hz');
      for (const [n, v] of s.V) if (n !== GROUND) put(`V_${n}`, v, 'V', tag);
      let into = 0, loss = 0;
      for (const e of el) { put(`I_${e.id}`, s.I.get(e.id)!, 'A', tag); const P = s.P.get(e.id)!; scalars[`P_${e.id}${tag}`] = scalar(P, 'W'); if (e.V || e.I) into -= P; else loss += P; }
      scalars[`P_in${tag}`] = scalar(into, 'W'); scalars[`P_loss${tag}`] = scalar(loss, 'W');
      const re = new Float64Array(shown.length).fill(NaN), im = re.slice(), abs = re.slice();
      shown.forEach((x, v) => { if (!x) return; const w = 'node' in x ? s.V.get(x.node)! : lineVoltage(s.waves.get(x.line)!, x.s * s.waves.get(x.line)!.length); re[v] = w[0]; im[v] = w[1]; abs[v] = Math.hypot(w[0], w[1]); });
      for (const [name, data] of [['V_re', re], ['V_im', im], ['V_abs', abs]] as const) fields.push({ name, unit: 'V', space, components: 1, data, step: i });
      tellStep(ctx.progress, grid, i, scalars);
    }
    const sol = await makeSolution({ mesh: m, spec, fields, steps: grid, scalars, stats: { dof: new Set(el.flatMap((e) => e.between)).size - 1, solver: 'nodal analysis, dense', residual }, timer });
    attachMesh(sol, m);
    ctx.progress('done', 1);
    return sol;
  },
};
