// SPDX-License-Identifier: GPL-3.0-or-later
// Rubber between rigid walls (C4 type 'hyperelastic'): model file -> problem, steps of the study -> Solution. law.ts
// holds the material, cells.ts the elements, wall.ts the walls, solver.ts the path. DevLog/lanes/2026-12-29-rubber-ring.md.
import type { FieldData, PhysicsModule, RunContext, Solution, Spec, StudyNode } from '@amp/spec/types';
import { resolveQuantity } from '@amp/spec';
import { parseUnit } from '@amp/core/units';
import { FRESH } from '@amp/spec/fresh';
import { bcsOf, cellProps, physicsNode, q, qVec, specScope } from '../common/ctx.ts';
import { compileField, evalField, spaceOf } from '../common/field.ts';
import { NPC, facetsOn, nNodes, selectEntities } from '../common/mesh.ts';
import { attachMesh, checkAbort, makeSolution, scalar, StageTimer } from '../common/solution.ts';
import { tellStep } from '../common/step-results.ts';
import { bcNodes } from '../coupled/assemble.ts';
import { rollerDirection } from '../coupled/frames.ts';
import { nearest, wallFromMesh, type Near } from './wall.ts';
import { RubberSolver, type RubberContact, type RubberHold, type RubberLoad, type RubberProblem } from './solver.ts';

/** A contact narrower than this many edges of the rubber is told: its pressure belongs to the mesh. */
const FEW_EDGES = 3;

export interface LoadPath { param: string; values: unknown[] }
export const pathOf = (study: Pick<StudyNode, 'settings'> | undefined): LoadPath | undefined => (study?.settings as { path?: LoadPath } | undefined)?.path;

/** Parameters whose value changes with `param`, itself included. */
function followers(spec: Spec, param: string): Set<string> {
  const out = new Set([param]), all = Object.entries(spec.params ?? {});
  for (let n = 0; n !== out.size;) { n = out.size; for (const [k, v] of all) if (!out.has(k) && names(v, out)) out.add(k); }
  return out;
}
const names = (v: unknown, of: ReadonlySet<string>): boolean => (typeof v === 'string' ? (v.match(/[A-Za-z_]\w*/g) ?? []).some((w) => of.has(w)) : Array.isArray(v) ? v.some((x) => names(x, of)) : !!v && typeof v === 'object' && Object.entries(v).some(([k, x]) => k !== 'description' && k !== 'id' && k !== 'select' && names(x, of)));

/** Reasons why the path of the study cannot be followed. */
export function pathReasons(spec: Spec, study: Pick<StudyNode, 'id' | 'settings' | 'physics'>): string[] {
  const p = pathOf(study);
  if (!p) return [];
  const on = followers(spec, p.param), at: string[] = [];
  if (names((spec.geometry?.features ?? []).map((f) => (f as { settings?: unknown }).settings), on)) at.push('the geometry');
  if (names(spec.mesh, on)) at.push('the mesh');
  if (names((spec.materials ?? []).map((m) => m.override), on)) at.push('a material');
  for (const ph of spec.physics ?? []) if (ph.type === 'hyperelastic' && (study.physics ?? []).includes(ph.id)) {
    if (names(ph.settings, on)) at.push(`a setting of '${ph.id}'`);
    for (const b of ph.bcs ?? []) if (b.type === 'contact' && names(b.settings?.friction, on)) at.push(`the friction of contact '${b.id}'`);
  }
  return at.length ? [`study '${study.id}': '${p.param}' changes ${at.join(' and ')}. The path of a study moves walls and supports of one body; use a parametric study for the rest`] : [];
}

interface Built { problem: RubberProblem; bodies: Array<Set<number>>; steps: { values: number[]; unit: string; name: string } | null; ids: string[] }

export function rubberFromContext(ctx: RunContext): Built {
  const spec = ctx.spec, id = ctx.physicsId, m = ctx.mesh, { mask, values } = cellProps(ctx, ['C10', 'C01', 'bulk_modulus']);
  if (m.axisym || m.dim !== 2) throw new Error('hyperelastic: only 2D cross-sections (plane strain) are solved');
  const cells: number[] = [];
  for (let c = 0; c < mask.length; c++) if (mask[c]) { cells.push(c); const G = 2 * (values.C10![c]! + values.C01![c]!), K = values.bulk_modulus![c]!; if (!(G > 0)) throw new Error('hyperelastic: C10 + C01 must be above 0'); if (!(K >= G)) throw new Error(`hyperelastic: the bulk modulus ${K.toPrecision(3)} Pa is below the shear modulus 2 (C10 + C01) = ${G.toPrecision(3)} Pa. Rubber resists a change of volume far more than a change of shape; check the values`); }
  if (pieces(m, cells) > 1) throw new Error(`hyperelastic: '${id}' has more than one body. Contact between two rubber bodies is not solved, they would pass through each other; give each body a physics and a study of its own`);
  const contacts: RubberContact[] = [], bodies: Array<Set<number>> = [], holds: RubberHold[] = [];
  const moveOf: Array<(s: Spec) => [number, number]> = [], holdOf: Array<(s: Spec) => number | Float64Array> = [], X = m.nodes;
  for (const b of bcsOf(spec, id)) {
    const s = b.settings ?? {}, vec = (sp: Spec, v: unknown, what: string): [number, number] => (v === undefined ? [0, 0] : qVec(sp, v, `${b.id}.${what}`) as [number, number]);
    if (b.type === 'contact') {
      const { wall, bodies: on } = wallFromMesh(m, s.wall as string[], mask, `hyperelastic: contact '${b.id}'`);
      contacts.push({ id: b.id, select: b.select, wall, friction: s.friction === undefined ? 0 : q(spec, s.friction, `${b.id}.friction`), start: vec(spec, s.start, 'start') });
      // a solid that is solved itself would be a rigid wall here, without a word
      for (const o of spec.physics ?? []) if (o.id !== id && (o.type === 'hyperelastic' || (o.type === 'elastic' && (ctx.study.physics ?? []).includes(o.id))) && selectEntities(m.entities, 'domains', o.select).some((d) => on.has(d))) throw new Error(`hyperelastic: the wall of contact '${b.id}' belongs to the deformable body of '${o.id}'. Contact between two deformable bodies is not solved; a wall is a rigid body without a physics`);
      bodies.push(on);
      moveOf.push((sp) => { const a = vec(sp, s.start, 'start'), d = vec(sp, s.move, 'move'); return [a[0] + d[0], a[1] + d[1]]; });
    } else if (b.type === 'fixed') for (const c of [0, 1]) { holds.push({ id: b.id, nodes: bcNodes(m, b.select), component: c }); holdOf.push(() => 0); }
    else if (b.type === 'roller') {
      const d = rollerDirection(m, b.select, undefined);
      if (!('axis' in d)) throw new Error(`hyperelastic: roller '${b.id}' needs a straight side along x or y`);
      holds.push({ id: b.id, nodes: bcNodes(m, b.select), component: d.axis }); holdOf.push(() => 0);
    } else if (b.type === 'displacement') for (const [c, k] of ['ux', 'uy'].entries()) {
      if (s[k] === undefined) continue;
      const nodes = bcNodes(m, b.select);
      holds.push({ id: b.id, nodes, component: c });
      holdOf.push((sp) => { const f = compileField(sp, s[k], spaceOf(m), `${b.id}.${k}`, 'space'); return typeof f === 'number' ? f : Float64Array.from(nodes, (v) => evalField(f, X.subarray(2 * v, 2 * v + 2))); });
    } else if (b.type !== 'free') throw new Error(`hyperelastic: unsupported condition '${b.type}'`);
  }
  startsOutside(m, contacts);
  const path = pathOf(ctx.study), loadAt = (sp: Spec): RubberLoad => ({ ...FRESH, moves: moveOf.map((f) => f(sp)), holds: holdOf.map((f) => f(sp)) });
  let steps: Built['steps'] = null, loads = [loadAt(spec)], shown = [''];
  if (path) {
    const no = pathReasons(spec, ctx.study);
    if (no.length) throw new Error(`hyperelastic: ${no.join('; ')}`);
    const unit = unitOf(path.values[0]), scale = parseUnit(unit).factor, scope = specScope(spec);
    const si = path.values.map((v) => { const r = resolveQuantity(v, scope); if (r.na) throw new Error(`hyperelastic: a value of the path of study '${ctx.study.id}' is N/A`); return r.si; });
    steps = { name: path.param, unit, values: si.map((v) => Number((v / scale).toPrecision(14))) };
    loads = path.values.map((v) => loadAt({ ...spec, params: { ...spec.params, [path.param]: v } } as Spec));
    shown = steps.values.map((v) => `${path.param} = ${v}${unit === '1' ? '' : ` ${unit}`}`);
  }
  return { problem: { mesh: m, cells: Int32Array.from(cells), law: { c10: values.C10!, c01: values.C01!, K: values.bulk_modulus! }, contacts, holds, loads, names: shown.map((s) => s || 'the load') }, bodies, steps, ids: [...new Set(holds.map((h) => h.id))] };
}
/** Number of bodies of the cells that hang together. */
function pieces(m: RunContext['mesh'], cells: readonly number[]): number {
  const k = NPC[m.cells.type], up = new Map<number, number>(), root = (v: number): number => { let r = v; while (up.get(r)! !== r) { up.set(r, up.get(up.get(r)!)!); r = up.get(r)!; } return r; };
  let n = 0;
  for (const c of cells) for (let a = 0; a < k; a++) { const v = m.cells.conn[k * c + a]!; if (!up.has(v)) { up.set(v, v); n++; } const r = root(v), s = root(m.cells.conn[k * c]!); if (r !== s) { up.set(r, s); n--; } }
  return n;
}
/** A wall that stands inside the rubber at the start would push it out in one jump before the first step. */
function startsOutside(m: RunContext['mesh'], contacts: readonly RubberContact[]): void {
  const X = m.nodes, size = X.reduce((a, v) => Math.max(a, Math.abs(v)), 0), at: Near = { g: 0, s: 0, chain: 0, gx: 0, gy: 0, sx: 0, sy: 0, hg: [0, 0, 0], hs: [0, 0, 0] };
  for (const c of contacts) {
    const [x, y] = c.start ?? [0, 0];
    let deep = 0;
    for (const v of bcNodes(m, c.select)) deep = Math.max(deep, -nearest(c.wall, X[2 * v]! - x, X[2 * v + 1]! - y, at).g);
    if (deep > 1e-6 * size) throw new Error(`hyperelastic: the rubber starts ${(deep * 1e3).toPrecision(3)} mm inside the wall of contact '${c.id}'. Change 'start' or the drawing so that they only touch, and press with 'move'`);
  }
}
function unitOf(v: unknown): string {
  if (v && typeof v === 'object' && typeof (v as { unit?: unknown }).unit === 'string') return (v as { unit: string }).unit;
  const m = typeof v === 'string' ? /^\s*[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?\s*(\S.*)?$/.exec(v) : null;
  return m?.[1]?.trim() || '1';
}

export async function solveRubber(b: Built, o: { spec?: unknown; thickness?: number; signal?: AbortSignal; progress?: RunContext['progress'] } = {}): Promise<Solution & { notes: string[] }> {
  const timer = new StageTimer(), p = b.problem, m = p.mesh, nn = nNodes(m), notes: string[] = [], n = p.loads.length;
  if (o.signal) p.signal = o.signal;
  p.progress = (f, text) => o.progress?.('solve', f, text, { of: n });
  const s = timer.time('assemble', () => new RubberSolver(p)), fields: FieldData[] = [], scalars: Solution['scalars'] = {};
  const stepUnit = b.steps?.unit ?? '1', kind = { kind: 'param' as const, unit: stepUnit, name: b.steps?.name ?? 'path', values: b.steps?.values ?? [] };
  const t = o.thickness ?? 1, N = o.thickness === undefined ? 'N/m' : 'N';
  // smallest edge of each contact side, to tell a contact that the mesh cannot resolve
  const edge = p.contacts.map((c) => { const k = NPC[m.facets.type], fs = facetsOn(m, c.select); let l = Infinity; for (const f of fs) { const a = m.facets.conn[k * f]!, e = m.facets.conn[k * f + 1]!; l = Math.min(l, Math.hypot(m.nodes[2 * a]! - m.nodes[2 * e]!, m.nodes[2 * a + 1]! - m.nodes[2 * e + 1]!)); } return l; });
  const inBody = (on: Set<number>): Int32Array => { const k = NPC[m.cells.type], out = new Set<number>(); m.cells.domain.forEach((d, c) => { if (on.has(d)) for (let a = 0; a < k; a++) out.add(m.cells.conn[k * c + a]!); }); return Int32Array.from(out); };
  const bodyNodes = b.bodies.map(inBody), few = new Map<string, string[]>();
  let k = 0, residual = 0, halved = 0;
  const run = s.run();
  for (;;) {
    checkAbort(o.signal);
    const next = timer.time('solve', () => run.next());
    if (next.done) break;
    const r = next.value, step = b.steps ? { step: k } : {}, end = n > 1 ? `_${k}` : '';
    residual = Math.max(residual, r.residual); if (r.parts > 1) halved++;
    timer.time('post', () => {
      const put = (name: string, v: number, unit: string): void => { scalars[`${name}${end}`] = scalar(v, unit); };
      const u = r.u.slice(), sig = s.cells.nodalStress(r.u, r.inner), one = (f: (v: number) => number): Float64Array => Float64Array.from({ ...FRESH, length: nn }, (_, v) => (Number.isNaN(sig[4 * v]!) ? NaN : f(v)));
      // the walls move as they are
      b.bodies.forEach((_, c) => { for (const v of bodyNodes[c]!) { u[2 * v] = p.loads[k]!.moves[c]![0]; u[2 * v + 1] = p.loads[k]!.moves[c]![1]; } });
      const S = (v: number, i: number): number => sig[4 * v + i]!, mises = one((v) => Math.sqrt(0.5 * ((S(v, 0) - S(v, 1)) ** 2 + (S(v, 1) - S(v, 2)) ** 2 + (S(v, 2) - S(v, 0)) ** 2) + 3 * S(v, 3) ** 2));
      const cp = one(() => 0), cf = one(() => 0);
      let umax = 0, mmax = 0;
      for (let v = 0; v < nn; v++) if (!Number.isNaN(mises[v]!)) { umax = Math.max(umax, Math.hypot(r.u[2 * v]!, r.u[2 * v + 1]!)); mmax = Math.max(mmax, mises[v]!); }
      r.contacts.forEach((c, i) => {
        c.nodes.forEach((v, j) => { cp[v]! += c.pressure[j]!; cf[v]! += c.shear[j]!; });
        put(`Fx_${c.id}`, c.force[0] * t, N); put(`Fy_${c.id}`, c.force[1] * t, N); put(`width_${c.id}`, c.width, 'm'); put(`pmax_${c.id}`, c.peak, 'Pa');
        if (c.peak > 0 && c.width < FEW_EDGES * edge[i]!) few.set(c.id, [...(few.get(c.id) ?? []), p.names![k]!]);
      });
      for (const id of b.ids) p.holds.forEach((h, i) => { if (h.id === id) put(`R${'xy'[h.component]}_${id}`, r.reactions[i]! * t, N); });
      put('u_max', umax, 'm'); put('mises_max', mmax, 'Pa');
      const F = (name: string, unit: string, data: Float64Array, components: 1 | 2 = 1): void => { fields.push({ ...FRESH, name, unit, space: 'H1P2', components, data, ...step }); };
      F('u', 'm', u, 2); F('normu', 'm', Float64Array.from({ ...FRESH, length: nn }, (_, v) => Math.hypot(u[2 * v]!, u[2 * v + 1]!)));
      F('sxx', 'Pa', one((v) => S(v, 0))); F('syy', 'Pa', one((v) => S(v, 1))); F('szz', 'Pa', one((v) => S(v, 2))); F('sxy', 'Pa', one((v) => S(v, 3)));
      F('mises', 'Pa', mises); F('pressure', 'Pa', one((v) => -(S(v, 0) + S(v, 1) + S(v, 2)) / 3)); F('contact_pressure', 'Pa', cp); F('contact_friction', 'Pa', cf);
    });
    tellStep(o.progress, kind, k, scalars);
    k++;
    // let messages out and a stop in between two steps
    await new Promise((done) => setTimeout(done, 0));
  }
  for (const [id, at] of few) notes.push(`hyperelastic: contact '${id}' is narrower than ${FEW_EDGES} edges of the mesh at ${at[0]}${at.length > 1 ? ` and ${at.length - 1} more steps` : ''}; force, width and pressure there depend on the mesh. Refine the side of the rubber`);
  if (halved) notes.push(`hyperelastic: ${halved} of ${n} steps had to be solved in smaller parts`);
  if (p.contacts.some((c) => c.friction > 0)) notes.push('hyperelastic: friction depends on the way the load is applied; compare with a path of half the steps in between');
  const sol = await makeSolution({
    mesh: m, ...(o.spec !== undefined ? { spec: o.spec } : { problemDigest: { ...FRESH, physics: 'hyperelastic', n } }), fields, scalars, timer,
    ...(b.steps ? { steps: { kind: 'param' as const, values: Float64Array.from(b.steps.values), unit: b.steps.unit, name: b.steps.name } } : {}),
    stats: { ...FRESH, dof: s.dof, nnz: s.pat.nnz, solver: 'Newton, direct LDL^T', iterations: s.newton, residual },
  });
  attachMesh(sol, m);
  return Object.assign(sol, { notes });
}

export const hyperelasticModule: PhysicsModule = {
  type: 'hyperelastic', dims: ['2d'],
  readiness(spec, physicsId, study) {
    const reasons: string[] = [];
    try {
      const s = spec as Spec, ph = physicsNode(s, physicsId);
      if (!(ph.bcs ?? []).some((b) => b.type !== 'free')) reasons.push('nothing touches or holds the rubber: add a contact, a displacement or a fixed side');
      const own = new Set((ph.bcs ?? []).flatMap((b) => (b.type === 'contact' ? ((b.settings as { wall?: string[] } | undefined)?.wall ?? []).filter((w) => b.select.includes(w)) : [])));
      if (own.size) reasons.push(`contact: ${[...own].join(', ')} stands as rubber and as wall; the rubber cannot touch itself`);
      for (const st of study ? [study] : (s.studies ?? []).filter((x) => x.type === 'stationary' && (x.physics ?? []).includes(physicsId))) reasons.push(...pathReasons(s, st as StudyNode));
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx) {
    const t = physicsNode(ctx.spec, ctx.physicsId).settings?.thickness;
    ctx.progress('assemble', 0);
    return solveRubber(rubberFromContext(ctx), { spec: ctx.spec, signal: ctx.signal, progress: ctx.progress, ...(t !== undefined ? { ...FRESH, thickness: q(ctx.spec, t, `${ctx.physicsId}.thickness`) } : {}) });
  },
};
