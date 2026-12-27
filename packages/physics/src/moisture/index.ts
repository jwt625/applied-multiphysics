// SPDX-License-Identifier: GPL-3.0-or-later
// Moisture diffusion (C4 type 'moisture', DevLog-073): unknown w = C / S with S the saturated concentration C_sat of each
// material, S dw/dt = div(D S grad w). w is continuous across material interfaces, the concentration C = S w jumps by the
// ratio of S. The algebra is that of heat (k = D S, rho cp = S, T = w, convection with h S), so this module rewrites its
// run context in those terms and calls the heat module; it holds no solver. Domains outside the selection (metal, silicon)
// take no moisture: their interfaces are sealed by the natural condition.
// Valid for S constant in time: with S(t) a term w dS/dt appears. Inputs that would need it are refused.

import type { Mesh, PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { heatProblemFromContext, solveHeat } from '../heat/index.ts';
import { NPC, cellMask, facetsOn, nCells, nNodes, nodeXYZ } from '../common/mesh.ts';
import { compileField, dependsOnTime, evalField, spaceOf } from '../common/field.ts';
import { assembleCells } from '../common/scalar.ts';
import { attachMesh, scalar } from '../common/solution.ts';
import { bcsOf, cellProps, physicsNode, q as qty, specReadiness, type BcLike } from '../common/ctx.ts';
import { frontNotes, type Exposed } from './front.ts';

type StageValue = { material: string; D_moisture: unknown; C_sat: unknown };
export interface MoistureSettings { w0?: unknown; values?: StageValue[] }
const settingsOf = (spec: Spec, id: string): MoistureSettings => (physicsNode(spec, id) as { settings?: MoistureSettings }).settings ?? {};

/** Element values of C kept per stored step up to this size, above it only for the last step. */
const MAX_C_BYTES = 128 * 2 ** 20;
/** A temperature counts as uniform and constant within this relative spread. */
const T_SPREAD = 1e-6;

/** D (m^2/s) and S = C_sat (kg/m^3) per mesh cell of a moisture physics; `values` of the physics replace those of the materials. */
export function moistureCells(ctx: RunContext): { mask: Uint8Array; D: Float64Array; S: Float64Array } {
  const spec = ctx.spec, given = settingsOf(spec, ctx.physicsId).values;
  let c = ctx;
  if (given) {
    const materials: RunContext['materials'] = Object.fromEntries((spec.materials ?? []).map((m) => [m.id, {}]));   // a material left out of the list has no value: an error below
    for (const [i, v] of given.entries()) {
      if (!materials[v.material]) throw new Error(`moisture: values[${i}] names the material '${v.material}', which the model does not have`);
      if ('D_moisture' in materials[v.material]!) throw new Error(`moisture: values lists the material '${v.material}' twice`);
      materials[v.material] = { D_moisture: qty(spec, v.D_moisture, `values[${i}].D_moisture`), C_sat: qty(spec, v.C_sat, `values[${i}].C_sat`) };
    }
    c = { ...ctx, materials };
  }
  let r: ReturnType<typeof cellProps>;
  try { r = cellProps(c, ['D_moisture', 'C_sat']); } catch (e) {
    throw new Error(`moisture '${ctx.physicsId}': ${(e as Error).message}${given ? '. Settings.values must list every material of this physics' : ''}. A domain that takes no moisture (metal, silicon) is left out of the selection`);
  }
  const D = r.values.D_moisture!, S = r.values.C_sat!;
  for (let e = 0; e < S.length; e++) if (r.mask[e] && !(S[e]! > 0 && D[e]! > 0)) {
    throw new Error(`moisture '${ctx.physicsId}': C_sat = ${S[e]} kg/m^3 and D_moisture = ${D[e]} m^2/s in ${ctx.mesh.entities.domains[ctx.mesh.cells.domain[e]!]!.id}; both must be positive. Leave a domain that takes no moisture out of the selection: its interfaces are then sealed`);
  }
  return { mask: r.mask, D, S };
}

/** One temperature per run: D and C_sat are read once per material. */
function oneTemperature(ctx: RunContext): void {
  const m = ctx.mesh, mask = cellMask(m, physicsNode(ctx.spec, ctx.physicsId).select), seen = new Map<number, string>();
  for (const mat of ctx.spec.materials ?? []) {
    if (mat.T === undefined || !cellMask(m, mat.select).some((v, e) => v && mask[e])) continue;
    seen.set(qty(ctx.spec, mat.T, `materials.${mat.id}.T`), mat.id);
  }
  if (seen.size > 1) throw new Error(`moisture '${ctx.physicsId}': its materials state different temperatures (${[...seen].map(([T, id]) => `${id} ${T} K`).join(', ')}). D_moisture and C_sat hold at one temperature per run: state the same T`);
}

/** Moisture cells that hold all nodes of a facet (one at a surface, two inside, none elsewhere). */
function cellsAt(m: Mesh, mask: Uint8Array, facets: readonly number[]): Map<number, number[]> {
  const kf = NPC[m.facets.type], k = NPC[m.cells.type], conn = m.cells.conn, at = new Map<number, number[]>();
  for (const f of facets) for (let a = 0; a < kf; a++) at.set(m.facets.conn[kf * f + a]!, []);
  for (let e = 0; e < mask.length; e++) if (mask[e]) for (let a = 0; a < k; a++) at.get(conn[k * e + a]!)?.push(e);
  return new Map(facets.map((f) => {
    let c = at.get(m.facets.conn[kf * f]!)!;
    for (let a = 1; a < kf; a++) { const o = new Set(at.get(m.facets.conn[kf * f + a]!)!); c = c.filter((e) => o.has(e)); }
    return [f, c];
  }));
}

/** The heat conditions of the moisture conditions; surface transfer is split by the C_sat below the surface (new boundary ids). */
function heatConditions(ctx: RunContext, mask: Uint8Array, S: Float64Array): { mesh: Mesh; bcs: BcLike[]; exposed: Exposed[] } {
  const m = ctx.mesh, bcs: BcLike[] = [], exposed: Exposed[] = [], owner = new Map<number, string>();
  const boundary = Int32Array.from(m.facets.boundary), boundaries = [...m.entities.boundaries];
  for (const b of bcsOf(ctx.spec, ctx.physicsId)) {
    const s = b.settings ?? {}, facets = facetsOn(m, b.select), at = cellsAt(m, mask, facets);
    const touched = new Map<number, boolean>();
    for (const f of facets) { const i = m.facets.boundary[f]!; touched.set(i, (touched.get(i) ?? false) || at.get(f)!.length > 0); }
    const idle = [...touched].filter(([, t]) => !t).map(([i]) => `'${m.entities.boundaries[i]!.id}'`);
    if (idle.length && b.type !== 'sealed') throw new Error(`moisture: condition '${b.id}' (${b.type}) acts on ${idle.join(', ')}, which touches no domain of '${ctx.physicsId}' and would have no effect. Remove it from the selection`);
    for (const f of facets) {
      if (owner.has(f)) throw new Error(`moisture: conditions '${owner.get(f)}' and '${b.id}' act on the same surface '${m.entities.boundaries[m.facets.boundary[f]!]!.id}'. Keep one`);
      owner.set(f, b.id);
    }
    if (b.type !== 'sealed') exposed.push({ bc: b, facets, cells: at });
    if (b.type === 'saturation') bcs.push({ id: b.id, type: 'temperature', select: b.select, settings: { T: s.w } });
    else if (b.type === 'sealed') bcs.push({ id: b.id, type: 'insulation', select: b.select });
    else if (b.type === 'surface-transfer') {
      const h = qty(ctx.spec, s.h, `${b.id}.h`), parts = new Map<number, number>();   // C_sat -> boundary index
      for (const f of facets) {
        const c = at.get(f)!;
        if (!c.length) continue;
        if (c.length > 1) throw new Error(`moisture: surface-transfer '${b.id}' acts on '${m.entities.boundaries[m.facets.boundary[f]!]!.id}', which lies between two moisture domains. Select outer surfaces only`);
        const Sf = S[c[0]!]!;
        let i = parts.get(Sf);
        if (i === undefined) { i = boundaries.length; boundaries.push({ id: `bnd:moisture-transfer.${b.id}.${parts.size}` }); parts.set(Sf, i); }
        boundary[f] = i;
      }
      for (const [Sf, i] of parts) bcs.push({ id: b.id, type: 'convection', select: [boundaries[i]!.id], settings: { h: { value: h * Sf, unit: 'W/(m^2*K)' }, T_ext: s.w_ext } });
    } else throw new Error(`moisture: unsupported condition type '${b.type}' (saturation, sealed, surface-transfer)`);
  }
  return { mesh: { ...m, facets: { ...m.facets, boundary }, entities: { ...m.entities, boundaries } }, bcs, exposed };
}

/** What the heat module says, in the words of this physics. */
const reword = (msg: string): string => (/nothing fixes the temperature/.test(msg)
  ? 'moisture: nothing fixes w: no saturation or surface-transfer condition touches a moisture domain. A steady study then has no unique solution. Add one of these conditions, or use a time study'
  : msg.replace(/^heat: /, 'moisture: '));

async function run(ctx: RunContext): Promise<Solution> {
  const { spec, mesh: m, physicsId } = ctx, st = settingsOf(spec, physicsId), time = ctx.study.type === 'time';
  oneTemperature(ctx);
  const { mask, D, S } = moistureCells(ctx), hc = heatConditions(ctx, mask, S);
  // the same model in the terms of the heat module, one material per mesh domain (D and S are constant in a domain)
  const nD = m.entities.domains.length, dom: Array<{ k: number; rho: number; cp: number } | undefined> = new Array(nD);
  for (let e = 0; e < mask.length; e++) if (mask[e]) dom[m.cells.domain[e]!] ??= { k: D[e]! * S[e]!, rho: S[e]!, cp: 1 };
  const used = dom.flatMap((v, i) => (v ? [{ id: `d${i}`, dom: m.entities.domains[i]!.id, v }] : []));
  // domains get plain ids of their own, so that a selection names exactly one of them
  const mesh: Mesh = { ...hc.mesh, entities: { ...hc.mesh.entities, domains: m.entities.domains.map((_, i) => ({ id: `dom:d${i}` })) } };
  const node = { ...physicsNode(spec, physicsId), type: 'heat', select: used.map((u) => `dom:${u.id}`), settings: st.w0 === undefined ? {} : { T0: st.w0 }, bcs: hc.bcs };
  const heat = {
    ...ctx, mesh, inputs: [],
    spec: { ...spec, materials: used.map((u) => ({ id: u.id, override: {}, select: [`dom:${u.id}`] })), physics: [node], couplings: [] } as unknown as Spec,
    materials: Object.fromEntries(used.map((u) => [u.id, u.v])),
  } as RunContext;
  let sol: Awaited<ReturnType<typeof solveHeat>>;
  try { sol = await solveHeat({ ...heatProblemFromContext(heat), spec }); } catch (e) { throw new Error(reword((e as Error).message)); }

  // ---- w, C = S w and the mass, from the nodal w
  const t0 = performance.now(), k = NPC[m.cells.type], nc = nCells(m), nn = nNodes(m), conn = m.cells.conn, axi = !!m.axisym;
  const weights = assembleCells(m, { mask, weight: axi ? 'r' : 'none', f: S }).F!, turn = axi ? 2 * Math.PI : 1;   // integral of S N_a
  const inside = new Uint8Array(nn), count = new Float64Array(nn), Smean = new Float64Array(nn);
  const group = new Int32Array(nc), groups = new Map<number, number>();
  for (let e = 0; e < nc; e++) {
    const Se = mask[e] ? S[e]! : 0;   // sealed domains: a group of their own with C = 0
    let g = groups.get(Se); if (g === undefined) { g = groups.size; groups.set(Se, g); }
    group[e] = g;
    if (mask[e]) for (let a = 0; a < k; a++) { const v = conn[k * e + a]!; inside[v] = 1; count[v]!++; Smean[v]! += Se; }
  }
  for (let v = 0; v < nn; v++) if (count[v]) Smean[v]! /= count[v]!;
  const W = sol.fields.filter((f) => f.name === 'T'), every = W.length * nc * k * 8 <= MAX_C_BYTES, notes: string[] = [];
  const massOf = (w: Float64Array): number => { let s = 0; for (let v = 0; v < nn; v++) s += weights[v]! * w[v]!; return s * turn; };
  const fields: Solution['fields'] = [], stored: Float64Array[] = [];
  W.forEach((f, i) => {
    const w = Float64Array.from(f.data, (v, n) => (inside[n] ? v : 0)), step = f.step === undefined ? {} : { step: f.step };
    fields.push({ name: 'w', unit: '1', space: f.space, components: 1, data: w, ...step });
    stored.push(w);
    if (!every && i < W.length - 1) return;
    const el = new Float64Array(nc * k);
    for (let e = 0; e < nc; e++) if (mask[e]) for (let a = 0; a < k; a++) el[k * e + a] = S[e]! * w[conn[k * e + a]!]!;
    fields.push({ name: 'C', unit: 'kg/m^3', space: f.space, components: 1, data: Float64Array.from(w, (v, n) => v * Smean[n]!), elementNodal: el, cellGroup: group, ...step });
  });
  if (!every) notes.push(`moisture '${physicsId}': the concentration C is stored for the last time only, because all ${W.length} stored times would take ${Math.round((W.length * nc * k * 8) / 2 ** 20)} MB. Multiply w by C_sat for other times, or store fewer times (study setting output)`);
  // growing steps that miss a change of a condition, or that have no longest step (heat/index.ts)
  notes.push(...(sol.notes ?? []).filter((n) => /growing time steps/.test(n)).map((n) => n.replace('The temperature can', 'w can')));
  notes.push(...frontNotes(ctx, { exposed: hc.exposed, D, inside, w0: st.w0, times: time ? sol.steps!.values : null, w: stored }));
  if (!time && st.w0 !== undefined) notes.push(`moisture '${physicsId}': w0 is not used in a steady study`);
  const last = W[W.length - 1]!.data, unit = m.dim === 2 && !axi ? 'kg/m' : 'kg';
  let wMax = -Infinity, wMin = Infinity, full = 0;
  for (let v = 0; v < nn; v++) { full += weights[v]!; if (inside[v]) { wMax = Math.max(wMax, last[v]!); wMin = Math.min(wMin, last[v]!); } }
  const out: Solution & { notes?: string[] } = {
    meshHash: sol.meshHash, fields, ...(sol.steps ? { steps: sol.steps } : {}),
    scalars: { mass: scalar(massOf(last), unit), mass_full: scalar(full * turn, unit), w_max: scalar(wMax, '1'), w_min: scalar(wMin, '1') },
    stats: sol.stats, timing: { ...sol.timing, post: (sol.timing.post ?? 0) + performance.now() - t0 }, run: sol.run, ...(notes.length ? { notes } : {}),
  };
  attachMesh(out, m);
  return out;
}

/** Stop when a heat physics solved next to a moisture physics gives a temperature that is not uniform and constant. */
export function requireOneTemperature(spec: Spec, m: Mesh, solved: ReadonlyArray<{ id: string; sol: Solution }>): void {
  const typeOf = (id: string) => (spec.physics ?? []).find((p) => p.id === id)?.type;
  for (const w of solved) if (typeOf(w.id) === 'moisture') {
    const k = NPC[m.cells.type], wet = cellMask(m, physicsNode(spec, w.id).select);
    for (const h of solved) if (typeOf(h.id) === 'heat') {
      const hot = cellMask(m, physicsNode(spec, h.id).select), nodes = new Set<number>();
      for (let e = 0; e < wet.length; e++) if (wet[e] && hot[e]) for (let a = 0; a < k; a++) nodes.add(m.cells.conn[k * e + a]!);
      let lo = Infinity, hi = -Infinity;
      for (const f of h.sol.fields) if (f.name === 'T') for (const v of nodes) { lo = Math.min(lo, f.data[v]!); hi = Math.max(hi, f.data[v]!); }
      if (h.sol.steps) {   // times that are not stored: the start, and inputs that change
        const node = physicsNode(spec, h.id) as { settings?: { T0?: unknown }; bcs?: BcLike[] }, sp = spaceOf(m), T0 = compileField(spec, node.settings?.T0, sp, 'settings.T0', 'space');
        for (const v of nodes) { const T = evalField(T0, nodeXYZ(m, v)); lo = Math.min(lo, T); hi = Math.max(hi, T); }
        for (const b of node.bcs ?? []) for (const [key, x] of Object.entries(b.settings ?? {})) if (dependsOnTime(compileField(spec, x, sp, `${b.id}.${key}`))) throw new Error(`moisture '${w.id}': condition '${b.id}' of the heat physics '${h.id}' changes with time. D_moisture and C_sat are taken at one temperature per run. Hold one uniform temperature, or solve the two in separate studies`);
      }
      if (hi - lo > T_SPREAD * Math.abs(hi)) throw new Error(`moisture '${w.id}': the heat physics '${h.id}' gives temperatures from ${Number(lo.toPrecision(6))} to ${Number(hi.toPrecision(6))} K in its domains during this run. D_moisture and C_sat are taken at one temperature, and a C_sat that changes needs a term this solver does not have. Hold one uniform temperature, or solve the two in separate studies`);
      for (const mat of spec.materials ?? []) if (mat.T !== undefined && nodes.size && cellMask(m, mat.select).some((v, e) => v && wet[e] && hot[e])) {
        const T = qty(spec, mat.T, `materials.${mat.id}.T`);
        if (Math.abs(T - hi) > T_SPREAD * hi) throw new Error(`moisture '${w.id}': material '${mat.id}' states ${T} K, the heat physics '${h.id}' gives ${Number(hi.toPrecision(6))} K. D_moisture and C_sat must hold at the temperature of the run`);
      }
    }
  }
}

export const moistureModule: PhysicsModule = {
  type: 'moisture',
  dims: ['2d', '2d-axisym', '3d'],
  readiness(spec, physicsId) {
    const reasons: string[] = [];
    try {
      const ph = physicsNode(spec as Spec, physicsId), s = settingsOf(spec as Spec, physicsId);
      if (!ph.select?.length) reasons.push('physics has no domain selection');
      if (!s.values) reasons.push(...specReadiness(spec as Spec, physicsId, { props: ['D_moisture', 'C_sat'] }));
      for (const b of ph.bcs ?? []) if (!['saturation', 'sealed', 'surface-transfer'].includes(b.type)) reasons.push(`unsupported condition '${b.type}'`);
      for (const st of ((spec as Spec).studies ?? []) as Array<{ id: string; type: string; physics?: string[]; settings?: { method?: string } }>) {
        if (st.physics && !st.physics.includes(physicsId)) continue;
        if (st.type === 'time' && s.w0 === undefined) reasons.push(`physics.${physicsId}.settings.w0 is required by the time study '${st.id}' (w at the start; 0 = dry)`);
        if (st.type === 'time' && st.settings?.method === 'generalized-alpha') reasons.push(`study '${st.id}': generalized-alpha is not implemented for moisture (bdf1, bdf2, crank-nicolson)`);
        if (!['time', 'stationary', 'parametric'].includes(st.type)) reasons.push(`study '${st.id}': moisture is solved in stationary and time studies, not in '${st.type}'`);
      }
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx) {
    ctx.progress('assemble', 0);
    const s = await run(ctx);
    ctx.progress('done', 1);
    return s;
  },
};
