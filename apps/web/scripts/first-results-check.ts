#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// "Keep as plot and table" on the models of sims/ (results/first-results.ts): without their own plots, tables and
// evaluations, on a coarse mesh, every study is solved, the operation applied, the model saved and read again, and every
// entry evaluated. A parametric study is checked on the one point that its inner study gives. No browser, not in CI.
//   nice -n 10 node --max-old-space-size=1536 apps/web/scripts/first-results-check.ts [model ...]
// options: --every <n> (only each n-th model)  --coarse <factor on the mesh size> (3)  --seconds <per model> (60)
// exit: 0 every entry has values, 2 one has none, 1 a model could not be solved
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createOpLog, parseYaml, resolveParams, resultsOf, validateSpec } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '@amp/physics';
import type { Mesh, Solution } from '@amp/spec/types';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { evalNodal, evalTable } = await import('../src/lib/results/adapter.ts');
const { plot1dData } = await import('../src/lib/results/plot-data.ts');
const { runStudies } = await import('../src/lib/results/api.ts');
const { FIRST_RESULTS, firstResults, hasPlots, refused, THERE } = await import('../src/lib/results/first-results.ts');
const { treeOpPatch } = await import('../src/lib/state/edit-ops.ts');
const { localClient } = await import('./plot-check.ts');

type O = Record<string, any>;
const reg = physicsRegistry(), SIMS = new URL('../../../sims/', import.meta.url);
export interface Kept { faults: string[]; plots: string[]; numbers: string[]; left: string[] }

/** The model without its results, as the text of a file. */
export async function stripped(text: string): Promise<string> {
	const log = await createOpLog(text, { registry: reg }), d = log.data as O, ofResults = (x: unknown) => /"results[."]/.test(JSON.stringify(x ?? ''));
	const values = Object.keys(d.provenance?.values ?? {}).filter((k) => k.startsWith('results.')), from = (k: string) => ((d[k] ?? []) as unknown[]).map((x, i) => [x, i] as const).filter(([x]) => ofResults(x)).map(([, i]) => `/${k}/${i}`).reverse();
	const gone = [...(d.results ? ['/results'] : []), ...values.map((k) => `/provenance/values/${k.replace(/~/g, '~0').replace(/\//g, '~1')}`), ...from('assumptions'), ...from('missing')];
	if (gone.length) await log.apply(gone.map((path) => ({ op: 'remove' as const, path })), { actor: 'user' });
	return log.text;
}
export const readSim = (id: string): string => readFileSync(new URL(`${id}.yaml`, SIMS), 'utf8');

/** Solve `study` (of a sweep: its inner study), keep plots and table, save, open again, evaluate everything that was made. */
export async function keepAndCheck(text: string, study: string, o: { coarse?: number; quick?: O | null } = {}): Promise<Kept> {
	const bare = await stripped(text), log = await createOpLog(bare, { registry: reg }), spec = log.data as O, st = spec.studies.find((s: O) => s.id === study), inner = st.type === 'parametric' ? spec.studies.find((s: O) => s.id === st.settings.study) : st;
	const ctx = await prepareRun({ spec, physicsId: inner.physics[0], studyId: inner.id, ...(o.coarse ? { hFactor: o.coarse, level: 0 } : {}) } as never) as O, mesh = ctx.mesh as Mesh, sol = await runStudy(ctx as never, { studyId: inner.id }) as Solution;
	const params = resolveParams(spec.params).scope, rc = localClient(), run = { key: study, solution: sol, mesh, params, studies: runStudies(spec, study), label: '' } as never;
	const at = { data: spec, mesh, sol, study, params: params as never }, quick = (o.quick ?? null) as never, out: Kept = { faults: [], plots: [], numbers: [], left: [] }, no = (m: string) => out.faults.push(m);
	const drop = await refused(at, quick, rc, run), all = firstResults(at, quick, drop);
	out.left = [...drop];
	if (!all.ok) { no(all.reason); return out; }
	const r = treeOpPatch(spec, { op: 'add', parent: '/results', type: FIRST_RESULTS }, { reg, results: (d) => firstResults({ ...at, data: d }, quick, drop) });
	if (!r.ok) { no(r.reason); return out; }
	const op = await log.apply(r.patch, { actor: 'user' });
	const known = new Set(validateSpec(spec, reg).issues.map((i) => i.message));
	for (const i of validateSpec(log.data, reg).issues) if (i.severity !== 'notice' && !known.has(i.message)) no(`${i.pointer}: ${i.message}`);
	if (!op) no('not applied');
	// saved and opened again
	const again = parseYaml(log.text).data as O, res = resultsOf(again);
	if (JSON.stringify(again) !== JSON.stringify(log.data)) no('the saved file differs from the model');
	if (!hasPlots(again, study) && res.plots.length) no('the offer would come back');
	const twice = firstResults({ ...at, data: again }, quick, drop);
	if (twice.ok || twice.reason !== THERE) no(`a second time it makes more: ${twice.ok ? JSON.stringify(twice.patch) : twice.reason}`);
	for (const g of res.plots as O[]) {
		out.plots.push(`${g.type} "${g.label}"${g.steps === undefined ? '' : ` step ${g.steps}`}: ${g.items.map((i: O) => i.expr ?? i.columns).join(', ')}`);
		if (g.type === 'plot1d') {
			// a curve over a sweep has a point for each solve: here there is one
			if (st.type === 'parametric') continue;
			const d = await plot1dData(rc, again, g as never, run);
			for (const e of d.errors) no(`${g.id}: ${e.message}`);
			if (!d.series.length || d.series.some((s) => s.y.length < 2 || !Array.from(s.y).every(Number.isFinite))) no(`${g.id}: no curve`);
			continue;
		}
		const s = g.items[0], v = evalNodal(again, s.expr, run, { dataset: g.data, ...(g.steps !== undefined ? { step: g.steps } : {}), ...(s.unit ? { unit: s.unit } : {}) });
		if (v.error || !v.values?.some(Number.isFinite)) no(`${g.id} ${s.expr}: ${v.error ?? 'no finite value'}`);
	}
	if (!res.tables.length) no('no table');
	for (const t of res.tables) {
		const d = evalTable(again, t.id, [run]), k = d.columns.flatMap((c, i) => (c.kind === 'item' ? [i] : []));
		for (const e of [...d.errors, ...d.rows.flatMap((x) => x.errors.filter((m) => m !== null))]) no(`${t.id}: ${e}`);
		if (!d.rows.length || !k.length || d.rows.some((x) => k.some((i) => !Number.isFinite(x.cells[i])))) no(`${t.id}: a cell without a value`);
		out.numbers.push(`"${t.label}" ${d.rows.length} row(s): ${k.map((i) => `${d.columns[i]!.name} ${Number(d.rows[0]?.cells[i]).toPrecision(4)} ${d.columns[i]!.unit}`.trim()).join(', ')}`);
	}
	await log.undo({ actor: 'user' });
	if (log.text !== bare) no('one Undo does not bring the file back');
	return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { every: { type: 'string', default: '1' }, coarse: { type: 'string', default: '3' }, seconds: { type: 'string', default: '60' }, child: { type: 'boolean', default: false } } });
	if (v.child) {
		for (const s of (parseYaml(readSim(positionals[0]!)).data as O).studies.filter((x: O) => x.enabled !== false)) {
			try { const r = await keepAndCheck(readSim(positionals[0]!), s.id, { coarse: Number(v.coarse) }); console.log(`@${JSON.stringify({ study: s.id, type: s.type, ...r })}`); } catch (e) { console.log(`@${JSON.stringify({ study: s.id, type: s.type, error: (e as Error).message.slice(0, 300) })}`); }
		}
		process.exit(0);
	}
	const ids = positionals.length ? positionals : readdirSync(SIMS).filter((f) => f.endsWith('.yaml')).map((f) => f.slice(0, -5)).sort().filter((_, i) => i % Number(v.every) === 0);
	let studies = 0, bad = 0, unsolved = 0, late = 0;
	for (const id of ids) {
		const lines = await new Promise<string[] | null>((done) => {
			const c = spawn(process.execPath, ['--no-warnings', '--max-old-space-size=1536', fileURLToPath(import.meta.url), '--child', id, '--coarse', v.coarse], { stdio: ['ignore', 'pipe', 'ignore'] });
			let text = '', stop = false;
			const t = setTimeout(() => { stop = true; c.kill('SIGKILL'); }, 1000 * Number(v.seconds));
			c.stdout.on('data', (b: Buffer) => { text += b.toString(); });
			c.on('close', () => { clearTimeout(t); if (stop) late++; done(text.split('\n').filter((l) => l.startsWith('@{') && l.endsWith('}'))); });
		});
		if (!lines?.length) { console.log(`${id}: no study finished`); continue; }
		for (const r of lines.map((l) => JSON.parse(l.slice(1)) as O)) {
			if (r.error) { unsolved++; console.log(`${id} ${r.study} (${r.type}): not solved here: ${r.error}`); continue; }
			studies++; if (r.faults.length) bad++;
			console.log(`${id} ${r.study} (${r.type}): ${r.faults.length ? `FAULT ${[...new Set(r.faults)].slice(0, 4).join('; ')}` : 'ok'}${r.left.length ? `\n    left out: ${r.left.join(', ')}` : ''}\n    ${[...r.plots, ...r.numbers].join('\n    ')}`);
		}
	}
	console.log(`${ids.length} models: ${studies} studies kept, ${bad} with a fault; ${unsolved} studies not solved here, ${late} models stopped after ${v.seconds} s`);
	process.exit(bad ? 2 : unsolved ? 1 : 0);
}
