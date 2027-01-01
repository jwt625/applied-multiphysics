// SPDX-License-Identifier: GPL-3.0-or-later
// Layered 2.5D solids (DevLog-044): a stack of z-layers, each with its own 2D sketch (a set of 2D features built like
// a 2D geometry). All sketches are fragmented into one 2D overlay arrangement, so a mesher that extrudes the overlay
// mesh is conforming across every layer interface by construction. The 3D entity table is named from the sketches:
//   domain     `dom:<D>.<layer>`                 parent dom:<D>, dom:<stack>.<layer>; dom:<stack> selects every domain
//   side wall  `bnd:<B>.<layer>`                 parent bnd:<B>
//   caps       `bnd:<D>.<layer>.top` (lower domain owns an interface; parent = the upper `bnd:<D'>.<layer'>.bottom`),
//              `bnd:<D>.<layer>.bottom` where nothing is below; a face with several pieces is numbered over all
//              pieces, exterior first, then partner domain order (`#1`, `#2`, ...; CONTRACTS-v0 G2 rule); exterior
//              caps on the first / last plane also list bnd:<stack>.bottom / bnd:<stack>.top.
//   points     `pnt:<P>.<layer>.bottom|top` for every named 2D point P of the layer's sketch (lower layer owns a shared
//              plane location; parent = the upper `.bottom` name and the plain `pnt:<P>`; DevLog-065 D2); none for
//              mixed boxes / cylinders.
//   edges      `edg:<B>.<layer>.bottom|top` for the bottom and top edge of the wall `bnd:<B>.<layer>` (parent
//              `edg:<B>.<layer>`, both; `edg:<B>` selects the wall's edges in every layer), and `edg:<P>.<layer>` for the
//              vertical line through the layer at a named 2D point P (parent `edg:<P>`). Coincident edges of two layers keep
//              both names. None for mixed boxes / cylinders. Which nodes lie on them follows from the walls and points, so
//              a mesh stores nothing for them (DevLog-072).
// A split suffix of a 2D id moves to the end of the 3D id (`si#2` in layer sub -> `dom:si.sub#2`), as the C2 grammar
// requires. Layer ids are sub-entities (default `L<k>`, the DevLog-004 grammar); `top` and `bottom` are reserved.

import { buildGeometry2D, combine, mergeEdgePieces, selectIndices, toGeometry, type Feature, type Geometry2D, type Obj, type EdgeRec } from './model.ts';
import type { EntityRef, EntityTable } from './types.ts';
import { hyp2, sinCos } from './detmath.ts';
import { FRESH } from '@amp/spec/fresh';

export interface StackLayerInput {
  id?: string;
  /** absolute start (m); must be >= the running top (a gap is empty space) */
  z0?: number;
  thickness: number;
  /** the sketch: 2D features in construction order (the listed features plus their transitive inputs); [] = empty */
  features: Feature[];
  /** cells along z, or cell size along z (m) */
  nz?: number;
  dz?: number;
  /** walls that lean: at the height s from the plane where the sketch is drawn, they stand s tan(angle) further out of the part */
  slopes?: StackSlope[];
  /** plane of the layer at which the sketch is drawn (default top); used by slopes only */
  drawn?: 'top' | 'bottom';
}
export interface StackSlope {
  /** the part (2D domain or feature of the sketch) that grows away from the drawn plane */
  of: string;
  /** angle from the vertical (rad); negative: the part shrinks */
  angle?: number;
  /** instead of the angle: factors of x and y about `center` (default the origin) at the far plane and at the drawn one (default 1, 1) */
  scale?: [number, number]; drawnScale?: [number, number]; center?: [number, number];
  /** its walls that lean (2D boundaries); default all */
  walls?: string[];
}
/** Factors of x and y about a point at the lower and the upper plane of a layer. */
export interface WallScale { center: [number, number]; at: [[number, number], [number, number]] }
export interface StackInput { id: string; z0?: number; layers: StackLayerInput[] }
export interface BuildStackOptions {
  /** point entities at the layer planes from the sketches' named points (default true; DevLog-065 D2) */
  points?: boolean;
}

export interface StackLayer { id: string; z: [number, number]; nz?: number; dz?: number; sketch: Geometry2D | null; gap: boolean; /** with leaning walls: the plane at which the sketch is drawn */ drawn?: 'top' | 'bottom' }
export interface DomInfo { layer: number; d2: number }
export type BndInfo =
  | { kind: 'side'; layer: number; b2: number }
  | { kind: 'cap'; plane: number; below: number; above: number };

/** Shift of one level of a stack (packages/mesh/src/levelmap.ts): pairs [drawn, moved] for x and y, [x, rise] for z; plane 0 = bottom of the first layer, j = top of layer j - 1. */
export interface LevelMap { plane: number; label: string; x?: Array<readonly [number, number]>; y?: Array<readonly [number, number]>; z?: Array<readonly [number, number]> }

export interface Stack {
  /** absent = every level stays where it is drawn */
  maps?: LevelMap[];
  /** direction of the stack in the model (absent = z): x: sketch x, y are the model's y, z; y: sketch x, y are the model's z, x */
  axis?: 'x' | 'y';
  /** absent = flat: arc about a line along sketch y (packages/mesh/src/bend.ts); `level`: height at which lengths stay */
  bend?: { radius: number; level: number };
  kind: 'stack';
  id: string;
  /** layers in z order, including internal gap layers (no cells) */
  layers: StackLayer[];
  /** overlay of every sketch (internal ids `<layer>/<2D id>`; ancestors carry the sketch ids for mesh.refine) */
  overlay: Geometry2D;
  /** (overlay domain f, layer k) -> 3D domain index or -1, at f * nL + k */
  dom3: Int32Array;
  /** (overlay boundary b, layer k) -> boundary index in layer k's sketch on which b lies, or -1, at b * nL + k */
  bndSrc: Int32Array;
  /** with leaning walls: (overlay edge e, layer k) -> tan of the angle by which the wall on e moves to the left of e per
   * height from the drawn plane, 0 for an upright wall, at e * nL + k */
  lean?: Float64Array;
  /** walls whose outline is scaled: (overlay edge e, layer k) -> index into `scales`, or -1 */
  scaled?: Int32Array;
  scales?: WallScale[];
  /** (layer k, sketch boundary b2) -> 3D side boundary index or -1, at sideOff[k] + b2 */
  sideIndex: Int32Array;
  sideOff: Int32Array;
  /** (plane j, below 3D domain, above 3D domain) -> 3D cap boundary index (key capKey) */
  capIndex: Map<string, number>;
  /** per entities.points[k]: stack plane (0 = bottom of the first layer, j = top of layer j - 1) and overlay vertex */
  pointAt: Array<{ plane: number; v: number }>;
  entities: EntityTable;
  domInfo: DomInfo[];
  bndInfo: BndInfo[];
  warnings: string[];
}

export const capKey = (j: number, below: number, above: number) => `${j}|${below}|${above}`;

const ID_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const RESERVED = new Set(['top', 'bottom']);
/** largest angle of a wall from the vertical, rad */
const MAX_LEAN = (80 * Math.PI) / 180;
const fail = (m: string): never => { throw new Error(`geom: ${m}`); };
const strip = (id: string) => id.replace(/^(dom|bnd|pnt|edg):/, '');
/** a is x or a split piece of x (the resolver's piece rule) */
const isPiece = (a: string, x: string) => a === x || a.startsWith(`${x}#`);
/** 2D id + sub-entity suffix -> 3D id with the split suffix moved to the end. */
export function id3(kind: 'dom' | 'bnd' | 'pnt' | 'edg', id2: string, suffix: string): string {
  const s = strip(id2);
  const m = /((?:#\d+)*)$/.exec(s)!;
  return `${kind}:${s.slice(0, s.length - m[1]!.length)}${suffix}${m[1]}`;
}

/** For a copy of an array: the names that stand for it with others (`dom:a`, `dom:l.2`); none for any other body. */
const otherCopies = (d: EntityRef): string[] => (/^dom:[^.#&]+\.\d/.test(d.id) ? (d.ancestors ?? []).filter((x) => x.startsWith('dom:')) : []);

export function buildStack(inp: StackInput, opts: BuildStackOptions = {}): Stack {
  if (!ID_RE.test(inp.id)) fail(`extrude id '${inp.id}' invalid`);
  if (!inp.layers.length) fail(`${inp.id}: extrude needs at least one layer`);
  const S = inp.id;
  // sketches
  const sketches = inp.layers.map((L, k) => {
    if (!(L.thickness > 0) || !Number.isFinite(L.thickness)) fail(`${S}: layer ${L.id ?? k} thickness must be > 0`);
    if (!L.features.length) return null;
    try { return buildGeometry2D({ features: L.features }, { mergeCurvePieces: false }); }   // merged below (mergeEdgePieces)
    catch (e) { return fail(`${S}: layer ${L.id ?? `L${k}`} sketch: ${(e as Error).message.replace(/^geom: /, '')}`); }
  });
  let xy = 0;
  for (const g of sketches) if (g) xy = Math.max(xy, hyp2(g.bbox[2] - g.bbox[0], g.bbox[3] - g.bbox[1]));
  if (!(xy > 0)) fail(`${S}: every layer is empty`);
  const height = inp.layers.reduce((a, L) => a + L.thickness, 0);
  const ztol = 1e-9 * Math.max(xy, height);
  // layers in z, with gap layers
  const layers: StackLayer[] = [];
  const seen = new Set<string>();
  let z = inp.z0 ?? 0;
  inp.layers.forEach((L, k) => {
    const id = L.id ?? `L${k}`;
    if (!ID_RE.test(id) || RESERVED.has(id) || seen.has(id)) fail(`${S}: layer id '${id}' invalid, reserved (top, bottom) or duplicate`);
    seen.add(id);
    if (L.z0 !== undefined) {
      if (L.z0 < z - ztol) fail(`${S}: layer ${id} starts at z0 = ${L.z0} m, below the top of the previous layer (${z} m): layers may not overlap`);
      if (L.z0 > z + ztol) { layers.push({ id: `${S}-gap${k}`, z: [z, L.z0], nz: 1, sketch: null, gap: true }); z = L.z0; }
    }
    const lay: StackLayer = { id, z: [z, z + L.thickness], sketch: sketches[k]!, gap: false };
    if (L.nz !== undefined) { if (!(Number.isInteger(L.nz) && L.nz >= 1)) fail(`${S}: layer ${id}: the number of cells through it must be a whole number of at least 1`); lay.nz = L.nz; }
    if (L.dz !== undefined) { if (!(L.dz > 0)) fail(`${S}: layer ${id}: the cell size through it must be > 0`); lay.dz = L.dz; }
    layers.push(lay);
    z += L.thickness;
  });
  const nL = layers.length;
  // overlay: one object per non-empty layer, ids prefixed by the layer id so that coincident edges of different
  // layers stay distinguishable (chains then never mix layer sets)
  const objs: Obj[] = [], objLayer: number[] = [], recB2: Array<Map<string, number>> = [];
  layers.forEach((L, k) => {
    const g = L.sketch;
    if (!g) return;
    const pre = `${L.id}/`;
    const B = g.entities.boundaries;
    const m = new Map<string, number>();
    const cnt = new Int32Array(B.length);
    const edges: EdgeRec[] = mergeEdgePieces(g).edges.map((e) => {
      const b = B[e.boundary]!;
      const id = pre + strip(b.id);
      m.set(id, e.boundary);
      return { curve: e.curve, id, anc: [b.id, ...(b.ancestors ?? [])], left: e.left, right: e.right, ord: e.boundary, pos: cnt[e.boundary]!++, embedded: e.left === e.right };
    });
    objs.push({
      feature: `${S}/${L.id}`, curveOnly: false, points: [], edges,
      domains: g.entities.domains.map((d) => ({ id: pre + strip(d.id), anc: [d.id, ...(d.ancestors ?? [])] })),
    });
    objLayer.push(k);
    recB2.push(m);
  });
  const R = combine('fragment', S, objs, 1e-9 * xy);
  if (!R.obj.domains.length) fail(`${S}: the layer sketches have no area`);
  const overlay = mergeEdgePieces(toGeometry(R, false, 1e-9 * xy, [S]));
  // 3D domains
  const domains: EntityRef[] = [], domInfo: DomInfo[] = [];
  const domIdx: Int32Array[] = layers.map((L) => new Int32Array(L.sketch?.entities.domains.length ?? 0).fill(-1));
  layers.forEach((L, k) => {
    L.sketch?.entities.domains.forEach((d, i) => {
      domIdx[k]![i] = domains.length;
      domInfo.push({ layer: k, d2: i });
      domains.push({ id: id3('dom', d.id, `.${L.id}`), label: `${strip(d.id)} in layer ${L.id}`, parent: [d.id, `dom:${S}.${L.id}`], ancestors: [d.id, `dom:${S}.${L.id}`, `dom:${S}`, ...(d.ancestors ?? []), ...otherCopies(d).map((x) => id3('dom', x, `.${L.id}`))] });
    });
  });
  const nF = overlay.entities.domains.length, nB = overlay.entities.boundaries.length;
  const dom3 = new Int32Array(nF * nL).fill(-1);
  R.domOrigins.forEach((orig, f) => {
    for (const [o, d] of orig) dom3[f * nL + objLayer[o]!] = domIdx[objLayer[o]!]![d]!;
  });
  const bndSrc = new Int32Array(nB * nL).fill(-1);
  const bIndex = new Map(overlay.entities.boundaries.map((b, i) => [b.id, i]));
  R.obj.edges.forEach((e, i) => {
    const b = bIndex.get(`bnd:${e.id}`)!;
    for (const [o, id] of R.edgeSrc[i]!) bndSrc[b * nL + objLayer[o]!] = recB2[o]!.get(id)!;
  });
  // 3D boundaries: plane j caps, then layer j side walls
  const boundaries: EntityRef[] = [], bndInfo: BndInfo[] = [];
  const sideOff = new Int32Array(nL + 1);
  layers.forEach((L, k) => { sideOff[k + 1] = sideOff[k]! + (L.sketch?.entities.boundaries.length ?? 0); });
  const sideIndex = new Int32Array(sideOff[nL]!).fill(-1);
  const capIndex = new Map<string, number>();
  const lay = (X: number) => layers[domInfo[X]!.layer]!;
  const sk2 = (X: number) => lay(X).sketch!.entities.domains[domInfo[X]!.d2]!.id;
  for (let j = 0; j <= nL; j++) {
    const pairs: Array<[number, number]> = [];
    const has = new Set<string>();
    for (let f = 0; f < nF; f++) {
      const b = j > 0 ? dom3[f * nL + j - 1]! : -1, a = j < nL ? dom3[f * nL + j]! : -1;
      if (b < 0 && a < 0) continue;
      const k = `${b}|${a}`;
      if (!has.has(k)) { has.add(k); pairs.push([b, a]); }
    }
    pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const tops = new Map<number, number[]>(), bots = new Map<number, number[]>();
    for (const [b, a] of pairs) {
      if (b >= 0) { const l = tops.get(b) ?? []; l.push(a); tops.set(b, l); }
      if (a >= 0) { const l = bots.get(a) ?? []; l.push(b); bots.set(a, l); }
    }
    const piece = (X: number, partner: number, side: 'top' | 'bottom') => {
      const list = (side === 'top' ? tops : bots).get(X)!.slice().sort((p, q) => p - q);
      const base = id3('bnd', sk2(X), `.${lay(X).id}.${side}`);
      return list.length > 1 ? `${base}#${list.indexOf(partner) + 1}` : base;
    };
    for (const [b, a] of pairs) {
      const parent: string[] = [];
      let id: string, label: string;
      if (b >= 0) {
        id = piece(b, a, 'top');
        label = `top of ${strip(sk2(b))} in layer ${lay(b).id}`;
        if (a >= 0) { parent.push(piece(a, b, 'bottom')); label += ` / bottom of ${strip(sk2(a))} in layer ${lay(a).id}`; }
      } else { id = piece(a, b, 'bottom'); label = `bottom of ${strip(sk2(a))} in layer ${lay(a).id}`; }
      if (j === 0 && b < 0) parent.push(`bnd:${S}.bottom`);
      if (j === nL && a < 0) parent.push(`bnd:${S}.top`);
      capIndex.set(capKey(j, b, a), boundaries.length);
      bndInfo.push({ kind: 'cap', plane: j, below: b, above: a });
      const ref: EntityRef = { id, label };
      if (parent.length) { ref.parent = parent; ref.ancestors = parent.slice(); }
      for (const [X, side] of [[b, 'top'], [a, 'bottom']] as const) if (X >= 0) {
        const more = otherCopies(lay(X).sketch!.entities.domains[domInfo[X]!.d2]!).map((x) => id3('bnd', x, `.${lay(X).id}.${side}`));
        if (more.length) ref.ancestors = [...new Set([...(ref.ancestors ?? []), ...more])];
      }
      boundaries.push(ref);
    }
    if (j === nL) break;
    const L = layers[j]!, g = L.sketch;
    if (!g) continue;
    const lr: Array<[number, number] | null> = g.entities.boundaries.map(() => null);
    for (const e of g.edges) if (!lr[e.boundary]) lr[e.boundary] = [e.left, e.right];
    g.entities.boundaries.forEach((B, b2) => {
      const s = lr[b2];
      if (!s || s[0] === s[1]) return;   // embedded curve inside one domain: no wall
      sideIndex[sideOff[j]! + b2] = boundaries.length;
      bndInfo.push({ kind: 'side', layer: j, b2 });
      const anc = [B.id, ...(B.ancestors ?? [])];
      // a wall shared with a neighbouring sketch entity: the neighbour's name in this layer selects it too (both
      // owners' names select a shared piece, C2 G1); its plain 2D name already does through the 2D ancestors
      for (const x of new Set([...(B.parent ?? []), ...(B.ancestors ?? [])]))
        if (x.startsWith('bnd:') && !isPiece(B.id, x)) { const a = id3('bnd', x, `.${L.id}`); if (!anc.includes(a)) anc.push(a); }
      boundaries.push({ id: id3('bnd', B.id, `.${L.id}`), label: `${strip(B.id)} in layer ${L.id}`, parent: [B.id], ancestors: anc });
    });
  }
  const warnings = [...overlay.warnings];
  for (const g of sketches) if (g) warnings.push(...g.warnings);
  const lean = leaning(S, inp, layers, overlay, dom3, bndSrc, domInfo);
  const entities: EntityTable = { domains, boundaries };
  const pointAt: Array<{ plane: number; v: number }> = [];
  if (opts.points !== false) entities.points = stackPoints(layers, overlay, 1e-9 * xy, pointAt);
  if (opts.points !== false) entities.edges = stackEdges(layers, sideIndex, sideOff);
  return {
    kind: 'stack', id: S, layers, overlay, dom3, bndSrc, sideIndex, sideOff, capIndex, pointAt,
    entities, domInfo, bndInfo, warnings: [...new Set(warnings)], ...(lean ? { lean: lean.lean, ...(lean.scales.length ? { scaled: lean.scaled, scales: lean.scales } : {}) } : {}),
  };
}

/** Leaning walls (Stack.lean) from the slopes of the layers; null when every wall is upright. */
function leaning(S: string, inp: StackInput, layers: StackLayer[], overlay: Geometry2D, dom3: Int32Array, bndSrc: Int32Array, domInfo: DomInfo[]): { lean: Float64Array; scaled: Int32Array; scales: WallScale[] } | null {
  const nL = layers.length, out = new Float64Array(overlay.edges.length * nL), scaled = new Int32Array(overlay.edges.length * nL).fill(-1), scales: WallScale[] = [];
  let any = false;
  inp.layers.forEach((L, i) => {
    if (!L.slopes?.length) return;
    const id = L.id ?? `L${i}`, k = layers.findIndex((x) => x.id === id), g = layers[k]!.sketch, who = `${S}: layer ${id}: slope`;
    if (!g) return fail(`${who}: the layer has no sketch`);
    const taken = new Map<number, string>();
    for (const s of L.slopes) {
      if ((s.angle === undefined) === (s.scale === undefined)) fail(`${who} of '${s.of}': give either an angle or a scale`);
      const angle = s.angle ?? 0, near = s.drawnScale ?? [1, 1];
      if (s.scale && ![...s.scale, ...near].every((v) => v > 0 && Number.isFinite(v))) fail(`${who} of '${s.of}': the factors of scale must be above 0`);
      if (!(Math.abs(angle) <= MAX_LEAN)) fail(`${who} of '${s.of}': the angle from the vertical must lie between -80 and 80 deg`);
      const parts = new Set(selectIndices(g.entities, 'domains', [s.of.startsWith('dom:') ? s.of : `dom:${s.of}`]));
      if (!parts.size) fail(`${who}: '${s.of}' is no part of the sketch of this layer`);
      const edges = g.edges.filter((e) => parts.has(e.left) !== parts.has(e.right)), own = new Set(edges.map((e) => e.boundary));
      const walls = new Set<number>();
      for (const w of s.walls ?? []) {
        const hit = selectIndices(g.entities, 'boundaries', [w.startsWith('bnd:') ? w : `bnd:${w}`]).filter((b) => own.has(b));
        if (!hit.length) fail(`${who} of '${s.of}': '${w}' is no wall of this part`);
        hit.forEach((b) => walls.add(b));
      }
      if (!s.walls) own.forEach((b) => walls.add(b));
      for (const b of walls) {
        const n = g.entities.boundaries[b]!.id;
        if (taken.has(b)) fail(`${who}: the wall '${n}' is named by the slopes of '${taken.get(b)}' and of '${s.of}'`);
        taken.set(b, s.of);
      }
      if (!s.scale && angle === 0) continue;
      const [sn, cs] = sinCos(angle), t = sn / cs;
      if (s.scale) scales.push({ ...FRESH, center: s.center ?? [0, 0], at: (L.drawn ?? 'top') === 'top' ? [s.scale, near as [number, number]] : [near as [number, number], s.scale] });
      overlay.edges.forEach((e, q) => {
        const b2 = bndSrc[e.boundary * nL + k]!;
        if (b2 < 0 || !walls.has(b2)) return;
        const inPart = (f: number): boolean => { const d = f >= 0 ? dom3[f * nL + k]! : -1; return d >= 0 && parts.has(domInfo[d]!.d2); };
        const l = inPart(e.left), r = inPart(e.right);
        if (l === r) return;
        if (s.scale) scaled[q * nL + k] = scales.length - 1;
        else out[q * nL + k] = r ? t : -t;   // outwards: to the left where the part lies on the right
        any = true;
      });
      layers[k]!.drawn = L.drawn ?? 'top';
    }
  });
  return any ? { ...FRESH, lean: out, scaled, scales } : null;
}

/** Edge entities of a stack (see the header): walls first, layer by layer, then the vertical lines. */
function stackEdges(layers: StackLayer[], sideIndex: Int32Array, sideOff: Int32Array): EntityRef[] {
  const out: EntityRef[] = [];
  const names = (list: Iterable<string>, kind: string, self: string): string[] => [...new Set(list)].filter((x) => x.startsWith(kind) && !isPiece(self, x));
  layers.forEach((L, k) => L.sketch?.entities.boundaries.forEach((B, b2) => {
    if (sideIndex[sideOff[k]! + b2]! < 0) return;
    const alias = names([...(B.parent ?? []), ...(B.ancestors ?? [])], 'bnd:', B.id);
    for (const side of ['bottom', 'top']) {
      const parent = [id3('edg', B.id, `.${L.id}`)];
      out.push({ id: id3('edg', B.id, `.${L.id}.${side}`), label: `${side} edge of ${strip(B.id)} in layer ${L.id}`, parent,
        ancestors: [...parent, id3('edg', B.id, ''), ...alias.flatMap((x) => [id3('edg', x, `.${L.id}.${side}`), id3('edg', x, `.${L.id}`), id3('edg', x, '')])] });
    }
  }));
  for (const L of layers) for (const P of L.sketch?.entities.points ?? []) {
    const alias = names([...(P.parent ?? []), ...(P.ancestors ?? [])], 'pnt:', P.id), parent = [id3('edg', P.id, '')];
    out.push({ id: id3('edg', P.id, `.${L.id}`), label: `vertical line at ${strip(P.id)} through layer ${L.id}`, parent, ancestors: [...parent, ...alias.flatMap((x) => [id3('edg', x, `.${L.id}`), id3('edg', x, '')])] });
  }
  return out;
}

/**
 * Point entities of a stack (DevLog-065 D2): every named 2D point P of layer l's sketch at the layer's bottom and top
 * planes, `pnt:<P>.<l>.bottom` / `pnt:<P>.<l>.top` (split suffix at the end). Where two layers share a plane and a point
 * location, the lower layer's `.top` owns the id and the upper layer's `.bottom` name is a parent (cap rule). Parents
 * also list the plain 2D id `pnt:<P>` (that corner at every plane); ancestors add `pnt:<P>.<l>` (both planes of layer l),
 * the 2D ancestors, and the per-plane / per-layer forms of the point's 2D aliases (coincident points of other features). Order: plane by plane, lower layer's points first (sketch order), then upper-only points.
 */
function stackPoints(layers: StackLayer[], overlay: Geometry2D, tol: number, pointAt: Array<{ plane: number; v: number }>): EntityRef[] {
  const OV = overlay.vertices, nOV = OV.length / 2;
  /** overlay vertex of each named point of each layer sketch (-1: not an overlay vertex) */
  const at = layers.map((L) => {
    const g = L.sketch;
    if (!g) return [];
    return (g.entities.points ?? []).map((_, i) => {
      const v = g.pointVertex[i]!, x = g.vertices[2 * v]!, y = g.vertices[2 * v + 1]!;
      let best = -1, bd = tol;
      for (let w = 0; w < nOV; w++) {
        const d = hyp2(OV[2 * w]! - x, OV[2 * w + 1]! - y);
        if (d <= bd) { bd = d; best = w; }
      }
      return best;
    });
  });
  const out: EntityRef[] = [];
  const nL = layers.length;
  for (let j = 0; j <= nL; j++) {
    const lo = j > 0 ? layers[j - 1]! : null, hi = j < nL ? layers[j]! : null;
    // overlay vertex -> [layer index, point index] of the upper layer's points on this plane
    const upper = new Map<number, number>();
    if (hi?.sketch) at[j]!.forEach((v, i) => { if (v >= 0 && !upper.has(v)) upper.set(v, i); });
    const names = (L: StackLayer, i: number, side: 'top' | 'bottom') => {
      const P = L.sketch!.entities.points![i]!;
      // 2D aliases of the point (coincident points of other features: parent / ancestors) also select it per plane and layer
      const alias = [...new Set([...(P.parent ?? []), ...(P.ancestors ?? [])])].filter((x) => x.startsWith('pnt:') && x !== P.id);
      const anc = [...(P.ancestors ?? []), ...alias.flatMap((x) => [id3('pnt', x, `.${L.id}.${side}`), id3('pnt', x, `.${L.id}`)])];
      return { own: id3('pnt', P.id, `.${L.id}.${side}`), layer: id3('pnt', P.id, `.${L.id}`), plain: P.id, anc };
    };
    const put = (l: string[], x: string) => { if (!l.includes(x)) l.push(x); };
    const done = new Set<number>();
    const emit = (v: number, a: ReturnType<typeof names>, b: ReturnType<typeof names> | null, label: string) => {
      const parent: string[] = [a.plain], anc: string[] = [a.plain, a.layer, ...a.anc];
      if (b) { put(parent, b.own); put(parent, b.plain); for (const x of [b.own, b.plain, b.layer, ...b.anc]) put(anc, x); }
      out.push({ id: a.own, label, parent, ancestors: anc.filter((x) => x !== a.own) });
      pointAt.push({ ...FRESH, plane: j, v });
      done.add(v);
    };
    if (lo?.sketch) at[j - 1]!.forEach((v, i) => {
      if (v < 0 || done.has(v)) return;
      const a = names(lo, i, 'top'), ui = upper.get(v);
      const b = ui !== undefined ? names(hi!, ui, 'bottom') : null;
      emit(v, a, b, `${strip(a.plain)} at the top of layer ${lo.id}${b ? ` / bottom of layer ${hi!.id}` : ''}`);
    });
    if (hi?.sketch) at[j]!.forEach((v, i) => {
      if (v < 0 || done.has(v)) return;
      const a = names(hi, i, 'bottom');
      emit(v, a, null, `${strip(a.plain)} at the bottom of layer ${hi.id}`);
    });
  }
  return out;
}

// ----------------------------------------------------------------------------------------- mixed 3D primitives

/** `also`: a copy of an array, the names that stand for it too (addSolidNames) */
export type PrimitiveSolid =
  | { type: 'box'; id: string; also?: string[]; x: [number, number]; y: [number, number]; z: [number, number] }
  | { type: 'cylinder'; id: string; also?: string[]; radius: number; height: number; base: [number, number, number]; axis: 'x' | 'y' | 'z' };

/**
 * Names of solids that are copies of an array (DevLog-097): `also` holds, per solid id, the names that stand for it too
 * (`arr.3`: `arr` and the input). They are added to the ancestors of every entity named after the solid, its faces
 * included. Tables without such solids stay as they are.
 */
export function addSolidNames(t: EntityTable, solids: ReadonlyArray<{ id: string; also?: string[] }>): void {
  const also = new Map(solids.flatMap((s) => (s.also?.length ? [[s.id, s.also] as const] : [])));
  if (!also.size) return;
  for (const [kind, list] of [['dom:', t.domains], ['bnd:', t.boundaries]] as const) for (const e of list) {
    const old = [e.id, ...(e.parent ?? []), ...(e.ancestors ?? [])], more: string[] = [];
    for (const x of old) {
      const m = /^([A-Za-z_][A-Za-z0-9_-]*(?:\.\d+)+)(.*)$/.exec(x.slice(kind.length));
      for (const a of (m && also.get(m[1]!)) ?? []) more.push(`${kind}${a}${m![2]}`);
    }
    if (more.length) e.ancestors = [...new Set([...(e.parent ?? []), ...(e.ancestors ?? []), ...more])].filter((x) => x !== e.id);
  }
}

const BOX_SIDE: Record<string, string> = { bottom: 'ymin', right: 'xmax', top: 'ymax', left: 'xmin' };
/** stack id of mixed boxes / z cylinders (reserved: no solid may use it) */
export const MIXED_STACK_ID = 'solids';

/**
 * Boxes and z-axis cylinders as a stack (DevLog-044 s.1.4): one layer per interval between the solids' z ends,
 * sketch = footprints of the solids spanning it. Overlapping solids need a boolean (error). The primitive names stay
 * valid: dom:<id>; box bnd:<id>.xmin|xmax|ymin|ymax|zmin|zmax; cylinder bnd:<id>.side|bottom|top (added as parents);
 * a face shared by two solids is selected by both solids' names. The stack id (default MIXED_STACK_ID) is reserved:
 * a solid with that id would collide with the stack aggregates dom:<stack>, dom:<stack>.<layer>, bnd:<stack>.top|bottom.
 */
export function stackFromSolids(solids: PrimitiveSolid[], id = MIXED_STACK_ID): Stack {
  const clash = solids.filter((s) => s.id === id);
  if (clash.length) fail(`solid id '${id}' is reserved in a geometry of mixed boxes / cylinders: it names the whole stack (dom:${id}, dom:${id}.<layer>, bnd:${id}.top / .bottom); rename the solid`);
  const zr = (s: PrimitiveSolid): [number, number] => {
    if (s.type === 'box') return s.z;
    if (s.axis !== 'z') return fail(`cylinder '${s.id}' with axis ${s.axis} combined with other solids: only z-axis cylinders combine with boxes (true 3D CSG is tier 2; rotate the model so the cylinders are along z, or use an extrude feature)`);
    return [s.base[2], s.base[2] + s.height];
  };
  const ranges = solids.map(zr);
  const all = ranges.flat().sort((a, b) => a - b);
  const span = all[all.length - 1]! - all[0]!;
  const tol = 1e-9 * Math.max(span, ...solids.map((s) => (s.type === 'box' ? Math.max(s.x[1] - s.x[0], s.y[1] - s.y[0]) : 2 * s.radius)));
  const zs: number[] = [];
  for (const v of all) if (!zs.length || v - zs[zs.length - 1]! > tol) zs.push(v);
  const feat = (s: PrimitiveSolid): Feature => (s.type === 'box'
    ? { id: s.id, type: 'rect', x: s.x, y: s.y }
    : { id: s.id, type: 'circle', c: [s.base[0], s.base[1]], r: s.radius });
  const layers: StackLayerInput[] = [];
  for (let i = 0; i + 1 < zs.length; i++) {
    const act = solids.filter((_, k) => ranges[k]![0] <= zs[i]! + tol && ranges[k]![1] >= zs[i + 1]! - tol);
    layers.push({ id: `z${i}`, thickness: zs[i + 1]! - zs[i]!, features: act.map(feat) });
  }
  let st: Stack;
  // no point entities: 2D rect corner names would read as box names, and box corner names are not defined (DevLog-065 O)
  try { st = buildStack({ id, z0: zs[0]!, layers }, { points: false }); }
  catch (e) {
    const msg = (e as Error).message;
    const m = /layer z(\d+) sketch: overlapping domains ([^ ]+(?:, [^ ]+)*) without a boolean/.exec(msg);
    if (m) {
      const i = Number(m[1]);
      fail(`3D solids ${m[2]} overlap in z [${zs[i]}, ${zs[i + 1]}] m: overlapping 3D primitives need a boolean (true 3D CSG is tier 2). Write the model as an extrude feature whose layer sketch uses a 2D difference (e.g. a via: difference of the slab rect and the via circle with keepTools)`);
    }
    throw e;
  }
  // primitive aliases
  const solidOf = new Map(solids.map((s, k) => [s.id, k]));
  const sid = (X: number) => strip(st.layers[st.domInfo[X]!.layer]!.sketch!.entities.domains[st.domInfo[X]!.d2]!.id).replace(/#\d+$/, '');
  const planeZ = (j: number) => (j < st.layers.length ? st.layers[j]!.z[0] : st.layers[j - 1]!.z[1]);
  st.bndInfo.forEach((inf, i) => {
    const ref = st.entities.boundaries[i]!;
    const add = (x: string) => { ref.parent = [...(ref.parent ?? []), x]; ref.ancestors = [...(ref.ancestors ?? []), x]; };
    if (inf.kind === 'side') {
      const lid = st.layers[inf.layer]!.id;
      const B2 = st.layers[inf.layer]!.sketch!.entities.boundaries[inf.b2]!;
      /** 2D rect / circle boundary name -> 3D face name of its solid (`A.left#2` -> solid A, `A.xmin`, `#2`), or null */
      const face = (x: string): { s: string; nm: string; split: string } | null => {
        const B = strip(x);
        const split = /((?:#\d+)*)$/.exec(B)![1]!;
        const [s, sub] = [B.slice(0, B.lastIndexOf('.')), B.slice(B.lastIndexOf('.') + 1, B.length - split.length)];
        const k = solidOf.get(s);
        const nm = k === undefined ? undefined : solids[k]!.type === 'box' ? BOX_SIDE[sub] : sub === 'edge' ? 'side' : undefined;
        return nm ? { s, nm: `${s}.${nm}`, split } : null;
      };
      const own = face(B2.id);
      if (!own) return;
      // the 2D rect / circle names (left, top, edge, ...) would read as box faces: replace them by the 3D face names
      ref.id = id3('bnd', `${own.nm}${own.split}`, `.${lid}`);
      ref.label = `${own.nm}${own.split} in layer ${lid}`;
      const parent = [`bnd:${own.nm}${own.split}`];
      const anc = own.split ? [`bnd:${own.nm}${own.split}`, `bnd:${own.nm}`] : [`bnd:${own.nm}`];
      const put = (l: string[], x: string) => { if (!l.includes(x)) l.push(x); };
      // a face shared with a neighbouring solid (its 2D name is in the sketch boundary's parent / ancestors): the
      // neighbour's face names select the shared piece too (both owners' names select a shared piece, C2 G1)
      for (const x of [...(B2.parent ?? []), ...(B2.ancestors ?? [])]) {
        const f = x.startsWith('bnd:') ? face(x) : null;
        if (!f || f.s === own.s) continue;
        put(parent, `bnd:${f.nm}${f.split}`);
        for (const a of [`bnd:${f.nm}${f.split}`, `bnd:${f.nm}`, id3('bnd', `${f.nm}${f.split}`, `.${lid}`)]) put(anc, a);
      }
      ref.parent = parent;
      ref.ancestors = anc;
      return;
    }
    const z = planeZ(inf.plane);
    if (inf.below >= 0) {
      const k = solidOf.get(sid(inf.below))!;
      if (Math.abs(ranges[k]![1] - z) <= tol) add(`bnd:${solids[k]!.id}.${solids[k]!.type === 'box' ? 'zmax' : 'top'}`);
    }
    if (inf.above >= 0) {
      const k = solidOf.get(sid(inf.above))!;
      if (Math.abs(ranges[k]![0] - z) <= tol) add(`bnd:${solids[k]!.id}.${solids[k]!.type === 'box' ? 'zmin' : 'bottom'}`);
    }
  });
  addSolidNames(st.entities, solids);
  return st;
}
