// SPDX-License-Identifier: GPL-3.0-or-later
// Writes src/lib/library/compared.json: the comparisons of the models with a published value or a calculation, from the
// evaluation cases (reference, unit, limit) and the computed values in the logs of the browser smoke.
// Usage: node scripts/compared-models.ts <smoke log .jsonl> [...]   models in the logs are replaced, the others kept
//        node scripts/compared-models.ts --check                    compares the stored rows with the cases (exit 1)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseYaml } from '@amp/spec';
import type { ComparedModel, ComparedRow } from '../src/lib/library/compared.ts';

const repo = fileURLToPath(new URL('../../..', import.meta.url));
export const FILE = fileURLToPath(new URL('../src/lib/library/compared.json', import.meta.url));
interface Ref { metric_id?: string; value?: unknown; unit?: string; form?: string; gate?: boolean; levels?: number[]; extract?: unknown; tolerance?: { rel?: number; abs?: number; after?: string } }
const cases = new Map<string, Ref[]>();
export function refsOf(id: string): Ref[] {
	if (!cases.has(id)) {
		const f = ['a', 'b', 'c'].map((k) => join(repo, 'eval/cases', k, `${id}.yaml`)).find(existsSync);
		const d = f ? (parseYaml(readFileSync(f, 'utf8')).data as { references?: Ref[]; targets?: Ref[] }) : {};
		cases.set(id, [...(d.references ?? []), ...(d.targets ?? [])]);
	}
	return cases.get(id)!;
}
/** the references that hold for the mesh a model opens with (level 0, or no level stated) */
const opening = (r: Ref) => typeof r.value === 'number' && (!r.levels || r.levels.includes(0));
/** Row of a reference without the computed value. A limit stated for level 0 itself needs no refined mesh. */
export function rowOf(id: string, r: Ref): Omit<ComparedRow, 'computed'> {
	const t = r.tolerance ?? {}, after = t.after === 'finest' && r.levels?.includes(0) ? undefined : t.after;
	return { case: id, metric: r.metric_id ?? '', form: r.form ?? '', reference: r.value as number, unit: r.unit ?? '1', limit: { ...(t.rel !== undefined ? { rel: t.rel } : {}), ...(t.abs !== undefined ? { abs: t.abs } : {}), ...(after ? { after } : {}) }, gated: r.gate !== false };
}

/** Stored rows that no longer agree with their case. */
export function check(models: Record<string, ComparedModel>): string[] {
	const bad: string[] = [];
	for (const [sim, m] of Object.entries(models)) for (const { computed, ...row } of m.rows) {
		if (!Number.isFinite(computed)) bad.push(`${sim}: ${row.case} ${row.metric} has no computed value`);
		if (!refsOf(row.case).some((r) => opening(r) && JSON.stringify(rowOf(row.case, r)) === JSON.stringify(row))) bad.push(`${sim}: ${row.case} ${row.metric} does not agree with the case file`);
	}
	return bad;
}

interface Log { kind: string; id: string; verdict: string; refs?: Array<{ case: string; metric: string; ref: number; tol: Ref['tolerance'] | null; value?: number }> }
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const args = process.argv.slice(2), old = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, ComparedModel>) : {};
	if (args[0] === '--check') {
		const bad = check(old);
		for (const b of bad) console.log(b);
		console.log(`${Object.keys(old).length} models compared, ${bad.length} rows to correct`);
		process.exit(bad.length ? 1 : 0);
	}
	if (!args.length) { console.error('name at least one log of the browser smoke (logs/*-e2e-*.jsonl)'); process.exit(2); }
	for (const f of args) {
		const lines = readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Log);
		const stamp = /(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/.exec(f);
		if (!stamp) throw new Error(`${f}: no date in the file name`);
		const date = new Date(`${stamp[1]}-${stamp[2]}-${stamp[3]}T${stamp[4]}:${stamp[5]}:${stamp[6]}Z`).toLocaleDateString('en-CA');
		for (const l of lines) if (l.kind === 'sim') {
			const rows: ComparedRow[] = [];
			for (const x of l.refs ?? []) {
				if (x.value === undefined || /^MEAS-/.test(x.case)) continue;
				const r = refsOf(x.case).find((y) => opening(y) && y.metric_id === x.metric && y.value === x.ref && JSON.stringify(y.tolerance ?? null) === JSON.stringify(x.tol));
				if (r) rows.push({ ...rowOf(x.case, r), computed: x.value });
			}
			// the same reference for another mesh or in a second case adds nothing
			const own = rows.filter((r, i) => rows.findIndex((q) => JSON.stringify(q) === JSON.stringify(r)) === i && (r.gated || !rows.some((q, j) => j !== i && q.reference === r.reference && q.computed === r.computed && (q.gated || j < i))));
			if (own.length) old[l.id] = { date, rows: own }; else delete old[l.id];
		}
	}
	const ids = new Set(readdirSync(join(repo, 'sims')).map((f) => f.replace(/\.yaml$/, '')));
	const out = Object.fromEntries(Object.entries(old).filter(([id]) => ids.has(id)).sort(([a], [b]) => (a < b ? -1 : 1)));
	writeFileSync(FILE, `{\n${Object.entries(out).map(([id, m]) => ` ${JSON.stringify(id)}: {"date": ${JSON.stringify(m.date)}, "rows": [\n${m.rows.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n ]}`).join(',\n')}\n}\n`);
	console.log(`${Object.keys(out).length} models, ${Object.values(out).reduce((n, m) => n + m.rows.length, 0)} comparisons in compared.json`);
}
