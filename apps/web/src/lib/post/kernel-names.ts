// SPDX-License-Identifier: GPL-3.0-or-later
// Edges and corners of the picture that the geometry itself has a name for. The picture finds its edges where faces
// meet (post/entities.ts); a model can store only names of the geometry kernel: `pnt:` for named points, and in layer
// stacks `edg:<wall>.<layer>.top|bottom` and `edg:<point>.<layer>` (packages/geom/src/stack.ts).
import type { Mesh } from '@amp/spec/types';
import type { GeometryLines, LineEntity, PointEntity } from './entities.ts';

/** id of the picture -> name of the geometry */
export function kernelNames(m: Mesh, E: { edg: LineEntity[]; pnt: PointEntity[] }, L: GeometryLines | null): Map<string, string> {
	const out = new Map<string, string>();
	const M = m as Mesh & { stackAxis?: number; bent?: unknown; pointNode?: Int32Array };
	for (const p of E.pnt) if (p.id.startsWith('pnt:')) out.set(p.id, p.id);
	if (m.dim !== 3 || !L || !m.entities.edges?.length || M.bent) return out;
	const az = M.stackAxis ?? 2, [ax, ay] = [0, 1, 2].filter((d) => d !== az) as [number, number], N = m.nodes;
	let lo = Infinity, hi = -Infinity;
	for (const x of N) { if (x < lo) lo = x; if (x > hi) hi = x; }
	const tol = 1e-9 * (hi - lo);
	const nodes: number[][] = E.edg.map(() => []);
	for (let i = 0; i < L.of.length; i++) nodes[L.of[i]!]!.push(L.seg[2 * i]!, L.seg[2 * i + 1]!);
	const wallOf = new Map(m.entities.boundaries.map((b, i) => [b.id, i])), z = new Map<number, [number, number]>();
	// extent of each wall along the stack, from its own edges
	E.edg.forEach((e, i) => { for (const f of e.faces) { const r = z.get(f) ?? [Infinity, -Infinity]; for (const v of nodes[i]!) { const h = N[3 * v + az]!; if (h < r[0]) r[0] = h; if (h > r[1]) r[1] = h; } z.set(f, r); } });
	const pointAt = new Map((m.entities.points ?? []).map((p, i) => [p.id, M.pointNode?.[i] ?? -1]));
	for (const { id } of m.entities.edges) {
		const w = /^edg:(.*)\.(bottom|top)((?:#\d+)*)$/.exec(id), wall = w ? wallOf.get(`bnd:${w[1]}${w[3]}`) : undefined;
		if (wall !== undefined) {
			const r = z.get(wall), at = r && r[w![2] === 'top' ? 1 : 0];
			if (at !== undefined) E.edg.forEach((e, i) => { if (!out.has(e.id) && e.faces.includes(wall) && nodes[i]!.every((v) => Math.abs(N[3 * v + az]! - at) <= tol)) out.set(e.id, id); });
			continue;
		}
		const p = /^edg:(.*?)((?:#\d+)*)$/.exec(id)!, a = pointAt.get(`pnt:${p[1]}.bottom${p[2]}`) ?? -1, b = pointAt.get(`pnt:${p[1]}.top${p[2]}`) ?? -1;
		if (a < 0 || b < 0) continue;
		const inside = (v: number) => Math.abs(N[3 * v + ax]! - N[3 * a + ax]!) <= tol && Math.abs(N[3 * v + ay]! - N[3 * a + ay]!) <= tol && N[3 * v + az]! >= N[3 * a + az]! - tol && N[3 * v + az]! <= N[3 * b + az]! + tol;
		E.edg.forEach((e, i) => { if (!out.has(e.id) && nodes[i]!.every(inside)) out.set(e.id, id); });
	}
	return out;
}
