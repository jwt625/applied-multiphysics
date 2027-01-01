// SPDX-License-Identifier: GPL-3.0-or-later
// Writes src/lib/library/compared.json: the comparisons of the models with a published value or a calculation, from the
// evaluation cases (reference, unit, limit) and the computed values in the logs of the browser smoke, or in the output of
// the evaluation harness (for a comparison that needs another setting than the one a model opens with).
// Usage: node scripts/compared-models.ts <smoke log .jsonl> [...]   models in the logs are replaced, the others kept
//        node scripts/compared-models.ts --cases <output of `eval/src/cli.ts --case ID --json`> [...]   rows of these cases are replaced
//        node scripts/compared-models.ts --frozen <case> [...]   rows of these cases are replaced by the values of the frozen run the case names (x-frozen)
//        node scripts/compared-models.ts --levels <output of the harness> [...]   says which values fall into another accuracy level than the stored ones, writes nothing (exit 2)
//        node scripts/compared-models.ts --check                    compares the stored rows with the cases (exit 1)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseYaml } from '@amp/spec';
import type { ComparedModel, ComparedRow } from '../src/lib/library/compared.ts';
import { levelMoved } from '../src/lib/library/grades.ts';

const repo = fileURLToPath(new URL('../../..', import.meta.url));
export const FILE = fileURLToPath(new URL('../src/lib/library/compared.json', import.meta.url));
type SimRef = string | { sim?: string };
interface Ref { id?: string; quantity?: string; metric_id?: string; value?: unknown; bounds?: [number, number] | null; spec?: SimRef; provenance?: { citation?: string; locator?: string }; unit?: string; form?: string; gate?: boolean; levels?: number[]; extract?: unknown; tolerance?: { rel?: number; abs?: number; after?: string; rule?: { type?: string; min?: number } } }
/** Values of a finished run that the harness cannot repeat on the model of the site: file with `targets[run]["name unit"]`. */
interface Frozen { sim: string; date: string; file: string; rows: Record<string, [string, string]> }
const cases = new Map<string, Ref[]>(), simOf = new Map<string, SimRef | undefined>(), frozenOf = new Map<string, Frozen>();
export function refsOf(id: string): Ref[] {
	if (!cases.has(id)) {
		const f = ['a', 'b', 'c'].map((k) => join(repo, 'eval/cases', k, `${id}.yaml`)).find(existsSync);
		const d = f ? (parseYaml(readFileSync(f, 'utf8')).data as { references?: Ref[]; targets?: Ref[]; spec?: SimRef; 'x-frozen'?: Frozen }) : {};
		simOf.set(id, d.spec);
		if (d['x-frozen']) frozenOf.set(id, d['x-frozen']);
		cases.set(id, [...(d.references ?? []), ...(d.targets ?? [])]);
	}
	return cases.get(id)!;
}
/** the references that hold for the mesh a model opens with (level 0, or no level stated) */
const opening = (r: Ref) => (typeof r.value === 'number' || (!!r.bounds && r.gate !== false)) && (!r.levels || r.levels.includes(0));
/** A calculation that gives two bounds: a value between them is compared with the farther one, so that its error is never
 *  stated too small, a value outside with the nearer one. */
const boundFor = ([lo, hi]: [number, number], v: number) => ((v >= lo && v <= hi) === Math.abs(v - lo) > Math.abs(v - hi) ? lo : hi);
/** Cases written for the library: their quantity and source are texts for visitors. */
const forLibrary = (id: string) => id.startsWith('LIB-');
/** Computed value of a reference in the frozen run of its case, in the unit of the reference. */
function frozenValue(id: string, r: Ref): number {
	const f = frozenOf.get(id)!, [run, key] = f.rows[r.metric_id ?? ''] ?? ['', ''], v = (JSON.parse(readFileSync(join(repo, f.file), 'utf8')) as { targets: Record<string, Record<string, number | null>> }).targets[run]?.[key];
	if (typeof v !== 'number' || key.split(' ').at(-1) !== r.unit) throw new Error(`${id} ${r.metric_id}: no value in ${r.unit} in ${f.file}`);
	return v;
}
/** Row of a reference without the computed value. A limit stated for level 0 itself needs no refined mesh. */
export function rowOf(id: string, r: Ref, computed: number): Omit<ComparedRow, 'computed'> {
	const t = r.tolerance ?? {}, after = t.after === 'finest' && r.levels?.includes(0) ? undefined : t.after;
	const own = typeof r.value === 'number', c = r.provenance;
	return {
		case: id, metric: r.metric_id ?? '', form: r.form ?? '', reference: own ? (r.value as number) : boundFor(r.bounds!, computed), unit: r.unit ?? '1',
		limit: { ...(t.rel !== undefined ? { rel: t.rel } : {}), ...(t.abs !== undefined ? { abs: t.abs } : {}), ...(t.rule?.type === 'rate' && t.rule.min !== undefined ? { min: t.rule.min } : {}), ...(after ? { after } : {}) }, gated: r.gate !== false,
		...(own ? {} : { bounds: r.bounds! }),
		...(frozenOf.has(id) ? { frozen: true as const } : {}),
		...(forLibrary(id) || frozenOf.has(id) ? { label: r.quantity ?? '', source: [...new Set([c?.citation, c?.locator])].filter(Boolean).join(', ') } : {}),
	};
}

/** Stored rows that no longer agree with their case. */
export function check(models: Record<string, ComparedModel>): string[] {
	const bad: string[] = [];
	for (const [sim, m] of Object.entries(models)) for (const { computed, ...row } of m.rows) {
		if (!Number.isFinite(computed)) bad.push(`${sim}: ${row.case} ${row.metric} has no computed value`);
		if (!refsOf(row.case).some((r) => opening(r) && JSON.stringify(rowOf(row.case, r, computed)) === JSON.stringify(row))) bad.push(`${sim}: ${row.case} ${row.metric} does not agree with the case file`);
		if (row.frozen) { const r = refsOf(row.case).find((x) => x.metric_id === row.metric); if (!r || frozenValue(row.case, r) !== computed) bad.push(`${sim}: ${row.case} ${row.metric} is not the value of the frozen run`); }
	}
	return bad;
}

interface HarnessOut { meta: { started_at: string }; results: Array<{ case: string; targets: Array<{ target: string; value: number | null; levels?: Array<{ value: number }> }> }> }
/** Rows of the cases in a harness output, by model: the value on the mesh the model opens with where the case has several. */
function fromHarness(o: HarnessOut): Array<[string, ComparedRow]> {
	return o.results.flatMap((c) => refsOf(c.case).filter(opening).flatMap((r, i, all): Array<[string, ComparedRow]> => {
		const t = c.targets.find((x) => x.target === (r.id ?? r.metric_id)), v = t?.levels?.[0]?.value ?? t?.value, spec = r.spec ?? simOf.get(c.case);
		const sim = /^sims\/(.+)\.yaml$/.exec((typeof spec === 'string' ? spec : spec?.sim) ?? '')?.[1];
		// a balance that should be zero, a value of the model against itself, the error norm of another code on its own mesh, one bound of a value, a step to another value, and a second evaluation of the same quantity are no comparison
		if (!sim || typeof v !== 'number' || r.value === 0 || (typeof r.value === 'number' && r.bounds?.includes(r.value)) || /_error_(?!rate)/.test(r.metric_id ?? '') || /of the same model|^step to /.test(r.provenance?.citation ?? '') || all.findIndex((q) => q.metric_id === r.metric_id && q.value === r.value) !== i) return [];
		return [[sim, { ...rowOf(c.case, r, v), computed: v }]];
	}));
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
	if (args[0] === '--levels') {
		const fresh = args.slice(1).flatMap((f) => fromHarness(JSON.parse(readFileSync(f, 'utf8')) as HarnessOut));
		const moved = fresh.map(([sim, r]) => [sim, levelMoved(sim, { ...r, value: r.computed })] as const).filter(([, m]) => m);
		for (const [sim, m] of moved) console.log(`${sim}: ${m}`);
		console.log(`${fresh.length} values, ${moved.length} in another level`);
		process.exit(moved.length ? 2 : 0);
	}
	const frozen = args[0] === '--frozen';
	if (frozen) for (const id of args.slice(1)) {
		const refs = refsOf(id), f = frozenOf.get(id);
		if (!f) throw new Error(`${id}: names no frozen run`);
		old[f.sim] = { date: f.date, rows: [...(old[f.sim]?.rows ?? []).filter((r) => r.case !== id), ...refs.map((r) => { const v = frozenValue(id, r); return { ...rowOf(id, r, v), computed: v }; })] };
	}
	const harness = args[0] === '--cases';
	if (harness) for (const f of args.slice(1)) {
		const o = JSON.parse(readFileSync(f, 'utf8')) as HarnessOut, date = o.meta.started_at.slice(0, 10), ids = new Set(o.results.map((c) => c.case)), fresh = fromHarness(o);
		for (const sim of new Set(fresh.map(([s]) => s))) old[sim] = { date, rows: [...(old[sim]?.rows ?? []).filter((r) => !ids.has(r.case)), ...fresh.filter(([s]) => s === sim).map(([, r]) => r)] };
	}
	for (const f of harness || frozen ? [] : args) {
		const lines = readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Log);
		const stamp = /(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/.exec(f);
		if (!stamp) throw new Error(`${f}: no date in the file name`);
		const date = new Date(`${stamp[1]}-${stamp[2]}-${stamp[3]}T${stamp[4]}:${stamp[5]}:${stamp[6]}Z`).toLocaleDateString('en-CA');
		for (const l of lines) if (l.kind === 'sim') {
			const rows: ComparedRow[] = [];
			for (const x of l.refs ?? []) {
				if (x.value === undefined || /^MEAS-/.test(x.case)) continue;
				const r = refsOf(x.case).find((y) => opening(y) && y.metric_id === x.metric && y.value === x.ref && JSON.stringify(y.tolerance ?? null) === JSON.stringify(x.tol));
				if (r) rows.push({ ...rowOf(x.case, r, x.value), computed: x.value });
			}
			// the same reference for another mesh or in a second case adds nothing
			const own = rows.filter((r, i) => rows.findIndex((q) => JSON.stringify(q) === JSON.stringify(r)) === i && (r.gated || !rows.some((q, j) => j !== i && q.reference === r.reference && q.computed === r.computed && (q.gated || j < i))));
			// comparisons that need another setting than the opening one do not run in the browser smoke: they stay
			const done = new Set((l.refs ?? []).filter((x) => x.value !== undefined).map((x) => x.case)), kept = (old[l.id]?.rows ?? []).filter((r) => !done.has(r.case));
			if (own.length + kept.length) old[l.id] = { date: own.length ? date : old[l.id]!.date, rows: [...own, ...kept] }; else delete old[l.id];
		}
	}
	const ids = new Set(readdirSync(join(repo, 'sims')).map((f) => f.replace(/\.yaml$/, '')));
	const out = Object.fromEntries(Object.entries(old).filter(([id]) => ids.has(id)).sort(([a], [b]) => (a < b ? -1 : 1)));
	writeFileSync(FILE, `{\n${Object.entries(out).map(([id, m]) => ` ${JSON.stringify(id)}: {"date": ${JSON.stringify(m.date)}, "rows": [\n${m.rows.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}\n ]}`).join(',\n')}\n}\n`);
	console.log(`${Object.keys(out).length} models, ${Object.values(out).reduce((n, m) => n + m.rows.length, 0)} comparisons in compared.json`);
}
