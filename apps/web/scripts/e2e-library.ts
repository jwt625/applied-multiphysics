// SPDX-License-Identifier: GPL-3.0-or-later
// The comparisons made for the library (eval/cases/b/LIB-*.yaml) in the browser: opens the model, sets the study and the
// parameters of the comparison, runs Compute, reads the value and compares it with the reference. Fails when a value is
// missing, or falls into another accuracy level than the stored one (src/lib/library/compared.json).
// Usage: node --max-old-space-size=1536 scripts/e2e-library.ts --origin <running dev server> [--only LIB-01,LIB-02]
// Browser: AMP_CHROME, else playwright-core's own default. Log: logs/library-e2e-<ts>.jsonl. Exit code 1 with a failure.
import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium, type Page } from 'playwright-core';
import { compileExpression } from '@amp/core/expr';
import { parseYaml, units } from '@amp/spec';
import { levelMoved } from '../src/lib/library/grades.ts';
import { comparedOf } from '../src/lib/library/compared.ts';

const { values: A } = parseArgs({ options: { origin: { type: 'string' }, only: { type: 'string' } } });
if (!A.origin) { console.error('--origin: address of a running dev server'); process.exit(2); }
interface Extract { kind: string; name?: string; node?: string; index?: number; expr?: string; terms?: Record<string, Extract> }
interface Spec { sim: string; study: string; params?: Record<string, number> }
interface Ref { metric_id: string; value: number; unit: string; extract: Extract; spec?: Spec }
type Read = { value: number; unit: string } | { error: string };
type W = Window & Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const repo = fileURLToPath(new URL('../../..', import.meta.url)), dir = `${repo}/eval/cases/b/`, only = A.only?.split(',');
const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15), log = `${repo}/logs/library-e2e-${stamp}-${process.pid}.jsonl`;
mkdirSync(`${repo}/logs`, { recursive: true });
const unitOf = (u: string) => units.parseUnit(u === '' ? '1' : u);

const leaves = (x: Extract): Extract[] => (x.kind === 'expr' ? Object.values(x.terms ?? {}).flatMap(leaves) : [x]);
const keyOf = (x: Extract) => `${x.kind} ${x.node ?? x.name} ${x.index ?? ''}`;
/** value of an extract in SI */
function valueOf(x: Extract, got: Record<string, Read>): { re: number; dim: readonly number[] } {
	if (x.kind !== 'expr') {
		const v = got[keyOf(x)];
		if (!v || 'error' in v) throw new Error(`${keyOf(x)}: ${v?.error ?? 'not read'}`);
		const u = unitOf(v.unit);
		return { re: v.value * u.factor + u.offset, dim: u.dim };
	}
	const c = compileExpression(x.expr!, { resolve: (n: string) => { const t = x.terms?.[n]; return t ? { kind: 'const', ...valueOf(t, got) } : null; } } as never) as unknown as { dim: number[]; constant: { re: number } | null };
	if (!c.constant) throw new Error(`${x.expr} is not constant`);
	return { re: c.constant.re, dim: c.dim };
}

async function solve(page: Page, spec: Spec, want: Extract[]): Promise<Record<string, Read>> {
	const id = /^sims\/(.+)\.yaml$/.exec(spec.sim)![1]!;
	await page.goto(`${A.origin}/workbench?sim=${id}`, { waitUntil: 'load', timeout: 90000 });
	await page.waitForFunction(() => ['meshed', 'error', 'unavailable'].includes((window as unknown as W).__ampWorkbench?.session?.status), null, { timeout: 300000, polling: 200 });
	await page.evaluate(async ({ study, params }) => {
		const s = (window as unknown as W).__ampWorkbench.session, d = s.model.data.params;
		const patch = Object.entries(params).map(([k, v]) => ({ op: 'replace', path: typeof d[k] === 'object' ? `/params/${k}/value` : `/params/${k}`, value: v }));
		if (patch.length) await s.model.apply(patch, 'test');
		s.study = study;
	}, { study: spec.study, params: spec.params ?? {} });
	const status = await page.evaluate(async () => { const s = (window as unknown as W).__ampWorkbench.session; await s.compute(); return `${s.status}: ${s.error ?? ''}`; });
	if (!status.startsWith('solved')) throw new Error(`compute ${status}`);
	return page.evaluate(async (xs) => {
		const s = (window as unknown as W).__ampWorkbench.session, out: Record<string, { value: number; unit: string } | { error: string }> = {};
		const R = (await import(/* @vite-ignore */ '/src/lib/results/api.ts' as string)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
		const data = s.model.data, run = await R.runOf(s), rc = R.resultsClient(s.post);
		for (const { key, x } of xs) {
			if (x.kind === 'scalar') { const v = s.solution.scalars?.[x.name!]; out[key] = v ? { value: v.value, unit: v.unit ?? '1' } : { error: 'no such value' }; continue; }
			const g = (data.results.evaluations as Array<{ id: string; items?: Array<{ id: string }> }>).find((y) => (y.items ?? []).some((i) => i.id === x.node));
			if (!g || !run) { out[key] = { error: g ? 'no run' : 'no such evaluation' }; continue; }
			const t = await rc.table(data, g.id, [run]);
			const cols = (t.columns as Array<{ item?: string; unit: string }>).map((c, i) => [c, i] as const).filter(([c]) => c.item === x.node);
			const v = (t.rows as Array<{ cells: unknown[]; errors: Array<string | null> }>).flatMap((r) => cols.filter(([, i]) => typeof r.cells[i] === 'number' && !r.errors[i]).map(([c, i]) => ({ value: r.cells[i] as number, unit: c.unit })));
			out[key] = x.index !== undefined ? (v[x.index] ?? { error: `${v.length} values` }) : v.length === 1 ? v[0]! : { error: `${v.length} values` };
		}
		return out;
	}, want.map((x) => ({ key: keyOf(x), x })));
}

const browser = await chromium.launch({ ...(process.env.AMP_CHROME ? { executablePath: process.env.AMP_CHROME } : {}), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0, n = 0;
for (const f of readdirSync(dir).filter((x) => x.startsWith('LIB-') && (!only || only.includes(x.replace('.yaml', ''))))) {
	const c = parseYaml(readFileSync(dir + f, 'utf8')).data as { id: string; spec: Spec; references: Ref[] };
	const groups = new Map<string, Ref[]>();
	for (const r of c.references) { const k = JSON.stringify(r.spec ?? c.spec); groups.set(k, [...(groups.get(k) ?? []), r]); }
	for (const [k, refs] of groups) {
		const spec = JSON.parse(k) as Spec, id = spec.sim.slice(5, -5), page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
		const say = (m: string, fault: boolean, o: object = {}) => { if (fault) bad++; console.log(`${fault ? 'FAIL' : 'ok  '} ${c.id} ${id} ${m}`); appendFileSync(log, `${JSON.stringify({ case: c.id, sim: id, params: spec.params ?? {}, fault, ...o })}\n`); };
		try {
			const got = await solve(page, spec, refs.flatMap((r) => leaves(r.extract)));
			for (const r of refs) {
				n++;
				try {
					const v = valueOf(r.extract, got), u = unitOf(r.unit);
					if (v.dim.some((d, i) => Math.abs(d - u.dim[i]!) > 1e-9)) throw new Error(`unit is not ${r.unit}`);
					const value = (v.re - u.offset) / u.factor, row = comparedOf(id)?.rows.find((y) => y.case === c.id && y.metric === r.metric_id && y.reference === r.value);
					const moved = row ? levelMoved(id, { case: c.id, metric: r.metric_id, reference: r.value, value }) : 'no stored row';
					say(`${r.metric_id} ${value} reference ${r.value} ${r.unit}, stored ${row?.computed}${moved ? `: ${moved}` : ''}`, !!moved, { metric: r.metric_id, value, reference: r.value, stored: row?.computed ?? null, moved });
				} catch (e) { say(`${r.metric_id}: ${(e as Error).message}`, true, { metric: r.metric_id }); }
			}
		} catch (e) { say((e as Error).message.split('\n')[0]!, true); }
		await page.close();
	}
}
await browser.close();
console.log(`${n} values, ${bad} faults, ${log.slice(repo.length + 1)}`);
process.exit(bad ? 1 : 0);
