// SPDX-License-Identifier: GPL-3.0-or-later
// Cut lines and cut points on the border of two domains: which side their values are read on (DevLog-087). Nothing is
// moved: a jumping quantity has two values there, and the result says whose it shows. Cut planes: plane.ts `notes`.
import type { CutPointsDataset, LineDataset } from './datasets.ts';
import { boxOf, locateIn, solutionSpace, type MappedSet } from './space.ts';

/** Statements for lines that run along a border and points that lie on one; empty when none does. */
export function sideNotes(ds: LineDataset | CutPointsDataset): string[] {
  const line = ds.kind === 'line', ps = line ? ds.quad.points : ds.points, map = (ps as Partial<MappedSet>).map, sp = map?.space ?? solutionSpace(ds.mesh), D = sp.dim, P = map?.X ?? ps.x, dom = ds.mesh.cells.domain, e = 1e-7 * boxOf(ds.mesh).size;
  // lines: the middle of every piece, looked at beside the line; points: along every direction
  const dirs: number[][] = [];
  if (line) {
    const t = ds.p1.map((v, k) => (v - ds.p0[k]!) / ds.length);
    if (D === 2) dirs.push([t[1]!, -t[0]!]);
    else { const a = t.map(Math.abs).indexOf(Math.min(...t.map(Math.abs))), h = [0, 1, 2].map((k) => (k === a ? 1 : 0) - t[a]! * t[k]!), l = Math.hypot(...h), u = h.map((x) => x / l); dirs.push(u, [t[1]! * u[2]! - t[2]! * u[1]!, t[2]! * u[0]! - t[0]! * u[2]!, t[0]! * u[1]! - t[1]! * u[0]!]); }
  } else for (let k = 0; k < D; k++) dirs.push(Array.from({ length: D }, (_, q) => (q === k ? 1 : 0)));
  const at: number[] = [];
  for (let i = line ? 1 : 0; i < ps.n; i += line ? 3 : 1) if (ps.cell[i]! >= 0) at.push(i);
  if (!at.length) return [];
  const near = at.flatMap((i) => dirs.flatMap((d) => [1, -1].flatMap((s) => d.map((x, k) => P[D * i + k]! + s * e * x)))), hit = locateIn(sp, near), m = 2 * dirs.length, seen = new Map<string, number[]>();
  at.forEach((i, j) => { const own = dom[ps.cell[i]!]!; for (let q = 0; q < m; q++) { const c = hit.cell[m * j + q]!; if (c < 0 || dom[c] === own) continue; const k = `${own},${dom[c]!}`, l = seen.get(k) ?? []; if (l.at(-1) !== i) l.push(i); seen.set(k, l); } });
  const name = (q: string) => ds.mesh.entities.domains[Number(q)]?.id ?? `domain ${q}`, out: string[] = [];
  for (const [k, l] of seen) {
    const [a, b] = k.split(',') as [string, string], back = seen.has(`${b},${a}`);
    if (!line) { out.push(`${l.length > 1 ? 'points' : 'point'} ${l.slice(0, 8).map((i) => i + 1).join(', ')}${l.length > 8 ? ' and more' : ''} on the border of ${name(a)} and ${name(b)}: values are those of ${name(a)}`); continue; }
    if (back && Number(a) > Number(b)) continue;
    out.push(`the line runs along the border of ${name(a)} and ${name(b)}: values are ${back ? 'in part those of one, in part those of the other; a line a little to one side reads one of them' : `those of ${name(a)}`}`);
  }
  return out;
}
