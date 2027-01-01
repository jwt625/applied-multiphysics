// SPDX-License-Identifier: GPL-3.0-or-later
// prepareRun: amp-spec/0 model (+ optional eval case) -> C4 RunContext (validated spec, mesh at a level, resolved
// materials, study). L8 harness hook (DevLog-009 contract request 2; CONTRACTS-v0 changelog). Accepts the harness form
// prepareRun({case, spec, physicsId, level, hFactor, signal, library}) and the form prepareRun(spec, caseCtx).
// Mesh levels (Follow-up 2): hFactor = 2^-k gives a NESTED sequence: the hFactor = 1 mesh refined k times by
// @amp/mesh refineUniform (new boundary nodes on the exact curves / cylinder), so Richardson sees a fixed refinement
// ratio 2. Other hFactors re-mesh with hmax, hmin, refine.h and grading scaled by hFactor (non-nested; noted).
// 3D layer stacks (extrude, mixed boxes / z cylinders; DevLog-044) mesh as tet4 / tet10 with nested levels too.
// Materials: override values; `ref: materials/<id>` through an injected library (`library`, the @amp/materials Library
// shape; in Node the default library is loaded lazily when none is given); N/A values are filled from the eval
// case's `materials` block when it names the property, and written into the returned spec (notes say so). No property
// is defaulted. The context carries `timing` (validate, geometry_mesh, materials, ms) and `notes`.
// Optical binding (DevLog-046): em-modes `loss` reads library kappa and `dispersion` library dn/dlambda (with
// provenance notes) at the mode wavelength; emw-2d reads its properties at lambda = c0 / f of a single-frequency study.
// Material temperature (DevLog-058): library tables / fits of a `ref:` material are evaluated at the material node's
// `T` when given, else at the run temperature `T` of the caller (CaseCtx.T), else without a temperature (T-dependent
// leaves then fail with a note, as before). The thermo-optic coupling Tref still sets the dndT temperature.

import type { SweepStore } from './em3d/keep.ts';
import { share } from './common/parts.ts';
import { libraryReason, type MissingValues } from './common/missing.ts';
import { FRESH } from '@amp/spec/fresh';
import type { Mesh, RunContext, Spec, StudyNode } from '@amp/spec/types';
import { asWhole, activeData, validateSpec, resolveParams, resolveQuantity } from '@amp/spec';
import { sideNotes } from './common/side-gaps.ts';
import { meshFromSpec } from '@amp/mesh/spec';
import { refineUniform, cylinderSideProjector, stackProjector, stackQuality, revolveProjector, periodicSelections } from '@amp/mesh';
import { addSolidNames } from '@amp/geom';
import { makeResolver, geometryFromSpec, isStack3D, solidShapes } from '@amp/geom/spec';
import { physicsRegistry } from './registrations.ts';
import { boxMesh } from './common/mesh.ts';
import { hexToTet10 } from './elastic/hex2tet.ts';
import { crystalMaterials } from './elastic/crystal.ts';
import { COUPLING_NEEDS } from './couplings/index.ts';
import { selectEntities } from './common/mesh.ts';
import { semiMaterials, type SemiMaterials } from './semi/materials.ts';
import { dispersion, type Library } from '@amp/materials';
import { solvedStudy } from './studies.ts';
import { heatConductivity, type ConductivityLibrary } from './heat/library.ts';

const NEEDS: Record<string, string[]> = {
  heat: ['k', 'rho', 'cp'], elastic: ['E', 'nu', 'alpha'], electrostatics: ['eps_r'], magnetostatics: ['mu_r'],
  'em-modes': ['n', 'eps_r'], emw: ['eps_r', 'tan_delta', 'mu_r'], 'emw-axisym': ['eps_r', 'mu_r'], acoustics: ['c', 'rho'],
  currents: ['sigma'], semiconductor: ['eps_r'], moisture: ['D_moisture', 'C_sat'], hyperelastic: ['C10', 'C01', 'bulk_modulus'],
  // emw-2d (DevLog-042 R2): every property optional; the module needs eps_r or n per domain (eps_r wins when both)
  'emw-2d': ['eps_r', 'tan_delta', 'mu_r', 'n', 'kappa'],
};
/** Properties of a physics type that may be absent without a note (the module checks what it needs). */
const OPTIONAL: Record<string, string[]> = { 'emw-2d': ['eps_r', 'tan_delta', 'mu_r', 'n', 'kappa'] };
/** Vacuum speed of light, m/s (exact, SI 2019). */
const C0 = 299792458;
/** Case-file property names per spec property (the eval cases use 'c' for the specific heat in heat cases). */
const CASE_ALIAS: Record<string, Record<string, string[]>> = { heat: { cp: ['cp', 'c'] } };

/** Library evaluation options prepareRun passes (a subset of @amp/materials EvalOptions). */
export interface MaterialEvalOptions { T?: number; lambda?: number; f?: number; component?: string; alternative?: string; extrapolate?: boolean }
/**
 * The part of the @amp/materials Library that prepareRun uses (inject it in the browser). `get` is needed only for
 * library dispersion (em-modes settings.dispersion: @amp/materials dispersion() reads the leaf form); a library
 * without it resolves every other property as before and notes that dn/dlambda is unavailable.
 */
export interface MaterialLibrary {
  getProperty(id: string, prop: string, o?: MaterialEvalOptions): { value: number | Record<string, number> };
  get?(id: string): unknown;
}

export interface CaseCtx {
  case?: Record<string, unknown>; physicsId?: string; level?: number; hFactor?: number; signal?: AbortSignal;
  /** time-step factor of this level (L8 convergence.dt_with_h: hFactor^(space_order / time_order)) */
  dtFactor?: number;
  /** run temperature for T-dependent material tables (K); a material node `T` takes precedence for its material */
  T?: number;
  library?: MaterialLibrary | null;
  /** false: the caller already set the slices of extruded layers for this hFactor (a reproduction hook that scales them) */
  scaleSlices?: boolean;
  /** library Pockels coefficients outside their stated wavelength: 'stop' (default) or 'note' (setups written before 2026-12-26) */
  pockelsOutsideRange?: 'stop' | 'note';
  /** study to prepare (default: the first study of the physics, or the eval case's study type) */
  studyId?: string;
  /** of a parametric sweep: what its points can hand on (em3d/keep.ts) */
  store?: SweepStore;
}
export interface PrepareArgs extends CaseCtx { spec: Record<string, unknown> }
/** Material table bound at another vacuum wavelength (see Prepared.materialsAt). */
export type MaterialTable = Record<string, Record<string, number>>;
export interface Prepared extends RunContext {
  store?: SweepStore;
  notes: string[]; timing: Record<string, number>;
  /**
   * Per-wavelength material evaluation for multi-frequency studies (DevLog-046 O1, DevLog-048 B7): the material table
   * bound exactly as `materials`, but with every wavelength-dependent library property (n, kappa, dndT, and the
   * em-modes dispersion slopes) evaluated at the vacuum wavelength `lambda` (m). Overrides are unchanged. Results are
   * cached per lambda; notes of the evaluation (library ranges, provenance) go to `notes` when an array is passed.
   * Throws only for an invalid lambda; a property outside the library range is left out with a note, like prepareRun.
   */
  materialsAt(lambda: number, notes?: string[]): MaterialTable;
  /** Temperature and laws per material, only when a semiconductor physics is solved. */
  semiMaterials?: SemiMaterials;
  /** Library index at temperature T (K) by material id, at the mode wavelength; only for a thermo-optic coupling. */
  indexAtT?: Record<string, (T: number) => number>;
}

let nodeLibrary: MaterialLibrary | null | undefined;
async function defaultLibrary(): Promise<MaterialLibrary | null> {
  if (nodeLibrary !== undefined) return nodeLibrary;
  const isNode = typeof (globalThis as { process?: { versions?: { node?: string } } }).process?.versions?.node === 'string';
  if (!isNode) return (nodeLibrary = null);
  try {
    const spec = '@amp/materials/node';   // not a static import: browsers inject `library` instead
    nodeLibrary = (await import(/* @vite-ignore */ spec)).defaultLibrary() as MaterialLibrary;
  } catch { nodeLibrary = null; }
  return nodeLibrary;
}

export async function prepareRun(a: PrepareArgs | Record<string, unknown>, b?: CaseCtx): Promise<Prepared> {
  // (spec, caseCtx) when a second argument is given or `a` is itself a spec; else the harness object form
  const args: PrepareArgs = b !== undefined || 'schema' in a ? { ...(b ?? {}), spec: a as Record<string, unknown> } : (a as PrepareArgs);
  const notes: string[] = [];
  const timing: Record<string, number> = {};
  const tick = <T>(k: string, f: () => T): T => { const t0 = performance.now(); try { return f(); } finally { timing[k] = (timing[k] ?? 0) + performance.now() - t0; } };
  // features and conditions that are switched off take no part, in the mesh as in the solve
  const raw = structuredClone(activeData(args.spec)) as Record<string, unknown>;
  const v = tick('validate', () => validateSpec(raw, physicsRegistry()));
  const errs = v.issues.filter((i) => i.severity !== 'notice');
  if (!v.ok || !v.spec) throw new Error(`spec invalid: ${errs.slice(0, 5).map((i) => `${i.dotted}: ${i.message}`).join('; ')}`);
  const spec = structuredClone(v.spec) as Spec;
  const phys = spec.physics ?? [];
  const ph = args.physicsId ? phys.find((p) => p.id === args.physicsId) : phys[0];
  if (!ph) throw new Error(args.physicsId ? `the model has no physics '${args.physicsId}'` : 'the model has no physics');
  const f = args.hFactor ?? 1;
  const picked = pickStudy(spec, ph.id, args.case, args.studyId);
  let study = solvedStudy(spec, picked);
  if (study !== picked) notes.push(`study '${picked.id}' is a parametric study: this run solves the study it sweeps, '${study.id}', once at the parameter values of the model`);
  // hex8 -> tet10 split only when the selected study solves an elastic physics (audit FE item 8, DevLog-031 s.9)
  const listed = (study as { physics?: string[] }).physics;
  // edge elements need tetrahedra as well
  const elasticInStudy = ph.type === 'emw' || (listed?.length ? listed.some((pid) => phys.find((p) => p.id === pid)?.type === 'elastic') : ph.type === 'elastic');
  args.store?.enter(raw, study.id);
  const newMesh = (out: string[]): Mesh => levelMesh(raw, spec, ph.type, f, out, elasticInStudy, args.scaleSlices);
  const mesh = tick('geometry_mesh', () => (args.store ? args.store.meshOf(`${ph.id} ${f} ${args.scaleSlices}`, notes, newMesh) : newMesh(notes)));
  for (const w of (mesh as Mesh & { warnings?: string[] }).warnings ?? []) notes.push(`mesh warning: ${w}`);
  const lib = args.library !== undefined ? args.library : await defaultLibrary();
  // materials for every physics the study solves (multiphysics, C11). The property list of a single physics without
  // couplings is unchanged, but a mode study evaluates library n and dndT at its wavelength (MatContext.lambda), so
  // wavelength-dependent library values can differ from the earlier lambda-free evaluation
  // a driven 3D wave (emw, frequency study) reads its materials exactly like the 2D one: eps_r or n, kappa, tan_delta at the frequency
  const driven = study.type === 'frequency' ? (t: string): string => (t === 'emw' ? 'emw-2d' : t) : (t: string): string => t;
  const types = [driven(ph.type)];
  for (const pid of (study as { physics?: string[] }).physics ?? []) {
    const t0 = phys.find((p) => p.id === pid)?.type, t = t0 && driven(t0);
    if (t && !types.includes(t)) types.push(t);
  }
  const t0 = performance.now();
  const mctx = couplingMaterialContext(spec, study, scopeOf(spec));
  const solvedNodes = [ph, ...((study as { physics?: string[] }).physics ?? []).map((pid) => phys.find((p) => p.id === pid)).filter((p): p is NonNullable<typeof p> => !!p && p !== ph)].map((n) => (driven(n.type) === n.type ? n : { ...n, type: driven(n.type) }));
  opticalMaterialContext(spec, study, solvedNodes, mesh, mctx);
  // elastic mass density only where a mass matrix is assembled (eigen study, acoustic-structure group; DevLog-031 MT R4b):
  // a stationary single-physics elastic run resolves exactly as before
  const fsi = ((spec as { couplings?: Array<{ type: string; to: string }> }).couplings ?? []).some((c) => c.type === 'acoustic-structure' && ((study as { physics?: string[] }).physics ?? []).includes(c.to));
  if (types.includes('elastic') && (study.type === 'eigen' || study.type === 'bands' || study.type === 'frequency' || fsi) && !mctx.props.includes('rho')) mctx.props.push('rho');
  if (types.includes('elastic') && study.type === 'frequency' && !mctx.optional.includes('loss_factor')) mctx.optional.push('loss_factor');
  // the stiffness tensor of a library crystal, where elasticity is asked to use it (settings.crystals, DevLog-072)
  if (solvedNodes.some((n) => n.type === 'elastic' && (n as { settings?: { crystals?: unknown } }).settings?.crystals !== undefined) && !mctx.optional.includes('C')) mctx.optional.push('C');
  mctx.nodes = solvedNodes;
  for (const n of solvedNodes) notes.push(...tick('geometry_mesh', () => sideNotes(mesh, phys.find((p) => p.id === n.id)!)));
  const piezo = new Set(((spec as { couplings?: Array<{ type: string; from: string; to: string }> }).couplings ?? []).filter((c) => c.type === 'piezoelectric' && solvedNodes.some((n) => n.id === c.to)).map((c) => c.from));
  mctx.fullStiffness = new Set(solvedNodes.filter((n) => n.type === 'elastic').flatMap((n) => { const own = crystalMaterials(spec, n.id); return (spec.materials ?? []).filter((m) => piezo.has(n.id) || own.has(m.id)).map((m) => `${n.id} ${m.id}`); }));
  mctx.pockelsNote = args.pockelsOutsideRange === 'note';
  mctx.at = studyFrequency(spec, study, solvedNodes, mctx);
  const reads: FrequencyRead[] = [], libF = atFrequency(lib, mctx.at, reads);
  const missing: MissingValues = {}, materials = resolveMaterials(spec, types, args.case, args.T, libF, notes, mctx, missing);
  if (study.type === 'frequency') for (const m of spec.materials ?? []) if (materials[m.id]!.eps_r === undefined && materials[m.id]!.n === undefined && opticalUser(m, mctx, ['emw-2d'])) {
    const no = waveMaterialReasons({ ...spec, materials: [m] }, ph.id, study, lib, args.T, true);
    if (no.length) throw new Error(no.join('; '));
  }
  opticalPermittivity(spec, study, solvedNodes, materials, libF, args.T, mctx, notes);
  lossTangents(spec, study, solvedNodes, materials, libF, args.T, mctx, notes);
  frequencyNotes(spec, materials, mctx.at, reads, notes);
  isotropicNotes(spec, solvedNodes, types, lib, args.T, mctx, materials, notes);
  const conductivityOfT = heatConductivity(spec.materials ?? [], solvedNodes, (m) => libraryOf(lib, m) as ConductivityLibrary | null, notes);
  const heatCapacityOfT = heatConductivity(spec.materials ?? [], solvedNodes, (m) => libraryOf(lib, m) as ConductivityLibrary | null, notes, 'cp');
  const unused = unusedMeshSettings(raw);
  if (unused.length) notes.push(`mesh: no effect on this 3D geometry: ${unused.map((k) => MESH_WORDS[k.replace('mesh.size.', '')] ?? k).join(', ')} (the limit for thin layers is for stacks of layers; boxes use the largest element size, the one along z, and with a refinement also the smallest size and the growth)`);
  const semi = types.includes('semiconductor')
    ? semiMaterials(spec.materials ?? [], lib, (id) => materialT((spec.materials ?? []).find((m) => m.id === id)!, scopeOf(spec), args.T, undefined, false, [])) : undefined;
  if (semi) for (let i = notes.length - 1; i >= 0; i--) if (/^materials\.[^ ]+\.T: .* has no effect \(no library reference/.test(notes[i]!)) notes.splice(i, 1);
  if (study.type === 'frequency' && ph.type === 'emw') for (let i = 0; i < notes.length; i++) notes[i] = notes[i]!.replaceAll('emw-2d', 'emw').replace('the driven 2D wave solver', 'the driven wave solver');
  timing.materials = performance.now() - t0;
  // per-wavelength tables (B7): same spec, types and context with lambda replaced; the spec's overrides already hold
  // any value filled from the eval case, so a re-evaluation reads them as overrides
  const atCache = new Map<string, { table: MaterialTable; notes: string[] }>();
  const materialsAt = (lambda: number, out?: string[]): MaterialTable => {
    if (!(typeof lambda === 'number' && Number.isFinite(lambda) && lambda > 0)) throw new Error(`materialsAt: lambda must be a positive wavelength in m, got ${lambda}`);
    // key: wavelength and run temperature (material node temperatures are part of the fixed prepared spec)
    const key = `${lambda}|${args.T ?? ''}`;
    let hit = atCache.get(key);
    if (!hit) {
      const nn: string[] = [];
      const mc2: MatContext = { ...mctx, props: [...mctx.props], optional: [...mctx.optional], lambda, lambdaFrom: 'frequency' };
      delete mc2.multiFreq; delete mc2.noWavelength;
      const libL = atFrequency(lib, { f: C0 / lambda, from: 'frequency', count: 1 });
      const table = resolveMaterials(spec, types, args.case, args.T, libL, nn, mc2, missing);
      opticalPermittivity(spec, study, solvedNodes, table, libL, args.T, mc2, nn, lambda);
      lossTangents(spec, study, solvedNodes, table, libL, args.T, mc2, nn, lambda);
      hit = { table, notes: nn.filter((x) => !x.startsWith('materials: library n / kappa of') && !MATERIAL_T_NOTE.test(x)) };
      atCache.set(key, hit);
    }
    if (out) out.push(...hit.notes);
    return structuredClone(hit.table);
  };
  if (args.dtFactor !== undefined && args.dtFactor !== 1 && study.type === 'time') study = scaleDt(spec, study, args.dtFactor, notes);
  return {
    spec, physicsId: ph.id, mesh, materials, study, notes, timing, materialsAt, missing, ...(mctx.indexAtT ? { indexAtT: mctx.indexAtT } : {}), ...(semi ? { semiMaterials: semi } : {}), ...(conductivityOfT ? { conductivityOfT } : {}), ...(heatCapacityOfT ? { heatCapacityOfT } : {}),
    ...(args.store ? { store: args.store } : {}), progress: () => {}, signal: args.signal ?? new AbortController().signal,
  };
}

// ------------------------------------------------------------------------------------------------------ meshes

/**
 * The model with every mesh size scaled by f. Slices through the thickness of extruded layers (`nz`, `dz`) follow as
 * well, rounded up like every other division of a length (DevLog-083, B2). `slices: false`: the caller set them itself.
 */
export function scaleSpecMesh(raw: Record<string, unknown>, f: number, o: { slices?: boolean; notes?: string[] } = {}): Record<string, unknown> {
  if (f === 1) return raw;
  const out = structuredClone(raw);
  const scope = resolveParams(out.params ?? {}).scope;
  const mb = (out.mesh ?? {}) as { size?: Record<string, unknown>; refine?: Array<{ h: unknown }> };
  const si = (q: unknown) => { const r = resolveQuantity(q, scope); if (r.na) throw new Error('mesh size is N/A'); return r.si; };
  if (mb.size?.hmax !== undefined) mb.size.hmax = { value: si(mb.size.hmax) * f, unit: 'm' };
  if (mb.size?.hmaxZ !== undefined) mb.size.hmaxZ = { value: si(mb.size.hmaxZ) * f, unit: 'm' };
  if (mb.size?.hmin !== undefined) mb.size.hmin = { value: si(mb.size.hmin) * f, unit: 'm' };
  // grading is a size growth per unit distance: scaled so the whole size field shrinks by f (DevLog-010 s.3, 16:12)
  mb.size = mb.size ?? {};
  if (mb.size.grading !== undefined) mb.size.grading = si(mb.size.grading) * f;
  for (const r of mb.refine ?? []) r.h = { value: si(r.h) * f, unit: 'm' };
  out.mesh = mb;
  if (o.slices === false) return out;
  const kept: string[] = [];
  for (const g of ((out.geometry as { features?: Array<{ type: string; settings?: { layers?: Array<{ id?: string; nz?: unknown; dz?: unknown }> } }> } | undefined)?.features ?? [])) {
    if (g.type !== 'extrude') continue;
    for (const [i, l] of (g.settings?.layers ?? []).entries()) {
      if (l.nz !== undefined) { const nz = si(l.nz), n = Math.max(1, Math.ceil(nz / f - 1e-9)); if (n === asWhole(nz)) kept.push(`${l.id ?? i} (${n})`); l.nz = n; }
      if (l.dz !== undefined) l.dz = { value: si(l.dz) * f, unit: 'm' };
    }
  }
  if (kept.length) o.notes?.push(`mesh: at ${f} times the element size the number of slices through layer(s) ${kept.join(', ')} stays the same (whole numbers); the thickness is not resolved differently there`);
  return out;
}

const chains = new Map<string, { meshes: Mesh[]; refine: (m: Mesh) => Mesh }>();
const lastHash = new Map<string, { hash: string; f: number }>();
const MAX_CHAINS = 8;

function baseMesh(raw: Record<string, unknown>, spec: Spec, type: string, notes: string[], elastic: boolean): { m: Mesh; refine: (m: Mesh) => Mesh } {
  const ph = (spec.physics ?? []).find((p) => p.type === type) as { settings?: { order?: 1 | 2 } } | undefined;
  // element order: settings.order of acoustics / emw / em-modes (default 2); heat, elastic, statics: P2
  // semiconductor: P1 (the box method works on vertices)
  const order: 1 | 2 = ph?.settings?.order ?? (type === 'semiconductor' ? 1 : 2);
  const scope = resolveParams(spec.params ?? {}).scope;
  const R = makeResolver(scope);
  const G = geometryFromSpec(spec.geometry as Parameters<typeof geometryFromSpec>[0], R);
  const ms = (raw.mesh ?? {}) as { size?: { hmax?: unknown; hmaxZ?: unknown; grading?: unknown }; refine?: unknown[] };
  if (G.dim === 3 && !G.stack && !G.revolve && ms.refine?.length && G.solids.every((s) => s.type === 'box')) {
    // graded box grid (DevLog-072): hex8, or its split into P2 tetrahedra where the uniform grid gives them too; the
    // split of the halved grid is a nested refinement, as for the uniform box
    const tets = elastic || (G.solids.length === 1 && order === 2);
    let level = 0;
    const mk = (): Mesh => { const h = meshFromSpec(raw, { order, halvings: level }); return tets ? hexToTet10(h) : h; };
    const m = mk();
    notes.push(`mesh: a grid of boxes that is finer at the refinements; a finer level halves every cell`);
    const grow = ms.size?.grading !== undefined ? R.q(ms.size.grading) : 0;
    if (grow > 0.3) notes.push(`mesh: a growth of the elements of ${Number(grow.toPrecision(3))} acts like 0.26 on a grid of boxes, where neighbouring cells differ in size by at most a factor of 1.3`);
    return { m, refine: () => { level++; return mk(); } };
  }
  if (G.dim === 3 && G.solids.length === 1 && G.solids[0]!.type === 'box' && order === 2) {
    // P2 on a structured Kuhn-split tet10 box (common/mesh.ts boxMesh; @amp/mesh meshes boxes as hex8 only)
    const s = G.solids[0]!;
    const hmax = R.q(((raw.mesh ?? {}) as { size?: { hmax?: unknown } }).size?.hmax);
    const n = (r: [number, number], h = hmax) => Math.max(1, Math.ceil((r[1] - r[0]) / h - 1e-9));
    // the Kuhn split of the doubled grid is a nested refinement of the Kuhn split (every fine tet lies in one coarse
    // tet; checked 2026-11-06, DevLog-010 s.9), and building it directly is about 100x cheaper than refineUniform
    let nn = [n(s.x), n(s.y), n(s.z, ms.size?.hmaxZ !== undefined ? R.q(ms.size.hmaxZ) : hmax)];
    const plain = () => boxMesh({ x: s.x, y: s.y, z: s.z, nx: nn[0]!, ny: nn[1]!, nz: nn[2]!, cell: 'tet10', id: s.id });
    const mk = () => { const b = plain(); addSolidNames(b.entities, [s]); return b; };
    const m = mk();
    notes.push('mesh: one box cut into equal blocks of six tetrahedra; a finer level doubles the blocks along each side');
    return { m, refine: () => { nn = nn.map((v) => 2 * v); return mk(); } };
  }
  if (G.dim === 3 && !G.stack && G.solids.length === 1 && G.solids[0]!.type === 'cylinder') {
    const c = G.solids[0]!;
    const m = meshFromSpec(raw, { order });
    return { m, refine: (x) => refineUniform(x, { project: cylinderSideProjector(x, c) }) };
  }
  if (G.dim === 3 && G.revolve) {
    const m = meshFromSpec(raw, { order }), project = revolveProjector(m)!;
    notes.push(`mesh: sketch turned about z in ${m.stats!.sectors} sectors, ${m.cells.type}${order === 2 ? ' with curved walls' : ''}`);
    return { m, refine: (x) => refineUniform(x, { project, quality: stackQuality }) };
  }
  if (G.dim === 3 && G.stack) {
    // layer stack (extrude feature or mixed boxes / z cylinders; DevLog-044): tet4 / tet10, nested levels by uniform
    // refinement with new wall nodes on the exact 2D curves
    const m = meshFromSpec(raw, { order });
    const project = stackProjector(m);
    notes.push(`mesh: layer stack '${G.stack.id}' (${G.stack.layers.filter((l) => !l.gap).length} layers), tetrahedra over one mesh of the sketches${order === 2 ? ', with nodes in the middle of the edges' : ''}`);
    return { m, refine: (x) => refineUniform(x, project ? { project, quality: stackQuality } : { quality: stackQuality }) };
  }
  const m0 = meshFromSpec(raw, { order });
  // elasticity on box-union grids: hex8 split into conforming tet10 (trilinear hexes lock in bending; lane MT R7, DevLog-033)
  const toTets = G.dim === 3 && m0.cells.type === 'hex8' && elastic;
  const m = toTets ? hexToTet10(m0) : m0;
  if (toTets) notes.push(type === 'emw' ? 'mesh: the blocks of the grid are cut into tetrahedra, which the wave solver needs' : 'mesh: the blocks of the grid are cut into tetrahedra, because plain blocks are too stiff in bending');
  if (G.dim === 2) return { m, refine: (x) => refineUniform(x, { geometry: G.geometry }) };
  notes.push(`mesh: a finer level is meshed anew, because ${m.cells.type === 'hex8' ? 'blocks' : 'these elements'} are not divided`);
  return { m, refine: () => { throw new Error('no nested refinement for this cell type'); } };
}

function levelMesh(raw: Record<string, unknown>, spec: Spec, type: string, f: number, notes: string[], elastic: boolean, slices?: boolean): Mesh {
  const k = Math.round(-Math.log2(f));
  const nested = k >= 0 && Math.abs(2 ** -k - f) <= 1e-12 * f;
  const feats = solidShapes((spec.geometry as { features: Array<{ type: string }> }).features);
  const ord = ((spec.physics ?? []).find((p) => p.type === type) as { settings?: { order?: number } } | undefined)?.settings?.order ?? 2;
  const simplexOk = (spec.geometry as { dim: number }).dim === 2 || (feats.length === 1 && !feats[0]!.many && (feats[0]!.type === 'cylinder' || (feats[0]!.type === 'box' && ord === 2)))
    || isStack3D(spec.geometry as { dim: number; features: Array<{ type: string }> }) || feats.some((q) => q.type === 'revolve')
    || (feats.every((q) => q.type === 'box') && !!((raw.mesh ?? {}) as { refine?: unknown[] }).refine?.length);
  if (nested && simplexOk) {
    const key = JSON.stringify({ g: raw.geometry, m: raw.mesh, p: raw.params, type, ord, elastic, per: periodicSelections(raw) });
    let entry = chains.get(key);
    if (!entry) {
      const bm = baseMesh(raw, spec, type, notes, elastic);
      entry = { meshes: [bm.m], refine: bm.refine };
      chains.set(key, entry);
      while (chains.size > MAX_CHAINS) chains.delete(chains.keys().next().value!);
    }
    const chain = entry.meshes;
    while (chain.length <= k) chain.push(entry.refine(chain[chain.length - 1]!));
    if (k > 0) notes.push(`mesh: level ${k}: every element of the mesh of the model is divided ${k === 1 ? 'once' : `${k} times`}`);
    return chain[k]!;
  }
  if (f !== 1) notes.push(`mesh: made anew at ${f} times the element size; its elements are not parts of those of the mesh of the model`);
  const m = baseMesh(scaleSpecMesh(raw, f, { notes, ...(slices === false ? { slices } : {}) }), spec, type, notes, elastic).m;
  // a level identical to the previous one is reported (L8 'no_change'; I1 bug report)
  const key = JSON.stringify({ g: raw.geometry, m: raw.mesh, p: raw.params, type, ord, elastic, per: periodicSelections(raw) });
  const prev = lastHash.get(key);
  if (prev && prev.hash === m.hash && prev.f !== f) notes.push(`mesh warning: ${f} times the element size gives the same mesh as ${prev.f} times`);
  lastHash.set(key, { ...FRESH, hash: m.hash, f });
  return m;
}

// --------------------------------------------------------------------------------------------------- materials

const scopeOf = (spec: Spec) => resolveParams(spec.params ?? {}).scope;

/**
 * Property context of the study's couplings (DevLog-031 R1): the properties the couplings need (COUPLING_NEEDS, incl.
 * PHOTONIC_NEEDS), optional ones (r_eo with an electro-optic coupling: absent = not electro-optic, no note), the mode
 * study wavelength (library n and dndT are wavelength tables / fits) and the thermo-optic Tref (library dndT at T).
 */
interface MatContext {
  props: string[]; optional: string[]; lambda?: number; Tref?: number;
  /** filled by resolveMaterials: library index against temperature (K), see Prepared.indexAtT */
  indexAtT?: Record<string, (T: number) => number>;
  /** how lambda was obtained ('mode' study wavelength, c0 / f of a single-frequency study, c0 / shift of an eigen study) */
  lambdaFrom?: 'mode' | 'frequency' | 'shift';
  /** emw-2d eigen or bands study that states neither a search frequency nor a wavelength */
  noWavelength?: 'eigen' | 'bands';
  /** emw-2d frequency study with several frequencies: number of frequencies (materials resolved once, DevLog-042 O4) */
  multiFreq?: number;
  /** the lowest of those frequencies, Hz */
  lowestFreq?: number;
  /** frequency (Hz) for library values that depend on it, and where it comes from; `count`: frequencies of the study (studyFrequency) */
  at?: { f?: number; from: 'frequency' | 'mode' | 'shift'; count: number };
  /** em-modes physics with settings.dispersion: library dn/dlambda for the materials in their selection (DevLog-043 R2) */
  dispersion?: Array<{ physics: string; domains: Set<number>; overrides: Set<string>; library: Record<string, { alternative?: string; extrapolate?: boolean }>;
    /** settings.loss of that physics (library dkappa/dlambda is bound only then) and its dkappadlambda overrides */
    loss?: boolean; kOverrides?: Set<string> }>;
  /** physics nodes the study solves (a missing property is reported only where a solved physics uses it) */
  nodes?: Array<{ id?: string; type: string; select?: unknown; settings?: unknown }>;
  /** '<solid> <material>': solved with the stiffness tensor of the material when it has one */
  fullStiffness?: Set<string>;
  /** library Pockels coefficients outside their stated wavelength give a note instead of a stop */
  pockelsNote?: boolean;
  /** domain indices of a material selection on the prepared mesh */
  domainsOf?: (select: readonly string[]) => number[];
}

/**
 * Optical additions to the material context (lane I1, DevLog-046): em-modes `settings.loss` asks for library kappa
 * (optional: absent = lossless), em-modes `settings.dispersion` for library dn/dlambda; emw-2d resolves eps_r,
 * tan_delta, mu_r, n, kappa as optional properties and, for a frequency study with one frequency, reads them at
 * lambda = c0 / f (several frequencies: one evaluation without a wavelength, noted); an eigen study at c0 / shift.
 */
function opticalMaterialContext(spec: Spec, study: StudyNode, nodes: Array<{ id: string; type: string; select?: unknown; settings?: unknown }>, mesh: Mesh, mc: MatContext): void {
  const opt = (p: string) => { if (!mc.optional.includes(p)) mc.optional.push(p); };
  if (mc.lambda !== undefined) mc.lambdaFrom = 'mode';
  mc.domainsOf = (sel) => { try { return selectEntities(mesh.entities, 'domains', sel); } catch { return []; } };
  for (const n of nodes) {
    // penetration depth of superconductors; conductivity only where eddy currents or solid turns use it
    if (n.type === 'magnetostatics') {
      opt('london_depth'); opt('remanence');
      const x = n as { settings?: { netCurrent?: boolean }; bcs?: Array<{ settings?: { netCurrent?: boolean } }> };
      if (study.type === 'frequency' || x.settings?.netCurrent || x.bcs?.some((b) => b.settings?.netCurrent)) opt('sigma');
    }
    if (n.type === 'em-modes') {
      const s = (n.settings ?? {}) as { loss?: boolean; dispersion?: boolean | { dndlambda?: Record<string, unknown>; dkappadlambda?: Record<string, unknown>; library?: Record<string, { alternative?: string; extrapolate?: boolean }> } };
      if (s.loss === true) opt('kappa');
      if (s.dispersion !== undefined && s.dispersion !== false) {
        const d = typeof s.dispersion === 'object' ? s.dispersion : {};
        (mc.dispersion ??= []).push({
          physics: n.id, domains: new Set(mc.domainsOf((n.select ?? []) as string[])),
          overrides: new Set(Object.keys(d.dndlambda ?? {})), library: d.library ?? {},
          ...(s.loss === true ? { loss: true, kOverrides: new Set(Object.keys(d.dkappadlambda ?? {})) } : {}),
        });
      }
    }
    if (n.type === 'emw-2d') {
      for (const p of OPTIONAL['emw-2d']!) opt(p);
      if (study.type === 'frequency' && mc.lambda === undefined) {
        let fs: number[] = [];
        try { fs = studyFrequenciesOf(spec, study); } catch { fs = []; }
        if (fs.length === 1 && fs[0]! > 0) { mc.lambda = C0 / fs[0]!; mc.lambdaFrom = 'frequency'; }
        else if (fs.length > 1) { mc.multiFreq = fs.length; mc.lowestFreq = Math.min(...fs); }
      }
      if ((study.type === 'eigen' || study.type === 'bands') && mc.lambda === undefined) {
        const sh = study.type === 'eigen' ? (study.settings as { shift?: unknown } | undefined)?.shift : undefined;
        const f = sh !== undefined ? resolveQuantity(sh, scopeOf(spec)) : undefined;
        if (f && !f.na && f.si > 0) { mc.lambda = C0 / f.si; mc.lambdaFrom = 'shift'; } else mc.noWavelength = study.type;
      }
    }
  }
}

const NEEDS_F = /depends on f\b/;
/** a library value read at a frequency */
interface FrequencyRead { id: string; prop: string }

/**
 * The library with a frequency for the values that depend on it. A value that does not is read as before, so a frequency
 * range that is only stated beside a constant stays a warning (lossTangents) and stops nothing.
 */
function atFrequency(lib: MaterialLibrary | null, at: MatContext['at'], reads?: FrequencyRead[]): MaterialLibrary | null {
  if (!lib || !at) return lib;
  const getProperty: MaterialLibrary['getProperty'] = (id, prop, o = {}) => {
    try { return lib.getProperty(id, prop, o); } catch (e) {
      if (o.f !== undefined || !NEEDS_F.test((e as Error).message)) throw e;
      if (at.f === undefined) throw new Error(`${(e as Error).message}; ${at.count} frequencies`);
      const v = lib.getProperty(id, prop, { ...o, f: at.f });
      if (reads && !reads.some((x) => x.id === id && x.prop === prop)) reads.push({ id, prop });
      return v;
    }
  };
  return { getProperty, ...(lib.get ? { get: (id: string) => lib.get!(id) } : {}) };
}

/**
 * The frequency at which a study reads library values that depend on it: its own for one frequency; the lowest of several
 * for waves, which read the materials again at every step (materialsAt); none for other solvers with several, which read
 * them once. Modes: the light of a mode study (not where a static or slow field is solved with it), else the search
 * frequency, since their own is the result.
 */
function studyFrequency(spec: Spec, study: StudyNode, nodes: ReadonlyArray<{ id: string; type: string }>, mc: MatContext): MatContext['at'] {
  const wave = nodes.find((n) => ['emw', 'emw-2d', 'emw-axisym'].includes(n.type));
  if (study.type === 'frequency') {
    let fs: number[] = []; try { fs = studyFrequenciesOf(spec, study); } catch { /* reported by the solver */ }
    if (!fs.length) return undefined;
    return { ...(fs.length === 1 || wave ? { f: Math.min(...fs) } : {}), from: 'frequency', count: fs.length };
  }
  if (study.type === 'mode') return mc.lambda !== undefined && !nodes.some((n) => ['electrostatics', 'currents', 'magnetostatics'].includes(n.type)) ? { f: C0 / mc.lambda, from: 'mode', count: 1 } : undefined;
  if (study.type !== 'eigen') return undefined;
  const f = searchFrequency(spec, study, (wave ?? nodes[0]!).id);
  return f > 0 ? { f, from: 'shift', count: 1 } : undefined;
}

/** Says which library values were read at a frequency. */
function frequencyNotes(spec: Spec, table: MaterialTable, at: MatContext['at'], reads: readonly FrequencyRead[], notes: string[]): void {
  if (at?.f === undefined) return;
  const of = `${Number((at.f / 1e9).toPrecision(6))} GHz`;
  for (const m of spec.materials ?? []) {
    const ref = (m as { ref?: string }).ref, id = ref?.replace(/^materials\//, '');
    for (const { prop } of reads.filter((x) => x.id === id)) {
      if (prop in ((m as { override?: Record<string, unknown> }).override ?? {})) continue;
      const v = Object.entries(table[m.id] ?? {}).filter(([k]) => k === prop || k.startsWith(`${prop}.`)).map(([, x]) => Number(x.toPrecision(6))).join(', ');
      if (!v) continue;
      notes.push(`material '${m.id}' (${ref}): ${prop} depends on the frequency; ${at.count > 1 ? `it is read at each of the ${at.count} frequencies of the study, ${v} at the lowest, ${of}` : at.from === 'shift' ? `${v} is the value at the search frequency ${of}, also for modes at other frequencies` : `${v} is the value at ${of}`}`);
    }
  }
}

/** Frequencies (Hz) of a frequency study: settings.values (Hz) or settings.wavelengths (vacuum, m), as wave2d reads them. */
function studyFrequenciesOf(spec: Spec, study: StudyNode): number[] {
  const scope = scopeOf(spec);
  const s = (study.settings ?? {}) as { values?: unknown[]; wavelengths?: unknown[] };
  const si = (v: unknown) => { const r = resolveQuantity(v, scope); if (r.na) throw new Error('N/A'); return r.si; };
  if (s.values && !s.wavelengths) return s.values.map(si);
  if (s.wavelengths && !s.values) return s.wavelengths.map((v) => C0 / si(v));
  return [];
}
function couplingMaterialContext(spec: Spec, study: StudyNode, scope: ReturnType<typeof scopeOf>): MatContext {
  const inStudy = new Set((study as { physics?: string[] }).physics ?? []);
  const nodes = ((spec as { couplings?: Array<{ type: string; from: string; to: string; settings?: Record<string, unknown> }> }).couplings ?? []).filter((c) => inStudy.has(c.to));
  const ctx: MatContext = { props: [], optional: [] };
  for (const c of nodes) {
    const nd = COUPLING_NEEDS[c.type];
    for (const pr of [...(nd?.to ?? []), ...(nd?.from ?? [])]) if (!ctx.props.includes(pr)) ctx.props.push(pr);
    if (c.type === 'electro-optic' && !ctx.optional.includes('r_eo')) ctx.optional.push('r_eo');
    // piezoelectric (lane MT): library tensors where a material has them (absent = isotropic / non-piezo solid, no note)
    if (c.type === 'piezoelectric') for (const pr of ['C', 'e_piezo', 'rho', ...(study.type === 'frequency' ? ['loss_factor', 'tan_delta'] : [])]) if (!ctx.optional.includes(pr)) ctx.optional.push(pr);
    if (c.type === 'thermo-optic' && c.settings?.Tref !== undefined) { const r = resolveQuantity(c.settings.Tref, scope); if (!r.na) ctx.Tref = r.si; }
  }
  const wl = study.type === 'mode' ? (study.settings as { wavelength?: unknown } | undefined)?.wavelength : undefined;
  if (wl !== undefined) { const r = resolveQuantity(wl, scope); if (!r.na) ctx.lambda = r.si; }
  return ctx;
}

const isTensor = (v: unknown): v is { symmetry: string; unit?: string; components: Record<string, unknown> } =>
  !!v && typeof v === 'object' && 'symmetry' in v && 'components' in v;

type LeafLike = { alternatives?: Array<{ id: string }> };
/** Library as one material sees it: with `alternative`, the named values stand in place of the file's defaults. */
function libraryOf(lib: MaterialLibrary | null, m: { id: string; ref?: string; alternative?: string | Record<string, string> }): MaterialLibrary | null {
  const alt = m.alternative;
  if (!lib || alt === undefined || !m.ref) return lib;
  const id = m.ref.replace(/^materials\//, '');
  if (typeof lib.get !== 'function') throw new Error(`materials.${m.id}.alternative: the injected material library has no get()`);
  const data = lib.get(id) as { properties?: Record<string, LeafLike> } | undefined, props = data?.properties ?? {};
  const list = (p: string) => (props[p]?.alternatives ?? []).map((a) => a.id);
  const use = typeof alt === 'string' ? Object.fromEntries(Object.keys(props).filter((p) => list(p).includes(alt)).map((p) => [p, alt])) : alt;
  if (!Object.keys(use).length) throw new Error(`materials.${m.id}.alternative: ${m.ref} has no alternative '${String(alt)}' (have ${Object.keys(props).flatMap((p) => list(p).map((a) => `${p}: ${a}`)).join(', ') || 'none'})`);
  for (const [p, a] of Object.entries(use)) if (!list(p).includes(a)) throw new Error(`materials.${m.id}.alternative.${p}: ${m.ref} has no alternative '${a}' for ${p} (have ${list(p).join(', ') || 'none'})`);
  const swapped = { ...data, properties: Object.fromEntries(Object.entries(props).map(([p, l]) => [p, use[p] ? { ...l.alternatives!.find((a) => a.id === use[p]), alternatives: l.alternatives } : l])) };
  return {
    getProperty: (i, p, o = {}) => lib.getProperty(i, p, o.alternative === undefined && i.replace(/^materials\//, '') === id && use[p] ? { ...o, alternative: use[p] } : o),
    get: (i) => (i.replace(/^materials\//, '') === id ? swapped : lib.get!(i)),
  };
}

function resolveMaterials(spec: Spec, types: string[], cs: Record<string, unknown> | undefined, T: number | undefined, libAll: MaterialLibrary | null, notes: string[], mc: MatContext = { props: [], optional: [] }, missing: MissingValues = {}) {
  const scope = resolveParams(spec.params ?? {}).scope;
  const out: Record<string, Record<string, number>> = {};
  const caseMats = (cs?.materials ?? {}) as Record<string, Record<string, unknown>>;
  const need = [...new Set([...types.flatMap((t) => NEEDS[t] ?? []), ...mc.props, ...mc.optional])];
  const optional = new Set(mc.optional);
  /** library options per property at temperature Tm (material or run T): n, kappa and dndT at the mode wavelength,
   * dndT at the thermo-optic Tref */
  const libOpts = (p: string, Tm: number | undefined): { T?: number; lambda?: number } => {
    const o: { T?: number; lambda?: number } = Tm !== undefined ? { T: Tm } : {};
    if ((p === 'n' || p === 'dndT' || p === 'kappa') && mc.lambda !== undefined) o.lambda = mc.lambda;
    if (p === 'dndT' && mc.Tref !== undefined) o.T = mc.Tref;
    return o;
  };
  /**
   * Index against temperature of a library material whose index depends on it, for the thermo-optic coupling: the same
   * library function as a plain model at that temperature. Not where the model or a named alternative fixes n or dndT.
   */
  const indexLaw = (id: string, m: { id: string }, rec: Record<string, number>, alt: string | Record<string, string> | undefined): ((T: number) => number) | undefined => {
    if (mc.Tref === undefined || mc.lambda === undefined || !lib || has(rec, 'n') || has(rec, 'dndT') || has(rec, 'eps_r')) return undefined;
    if (alt !== undefined && (typeof alt === 'string' ? (lib.get?.(id) as { properties?: Record<string, LeafLike> } | undefined)?.properties?.dndT?.alternatives?.some((a) => a.id === alt) : alt.dndT !== undefined)) return undefined;
    if (!dependsOnT(lib, id, 'n', { lambda: mc.lambda })) return undefined;
    const L = lib, lambda = mc.lambda;
    return (T) => {
      let v: unknown;
      try { v = L.getProperty(id, 'n', { lambda, T }).value; } catch (e) { throw new Error(`thermo-optic: index of material '${m.id}': ${(e as Error).message}`); }
      if (typeof v !== 'number') throw new Error(`thermo-optic: index of material '${m.id}' depends on direction and temperature, which is not supported`);
      return v;
    };
  };
  /**
   * Library value with the temperature applied only to leaves that depend on it (DevLog-066): the property is first
   * evaluated without T; when that succeeds the leaf does not depend on T (a constant or a single-temperature table, e.g.
   * Si n at 293 K) and is used as-is, with a note when T lies outside its stated temperature validity. A leaf that needs
   * T (or fails for another reason) is evaluated with T as before, so its value and errors are unchanged.
   */
  let lib = libAll;   // per material: its named alternatives stand in place of the defaults
  const libGet = (id: string, p: string, o: { T?: number; lambda?: number }, label: string, why: string) => {
    if (o.T === undefined || !lib) return lib!.getProperty(id, p, o);
    const { T, ...noT } = o;
    let pv: ReturnType<MaterialLibrary['getProperty']> & { valid?: { T?: { unit?: string; range?: [number, number] } } };
    try { pv = lib.getProperty(id, p, noT); } catch { return lib.getProperty(id, p, o); }
    const vt = pv.valid?.T;
    if (vt && vt.unit && vt.range) {
      const k = (x: number) => { const r = resolveQuantity({ value: x, unit: vt.unit! }, scope) as { na?: boolean; si: number }; return r.na ? NaN : r.si; };
      const lo = k(vt.range[0]), hi = k(vt.range[1]), tol = 1e-9 * Math.max(Math.abs(lo), Math.abs(hi));
      if (Number.isFinite(lo) && Number.isFinite(hi) && (T < lo - tol || T > hi + tol)) {
        const stated = vt.range[0] === vt.range[1] ? `${vt.range[0]} ${vt.unit}` : `${vt.range[0]}-${vt.range[1]} ${vt.unit}`;
        const note = `${label}.${p}: the library value does not depend on temperature and is stated for T = ${stated}; used as-is at the ${why} ${T} K`;
        if (!notes.includes(note)) notes.push(note);
      }
    }
    return pv;
  };
  const has = (rec: Record<string, number>, p: string) => p in rec || Object.keys(rec).some((k) => k.startsWith(`${p}.`));
  const fromCase = (matId: string, prop: string): number | undefined => {
    const names = types.map((t) => CASE_ALIAS[t]?.[prop]).find((x) => x) ?? [prop];
    const direct = caseMats[matId];
    for (const nm of names) if (direct && typeof direct[nm] === 'number') return direct[nm] as number;
    for (const nm of names) {
      const hits = Object.values(caseMats).filter((m) => typeof m[nm] === 'number');
      if (hits.length === 1) return hits[0]![nm] as number;
    }
    return undefined;
  };
  for (const m of spec.materials ?? []) {
    const alt = (m as { alternative?: string | Record<string, string> }).alternative;
    lib = libraryOf(libAll, m as { id: string });
    const rec: Record<string, number> = {};
    const ov = ((m as { override?: Record<string, unknown> }).override ??= {});
    const fill = (k: string, c: number, why: string) => {
      rec[k] = c;
      ov[k] = { value: c, unit: unitOf(spec, k) ?? '1' };
      notes.push(`materials.${m.id}.${k}: ${why}, ${c} from the eval case (written into the prepared spec)`);
    };
    for (const [k, q] of Object.entries(ov)) {
      if (isTensor(q)) {
        // tensor override {symmetry, unit?, components}: rec['<prop>.<component>'] in SI (N/A components left out)
        for (const [c, x] of Object.entries(q.components)) {
          const r = resolveQuantity(typeof x === 'number' ? { value: x, unit: q.unit ?? '1' } : x, scope);
          if (!r.na) rec[`${k}.${c}`] = r.si;
        }
        continue;
      }
      const r = resolveQuantity(q, scope);
      if (!r.na) { rec[k] = r.si; continue; }
      const c = fromCase(m.id, k);
      if (c !== undefined) fill(k, c, 'N/A in the spec');
    }
    const ref = (m as { ref?: string }).ref;
    const Tm = materialT(m, scope, T, ref, Object.keys(ov).length > 0, notes);
    const tWhy = (p: string) => (p === 'dndT' && mc.Tref !== undefined ? 'thermo-optic reference temperature' : m.T !== undefined ? 'material temperature' : 'run temperature');
    const law = ref && lib ? indexLaw(ref.replace(/^materials\//, ''), m, rec, alt) : undefined;
    let lawUsed = false;
    // temperature of the optical values without heating: Tref with the library index law, or where the model gives none
    const byTref = Tm === undefined && mc.Tref !== undefined && mc.lambda !== undefined && !!ref && !!lib;
    if (law) {
      try { law(mc.Tref!); (mc.indexAtT ??= {})[m.id] = law; lawUsed = true; } catch { /* no value at Tref: the need loop below reports it */ }
      if (lawUsed) notes.push(`materials.${m.id} (${ref}): thermo-optic change of the index from the library index at each local temperature, not from a constant slope${Tm !== undefined && Tm !== mc.Tref ? `; index without heating at Tref = ${mc.Tref} K, not at the ${m.T !== undefined ? 'material' : 'run'} temperature ${Tm} K` : ''}`);
    }
    // library dndT is read at the thermo-optic Tref; say so when the material's own temperature differs (DevLog-066)
    if (!lawUsed && ref && lib && need.includes('dndT') && mc.Tref !== undefined && Tm !== undefined && Tm !== mc.Tref && !has(rec, 'dndT'))
      notes.push(`materials.${m.id} (${ref}).dndT: library dndT at the thermo-optic reference temperature ${mc.Tref} K, not at the ${m.T !== undefined ? 'material' : 'run'} temperature ${Tm} K`);
    if (ref) {
      const id = ref.replace(/^materials\//, '');
      if (!lib) notes.push(`materials.${m.id}: no material library available for ${ref}`);
      const optT = lawUsed || byTref ? mc.Tref : Tm;
      if (byTref && !lawUsed && !has(rec, 'n') && !has(rec, 'eps_r') && dependsOnT(lib!, id, 'n', { lambda: mc.lambda! }))
        notes.push(`materials.${m.id} (${ref}): no material temperature given; library index at the thermo-optic reference temperature ${mc.Tref} K`);
      // a 2D wave that asks for the low-frequency permittivity takes no library index at all
      const lowEps = lowPermittivity(opticalUser(m, mc, ['emw-2d']));
      const guide = mc.noWavelength && lib && !lowEps && !has(rec, 'n') && !has(rec, 'eps_r') ? opticalUser(m, mc, ['emw-2d']) : undefined;
      if (guide) throw new Error(`${guide.id ?? guide.type}: no wavelength for the library material '${m.id}' (${ref}): its permittivity holds at low frequency and its refractive index at a stated wavelength, and this ${mc.noWavelength} study gives none. ${mc.noWavelength === 'eigen' ? 'Give the study a search frequency (settings.shift), override' : 'Override'} n or eps_r of the material, or set permittivity: low-frequency in the settings of physics '${guide.id ?? guide.type}'`);
      // emw-2d alone: an override n (or kappa) without an override eps_r states the optical index; a library eps_r
      // (e.g. a low-frequency permittivity) is not fetched, so the module uses that n in every study type
      const emwOnly = types.length === 1 && types[0] === 'emw-2d';
      const nGiven = emwOnly && (has(rec, 'n') || has(rec, 'kappa')) && !has(rec, 'eps_r');
      const laws = lib ? unusedLaws(lib, id, types) : [];
      if (laws.length) notes.push(`materials.${m.id} (${ref}): the file holds ${laws.join(', ')}, which no solver uses in this study; constant values are used instead`);
      const fromLib: string[] = [], skipped: string[] = [];
      let wrongLight: { text: string; chosen: boolean } | null = null;
      for (const p of need) {
        if (has(rec, p) || !lib || (lowEps && (p === 'n' || p === 'kappa'))) continue;
        if (nGiven && (p === 'eps_r' || p === 'tan_delta')) {
          try { libGet(id, p, libOpts(p, Tm), `materials.${m.id} (${ref})`, tWhy(p)); skipped.push(p); } catch { /* not in the library: nothing skipped */ }
          continue;
        }
        try {
          const pv = libGet(id, p, (p === 'n' && lawUsed) || (byTref && (p === 'n' || p === 'kappa') && dependsOnT(lib, id, p, { lambda: mc.lambda! })) ? { ...libOpts(p, Tm), T: mc.Tref! } : libOpts(p, Tm), `materials.${m.id} (${ref})`, tWhy(p));
          const joined = (pv as { combined?: { note: string } }).combined;
          if (joined && !(p === 'dndT' && lawUsed)) notes.push(`warning: materials.${m.id} (${ref}).${p} at ${p === 'dndT' ? mc.Tref ?? Tm : p === 'n' ? optT : Tm} K: ${joined.note}`);
          if (typeof pv.value === 'number') rec[p] = pv.value;
          else for (const [c, v] of Object.entries(pv.value)) if (typeof v === 'number') rec[`${p}.${c}`] = v;   // tensor: '<prop>.<component>'
          fromLib.push(p);
          const named = typeof alt === 'object' ? alt[p] : alt, x = pv as { alternative?: string; source?: string };
          if (p === 'r_eo' && mc.lambda !== undefined) wrongLight = pockelsRange(lib, id, m.id, ref, pv, named, mc.lambda, scope);
          if (named !== undefined && ((lib.get!(id) as { properties: Record<string, LeafLike> }).properties[p]?.alternatives ?? []).some((q) => q.id === named)) notes.push(`materials.${m.id} (${ref}).${p}: alternative values '${named}' of the file, not its default${x.source ? `; source: ${String(x.source).slice(0, 200)}` : ''}`);
        } catch (e) {
          (missing[m.id] ??= {})[p] = libraryReason(ref, p, (e as Error).message);
          const stop = p === 'n' && typeof caseMats[m.id]?.n !== 'number' ? opticalIndexStop(m, id, ov, lib, mc, optT, (e as Error).message) : undefined;
          if (stop) throw new Error(stop);
          // a conductivity that the library holds but cannot give here (mostly: no temperature) must not become an insulator
          if (p === 'sigma' && optional.has(p) && !/no property|N\/A/.test((e as Error).message)) throw new Error(`materials.${m.id} (${ref}): its conductivity could not be read: ${(e as Error).message.slice(0, 200)}. State a temperature T of the material or override sigma`);
          // an extinction coefficient that the library holds but cannot give here (range, temperature): not a silent zero
          if (p === 'kappa' && !('eps_r' in ov) && mc.lambda !== undefined && C0 / mc.lambda >= OPTICAL_HZ && !/no property|N\/A/.test((e as Error).message) && opticalUser(m, mc, ['em-modes', 'emw-2d']))
            notes.push(`warning: the absorption of material '${m.id}' (${ref}) at ${Number((mc.lambda * 1e6).toPrecision(6))} um could not be read and is taken as zero: ${(e as Error).message.slice(0, 160)}`);
          if (!optional.has(p) && !irrelevant(m, p, mc, () => typeof libraryValue(lib!, id, 'C', {}, Tm).value === 'object')) notes.push(`materials.${m.id} (${ref}).${p}: ${(e as Error).message.slice(0, 160)}`);
        }
      }
      if (wrongLight) {
        const { text, chosen } = wrongLight as { text: string; chosen: boolean };
        if (!chosen && !mc.pockelsNote) throw new Error(text);
        notes.push(text);
      }
      if (mc.lambdaFrom === 'shift' && fromLib.includes('kappa') && rec.kappa! > 0 && rec.n !== undefined && rec.kappa! <= MAX_KAPPA_RATIO * rec.n) {
        notes.push(`materials.${m.id} (${ref}): its small absorption (k = ${Number(rec.kappa!.toPrecision(5))}) is left out of this lossless eigen study; it limits Q to about ${Number((rec.n / (2 * rec.kappa!)).toPrecision(3))}`);
        delete rec.kappa;
      }
      if (skipped.length) notes.push(`materials.${m.id} (${ref}): emw-2d uses the override n${has(rec, 'kappa') ? ' / kappa' : ''}; library ${skipped.join(', ')} not used (the override n states the optical index)`);
      // a library eps_r next to a library n: the 2D wave module states which one it used (wavelength-bound runs: n;
      // eigen and bands studies: eps_r), so no note here (DevLog-050 s.9)
      if (lib && mc.dispersion && mc.domainsOf) libraryDispersion(m, id, ref, rec, lib, mc, optT, has, notes);
      if (lib && mc.dispersion && mc.domainsOf) libraryKappaDispersion(m, id, ref, rec, lib, mc, byTref ? mc.Tref : Tm, has, notes);
    }
    // fill from the eval case only what is really absent: a tensor value ('<p>.<component>') counts as present, and an
    // optional property (absent = not used by the module) is taken only from the case entry of the same material id,
    // never from the single other case material that has it (DevLog-048: kappa of gold went into air, a SiO2 n into LN)
    for (const p of need) {
      if (has(rec, p)) continue;
      const c = optional.has(p) ? (typeof caseMats[m.id]?.[p] === 'number' ? caseMats[m.id]![p] as number : undefined) : fromCase(m.id, p);
      if (c !== undefined) fill(p, c, 'not in the spec');
    }
    out[m.id] = rec;
  }
  const refs = (spec.materials ?? []).filter((m) => (m as { ref?: string }).ref).map((m) => m.id);
  if (types.includes('emw-2d') && refs.length && libAll) {
    if (mc.lambdaFrom === 'frequency') notes.push(`materials: library n / kappa of ${refs.join(', ')} at lambda = c0 / f = ${mc.lambda} m (single-frequency study)`);
    else if (mc.lambdaFrom === 'shift') notes.push(`materials: library n / kappa of ${refs.join(', ')} at lambda = c0 / shift = ${mc.lambda} m (search frequency of the eigen study)`);
    else if (mc.multiFreq) notes.push(`materials: frequency study with ${mc.multiFreq} frequencies: library values of ${refs.join(', ')} are read once without a wavelength; the 2D wave solver reads them again at the wavelength of each frequency`);
  }
  return out;
}

/**
 * Library materials of a wave physics in a frequency study that give neither eps_r nor n at a frequency of the study, one
 * sentence each with what the library says. `all`: the materials are known to be used by the physics.
 */
export function waveMaterialReasons(spec: Spec, physicsId: string, study: StudyNode, lib: MaterialLibrary | null, T?: number, all = false): string[] {
  const out: string[] = [], ph = (spec.physics ?? []).find((p) => p.id === physicsId);
  if (!lib || !ph || (ph.type !== 'emw' && ph.type !== 'emw-2d') || study.type !== 'frequency') return out;
  const mine = (ph.select ?? []) as readonly string[], used = (s: string): boolean => mine.some((p) => s === p || s.startsWith(`${p}#`) || p.startsWith(`${s}#`) || s.startsWith(`${p}.`) || p.startsWith(`${s}.`));
  let fs: number[] = []; try { fs = studyFrequenciesOf(spec, study); } catch { /* reported by the solver */ }
  for (const m of spec.materials ?? []) {
    const ref = (m as { ref?: string }).ref, ov = (m as { override?: Record<string, unknown> }).override ?? {};
    if (!ref || 'eps_r' in ov || 'n' in ov ) continue;
    const L = libraryOf(lib, m as { id: string }), id = ref.replace(/^materials\//, ''), Tm = materialT(m as { id: string }, scopeOf(spec), T, ref, false, []), t = Tm !== undefined ? { T: Tm } : {};
    if (!L) continue;
    const says = (p: string, o: { T?: number; lambda?: number; f?: number }): string | null => { try { L.getProperty(id, p, o); return null; } catch (e) { return (e as Error).message.replace(/ \(have [^)]*\)/, '').replace(/; pass \{extrapolate: true\} to use it anyway/, '').replace(/: pass \{T\} in SI \(K\)/, ': state a temperature T of the material')
      .replace(/\d+\.\d{5,}/g, (x) => String(Number(Number(x).toPrecision(6)))).slice(0, 200); } };
    const eps0 = says('eps_r', t); if (eps0 === null) continue;
    // at optical frequencies the index of the file is asked for with its own message
    const low = fs.filter((x) => x < OPTICAL_HZ);
    for (const f of low.length ? [Math.min(...low), Math.max(...low)] : []) {
      const eps = NEEDS_F.test(eps0) ? says('eps_r', { ...t, f }) : eps0; if (eps === null) continue;
      const n = says('n', { ...t, lambda: C0 / f }); if (n === null) continue;
      if (!all && !m.select.some(used) && !share(spec, m.select, mine)) break;
      out.push(`material '${m.id}' (${ref}) has no permittivity at ${Number((f / 1e9).toPrecision(6))} GHz: ${eps}; ${n}. Override eps_r (or n) with its source`); break;
    }
  }
  return out;
}

/**
 * An optical solver never replaces an index that the library holds but cannot give here by the library permittivity, a
 * low-frequency value: message to stop with, or undefined when that does not apply (an n or eps_r stated in the model, a
 * wavelength beyond the optical range, or a material that no optical physics uses). A material whose library file lists
 * the index as not available (N/A), or has no index entry, stops as well.
 */
function opticalIndexStop(m: { id: string; ref?: string; select: readonly string[] }, id: string, ov: Record<string, unknown>, lib: MaterialLibrary, mc: MatContext, T: number | undefined, why: string): string | undefined {
  const leaf = (lib.get?.(id) as { properties?: Record<string, { value?: unknown }> } | undefined)?.properties?.n;
  if ('eps_r' in ov || mc.lambda === undefined || C0 / mc.lambda < OPTICAL_HZ) return undefined;
  const ph = opticalUser(m, mc, ['em-modes', 'emw-2d']);
  if (!ph) return undefined;
  const at = `${Number((mc.lambda * 1e6).toPrecision(6))} um${T !== undefined ? ` and ${T} K` : ''}`;
  return `${ph.id ?? ph.type}: no refractive index of material '${m.id}' (${m.ref}) at ${at}: ${why}. ${!leaf || leaf.value === 'N/A' ? 'Override n with the index at this wavelength' : needsT(T, why) ? GIVE_T : 'Change the temperature or the wavelength, or override n'}`;
}
const GIVE_T = 'Give the material a temperature (T)';
const needsT = (T: number | undefined, why: string | undefined) => T === undefined && /depends on T\b/.test(why ?? '');

const lowPermittivity = (ph: { settings?: unknown } | undefined): boolean => (ph?.settings as { permittivity?: string } | undefined)?.permittivity === 'low-frequency';

/** First solved physics of the given types that has the material on one of its domains. */
function opticalUser(m: { select: readonly string[] }, mc: MatContext, types: readonly string[]): { type: string; id?: string; settings?: unknown } | undefined {
  if (!mc.nodes || !mc.domainsOf) return undefined;
  const doms = mc.domainsOf(m.select);
  return mc.nodes.find((n) => types.includes(n.type) && mc.domainsOf!((n.select ?? []) as string[]).some((d) => doms.includes(d)));
}

/**
 * Pockels coefficients are measured (or derived) at one wavelength and change by several per cent over the near infrared.
 * Null when the wavelength of the study lies in the stated range (1 nm allowed: the ranges are stated to 1 nm). Outside
 * it nothing is interpolated: the text names the sets the file holds, and `chosen` says that the spec named this set.
 */
function pockelsRange(lib: MaterialLibrary, id: string, mat: string, ref: string, pv: unknown, named: string | undefined, lambda: number, scope: ReturnType<typeof scopeOf>): { text: string; chosen: boolean } | null {
  type Lam = { unit?: string; range?: [number, number] };
  const v = (pv as { valid?: { lambda?: Lam } }).valid?.lambda;
  if (!v?.unit || !v.range) return null;
  const nm = (x: number, u: string) => { const r = resolveQuantity({ value: x, unit: u }, scope) as { na?: boolean; si: number }; return r.na ? NaN : r.si * 1e9; };
  const say = (r: Lam) => { const [a, b] = r.range!.map((x) => +nm(x, r.unit!).toPrecision(6)); return a === b ? `${a} nm` : `${a} to ${b} nm`; };
  const at = lambda * 1e9, lo = nm(v.range[0], v.unit), hi = nm(v.range[1], v.unit);
  if (!(at < lo - 1 || at > hi + 1)) return null;
  const leaf = (lib.get?.(id) as { properties?: Record<string, { alternatives?: Array<{ id: string; valid?: { lambda?: Lam } }> }> } | undefined)?.properties?.r_eo;
  const chosen = named !== undefined && (leaf?.alternatives ?? []).some((a) => a.id === named), wave = `${+at.toPrecision(6)} nm`;
  if (chosen) return { chosen, text: `materials.${mat} (${ref}).r_eo: the chosen values '${named}' are stated for ${say(v)} and are used as they are at ${wave}; the change with wavelength is left out` };
  const sets = (leaf?.alternatives ?? []).filter((a) => a.valid?.lambda?.range && a.valid.lambda.unit).map((a) => `${a.id} (${say(a.valid!.lambda!)})`);
  return { chosen, text: `materials.${mat} (${ref}).r_eo: the Pockels coefficients of the library hold for ${say(v)}, and the light has ${wave}. No value is interpolated. Name a set with alternative: {r_eo: <id>}${sets.length ? `; the file has ${sets.join(', ')}` : ''}, or give your own r_eo` };
}

/** Laws of the `models` block that a solved physics could need and that no solver reads yet (DevLog-083, B12). */
const LAWS: Record<string, { text: string; physics: string[] }> = {
  intrinsic_density: { text: 'a law for the intrinsic carrier density', physics: ['currents'] }, srh: { text: 'a law for carrier recombination', physics: ['currents'] },
  mobility_low_field: { text: 'a law for the carrier mobility', physics: ['currents'] }, mobility_field: { text: 'a law for the mobility at high field', physics: ['currents'] },
  viscoelastic: { text: 'a viscoelastic law', physics: ['elastic'] }, creep: { text: 'a creep law', physics: ['elastic'] }, plasticity: { text: 'a plasticity law', physics: ['elastic'] },
};
function unusedLaws(lib: MaterialLibrary, id: string, types: readonly string[]): string[] {
  const models = (lib.get?.(id) as { models?: Record<string, unknown> } | undefined)?.models ?? {};
  return Object.keys(models).filter((k) => LAWS[k]?.physics.some((p) => types.includes(p))).map((k) => LAWS[k]!.text);
}

/**
 * True when no solved physics uses property p on this material: alpha without a thermal-expansion coupling, or a
 * property of a physics that is not solved on the material's domains (e.g. eps_r of an equipotential metal).
 */
function irrelevant(m: { id: string; select: readonly string[] }, p: string, mc: MatContext, hasTensor: () => boolean): boolean {
  // swelling counts only where a moisture physics is solved (a sealed domain needs no coefficient)
  const swelling = p === 'beta_moisture';
  if (mc.props.includes(p) && !swelling) return false;
  if (p === 'alpha') return true;
  if (!mc.nodes || !mc.domainsOf) return false;
  const doms = mc.domainsOf(m.select), tensor = (p === 'E' || p === 'nu') && hasTensor();
  // a solid solved with the stiffness tensor of the material reads no E and nu
  return doms.length > 0 && !mc.nodes.some((n) => !(tensor && mc.fullStiffness?.has(`${n.id} ${m.id}`)) && (swelling ? n.type === 'moisture' : (NEEDS[n.type] ?? []).includes(p)) && mc.domainsOf!((n.select ?? []) as string[]).some((d) => doms.includes(d)));
}

/** mesh settings in the words of the page */
const MESH_WORDS: Readonly<Record<string, string>> = { 'mesh.refine': 'the refinements', hmin: 'the smallest element size', hmaxZ: 'the element size along z', grading: 'the growth of the elements', maxLayerAspect: 'the limit for thin layers' };
/** Mesh settings a 3D box list or single cylinder does not read. A cylinder takes all but maxLayerAspect. */
function unusedMeshSettings(raw: Record<string, unknown>): string[] {
  const g = raw.geometry as { dim: number; features: Array<{ type: string }> };
  if (g.dim !== 3 || isStack3D(g) || g.features.some((f) => f.type === 'revolve')) return [];
  const mb = (raw.mesh ?? {}) as { size?: Record<string, unknown>; refine?: unknown[] };
  const solids = solidShapes(g.features), graded = solids.every((q) => q.type === 'box') && !!mb.refine?.length || solids.length === 1 && solids[0]!.type === 'cylinder' && !solids[0]!.many;
  return [...(mb.refine?.length && !graded ? ['mesh.refine'] : []), ...[...(graded ? [] : ['hmin', 'grading']), 'maxLayerAspect'].filter((k) => mb.size?.[k] !== undefined).map((k) => `mesh.size.${k}`)];
}

/** `combined`: the value joins two sources, note to show. */
interface LibraryValue { value?: number | Record<string, number>; error?: string; combined?: string }
/** Library value at temperature T, without a temperature when the property does not need one; error message otherwise. */
function libraryValue(lib: MaterialLibrary, id: string, p: string, o: MaterialEvalOptions, T: number | undefined): LibraryValue {
  const get = (q: MaterialEvalOptions): LibraryValue => { const v = lib.getProperty(id, p, q) as { value: number | Record<string, number>; combined?: { note: string } }; return { value: v.value, ...(v.combined ? { combined: v.combined.note } : {}) }; };
  try { return get(o); } catch (e) {
    if (T === undefined) return { error: (e as Error).message };
    try { return get({ ...o, T }); } catch (e2) { return { error: (e2 as Error).message }; }
  }
}

/**
 * Largest extinction coefficient, relative to the refractive index, that the lossless wave eigen solvers may leave out.
 * With k = 0.01 n the real permittivity n^2 - k^2 is 1e-4 below n^2 (about 5e-5 in frequency at most), and the
 * absorption-limited Q is n / (2 k) = 50. Above it n^2 is the wrong permittivity (a metal has n^2 - k^2 < 0).
 */
const MAX_KAPPA_RATIO = 0.01;

/** Search frequency from which a wave eigen solve takes the refractive index unless told otherwise, Hz (100 um). */
const OPTICAL_HZ = 3e12;

/**
 * Permittivity of the emw / emw-axisym eigen solvers. They read eps_r, and a library eps_r is a low-frequency value: at
 * an optical search frequency it differs from n^2 (oxide 3.9 against about 2.1). Default since 2026-12-26 (DevLog-083,
 * question 1): from OPTICAL_HZ on, eps_r = n^2 at lambda = c0 / search frequency (or at `lambdaAt`) for every material
 * without an eps_r override; below it eps_r. settings.permittivity 'optical' or 'low-frequency' fixes the choice; with
 * the second, a warning names each value that differs by more than 1 %. An index that exists but cannot be read, and
 * a strong absorber, stop the run, and so does a library material without any index.
 */
function opticalPermittivity(spec: Spec, study: StudyNode, nodes: Array<{ id: string; type: string; select?: unknown; settings?: unknown }>, table: MaterialTable,
  libAll: MaterialLibrary | null, runT: number | undefined, mc: MatContext, notes: string[], lambdaAt?: number): void {
  const scope = scopeOf(spec);
  for (const ph of nodes) {
    // a 2D wave comes here only with permittivity: low-frequency, for the comparison with the index at the end
    const flat = ph.type === 'emw-2d' && lowPermittivity(ph);
    if (ph.type !== 'emw' && ph.type !== 'emw-axisym' && !flat) continue;
    const choice = (ph.settings as { permittivity?: string } | undefined)?.permittivity;
    const f = lambdaAt !== undefined ? C0 / lambdaAt : searchFrequency(spec, study, ph.id);
    if (!(f > 0)) {
      if (choice === 'optical') throw new Error(`${ph.id}: permittivity 'optical' needs a search frequency (eigen study shift)`);
      // as in the 2D solver: nothing says whether the modes are optical, so a library material needs a stated choice
      const m = choice === undefined ? (spec.materials ?? []).find((x) => (x as { ref?: string }).ref && !('eps_r' in ((x as { override?: Record<string, unknown> }).override ?? {})) && opticalUser(x, { ...mc, nodes: [ph] }, [ph.type])) : undefined;
      if (m) throw new Error(`${ph.id}: no search frequency for the library material '${m.id}' (${(m as { ref?: string }).ref}): its permittivity holds at low frequency and its refractive index at a stated wavelength. Give the study a search frequency (settings.shift)${ph.type === 'emw' ? `, override eps_r of the material, or set permittivity: low-frequency in the settings of physics '${ph.id}'` : '; this solver always needs one'}`);
      continue;
    }
    const optical = choice === 'optical' || (choice === undefined && f >= OPTICAL_HZ), auto = choice === undefined;
    const lambda = C0 / f, um = `${Number((lambda * 1e6).toPrecision(6))} um`;
    const doms = new Set(mc.domainsOf!((ph.select ?? []) as string[]));
    for (const m of spec.materials ?? []) {
      const rec = table[m.id], ov = ((m as { override?: Record<string, unknown> }).override ?? {}) as Record<string, unknown>;
      if (!rec || !mc.domainsOf!(m.select).some((d) => doms.has(d))) continue;
      if ('eps_r' in ov || (flat && 'n' in ov)) continue;   // stated in the model
      const ref = (m as { ref?: string }).ref, id = ref?.replace(/^materials\//, '');
      const lib = libraryOf(libAll, m as { id: string });
      if ('n' in ov && !optical) { notes.push(`warning: material '${m.id}' gives a refractive index n, but this solver reads the permittivity eps_r (library value ${rec.eps_r ?? 'missing'}) and ignores n; override eps_r, or set permittivity: optical in the settings of physics '${ph.id}'`); continue; }
      if (!optical && f < OPTICAL_HZ) continue;
      let T = runT;
      if (m.T !== undefined) { try { const r = resolveQuantity(m.T, scope); if (!r.na) T = r.si; } catch { /* reported by materialT */ } }
      const v: LibraryValue = 'n' in ov ? { value: rec.n } : id && lib ? libraryValue(lib, id, 'n', { lambda }, T) : { error: 'no library material' };
      const n = v.value;
      // absorption: these solvers take one real permittivity, so n^2 stands only where the extinction coefficient is small
      const kv: { value?: number | Record<string, number>; error?: string } = 'kappa' in ov ? { value: rec.kappa } : id && lib ? libraryValue(lib, id, 'kappa', { lambda }, T) : {};
      const kMax = kv.value === undefined ? 0 : typeof kv.value === 'number' ? kv.value : Math.max(...Object.values(kv.value));
      // a crystal with two indices: a periodic cell, and a closed box that states its orientation, take them as a tensor (em3d)
      const two = ph.type === 'emw' && optical && n !== null && typeof n === 'object' && 'perp' in n && 'par' in n && (((ph as { bcs?: Array<{ type: string }> }).bcs ?? []).some((b) => b.type === 'periodic') || ((ph.settings as { crystals?: Array<{ material?: string }> } | undefined)?.crystals ?? []).some((c) => c.material === m.id)) ? n as { perp: number; par: number } : null;
      const absorbs = typeof n === 'number' && kMax > MAX_KAPPA_RATIO * n;
      const kUnknown = kv.value === undefined && kv.error !== undefined && !/has no property|no property/.test(kv.error);
      if (absorbs) {
        const text = `material '${m.id}' absorbs at ${um} (index n = ${n}, extinction coefficient k = ${Number(kMax.toPrecision(5))}, above ${MAX_KAPPA_RATIO} n), and this eigenmode solver takes only a real, lossless permittivity: n^2 = ${Number((n * n).toPrecision(5))} would be wrong (n^2 - k^2 = ${Number((n * n - kMax * kMax).toPrecision(5))})`;
        if (optical) throw new Error(`${ph.id}: ${text}. Leave the material out and set its surface to a conducting wall, or override eps_r${auto ? `; permittivity: low-frequency in the settings of '${ph.id}' takes the library permittivity` : ''}`);
        if (rec.eps_r !== undefined) notes.push(`warning: ${text}; the library permittivity ${rec.eps_r} used here is a low-frequency value`);
        continue;
      }
      if (two) {
        if (kMax > MAX_KAPPA_RATIO * Math.min(two.perp, two.par)) throw new Error(`${ph.id}: material '${m.id}' absorbs at ${um} (extinction coefficient k = ${Number(kMax.toPrecision(5))}), and a crystal takes only a lossless permittivity; override eps_r`);
        for (const k of Object.keys(rec)) if (k === 'eps_r' || k.startsWith('eps_r.')) delete rec[k];
        rec['eps_r.perp'] = two.perp ** 2; rec['eps_r.par'] = two.par ** 2;
        if (v.combined) notes.push(`warning: material '${m.id}': refractive index at ${T} K: ${v.combined}`);
        notes.push(`material '${m.id}': permittivity ${two.perp ** 2} across and ${two.par ** 2} along the crystal axis = n^2 with n = ${two.perp} and ${two.par} at ${um}, the wavelength of the search frequency`);
        if (kUnknown) notes.push(`warning: the absorption of material '${m.id}' at ${um} could not be checked and is taken as zero: ${kv.error!.slice(0, 160)}`);
        continue;
      }
      if (optical) {
        if (typeof n !== 'number' || !Number.isFinite(n)) {
          if (auto && rec.eps_r !== undefined && v.error !== undefined && /no library material/.test(v.error)) { notes.push(`warning: material '${m.id}' has no refractive index, so its permittivity ${rec.eps_r}, a low-frequency value, is used at ${um}; override eps_r with the value at this wavelength`); continue; }
          throw new Error(`${ph.id}: ${auto ? `at ${um} this solver uses the refractive index, and it` : "permittivity 'optical'"} needs a scalar refractive index of material '${m.id}' at ${um}: ${v.error ?? 'its index depends on direction'}. ${needsT(T, v.error) ? `${GIVE_T}, or override` : 'Override'} eps_r for it${auto ? ", or set permittivity: low-frequency" : ''}`);
        }
        const other = nodes.find((x) => x !== ph && !x.type.startsWith('emw') && (NEEDS[x.type] ?? []).includes('eps_r') && mc.domainsOf!((x.select ?? []) as string[]).some((d) => mc.domainsOf!(m.select).includes(d)));
        if (other) throw new Error(`${ph.id}: the refractive index at ${um} would also change the permittivity of '${m.id}' in physics '${other.id}'; override eps_r or solve them in separate studies`);
        for (const k of Object.keys(rec)) if (k.startsWith('eps_r.')) delete rec[k];
        rec.eps_r = n * n;
        if (v.combined) notes.push(`warning: material '${m.id}': refractive index at ${T} K: ${v.combined}`);
        notes.push(`material '${m.id}': permittivity ${n * n} = n^2 with n = ${n} at ${um}, the wavelength of the search frequency${auto ? `. This is the default from ${OPTICAL_HZ / 1e12} THz on; permittivity: low-frequency takes the library permittivity instead` : ''}${kMax > 0 ? `; its small absorption (k = ${Number(kMax.toPrecision(5))}) is left out, it limits Q to about ${Number((n / (2 * kMax)).toPrecision(3))}` : ''}`);
        if (kUnknown) notes.push(`warning: the absorption of material '${m.id}' at ${um} could not be checked and is taken as zero: ${kv.error!.slice(0, 160)}`);
      } else if (typeof n === 'number' && rec.eps_r !== undefined && Math.abs((n * n) / rec.eps_r - 1) > 0.01) {
        notes.push(`warning: material '${m.id}' uses the library permittivity ${rec.eps_r}, a low-frequency value; its refractive index at ${um} gives ${Number((n * n).toPrecision(5))}. Leave out permittivity: low-frequency in the settings of physics '${ph.id}', or override eps_r`);
      } else if (n === undefined && v.error && /depends on T/.test(v.error)) {
        notes.push(`warning: material '${m.id}' uses the library permittivity ${rec.eps_r ?? 'missing'}, a low-frequency value; it was not compared with the refractive index, which needs a material temperature T`);
      }
    }
  }
}

/**
 * Loss tangent of the wave solvers (emw, emw-axisym, emw-2d). A library tan_delta is stated at radio or microwave
 * frequencies, so from OPTICAL_HZ on, and where the study states no frequency, only a tan_delta stated by the model is
 * used (written in it, or a set of the library that it names); the library default is taken out of the table, with a
 * note. An emw run without a frequency that asks for `permittivity: low-frequency` keeps it, like the library
 * permittivity. Below OPTICAL_HZ it stays, with a warning where the run
 * frequency is outside the range for which the library permittivity or loss tangent is stated. A mode study without
 * settings.loss leaves out the library absorption: a warning where it is strong (a metal solved as a dielectric).
 */
function lossTangents(spec: Spec, study: StudyNode, nodes: Array<{ id: string; type: string; select?: unknown; settings?: unknown }>, table: MaterialTable,
  libAll: MaterialLibrary | null, runT: number | undefined, mc: MatContext, notes: string[], lambdaAt?: number): void {
  if (!libAll) return;
  const say = (t: string) => { if (!notes.includes(t)) notes.push(t); };
  for (const ph of nodes) {
    if (!['emw', 'emw-axisym', 'emw-2d', 'em-modes'].includes(ph.type)) continue;
    const several = lambdaAt === undefined && ph.type === 'emw-2d' && mc.multiFreq !== undefined;   // each frequency has its own table
    const f = lambdaAt !== undefined ? C0 / lambdaAt : ph.type === 'emw' || ph.type === 'emw-axisym' ? searchFrequency(spec, study, ph.id) : several ? mc.lowestFreq! : mc.lambda !== undefined ? C0 / mc.lambda : NaN;
    if (several && f < OPTICAL_HZ) continue;
    const choice = (ph.settings as { permittivity?: string } | undefined)?.permittivity;
    const low = f < OPTICAL_HZ || (!(f > 0) && choice === 'low-frequency');
    for (const m of spec.materials ?? []) {
      const ref = (m as { ref?: string }).ref, rec = table[m.id], ov = (m as { override?: Record<string, unknown> }).override ?? {};
      if (!ref || !rec || !opticalUser(m, { ...mc, nodes: [ph] }, [ph.type])) continue;
      const leaves = (libraryOf(libAll, m as { id: string; ref?: string })!.get?.(ref.replace(/^materials\//, '')) as { properties?: Record<string, { value?: unknown; valid?: { f?: { unit?: string; range?: [number, number] } } }> } | undefined)?.properties ?? {};
      const keys = Object.keys(rec).filter((k) => k === 'tan_delta' || k.startsWith('tan_delta.')), own = 'tan_delta' in ov;
      const alt = (m as { alternative?: string | Record<string, string> }).alternative, set = typeof alt === 'object' ? alt.tan_delta : alt;
      const named = !own && set !== undefined && ((leaves.tan_delta as LeafLike | undefined)?.alternatives ?? []).some((a) => a.id === set);
      if (!own && !named && !low && keys.length) {
        const v = keys.map((k) => rec[k]).join(', ');
        for (const k of keys) delete rec[k];
        say(`material '${m.id}' (${ref}): the library loss tangent ${v} is not used ${f > 0 ? `at an optical frequency (from ${OPTICAL_HZ / 1e12} THz on)` : 'because the study states no frequency'}; it is a radio or microwave value. Override tan_delta${ph.type === 'emw' && !(f > 0) ? `, give the study a search frequency (settings.shift) or set permittivity: low-frequency in the settings of physics '${ph.id}'` : ''} to include a loss`);
        continue;
      }
      if (ph.type === 'em-modes' && !low && (ph.settings as { loss?: boolean } | undefined)?.loss !== true && typeof rec.n === 'number' && !('n' in ov) && !('eps_r' in ov) && leaves.kappa) {
        let T = runT;
        if (m.T !== undefined) { try { const t = resolveQuantity(m.T, scopeOf(spec)); if (!t.na) T = t.si; } catch { /* reported by materialT */ } }
        const k = libraryValue(libraryOf(libAll, m as { id: string; ref?: string })!, ref.replace(/^materials\//, ''), 'kappa', { lambda: C0 / f }, T).value;
        if (typeof k === 'number' && k > MAX_KAPPA_RATIO * rec.n) say(`warning: material '${m.id}' (${ref}) absorbs strongly at this wavelength (index n = ${Number(rec.n.toPrecision(5))}, extinction coefficient k = ${Number(k.toPrecision(5))}), and this mode study leaves the absorption out, so it uses the permittivity ${Number((rec.n * rec.n).toPrecision(5))} instead of ${Number((rec.n * rec.n - k * k).toPrecision(5))}. Set loss: true in the settings of physics '${ph.id}'`);
      }
      if (!low && !named) continue;
      if (low && (ph.type === 'emw' || (ph.type === 'emw-2d' && !('n' in ov))) && !own && rec.tan_delta === undefined && leaves.tan_delta && leaves.tan_delta.value !== 'N/A')
        say(`warning: material '${m.id}' (${ref}): its library loss tangent depends on direction, frequency or temperature and could not be read as one number; ${ph.type === 'emw' ? 'no loss of this material enters Q' : 'it is taken as zero'}. Override tan_delta to include the loss`);
      for (const [p, text] of [['eps_r', 'permittivity'], ['tan_delta', 'loss tangent']] as const) {
        if (p in ov || !Object.keys(rec).some((k) => k === p || k.startsWith(`${p}.`)) || (p === 'eps_r' && (choice === 'optical' || rec.n !== undefined)) || (p === 'tan_delta' && ph.type === 'em-modes') || (p === 'eps_r' && !low)) continue;
        const r = leaves[p]?.valid?.f;
        if (!r?.unit || !r.range) continue;
        const [lo, hi] = r.range.map((x) => (resolveQuantity({ value: x, unit: r.unit! }, scopeOf(spec)) as { si: number }).si) as [number, number];
        if (f < lo * (1 - 1e-9) || f > hi * (1 + 1e-9)) say(`warning: material '${m.id}' (${ref}): the library ${text} is stated for ${r.range[0] === r.range[1] ? r.range[0] : `${r.range[0]} to ${r.range[1]}`} ${r.unit}; the run frequency is outside and the value is used as it is`);
      }
    }
  }
}

/** Search frequency (Hz) of the emw / emw-axisym eigen solve of one physics node, NaN when none is stated. */
function searchFrequency(spec: Spec, study: StudyNode, physicsId: string): number {
  const om = ((spec as { couplings?: Array<{ type: string; to: string; settings?: { optical?: { shift?: unknown } } }> }).couplings ?? []).find((c) => c.type === 'optomechanical' && c.to === physicsId);
  const sh = om?.settings?.optical?.shift ?? (study.settings as { shift?: unknown } | undefined)?.shift;
  if (sh === undefined) return NaN;
  const r = resolveQuantity(sh, scopeOf(spec));
  return r.na || !(r.si > 0) ? NaN : r.si;
}

/** Note where plain elasticity solves a crystal, whose library entry has a stiffness tensor, as isotropic (E, nu). */
function isotropicNotes(spec: Spec, nodes: Array<{ id: string; type: string; select?: unknown }>, types: string[], lib: MaterialLibrary | null, runT: number | undefined, mc: MatContext, table: Record<string, Record<string, number>>, notes: string[]): void {
  if (!lib || !types.includes('elastic')) return;
  const wet = new Set(((spec as { couplings?: Array<{ type: string; from: string }> }).couplings ?? []).filter((c) => c.type === 'acoustic-structure').map((c) => c.from));
  const here = new Set(nodes.map((n) => n.id));   // a study of the solid alone does not run the coupling
  const used = new Set(((spec as { couplings?: Array<{ type: string; from: string; to: string }> }).couplings ?? []).filter((c) => (c.type === 'piezoelectric' || c.type === 'optomechanical') && here.has(c.from) && here.has(c.to)).flatMap((c) => [c.from, c.to]));
  for (const ph of nodes) {
    if (ph.type !== 'elastic' || used.has(ph.id)) continue;
    const doms = new Set(mc.domainsOf!((ph.select ?? []) as string[])), tensor = crystalMaterials(spec, ph.id);
    for (const m of spec.materials ?? []) {
      const id = (m as { ref?: string }).ref?.replace(/^materials\//, ''), r = table[m.id] ?? {};
      if (!id || tensor.has(m.id) || !mc.domainsOf!(m.select).some((d) => doms.has(d))) continue;
      if (typeof libraryValue(libraryOf(lib, m as { id: string })!, id, 'C', {}, runT).value === 'object')
        notes.push(`material '${m.id}' is a crystal with a direction-dependent stiffness in the library; this study solves it as isotropic, from E and nu (E = ${Number(((r.E ?? NaN) / 1e9).toPrecision(5))} GPa, nu = ${Number((r.nu ?? NaN).toPrecision(5))}), an average over all directions${wet.has(ph.id) ? '' : `. To use the direction-dependent stiffness, list the orientation of the material under crystals in the settings of physics '${ph.id}'`}`);
    }
  }
}

/** Notes of materialT (stated once by prepareRun, not repeated per materialsAt wavelength). */
const MATERIAL_T_NOTE = /^materials\.[^ ]+(\.T: | \(materials\/[^)]*\): library values at T = )/;

/**
 * Temperature (K) for the library leaves of one material: the node `T` (params allowed) when given and resolvable,
 * else the run temperature. A node T gets a provenance note on a `ref:` material (and on a material without `ref:`,
 * a note that it has no effect there); an N/A or unresolvable node T falls back to the run T with a note.
 */
function materialT(m: { id: string; T?: unknown }, scope: ReturnType<typeof scopeOf>, runT: number | undefined, ref: string | undefined, hasOverride: boolean, notes: string[]): number | undefined {
  if (m.T === undefined) return runT;
  let r: { na?: boolean; si: number } | undefined;
  try { r = resolveQuantity(m.T, scope) as { na?: boolean; si: number }; } catch (e) {
    notes.push(`materials.${m.id}.T: not resolvable (${(e as Error).message.slice(0, 120)})${runT !== undefined ? `; run temperature ${runT} K used` : '; no temperature for the library'}`);
    return runT;
  }
  if (r.na || !(Number.isFinite(r.si) && r.si > 0)) {
    notes.push(`materials.${m.id}.T: N/A${runT !== undefined ? `; run temperature ${runT} K used` : '; no temperature for the library'}`);
    return runT;
  }
  if (!ref) { notes.push(`materials.${m.id}.T: ${r.si} K has no effect (no library reference; override values are used as given)`); return r.si; }
  notes.push(`materials.${m.id} (${ref}): library values at T = ${r.si} K (material temperature)${runT !== undefined && runT !== r.si ? `, not at the run temperature ${runT} K` : ''}${hasOverride ? '; override values as given' : ''}`);
  return r.si;
}

/** True unless the property evaluates without a temperature (a T-independent leaf; DevLog-066). */
function dependsOnT(lib: MaterialLibrary, id: string, p: string, o: MaterialEvalOptions): boolean {
  try { lib.getProperty(id, p, o); return false; } catch { return true; }
}

/**
 * Library dn/dlambda for one `ref:` material (DevLog-043 R2): for every em-modes physics with settings.dispersion
 * whose selection meets the material, unless settings.dispersion.dndlambda.<material> (em-modes reads it first) or a
 * material override dn_dlambda gives it. Scalar n -> dn_dlambda; uniaxial n -> dn_dlambda.perp / .par. Each value gets
 * a provenance note; piecewise-linear (table) slopes and extrapolation are spelled out.
 */
function libraryDispersion(m: { id: string; select: readonly string[] }, id: string, ref: string, rec: Record<string, number>, lib: MaterialLibrary, mc: MatContext,
  T: number | undefined, has: (rec: Record<string, number>, p: string) => boolean, notes: string[]): void {
  const doms = mc.domainsOf!(m.select);
  const entry = mc.dispersion!.find((d) => !d.overrides.has(m.id) && doms.some((x) => d.domains.has(x)));
  if (!entry || has(rec, 'dn_dlambda')) return;
  const comps: Array<'perp' | 'par' | undefined> = rec.n !== undefined ? [undefined] : rec['n.perp'] !== undefined && rec['n.par'] !== undefined ? ['perp', 'par'] : [];
  if (!comps.length) return;   // no n (eps_r only): em-modes reports it
  const lam = mc.lambda;
  if (lam === undefined) { notes.push(`materials.${m.id} (${ref}).dn_dlambda: no mode wavelength in the study: library dispersion not evaluated`); return; }
  if (typeof lib.get !== 'function') { notes.push(`materials.${m.id} (${ref}).dn_dlambda: the injected material library has no get(): library dispersion not available`); return; }
  const lo = entry.library[m.id] ?? {};
  for (const c of comps) {
    const key = c ? `dn_dlambda.${c}` : 'dn_dlambda';
    try {
      // the temperature only for a T-dependent n (DevLog-066: e.g. Si n is a 293 K table in lambda)
      const useT = T !== undefined && dependsOnT(lib, id, 'n', { lambda: lam, ...(c ? { component: c } : {}), ...(lo.alternative ? { alternative: lo.alternative } : {}), ...(lo.extrapolate ? { extrapolate: true } : {}) });
      const r = dispersion(lib as unknown as Library, id, lam, {
        ...(useT ? { T } : {}), ...(c ? { component: c } : {}), ...(lo.alternative ? { alternative: lo.alternative } : {}), ...(lo.extrapolate ? { extrapolate: true } : {}),
      });
      rec[key] = r.dn_dlambda;
      const flags = [
        r.derivative === 'piecewise-linear' ? 'piecewise-linear: slope of the table segment(s) around lambda, only as good as the node spacing' : r.derivative,
        ...(r.extrapolated ? ['extrapolated beyond the stored validity range'] : []),
      ];
      notes.push(`materials.${m.id}.${key}: ${r.dn_dlambda} 1/m from ${ref} n${c ? ` (${c})` : ''}${lo.alternative ? ` alternative ${lo.alternative}` : ''} at lambda = ${lam} m${useT ? ` and T = ${T} K` : ''}, central difference h = ${r.h} m (${flags.join('; ')}); source: ${r.nValue.source.slice(0, 160)}`);
      const nUsed = c ? rec[`n.${c}`]! : rec.n!;
      if (Math.abs(nUsed - r.n) > 1e-12 * Math.abs(r.n)) notes.push(`materials.${m.id}: n${c ? `.${c}` : ''} ${nUsed} (override) differs from the library n ${r.n} whose slope gives ${key}`);
    } catch (e) { notes.push(`materials.${m.id} (${ref}).${key}: ${(e as Error).message.slice(0, 160)}`); }
  }
}

/** Relative half step of the dkappa/dlambda central difference (same as @amp/materials dispersion() for dn/dlambda). */
const KAPPA_REL_STEP = 1e-4;

/**
 * Library dkappa/dlambda for one lossy `ref:` material (DevLog-043 R7, lane E2): for an em-modes physics with both
 * settings.loss and settings.dispersion whose selection meets the material, unless settings.dispersion.dkappadlambda.<id>
 * or a material override dkappa_dlambda gives it. Central difference of the library kappa over lambda (1 +- 1e-4),
 * with a provenance note (table kappa: slope of the table segment(s), named piecewise-linear). An override kappa is
 * noted when it differs from the library kappa whose slope is used.
 */
function libraryKappaDispersion(m: { id: string; select: readonly string[] }, id: string, ref: string, rec: Record<string, number>, lib: MaterialLibrary, mc: MatContext,
  T: number | undefined, has: (rec: Record<string, number>, p: string) => boolean, notes: string[]): void {
  if (rec.kappa === undefined || has(rec, 'dkappa_dlambda')) return;
  const doms = mc.domainsOf!(m.select);
  const entry = mc.dispersion!.find((d) => d.loss && !d.kOverrides?.has(m.id) && doms.some((x) => d.domains.has(x)));
  if (!entry) return;
  const lam = mc.lambda;
  if (lam === undefined) { notes.push(`materials.${m.id} (${ref}).dkappa_dlambda: no mode wavelength in the study: library kappa dispersion not evaluated`); return; }
  const h = KAPPA_REL_STEP * lam;
  const o = { ...(T !== undefined && dependsOnT(lib, id, 'kappa', { lambda: lam }) ? { T } : {}) };
  try {
    const at = (l: number) => {
      const v = lib.getProperty(id, 'kappa', { ...o, lambda: l }) as { value: number | Record<string, number>; extrapolated?: boolean; source?: string };
      if (typeof v.value !== 'number') throw new Error('tensor kappa is not supported');
      return v;
    };
    const c = at(lam), p = at(lam + h), mm = at(lam - h);
    const dk = ((p.value as number) - (mm.value as number)) / (2 * h);
    rec.dkappa_dlambda = dk;
    const leaf = (typeof lib.get === 'function' ? (lib.get(id) as { properties?: Record<string, { fit?: unknown; table?: unknown }> } | undefined) : undefined)?.properties?.kappa;
    const kind = leaf?.table ? 'piecewise-linear: slope of the table segment(s) around lambda, only as good as the node spacing' : leaf?.fit ? 'smooth' : 'library value';
    const extra = c.extrapolated || p.extrapolated || mm.extrapolated ? '; extrapolated beyond the stored validity range' : '';
    notes.push(`materials.${m.id}.dkappa_dlambda: ${dk} 1/m from ${ref} kappa at lambda = ${lam} m, central difference h = ${h} m (${kind}${extra})${c.source ? `; source: ${String(c.source).slice(0, 160)}` : ''}`);
    const kl = c.value as number;
    if (Math.abs(rec.kappa - kl) > 1e-12 * Math.abs(kl)) notes.push(`materials.${m.id}: kappa ${rec.kappa} (override) differs from the library kappa ${kl} whose slope gives dkappa_dlambda`);
  } catch (e) { notes.push(`materials.${m.id} (${ref}).dkappa_dlambda: ${(e as Error).message.slice(0, 160)}`); }
}

/** SI reference unit of a property from the registry (for the values written into the prepared spec). */
function unitOf(_spec: Spec, prop: string): string | undefined {
  return (physicsRegistry().get('property', prop) as { unit?: string } | undefined)?.unit;
}

function pickStudy(spec: Spec, physicsId: string, cs: Record<string, unknown> | undefined, studyId?: string): StudyNode {
  if (studyId !== undefined) {
    const s = (spec.studies ?? []).find((x) => x.id === studyId);
    if (!s) throw new Error(`no study '${studyId}' in spec`);
    return s;
  }
  const st = (spec.studies ?? []).filter((s) => !(s as { physics?: string[] }).physics || (s as { physics?: string[] }).physics!.includes(physicsId));
  const want = ((cs?.study as { type?: string } | undefined)?.type ?? '').replace('transient', 'time');
  const hit = st.find((s) => s.type === want) ?? st.find((s) => s.type !== 'parametric') ?? st[0];
  if (!hit) throw new Error(`no study for physics ${physicsId}`);
  return hit;
}

/** Time study with dt scaled by dtFactor, rounded so that (stop - start) / dt is an integer (the step count rounds). */
function scaleDt(spec: Spec, st: StudyNode, f: number, notes: string[]): StudyNode {
  const scope = resolveParams(spec.params ?? {}).scope;
  const set = (st.settings ?? {}) as { start: unknown; stop: unknown; dt: unknown };
  const si = (q: unknown) => { const r = resolveQuantity(q, scope); if (r.na) throw new Error('time study value is N/A'); return r.si; };
  const t0 = si(set.start), t1 = si(set.stop), dt = si(set.dt) * f;
  const n = Math.max(1, Math.round((t1 - t0) / dt));
  const dtR = (t1 - t0) / n;
  notes.push(`time: steps ${f} times as long: ${si(set.dt)} s -> ${dtR} s (${n} steps${Math.abs(dtR - dt) > 1e-12 * dt ? `, rounded from ${dt} s` : ''})`);
  // growing steps: the same times are passed with 1 / f times as many steps
  const g = (st.settings as { growth?: number; dtMax?: unknown }), more = g.growth !== undefined ? { growth: g.growth ** f, ...(g.dtMax !== undefined ? { dtMax: { value: si(g.dtMax) * f, unit: 's' } } : {}) } : {};
  return { ...st, settings: { ...(st.settings as Record<string, unknown>), dt: { value: dtR, unit: 's' }, ...more } } as StudyNode;
}
