// SPDX-License-Identifier: GPL-3.0-or-later
// Parts of a view (view.ts) that a worker needs, without the schema library: names of edges and points where faces meet,
// and the condition that keeps an element.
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
