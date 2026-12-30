// SPDX-License-Identifier: GPL-3.0-or-later
// @amp/geom/spec: amp-spec/0 bindings of the geometry features. (1) GEOM_FEATURES: the registry entries that supersede
// the provisional seed of @amp/spec (register with {replace: true}); (2) geometryFromSpec: spec geometry block ->
// Geometry2D (2D / axisym) or a list of 3D primitives. This subpath depends on @amp/spec and zod; the main @amp/geom
// entry stays dependency-free (robust-predicates only).
//
// Sub-entity names (confirmed for L2, DevLog-003 s.5 item 4):
//   rect bottom/right/top/left (+ points p0..p3), circle and ellipse edge, polygon e0..e(n-1) (+ v0..), pixels edge, arc e0,
//   polyline e0.. (+ v0..), box xmin/xmax/ymin/ymax/zmin/zmax, cylinder side/bottom/top (bottom at `base`).
//   union / intersection / difference (single-domain target): result domain = feature id; fragment: origin ids
//   joined with '&'; boundaries keep their creating feature's id; pieces `#k`; `parent` lists the origins.
// 3D layer stacks (DevLog-044): in a dim 3 geometry the 2D features are sketches for one `extrude` feature, whose
//   layers each name a sketch (earlier 2D features); names in stack.ts. Boxes and z cylinders that are neither a box
//   list nor one cylinder are converted to a stack (stackFromSolids).

import * as z from 'zod';
import { asWhole, quantity, vector, nodeId, resolveQuantity, POS, type Registration, type Registry, type ScopeValue, type CheckIssue } from '@amp/spec';
import { buildGeometry2D, type Feature, type Geometry2D } from './model.ts';
import { revolve } from './extrude.ts';
import { buildStack, stackFromSolids, MIXED_STACK_ID, type LevelMap, type Stack } from './stack.ts';
import type { Vec2 } from './curves.ts';
import { FRESH } from '@amp/spec/fresh';

const owner = '@amp/geom';
/** 2D features: 2D and axisymmetric geometries, and sketches of an extrude feature in 3D (DevLog-044) */
const D2 = ['2d', '2d-axisym', '3d'] as const;
const ids = z.array(nodeId).min(1);
const SKETCH_TYPES = new Set(['rect', 'circle', 'ellipse', 'polygon', 'pixels', 'arc', 'polyline', 'union', 'intersection', 'difference', 'fragment']);
const layerSchema = z.strictObject({
  id: nodeId.optional(),
  z0: quantity('m').optional(),
  thickness: quantity('m', POS),
  sketch: z.array(nodeId),
  nz: quantity('1', { ge: 1, le: 100000, whole: true }).optional().meta({ description: 'Cells through the layer: a whole number, a parameter or a formula with a whole result' }),
  dz: quantity('m', POS).optional(),
  slopes: z.array(z.strictObject({
    of: nodeId.meta({ description: 'The part of this layer whose walls lean: a 2D feature of the sketch' }),
    angle: quantity('1').optional().meta({ description: 'Angle of the walls from the vertical, for example 15 deg; the part grows away from the plane where the sketch is drawn, with a negative angle it shrinks. Or give scale' }),
    scale: vector('1', 2).optional().meta({ description: 'Instead of an angle: the outline at the far side of the layer is the drawn one with x and y multiplied by these factors about center, and straight lines join equal points of the two outlines. A mask that shrinks in proportion, or a hole whose two ellipses are both known' }),
    drawnScale: vector('1', 2).optional().meta({ description: 'With scale: factors of the outline at the drawn side of the layer itself, default 1 and 1. Lets several layers with one sketch follow a curved wall' }),
    center: vector('m', 2).optional().meta({ description: 'With scale: the point that stays in place, default the origin' }),
    walls: z.array(z.string()).min(1).optional().meta({ description: 'Walls of the part that lean, as boundaries of the sketch; default all of them' }),
  }).superRefine((s, c) => { if ((s.angle === undefined) === (s.scale === undefined)) c.addIssue({ code: 'custom', message: 'give either angle or scale' }); if (s.scale === undefined && (s.center !== undefined || s.drawnScale !== undefined)) c.addIssue({ code: 'custom', message: 'center and drawnScale belong to scale' }); })).min(1).optional().meta({ description: 'Walls that lean, as etching leaves them; without it every wall is upright' }),
  drawn: z.enum(['top', 'bottom']).optional().meta({ description: 'Side of the layer at which the sketch is the outline, for layers with leaning walls; default top' }),
});
const pairs = z.array(vector('m', 2)).min(1);
const levelSchema = z.strictObject({
  at: z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]*\.(top|bottom)$/, { message: "a level is '<layer id>.top' or '<layer id>.bottom'" }),
  x: pairs.optional().meta({ description: 'pairs [drawn x, x at this level], rising; linear between them, the shift of the end pair outside' }),
  y: pairs.optional().meta({ description: 'pairs [drawn y, y at this level]' }),
  z: pairs.optional().meta({ description: 'pairs [drawn x, rise of the level there]' }),
});
/** level maps: the level exists and is named once, drawn and moved positions rise */
function checkLevels(n: Record<string, unknown>): CheckIssue[] {
  const s = n.settings as { layers?: Array<{ id?: string }>; map?: Array<{ at: string; x?: unknown[]; y?: unknown[]; z?: unknown[] }> } | undefined, out: CheckIssue[] = [], ids = (s?.layers ?? []).map((L, k) => L.id ?? `L${k}`), seen = new Map<number, string>();
  if (s?.map?.length && s.layers?.some((L) => (L as { slopes?: unknown[] }).slopes?.length)) out.push({ path: ['settings', 'map'], message: 'level maps and sloped walls (slopes of a layer) cannot be combined; use one of them' });
  (s?.map ?? []).forEach((m, i) => {
    const [id, side] = m.at.split('.') as [string, string], k = ids.indexOf(id), path = ['settings', 'map', i];
    if (k < 0) { out.push({ path: [...path, 'at'], message: `there is no layer '${id}'` }); return; }
    const plane = side === 'top' ? k + 1 : k;
    if (seen.has(plane)) out.push({ path: [...path, 'at'], message: `'${m.at}' is the same level as '${seen.get(plane)}'` });
    seen.set(plane, m.at);
  });
  return out;
}
/** extrude check: every sketch id names an earlier 2D feature; layer ids unique, not reserved */
function checkExtrude(n: Record<string, unknown>, ctx: { spec: Record<string, unknown> }): CheckIssue[] {
  const out: CheckIssue[] = [];
  const feats = ((ctx.spec.geometry as { features?: Array<{ id: string; type: string }> } | undefined)?.features ?? []);
  const self = feats.findIndex((f) => f.id === n.id);
  const before = new Map(feats.slice(0, self < 0 ? feats.length : self).map((f) => [f.id, f.type]));
  const layers = ((n.settings as { layers?: Array<{ id?: string; sketch?: string[] }> } | undefined)?.layers ?? []);
  const seen = new Map<string, number>();
  layers.forEach((L, k) => {
    const lid = L.id ?? `L${k}`;
    if (lid === 'top' || lid === 'bottom') out.push({ path: ['settings', 'layers', k, 'id'], message: `layer id '${lid}' is reserved (stack top / bottom caps)` });
    if (seen.has(lid)) out.push({ path: ['settings', 'layers', k, 'id'], message: `duplicate layer id '${lid}': used by layer ${seen.get(lid)! + 1} and by layer ${k + 1}` });
    else seen.set(lid, k);
    (L.sketch ?? []).forEach((x, j) => {
      const t = before.get(x);
      if (t === undefined) out.push({ path: ['settings', 'layers', k, 'sketch', j], code: 'unknown_feature', message: `'${x}' is not an earlier geometry feature` });
      else if (!SKETCH_TYPES.has(t)) out.push({ path: ['settings', 'layers', k, 'sketch', j], message: `'${x}' is a ${t}; a layer sketch takes 2D features` });
    });
    // a part that a later boolean of the same sketch uses up leaves no domain of its own (model.ts)
    const list = (L.sketch ?? []).filter((x) => before.has(x)), need = new Set<string>(), nodes = feats as unknown as FeatureNodeLike[], at = (id: string) => nodes.findIndex((f) => f.id === id);
    const walk = (id: string): void => { const i = at(id); if (i < 0 || need.has(id) || !SKETCH_TYPES.has(nodes[i]!.type)) return; need.add(id); for (const x of inputsOf(nodes[i]!)) walk(x); };
    list.forEach(walk);
    for (const x of list) {
      const by = nodes.filter((f) => need.has(f.id) && inputsOf(f).includes(x)).at(-1), s = by?.settings as { base?: string; tools?: string[]; keepTools?: boolean } | undefined;
      if (by && !(by.type === 'difference' && s?.keepTools && s.base !== x)) out.push({ path: ['settings', 'layers', k, 'sketch', (L.sketch ?? []).indexOf(x)], code: 'consumed_feature', severity: 'notice', message: `'${x}' is used up by the ${by.type} '${by.id}' and is no part of layer '${lid}'${by.type === 'difference' && s?.base !== x ? `; set keepTools: true in '${by.id}' to keep it` : ''}` });
    }
  });
  return out;
}

/** box / cylinder check: in a geometry of mixed boxes / cylinders (a stack) the stack id is reserved (DevLog-044 s.7) */
function checkSolid(n: Record<string, unknown>, ctx: { spec: Record<string, unknown> }): CheckIssue[] {
  const geo = ctx.spec.geometry as { dim?: number; features?: Array<{ type: string }> } | undefined;
  if (n.id !== MIXED_STACK_ID || !geo || typeof geo.dim !== 'number' || !Array.isArray(geo.features) || !isStack3D({ dim: geo.dim, features: geo.features })) return [];
  return [{ path: ['id'], message: `id '${MIXED_STACK_ID}' is reserved in a geometry of mixed boxes / cylinders: it names the whole stack (dom:${MIXED_STACK_ID}, bnd:${MIXED_STACK_ID}.top / .bottom); rename the solid` }];
}

export const GEOM_FEATURES: Registration[] = [
  { kind: 'feature', type: 'rect', owner, dims: D2, description: 'Axis-aligned rectangle; boundaries bottom/right/top/left, points p0..p3',
    settings: z.strictObject({ size: vector('m', 2), center: vector('m', 2) }) },
  { kind: 'feature', type: 'circle', owner, dims: D2, description: 'Disk; boundary edge',
    settings: z.strictObject({ center: vector('m', 2), radius: quantity('m') }) },
  { kind: 'feature', type: 'ellipse', owner, dims: D2, description: 'Ellipse with semi-axes along (cos rot, sin rot) and its normal; boundary edge',
    settings: z.strictObject({ center: vector('m', 2), semiAxes: vector('m', 2), rotation: quantity('1').optional() }) },
  { kind: 'feature', type: 'polygon', owner, dims: D2, description: 'Simple polygon; boundaries e0..e(n-1) (edge i from point i to i+1), points v0..',
    settings: z.strictObject({ points: z.array(vector('m', 2)).min(3) }) },
  { kind: 'feature', type: 'pixels', owner, dims: D2, description: 'Pattern of equal cells drawn as rows of 0 and 1. Cells that share a side form one region; every region is a domain of this feature (#1, #2, ...); boundary edge',
    settings: z.strictObject({ rows: z.array(z.string().regex(/^[01]+$/)).min(1).max(256).meta({ description: 'One text per row, the top row first; 1 = filled, 0 = empty' }), pixel: vector('m', 2).meta({ description: 'Width and height of a cell' }), center: vector('m', 2),
      corner: quantity('m').optional().meta({ description: 'Where two filled cells touch only at a corner. 0 (default): they share that one point. Above zero: a bridge, both empty cells are filled up to this distance from the point. Below zero: a gap, both filled cells lose that corner' }) }),
    check: (n) => { const r = (n.settings as { rows?: string[] } | undefined)?.rows ?? []; return r.some((x) => x.length !== r[0]!.length) ? [{ path: ['settings', 'rows'], message: 'rows must all have the same length' }] : []; } },
  { kind: 'feature', type: 'arc', owner, dims: D2, description: 'Circular arc (embedded curve); boundary e0, points v0, v1',
    settings: z.strictObject({ center: vector('m', 2), radius: quantity('m'), start: quantity('1'), end: quantity('1') }) },
  { kind: 'feature', type: 'polyline', owner, dims: D2, description: 'Open polyline (embedded curve); boundaries e0.., points v0..',
    settings: z.strictObject({ points: z.array(vector('m', 2)).min(2) }) },
  { kind: 'feature', type: 'union', owner, dims: D2, refs: ['inputs'], description: 'Union of earlier features: one domain named after this feature',
    settings: z.strictObject({ inputs: z.array(nodeId).min(2) }) },
  { kind: 'feature', type: 'intersection', owner, dims: D2, refs: ['inputs'], description: 'Intersection of earlier features: one domain named after this feature',
    settings: z.strictObject({ inputs: z.array(nodeId).min(2) }) },
  { kind: 'feature', type: 'difference', owner, dims: D2, refs: ['base', 'tools'], description: 'base minus tools, named after this feature; keepTools keeps the tools as separate domains',
    settings: z.strictObject({ base: nodeId, tools: ids, keepTools: z.boolean().optional() }) },
  { kind: 'feature', type: 'fragment', owner, dims: D2, refs: ['inputs'], description: 'Split overlapping inputs into explicit pieces named by their origin domains joined with &',
    settings: z.strictObject({ inputs: ids }) },
  { kind: 'feature', type: 'extrude', owner, dims: ['3d'], check: (n, ctx) => [...checkExtrude(n, ctx), ...checkLevels(n)],
    description: 'Layer stack along z: each layer (id, thickness, optional z0, nz or dz) extrudes its own sketch of earlier 2D features; domains <2D domain>.<layer>, walls <2D boundary>.<layer>, caps <2D domain>.<layer>.top / .bottom',
    settings: z.strictObject({ z0: quantity('m').optional(), axis: z.enum(['x', 'y', 'z']).optional().meta({ description: 'Direction of the stack, default z. The body is drawn as along z and then turned: with y, sketch x is the height z of the model and sketch y its x; with x, sketch x is y and sketch y is z. For bodies whose side view is the sketch' }), layers: z.array(layerSchema).min(1), map: z.array(levelSchema).min(1).optional().meta({ description: 'Leaning walls: shifts the levels between layers after meshing. Straight walls stay flat plates; every pair lies on a line of the sketches' }),
      bend: z.strictObject({ radius: quantity('m'), level: quantity('m').optional().meta({ description: 'Height z at which lengths along x stay as drawn, default 0' }) }).optional().meta({ description: 'Bends the body to an arc about a line along sketch y; sketch x becomes the length along the arc. Positive radius: centre above, the ends rise. A change of shape, not a load: no stress comes from it' }) }) },
  { kind: 'feature', type: 'revolve', owner, dims: ['3d'], refs: ['sketch'],
    description: 'Sketch of earlier 2D features (x = distance from the axis, y = z) turned about the z axis: spheres in shells, cones, stepped round lines. Domains <2D domain>.<id>, walls <2D boundary>.<id>; with an angle below a full turn the cut faces <2D domain>.<id>.start (y = 0) and .end',
    settings: z.strictObject({ sketch: ids, angle: quantity('1', POS).optional().meta({ description: 'Default a full turn; 90 deg with two symmetry planes solves a quarter' }), sectors: quantity('1', { ge: 3, le: 720, whole: true }).optional().meta({ description: 'Cells around the axis, a whole number, a parameter or a formula with a whole result; default: arcs no longer than mesh.size.hmax' }) }) },
  { kind: 'feature', type: 'box', owner, dims: ['3d'], check: checkSolid, description: 'Axis-aligned box; boundaries xmin/xmax/ymin/ymax/zmin/zmax',
    settings: z.strictObject({ size: vector('m', 3), center: vector('m', 3) }) },
  { kind: 'feature', type: 'cylinder', owner, dims: ['3d'], check: checkSolid, description: 'Circular cylinder from base centre along axis; boundaries side/bottom/top',
    settings: z.strictObject({ radius: quantity('m'), height: quantity('m'), base: vector('m', 3), axis: z.enum(['x', 'y', 'z']) }) },
];

/** Supersede the provisional feature registrations (and add the ones the seed lacks). */
export function registerGeomFeatures(reg: Registry): Registry {
  for (const r of GEOM_FEATURES) reg.register(r, { replace: true });
  return reg;
}

export type Resolver = { q(v: unknown): number; vec(v: unknown, n: number): number[] };

/** SI resolver over a resolved param scope (resolveParams(spec.params).scope); N/A is an error for geometry. */
export function makeResolver(scope: ReadonlyMap<string, ScopeValue>): Resolver {
  const q = (v: unknown): number => {
    const r = resolveQuantity(v, scope);
    if (r.na) throw new Error('geom: N/A is not a valid geometry value');
    return r.si;
  };
  const vec = (v: unknown, n: number): number[] => {
    let out: number[];
    if (Array.isArray(v)) out = v.map(q);
    else if (v && typeof v === 'object' && 'value' in v && 'unit' in v && Array.isArray((v as { value: unknown }).value)) {
      const { value, unit } = v as { value: number[]; unit: string };
      out = value.map((x) => q({ value: x, unit }));
    } else throw new Error('geom: expected a vector');
    if (out.length !== n) throw new Error(`geom: expected a ${n}-vector`);
    return out;
  };
  return { q, vec };
}

export interface FeatureNodeLike { id: string; type: string; settings?: Record<string, unknown> }
export type Solid3D =
  | { type: 'box'; id: string; x: [number, number]; y: [number, number]; z: [number, number] }
  | { type: 'cylinder'; id: string; radius: number; height: number; base: [number, number, number]; axis: 'x' | 'y' | 'z' };

/** One spec feature node -> @amp/geom 2D feature (lengths SI). */
export function featureFromSpec(n: FeatureNodeLike, R: Resolver): Feature {
  const s = n.settings ?? {};
  const v2 = (x: unknown) => R.vec(x, 2) as Vec2;
  switch (n.type) {
    case 'rect': {
      const [w, h] = R.vec(s.size, 2), [cx, cy] = R.vec(s.center, 2);
      return { id: n.id, type: 'rect', x: [cx! - w! / 2, cx! + w! / 2], y: [cy! - h! / 2, cy! + h! / 2] };
    }
    case 'circle': return { id: n.id, type: 'circle', c: v2(s.center), r: R.q(s.radius) };
    case 'ellipse': {
      const [rx, ry] = R.vec(s.semiAxes, 2);
      return { id: n.id, type: 'ellipse', c: v2(s.center), rx: rx!, ry: ry!, rot: s.rotation === undefined ? 0 : R.q(s.rotation) };
    }
    case 'polygon': return { id: n.id, type: 'polygon', points: (s.points as unknown[]).map(v2) };
    case 'pixels': return { id: n.id, type: 'pixels', rows: s.rows as string[], size: v2(s.pixel), c: v2(s.center), corner: s.corner === undefined ? 0 : R.q(s.corner) };
    case 'arc': return { id: n.id, type: 'arc', c: v2(s.center), r: R.q(s.radius), a0: R.q(s.start), a1: R.q(s.end) };
    case 'polyline': return { id: n.id, type: 'polyline', points: (s.points as unknown[]).map(v2) };
    case 'union': case 'intersection': case 'fragment': return { id: n.id, type: n.type, inputs: s.inputs as string[] };
    case 'difference': {
      const f: Feature = { id: n.id, type: 'difference', target: s.base as string, tools: s.tools as string[] };
      if (s.keepTools) f.keepTools = true;
      return f;
    }
    default: throw new Error(`geom: feature type '${n.type}' is not a 2D feature`);
  }
}

/** Feature ids a 2D feature consumes or references. */
const inputsOf = (n: FeatureNodeLike): string[] => {
  const s = n.settings ?? {};
  if (n.type === 'difference') return [s.base as string, ...(s.tools as string[])];
  if (n.type === 'union' || n.type === 'intersection' || n.type === 'fragment') return s.inputs as string[];
  return [];
};

/** The listed 2D features and their transitive inputs, in spec order. */
function sketchFeatures(features: FeatureNodeLike[], ids: readonly string[], who: string, R: Resolver): Feature[] {
  const pos = new Map(features.map((f, i) => [f.id, i])), need = new Set<string>();
  const walk = (id: string) => {
    if (need.has(id)) return;
    const i = pos.get(id);
    if (i === undefined) throw new Error(`geom: ${who}: sketch feature '${id}' not found`);
    const n = features[i]!;
    if (!SKETCH_TYPES.has(n.type)) throw new Error(`geom: ${who}: '${id}' is a ${n.type}; a sketch takes 2D features`);
    need.add(id);
    for (const x of inputsOf(n)) walk(x);
  };
  for (const x of ids) walk(x);
  return features.filter((f) => need.has(f.id)).map((f) => featureFromSpec(f, R));
}

/** extrude node -> Stack: each layer's sketch = the listed 2D features and their transitive inputs, in spec order. */
export function stackFromSpec(features: FeatureNodeLike[], ext: FeatureNodeLike, R: Resolver): Stack {
  const set = (ext.settings ?? {}) as { z0?: unknown; axis?: 'x' | 'y' | 'z'; bend?: { radius: unknown; level?: unknown }; map?: Array<{ at: string; x?: unknown[]; y?: unknown[]; z?: unknown[] }>; layers: Array<{ id?: string; z0?: unknown; thickness: unknown; sketch: string[]; nz?: unknown; dz?: unknown; slopes?: Array<{ of: string; angle?: unknown; scale?: unknown[]; drawnScale?: unknown[]; center?: unknown[]; walls?: string[] }>; drawn?: 'top' | 'bottom' }> };
  const two = (v: unknown[]): [number, number] => [R.q(v[0]), R.q(v[1])];
  const layers = set.layers.map((L) => {
    const sk = sketchFeatures(features, L.sketch, `extrude ${ext.id}`, R);
    const out: Parameters<typeof buildStack>[0]['layers'][number] = { ...FRESH, thickness: R.q(L.thickness), features: sk };
    if (L.id !== undefined) out.id = L.id;
    if (L.z0 !== undefined) out.z0 = R.q(L.z0);
    if (L.nz !== undefined) out.nz = asWhole(R.q(L.nz));
    if (L.dz !== undefined) out.dz = R.q(L.dz);
    if (L.slopes) out.slopes = L.slopes.map((s) => ({ ...FRESH, of: s.of, ...(s.scale ? { scale: two(s.scale), ...(s.drawnScale ? { drawnScale: two(s.drawnScale) } : {}), ...(s.center ? { center: two(s.center) } : {}) } : {}), ...(s.angle !== undefined ? { angle: R.q(s.angle) } : {}), ...(s.walls ? { walls: s.walls } : {}) }));
    if (L.drawn !== undefined) out.drawn = L.drawn;
    return out;
  });
  const st = buildStack({ id: ext.id, z0: set.z0 !== undefined ? R.q(set.z0) : 0, layers });
  if (set.axis === 'x' || set.axis === 'y') st.axis = set.axis;
  if (set.bend) {
    const radius = R.q(set.bend.radius), level = set.bend.level === undefined ? 0 : R.q(set.bend.level);
    if (radius === 0) throw new Error(`geom: extrude ${ext.id}: the radius of bend is 0; leave bend out for a flat body`);
    st.bend = { radius, level };
  }
  if (set.map?.length) st.maps = set.map.map((m): LevelMap => {
    const [id, side] = m.at.split('.') as [string, string], k = st.layers.findIndex((L) => L.id === id);
    if (k < 0) throw new Error(`geom: extrude ${ext.id}: map: there is no layer '${id}'`);
    const list = (v: unknown[] | undefined, what: string, moved: boolean) => {
      if (!v) return undefined;
      const p = v.map((q) => R.vec(q, 2) as unknown as readonly [number, number]);
      for (let i = 1; i < p.length; i++) if (!(p[i]![0] > p[i - 1]![0]) || (moved && !(p[i]![1] > p[i - 1]![1]))) throw new Error(`geom: extrude ${ext.id}: map at '${m.at}': the pairs of ${what} must rise${moved ? ' in the drawn and in the moved position (no folding)' : ' in x'}`);
      return p;
    };
    const x = list(m.x, 'x', true), y = list(m.y, 'y', true), z = list(m.z, 'z', false);
    return { ...FRESH, plane: side === 'top' ? k + 1 : k, label: m.at, ...(x ? { x } : {}), ...(y ? { y } : {}), ...(z ? { z } : {}) };
  });
  return st;
}

/** dim 3 geometry that is meshed as a layer stack: an extrude feature, or boxes / cylinders that are neither a box
 * list nor a single cylinder. */
export function isStack3D(geo: { dim: number; features: Array<{ type: string }> }): boolean {
  if (geo.dim !== 3) return false;
  const f = geo.features;
  if (f.some((x) => x.type === 'extrude')) return true;
  if (f.some((x) => x.type === 'revolve')) return false;
  return f.length > 0 && !f.every((x) => x.type === 'box') && !(f.length === 1 && f[0]!.type === 'cylinder');
}

/**
 * Spec geometry block -> built 2D geometry, or 3D: the primitive list (box list, one cylinder) and, for an extrude
 * feature or mixed boxes / z cylinders, the layer stack (true 3D CSG is tier 2, DevLog-001 A6).
 */
export function geometryFromSpec(geo: { dim: number; axisym?: boolean; features: FeatureNodeLike[] }, R: Resolver):
  { dim: 2; geometry: Geometry2D } | { dim: 3; solids: Solid3D[]; stack?: Stack; revolve?: { geometry: Geometry2D; id: string; angle: number; sectors?: number } } {
  if (geo.dim === 2) return { dim: 2, geometry: buildGeometry2D({ axisym: !!geo.axisym, features: geo.features.map((f) => featureFromSpec(f, R)) }) };
  if (geo.dim !== 3) throw new Error(`geom: dim ${geo.dim} not supported`);
  const turned = geo.features.filter((f) => f.type === 'revolve');
  if (turned.length) {
    const other = geo.features.filter((f) => !SKETCH_TYPES.has(f.type) && f !== turned[0]);
    if (other.length) throw new Error(`geom: ${other.map((f) => f.id).join(', ')}: a revolve feature is the only solid of its geometry; draw the other parts in its sketch`);
    const r = turned[0]!, s = (r.settings ?? {}) as { sketch: string[]; angle?: unknown; sectors?: unknown };
    const geometry = buildGeometry2D({ axisym: true, features: sketchFeatures(geo.features, s.sketch, `revolve ${r.id}`, R) }), angle = s.angle !== undefined ? R.q(s.angle) : 2 * Math.PI;
    revolve(geometry, r.id, angle);   // checks the angle and the side of the axis
    return { dim: 3, solids: [], revolve: { ...FRESH, geometry, id: r.id, angle, ...(s.sectors !== undefined ? { sectors: asWhole(R.q(s.sectors)) } : {}) } };
  }
  const ext = geo.features.filter((f) => f.type === 'extrude');
  if (ext.length > 1) throw new Error(`geom: one extrude feature per geometry (found ${ext.map((f) => f.id).join(', ')}); put every layer in one stack`);
  if (ext.length === 1) {
    const prim = geo.features.filter((f) => f.type === 'box' || f.type === 'cylinder');
    if (prim.length) throw new Error(`geom: ${prim.map((f) => f.id).join(', ')}: box / cylinder cannot be combined with an extrude feature; draw them as rect / circle sketches in its layers`);
    return { dim: 3, solids: [], stack: stackFromSpec(geo.features, ext[0]!, R) };
  }
  const sketch = geo.features.filter((f) => SKETCH_TYPES.has(f.type));
  if (sketch.length) throw new Error(`geom: 2D features (${sketch.map((f) => f.id).join(', ')}) in a 3D geometry are sketches for an extrude feature, and there is none`);
  const solids = geo.features.map((n): Solid3D => {
    const s = n.settings ?? {};
    if (n.type === 'box') {
      const sz = R.vec(s.size, 3), c = R.vec(s.center, 3);
      const r = (k: number): [number, number] => [c[k]! - sz[k]! / 2, c[k]! + sz[k]! / 2];
      return { type: 'box', id: n.id, x: r(0), y: r(1), z: r(2) };
    }
    if (n.type === 'cylinder')
      return { type: 'cylinder', id: n.id, radius: R.q(s.radius), height: R.q(s.height), base: R.vec(s.base, 3) as [number, number, number], axis: s.axis as 'x' | 'y' | 'z' };
    throw new Error(`geom: 3D feature '${n.type}' is not supported in tier 1 (box, cylinder, extrude)`);
  });
  if (isStack3D(geo)) return { dim: 3, solids, stack: stackFromSolids(solids) };
  return { dim: 3, solids };
}
