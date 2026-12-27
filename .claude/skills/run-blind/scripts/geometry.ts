// Print the geometry that a reproduction setup really builds, to compare with the blind file before the first solve:
// bounds and size (volume in 3D, else area of the section) of every domain, node levels along z in 3D (slices of an extruded part), boundaries, conditions.
// Solves nothing, reads no key. Lengths in the unit given (default um).
// Usage, from the repo root: node .claude/skills/run-blind/scripts/geometry.ts <setup.yaml> [target id,...] [--level 1,0.5] [--unit nm|um|mm|m]
import { callPrepare } from '../../../../packages/eval/src/registry.ts';
import { buildModel, loadEngine, loadHook } from '../../../../packages/eval/src/repro/model.ts';
import { levelInUse, loadSetup } from '../../../../packages/eval/src/repro/setup.ts';
import { domainQuad } from '../../../../packages/post/src/index.ts';

const args = process.argv.slice(2);
const take = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const levelArg = take('--level'), unit = take('--unit') ?? 'um';
const PER_M: Record<string, number> = { nm: 1e9, um: 1e6, mm: 1e3, m: 1 };
const [file, wanted] = args, f = PER_M[unit];
if (!file || !f) { console.error('usage: geometry.ts <setup.yaml> [target id,...] [--level 1,0.5] [--unit nm|um|mm|m]'); process.exit(2); }

const l = loadSetup(file), s = l.setup, e = await loadEngine(), hook = await loadHook(l.dir, s.hook?.file);
const levels = levelArg ? levelArg.split(',').map(Number) : [levelInUse(s)];
const seen = new Set<string>();
for (const t of s.targets.filter((x) => !wanted || wanted.split(',').includes(x.id))) {
	for (const level of levels) {
		const params = { ...s.params, ...t.params };
		const b = buildModel(e, { dir: l.dir, model: t.model ?? s.model, study: t.study ?? s.study, params, set: { ...s.set, ...t.set } }, hook, { ids: [t.id], params, change: null, level });
		const c: any = await callPrepare(e.registry.prepare as any, { spec: b.spec, physicsId: b.physicsId, studyId: b.study, level: 0, hFactor: level, dtFactor: 1, signal: new AbortController().signal } as any);
		const m = c.mesh, d: number = m.dim, axis = m.axisym ? 'rz' : 'xyz', k = m.cells.conn.length / m.cells.domain.length, nc = m.cells.domain.length;
		const size = new Map<number, number>(), q = domainQuad(m);
		q.w.forEach((w: number, i: number) => { const j = m.cells.domain[q.points.cell[i]!]; size.set(j, (size.get(j) ?? 0) + w); });
		const lines: string[] = m.entities.domains.map((x: any, j: number) => {
			const lo = Array(d).fill(Infinity), hi = Array(d).fill(-Infinity), last = new Set<string>();
			for (let i = 0; i < nc; i++) if (m.cells.domain[i] === j) for (let a = 0; a < k; a++) for (let r = 0; r < d; r++) {
				const v = m.nodes[d * m.cells.conn[k * i + a] + r];
				if (v < lo[r]) lo[r] = v; if (v > hi[r]) hi[r] = v;
				if (r === d - 1) last.add(v.toPrecision(8));
			}
			return `  ${x.id}: ${lo.map((v, r) => `${axis[r]} ${+(v * f).toPrecision(6)}..${+(hi[r] * f).toPrecision(6)}`).join(', ')} ${unit}; size ${((size.get(j) ?? 0) * f ** d).toExponential(4)} ${unit}^${d}${d === 3 ? `; ${last.size} node levels along z` : ''}`;
		});
		const text = [`  nodes ${m.nodes.length / d}, cells ${nc} (${m.cells.type})`, ...lines, `  boundaries: ${m.entities.boundaries.map((x: any) => x.id).join(' ')}`,
			...(b.spec as any).physics.map((p: any) => `  conditions of ${p.id}: ${(p.bcs ?? []).map((y: any) => `${y.type} on ${(y.select ?? []).join(',')}`).join('; ')}`)].join('\n');
		if (seen.has(text)) { console.log(`${t.id}, level ${level}: same as above`); continue; }
		seen.add(text);
		console.log(`${t.id}, level ${level}\n${text}`);
	}
}
