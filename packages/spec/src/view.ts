// SPDX-License-Identifier: GPL-3.0-or-later
// What a picture of the model shows (CONTRACTS C12, DevLog-086): camera, hidden, shown and highlighted entities, how the
// rest is drawn, which elements are left out. Saved per picture: `views.geometry`, `views.mesh`, and `view` of a 2D or
// 3D plot group. Display only: no result depends on it. A model without it is drawn as before.
import * as z from 'zod';
import { ENTITY_ID, parseEntityId, type EntityKind } from './ids.ts';
import { isDimless, parseUnit } from '@amp/core/units';
import { compileExpression } from '@amp/core/expr';
import type { ScopeValue } from './units.ts';

/** Where boundaries meet: an edge or point without a name of its own, `~k` = k-th piece along x, y, z. */
const MEET = /^(edg|pnt) (bnd:[^\s^~]+(?: \^ bnd:[^\s^~]+){0,31})(?: ~(\d{1,6}))?$/;
export interface MeetParts { kind: 'edg' | 'pnt'; faces: string[]; piece: number }
export function parseMeet(id: string): MeetParts | null {
  const m = MEET.exec(id);
  if (!m) return null;
  const faces = m[2]!.split(' ^ ');
  return faces.every((f) => ENTITY_ID.test(f)) ? { kind: m[1] as 'edg' | 'pnt', faces, piece: m[3] ? Number(m[3]) : 0 } : null;
}
/** Level of an entity a view names: body, face, edge, point; null when the text is no entity. */
export function viewLevel(id: string): EntityKind | null {
  return parseMeet(id)?.kind ?? parseEntityId(id)?.kind ?? null;
}

export const VIEW_FROM = ['iso', 'top', 'bottom', 'front', 'back', 'left', 'right'] as const;
export const VIEW_REST = ['outline', 'faint', 'none'] as const;
export const VIEW_COLOR = ['quality', 'domain', 'plain'] as const;

const entity = z.string().max(4000).refine((s) => viewLevel(s) !== null, { message: 'entity: dom:<name>, bnd:<name>, pnt:<name>, or "edg bnd:<a> ^ bnd:<b>" for the edge where faces meet' })
  .meta({ id: 'ViewEntity', description: 'Entity id (dom, bnd, pnt), or where faces meet: "edg bnd:a ^ bnd:b", "pnt bnd:a ^ bnd:b ^ bnd:c", "~k" for the k-th piece' });
const entities = z.array(entity).superRefine((ids, ctx) => ids.forEach((id, i) => { if (ids.indexOf(id) !== i) ctx.addIssue({ code: 'custom', message: `duplicate entity '${id}'`, path: [i] }); }));

export const viewSchema = z.strictObject({
  camera: z.strictObject({
    from: z.union([z.enum(VIEW_FROM), z.tuple([z.number(), z.number(), z.number()]).refine((v) => Math.hypot(...v) > 0, { message: 'direction of length zero' })]).optional()
      .meta({ description: '3D: direction from the looked-at point to the camera (a preset or a vector)' }),
    at: z.array(z.number()).min(2).max(3).optional().meta({ description: 'looked-at point as fractions of the model box (0.5 = middle)' }),
    zoom: z.number().positive().optional().meta({ description: 'size relative to the fitted view (1)' }),
    projection: z.enum(['perspective', 'parallel']).optional(),
  }).optional(),
  base: z.enum(['all', 'none']).optional().meta({ description: 'what is visible before hide and show: all (default) or none' }),
  hide: entities.optional().meta({ description: 'hidden entities; a hidden body takes its own faces with it' }),
  show: entities.optional().meta({ description: 'visible although base or hide leaves them out; a face may be shown without its bodies' }),
  rest: z.enum(VIEW_REST).optional().meta({ description: 'how hidden parts are drawn: outline, faint, none (default)' }),
  highlight: entities.optional(),
  highlightColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, { message: 'colour as #rrggbb' }).optional(),
  elements: z.strictObject({
    where: z.string().min(1).max(500).meta({ description: 'condition at the centre of an element that keeps it: x, y, z (m), fx, fy, fz (fraction of the model box), params, e.g. "fx < 0.5 || fz < 0.5"' }),
    of: z.array(z.string().regex(/^dom:/, { message: 'a body: dom:<name>' }).regex(ENTITY_ID)).min(1).optional().meta({ description: 'bodies the condition applies to (absent = all)' }),
  }).optional().meta({ description: 'elements that are drawn; whole elements are left out, none is cut' }),
  color: z.enum(VIEW_COLOR).optional().meta({ description: 'colour of bodies and elements: by quality, one per body, or plain' }),
  grid: z.boolean().optional().meta({ description: '3D: grid with lengths behind the model' }),
  axes: z.boolean().optional().meta({ description: 'axis cross (3D) or axes (2D)' }),
  undeformed: z.boolean().optional().meta({ description: 'outline of the undeformed shape next to the deformed one' }),
}).meta({ id: 'View', description: 'What the picture shows: camera, hidden, shown and highlighted entities, elements left out' });

export const viewsSchema = z.strictObject({ geometry: viewSchema.optional(), mesh: viewSchema.optional() })
  .meta({ id: 'Views', description: 'Saved views of the geometry and the mesh; a plot group holds its own `view`' });

export type View = z.infer<typeof viewSchema>;
export type ViewRest = (typeof VIEW_REST)[number];
export type ViewFrom = (typeof VIEW_FROM)[number];

const LENGTHS = ['x', 'y', 'z'], FRACTIONS = ['fx', 'fy', 'fz'];
/** Compiled condition of `elements.where`; throws with a message on a syntax error, an unknown name or wrong units. */
export function elementCondition(src: string, scope: ReadonlyMap<string, ScopeValue>, dim: 2 | 3 = 3): (centres: Float64Array, lo: readonly number[], hi: readonly number[]) => Uint8Array {
  const m = parseUnit('m').dim, one = parseUnit('1').dim;
  const c = compileExpression(src, {
    resolve: (name: string) => {
      const i = LENGTHS.indexOf(name), f = FRACTIONS.indexOf(name);
      if (i >= 0 && i < dim) return { kind: 'field', key: name, dim: m, complex: false, continuous: true };
      if (f >= 0 && f < dim) return { kind: 'field', key: name, dim: one, complex: false, continuous: true };
      const p = scope.get(name);
      return p ? { kind: 'const', re: p.si, dim: p.dim } : null;
    },
    describe: () => 'x, y, z, fx, fy, fz and params',
  });
  if (!isDimless(c.dim)) throw new Error(`"${src}" is a value with a unit, not a condition such as "x < 1[mm]"`);
  return (P, lo, hi) => {
    const n = P.length / dim, out = new Uint8Array(n);
    const values = (key: string) => {
      const i = LENGTHS.indexOf(key), k = i >= 0 ? i : FRACTIONS.indexOf(key), a = new Float64Array(n), w = hi[k]! - lo[k]!;
      for (let e = 0; e < n; e++) a[e] = i >= 0 ? P[dim * e + k]! : w > 0 ? (P[dim * e + k]! - lo[k]!) / w : 0.5;
      return { re: a, im: null };
    };
    if (c.constant) return out.fill(c.constant.re ? 1 : 0);
    const r = c.run({ n, get: values }) as { s?: boolean; re: Float64Array | number };
    if (typeof r.re === 'number') return out.fill(r.re ? 1 : 0);
    for (let e = 0; e < n; e++) out[e] = r.re[e] ? 1 : 0;
    return out;
  };
}

/** Checks of a view beyond its shape: features exist, a condition compiles, 3D settings on 3D models. */
export function checkView(v: View, o: { dim: number; features: ReadonlySet<string>; scope: ReadonlyMap<string, ScopeValue> }): Array<{ path: Array<string | number>; code: string; message: string }> {
  const out: Array<{ path: Array<string | number>; code: string; message: string }> = [];
  const ids = (list: readonly string[] | undefined, path: string[]) => list?.forEach((id, i) => {
    for (const e of parseMeet(id)?.faces ?? [id]) for (const f of parseEntityId(e)?.features ?? []) if (!o.features.has(f)) out.push({ path: [...path, i], code: 'unknown_feature', message: `entity '${id}': no geometry feature '${f}'` });
    if (o.dim < 3 && viewLevel(id) === 'edg') out.push({ path: [...path, i], code: 'space_dim', message: `'${id}': edges are entities of 3D models; a 2D model has boundaries (bnd)` });
  });
  for (const k of ['hide', 'show', 'highlight'] as const) ids(v[k], [k]);
  ids(v.elements?.of, ['elements', 'of']);
  v.show?.forEach((id, i) => { if (v.hide?.includes(id)) out.push({ path: ['show', i], code: 'view_conflict', message: `'${id}' is both hidden and shown` }); });
  if (v.elements) { try { elementCondition(v.elements.where, o.scope, o.dim < 3 ? 2 : 3); } catch (e) { out.push({ path: ['elements', 'where'], code: 'expression', message: (e as Error).message }); } }
  const at = v.camera?.at;
  if (at && at.length !== Math.max(2, o.dim)) out.push({ path: ['camera', 'at'], code: 'space_dim', message: `a ${o.dim}D model needs ${Math.max(2, o.dim)} fractions` });
  if (o.dim < 3) for (const k of ['from', 'projection'] as const) if (v.camera?.[k] !== undefined) out.push({ path: ['camera', k], code: 'space_dim', message: `${k} applies to 3D models` });
  return out;
}
