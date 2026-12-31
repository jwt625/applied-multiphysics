#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Every field, plot and table of a shipped model at every step of its solution, on a coarse mesh: which
// ones end in an error, or show the values of another step or mode. One model after another, each in its own process; no browser.
//   nice -n 10 node apps/web/scripts/plot-check.ts                 all models (many minutes)
//   nice -n 10 node apps/web/scripts/plot-check.ts tfln-mzm-eo ... only these
// options: --coarse <factor on the mesh size> (3; a model that cannot be solved so is repeated on its own mesh)
//          --seconds <per model> (300)
// exit: 0 every plot has values, 2 a plot or table ends in an error or shows another step, 1 a model could not be solved
import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseYaml, resolveParams, resultsOf } from '@amp/spec';
import { prepareRun, runStudy } from '@amp/physics';
import type { FieldData, Mesh, Solution } from '@amp/spec/types';
import { adhocSpec, evalDataset, evalNodal, evalTable, NOT_SELECTED, plotSteps, type AdapterRun } from '../src/lib/results/adapter.ts';
import { baseField, enabledItems, overlay2d, plot1dData } from '../src/lib/results/plot-data.ts';
import { runStudies, type ResultsClient, type ResultsRun } from '../src/lib/results/api.ts';
import { datasetStudy, notSolvedText, plotUnsolved, unsolvedStudy } from '../src/lib/state/study-results.ts';
import { pickStep, plotStep, stepsIn } from '../src/lib/gfx/step-pick.ts';
import { modeTable } from '../src/lib/state/modes.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), SIMS = join(ROOT, 'sims');
export interface PlotFault { study: string; plot: string; item: string; step: number; message: string }
export interface PlotCheck { id: string; coarse: number; studies: Array<{ id: string; steps: string; plots: number; tables: number; /** plots and tables of the studies that are not solved, each with its message */ other: number; /** fields that do not have every step of the solution */ fewer: string[] }>; faults: PlotFault[] }

/** The results client of the workbench, answered in this process. */
export function localClient(): ResultsClient {
	const text = <T extends { error?: string }>(x: T): T => x;
	return {
		datasetValues: async (spec: unknown, id: string, expr: string | null, run: AdapterRun, o: object = {}) => text(evalDataset(spec, id, expr, run, o)),
		nodalValues: async (spec: unknown, expr: string, run: AdapterRun, o: object = {}) => text(evalNodal(spec, expr, run, o)),
		table: async (spec: unknown, id: string, runs: AdapterRun[]) => evalTable(spec, id, runs),
		evaluate: async (spec: unknown, q: Parameters<typeof adhocSpec>[1], runs: AdapterRun[]) => { const a = adhocSpec(spec, q); return evalTable(a.spec, a.group, runs); },
	} as unknown as ResultsClient;
}

/** The rules of the view and of the Modes table that are checked; a test puts a wrong one in to see that it is found. */
export interface ViewRules { pick: typeof pickStep; modes: typeof modeTable; base: typeof baseField }
const VIEW: ViewRules = { pick: pickStep, modes: modeTable, base: baseField };

/** Fields of the 2D and 3D view: at each step of the solution the view draws the values stored for that step, those of a
 *  field that holds for all steps, or a message. Never the values of another step. */
export function checkFields(sol: Solution, pick: ViewRules['pick'] = pickStep): Array<{ name: string; step: number; message: string }> {
	const out: Array<{ name: string; step: number; message: string }> = [], by = new Map<string, FieldData[]>();
	for (const f of sol.fields) { const k = f.physics ? `${f.physics}.${f.name}` : f.name; by.set(k, [...(by.get(k) ?? []), f]); }
	for (const [name, list] of by) {
		const have = stepsIn(list);
		for (let step = 0; step < (sol.steps?.values.length ?? 1); step++) {
			const { field, missing } = pick(list, step, name), due = have.length === 0 || have.includes(step);
			const message = field && field.step !== undefined && field.step !== step ? `the view shows ${name} of step ${field.step} instead` : due && !field ? `the view draws nothing, ${name} has this step` : !due && !missing ? `${name} has no such step, and the view does not say so` : '';
			if (message) out.push({ name, step, message });
		}
	}
	return out;
}

/** Modes table: a value of a physics stands on a line only if that physics has a field at this step, and none is lost. The
 *  wavevector of a band structure is one value per point of the path and stands on the line of each mode saved there. */
export function checkModes(sol: Solution, modes: ViewRules['modes'] = modeTable): Array<{ name: string; step: number; message: string }> {
	const t = modes(sol), out: Array<{ name: string; step: number; message: string }> = [], path = (sol as { wave2d?: { bands?: { k?: number[][]; fieldSteps?: Array<{ step: number; k: number }> } } }).wave2d?.bands;
	t?.columns.forEach((c, i) => {
		const p = c.key.includes('.') ? c.key.slice(0, c.key.indexOf('.')) : '', own = new Set(sol.fields.flatMap((f) => (f.physics === p && f.step !== undefined ? [f.step] : [])));
		for (const row of t.rows) if (p && own.size && row.cells[i] !== null && !own.has(row.k)) out.push({ name: c.key, step: row.k, message: `the Modes table gives ${c.key} on a line without a mode of ${p}` });
		if (path?.fieldSteps && /(^|\.)k[xyz]$/.test(c.key)) {
			for (const { step, k } of path.fieldSteps) { const want = path.k?.[k]?.['xyz'.indexOf(c.key.at(-1)!)] ?? null, shown = t.rows.find((row) => row.k === step)?.cells[i] ?? null; if (shown !== want) out.push({ name: c.key, step, message: `the Modes table gives ${shown} for ${c.key}, the mode has ${want}` }); }
			return;
		}
		const given = Object.entries(sol.scalars).filter(([k, s]) => k.startsWith(`${c.key}_`) && /^\d+$/.test(k.slice(c.key.length + 1)) && Number.isFinite(s.value)).length, shown = t.rows.filter((row) => row.cells[i] !== null).length;
		if (given !== shown) out.push({ name: c.key, step: -1, message: `the Modes table shows ${shown} of ${given} values of ${c.key}` });
	});
	return out;
}

/** values of an expression where the view reads them: at the nodes, or on the body of a revolve, mirror or array dataset */
const nodal = (spec: any, r: ReturnType<typeof resultsOf>, data: unknown, expr: string, run: AdapterRun, at: { step?: number | 'last' }): { error?: string } =>
	(r.datasets.find((d) => d.id === data)?.type ?? 'solution') === 'solution' ? evalNodal(spec, expr, run, { ...(data ? { dataset: String(data) } : {}), ...at }) : evalDataset(spec, String(data), expr, run, at);

/** Plots and tables of the studies that are not solved: each says so, and none shows a value. A field of the same name in the
 *  solved study is not theirs. */
export async function checkOthers(spec: any, study: string, sol: Solution, mesh: Mesh, rules: ViewRules = VIEW): Promise<{ faults: PlotFault[]; other: number }> {
	const run: AdapterRun = { key: study, solution: sol, mesh, params: resolveParams(spec.params).scope as AdapterRun['params'], studies: runStudies(spec, study), label: '' }, rc = localClient(), r = resultsOf(spec), faults: PlotFault[] = [];
	const physics = (spec.physics as Array<{ id: string }>).map((p) => p.id), at = sol.steps ? { step: 0 } : {};
	let other = 0;
	const need = (plot: string, item: string, want: string, got: string | undefined, shows: string): void => { if (!got?.includes(notSolvedText(want))) faults.push({ study, plot, item, step: -1, message: got ? `reads study ${want}, which is not solved, and says: ${got}` : `reads study ${want}, which is not solved, and ${shows}` }); };
	for (const g of r.plots.filter((x) => x.enabled !== false && plotUnsolved(spec, x.id, study).length)) {
		other++;
		const items = enabledItems(g);
		if (g.type === 'plot1d') {
			const errors = (await plot1dData(rc, spec, g, run as unknown as ResultsRun)).errors;
			for (const it of items) { const e = r.evaluations.find((x) => x.id === r.tables.find((t) => t.id === it.table)?.from), want = unsolvedStudy(spec, it.data ?? e?.data ?? g.data, study); if (want) need(g.id, it.id, want, errors.find((x) => x.id === it.id)?.message, 'draws a line'); }
			continue;
		}
		const want = unsolvedStudy(spec, g.data, study)!;
		for (const it of items.filter((i) => ['surface', 'contour', 'volume'].includes(i.type) && typeof i.expr === 'string')) {
			const b = rules.base(spec, g, it.expr, sol, study, physics, !!mesh.axisym);
			if (b.other !== want) need(g.id, it.id, want, undefined, b.ref ? `draws ${b.ref.name} of study ${study}` : 'the view does not say so');
			need(g.id, it.id, want, nodal(spec, r, g.data, it.expr!, run, at).error, 'has values');
		}
		if (mesh.dim !== 2) continue;
		const over = items.filter((i) => ['maxmin', 'point', 'line', 'arrow'].includes(i.type));
		if (!over.length) continue;
		const errors = (await overlay2d(rc, spec, { ...g, items: over }, run as unknown as ResultsRun, () => '#000', { unit: 'm', f: 1 }, at)).errors;
		for (const it of over) need(g.id, it.id, unsolvedStudy(spec, it.data ?? g.data, study) ?? want, errors.find((x) => x.id === it.id)?.message, 'draws a mark');
	}
	for (const e of r.evaluations.filter((x) => x.enabled !== false)) {
		const want = unsolvedStudy(spec, e.data, study);
		if (!want) continue;
		other++;
		const t = evalTable(spec, e.id, [run]), said = [...t.errors, ...t.rows.flatMap((x) => x.errors)].find((x) => x?.includes(notSolvedText(want)));
		if (t.rows.some((x) => x.cells.some((v, k) => typeof v === 'number' && t.columns[k]?.key !== undefined && datasetStudy(spec, enabledItems(e as unknown as Parameters<typeof enabledItems>[0]).find((i) => i.id === t.columns[k]!.key)?.data ?? e.data) === want && enabledItems(e as unknown as Parameters<typeof enabledItems>[0]).some((i) => i.id === t.columns[k]!.key)))) need(e.id, '', want, undefined, 'the table shows a number');
		else need(e.id, '', want, said ?? undefined, 'the table does not say so');
	}
	return { faults, other };
}

/** Line graphs that name their steps: one curve for each, with the values of that step (eigenmodes: up to their scale). */
export function lineFaults(spec: any, g: any, d: { series: ReadonlyArray<{ y: ArrayLike<number>; tip?: string }>; errors: ReadonlyArray<{ id: string }> }, run: AdapterRun): Array<{ item: string; step: number; message: string }> {
	const out: Array<{ item: string; step: number; message: string }> = [], shape = (y: ArrayLike<number>) => { const a = Array.from(y).filter(Number.isFinite), m = a.reduce((x, v) => Math.max(x, Math.abs(v)), 0) || 1; return a.map((v) => v / m); };
	for (const it of g.items as any[]) if (it.type === 'linegraph' && !d.errors.some((e) => e.id === it.id)) {
		const want = plotSteps(it.steps ?? g.steps, run.solution), got = d.series.filter((s) => s.tip?.startsWith(`${it.id}: `));
		if (!want) continue;
		if (got.length !== want.length) { out.push({ item: it.id, step: -1, message: `${want.length} steps named, ${got.length} curves drawn` }); continue; }
		want.forEach((step, k) => {
			const v = evalDataset(spec, it.data ?? g.data, it.expr, run, { step, ...(it.unit ? { unit: it.unit } : {}) }).values, a = v ? shape(v) : [], b = shape(got[k]!.y);
			if (a.length !== b.length || a.some((x, i) => Math.abs(x - b[i]!) > 1e-9)) out.push({ item: it.id, step: k, message: `the curve is not that of step ${step}` });
		});
	}
	return out;
}

/** Every plot group and table of one solved study, at every step. */
export async function checkPlots(spec: any, study: string, sol: Solution, mesh: Mesh, rules: ViewRules = VIEW): Promise<{ faults: PlotFault[]; plots: number; tables: number; fewer: string[]; other: number }> {
	const run: AdapterRun = { key: study, solution: sol, mesh, params: resolveParams(spec.params).scope as AdapterRun['params'], studies: [study], label: '' }, rc = localClient(), r = resultsOf(spec), faults: PlotFault[] = [];
	const rootOf = (d: unknown): string | undefined => { let x = r.datasets.find((q) => q.id === d) as { type: string; data?: string } | undefined; while (x && x.type !== 'solution') x = r.datasets.find((q) => q.id === x!.data) as typeof x; return x?.data; };
	const n = sol.steps?.values.length ?? 1, physics = (spec.physics as Array<{ id: string }>).map((p) => p.id);
	let plots = 0, tables = 0;
	for (const g of r.plots.filter((x) => x.enabled !== false)) {
		const items = enabledItems(g).filter((it) => { const t = r.tables.find((x) => x.id === it.table), e = r.evaluations.find((x) => x.id === t?.from); return rootOf(it.data ?? g.data ?? e?.data) === study; });
		if (!items.length) continue;
		plots++;
		const only = { ...g, items } as typeof g, fault = (item: string, step: number, message: string): void => { if (!faults.some((f) => f.plot === g.id && f.item === item && f.message === message)) faults.push({ study, plot: g.id, item, step, message }); };
		if (g.type === 'plot1d') {
			const d = await plot1dData(rc, spec, only, run as unknown as ResultsRun);
			for (const e of d.errors) fault(e.id, -1, e.message);
			for (const m of lineFaults(spec, only, d, run)) fault(m.item, m.step, m.message);
			continue;
		}
		for (let step = 0; step < n; step++) {
			for (const it of items.filter((i) => ['surface', 'contour', 'volume'].includes(i.type))) {
				if (typeof it.expr !== 'string' || (it.steps ?? g.steps) !== undefined && step) continue;
				// a plain field is drawn by the view itself (checkFields); here: the plot's own step is one the field has
				const st = it.steps ?? g.steps, ref = rules.base(spec, g, it.expr, sol, study, physics, !!mesh.axisym).ref, plain = ref ? sol.fields.filter((f) => f.name === ref.name && (ref.physics === undefined || f.physics === ref.physics)) : sol.fields.filter((f) => it.expr === `${f.physics ?? physics.find((p) => (it.expr as string).startsWith(`${p}.`))}.${f.name}`);
				if (plain.length) {
					const own = plotStep(st, sol).step;
					if (own !== undefined) { const { field, missing } = rules.pick(plain, own, it.expr); if (!field) fault(it.id, step, missing || 'nothing is drawn'); else if (field.step !== undefined && field.step !== (own === 'last' ? stepsIn(plain).at(-1) : own)) fault(it.id, step, `shows step ${field.step} instead of ${own}`); }
					continue;
				}
				const v = nodal(spec, r, g.data, it.expr, run, sol.steps ? { step: plotStep(st, sol).step ?? step } : {});
				if (v.error) fault(it.id, step, v.error);
			}
			if (mesh.dim === 2) for (const e of (await overlay2d(rc, spec, { ...only, items: items.filter((i) => ['maxmin', 'point', 'line', 'arrow'].includes(i.type)) }, run as unknown as ResultsRun, () => '#000', { unit: 'm', f: 1 }, { ...(sol.steps ? { step } : {}), eigen: sol.steps?.kind === 'eigen' })).errors) fault(e.id, step, e.message);
		}
	}
	for (const e of r.evaluations.filter((x) => x.enabled !== false && rootOf(x.data) === study)) {
		tables++;
		const t = evalTable(spec, e.id, [run]);
		for (const m of t.errors) faults.push({ study, plot: e.id, item: '', step: -1, message: m });
		t.rows.forEach((row) => row.errors.forEach((m, k) => { if (m && m !== NOT_SELECTED) faults.push({ study, plot: e.id, item: t.columns[k]!.key, step: row.step, message: m }); }));
	}
	const o = await checkOthers(spec, study, sol, mesh, rules); faults.push(...o.faults);
	for (const x of checkFields(sol, rules.pick)) faults.push({ study, plot: 'field view', item: x.name, step: x.step, message: x.message });
	for (const x of checkModes(sol, rules.modes)) faults.push({ study, plot: 'Modes table', item: x.name, step: x.step, message: x.message });
	const by = new Map<string, FieldData[]>();
	for (const f of sol.fields) { const k = f.physics ? `${f.physics}.${f.name}` : f.name; by.set(k, [...(by.get(k) ?? []), f]); }
	const fewer = [...by].filter(([, fs]) => fs.length < n).map(([k, fs]) => `${k}: ${fs.every((f) => f.step === undefined) ? 'no steps' : `steps ${fs.map((f) => f.step ?? '-').join(' ')}`}`);
	return { faults, plots, tables, fewer, other: o.other };
}

export async function checkModel(id: string, coarse: number): Promise<PlotCheck> {
	const spec = parseYaml(readFileSync(join(SIMS, `${id}.yaml`), 'utf8')).data as any, out: PlotCheck = { id, coarse, studies: [], faults: [] };
	for (const st of spec.studies as Array<{ id: string; type: string; enabled?: boolean; physics: string[] }>) {
		if (st.enabled === false || st.type === 'parametric') continue;   // a sweep solves another study again and again
		const ctx = await prepareRun({ spec, physicsId: st.physics[0]!, studyId: st.id, hFactor: coarse, level: 0 } as Parameters<typeof prepareRun>[0]) as any, sol = await runStudy(ctx, { studyId: st.id }) as Solution;
		const { faults, plots, tables, fewer, other } = await checkPlots(spec, st.id, sol, ctx.mesh as Mesh);
		out.studies.push({ id: st.id, steps: sol.steps ? `${sol.steps.values.length} ${sol.steps.kind}` : 'none', plots, tables, other, fewer }); out.faults.push(...faults);
	}
	return out;
}

function child(id: string, coarse: number, seconds: number): Promise<PlotCheck | string> {
	return new Promise((done) => {
		const c = spawn(process.execPath, ['--no-warnings', '--max-old-space-size=1536', fileURLToPath(import.meta.url), '--child', id, '--coarse', String(coarse)], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
		let o = '', e = '';
		const t = setTimeout(() => { e = `not finished after ${seconds} s`; c.kill('SIGKILL'); }, 1000 * seconds);
		c.stdout.on('data', (b: Buffer) => { o += b.toString(); }); c.stderr.on('data', (b: Buffer) => { e = (e + b.toString()).slice(-2000); });
		c.on('close', () => { clearTimeout(t); const l = o.split('\n').find((x) => x.startsWith('{"id":')); done(l ? (JSON.parse(l) as PlotCheck) : (e.split('\n').find((x) => /Error|not finished/.test(x)) ?? (e.trim() || 'ended without a result'))); });
	});
}

async function main(argv: string[]): Promise<number> {
	const { values: v, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { child: { type: 'string' }, coarse: { type: 'string' }, seconds: { type: 'string' } } }), coarse = Number(v.coarse ?? 3), seconds = Number(v.seconds ?? 300);
	if (v.child) { process.stdout.write(`${JSON.stringify(await checkModel(v.child, coarse))}\n`); return 0; }
	const ids = positionals.length ? positionals : readdirSync(SIMS).filter((f) => f.endsWith('.yaml')).map((f) => f.replace('.yaml', '')).sort();
	mkdirSync(join(ROOT, 'logs'), { recursive: true });
	const log = join(ROOT, 'logs', `plot-check-${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '')}.jsonl`);
	let failed = 0, plots = 0, tables = 0, other = 0; const bad: string[] = [];
	for (const id of ids) {
		let r = await child(id, coarse, seconds);
		if (typeof r === 'string' && coarse !== 1) r = await child(id, 1, seconds);
		appendFileSync(log, `${JSON.stringify(typeof r === 'string' ? { id, error: r } : r)}\n`);
		if (typeof r === 'string') { failed++; process.stdout.write(`not solved  ${id}: ${r}\n`); continue; }
		for (const s of r.studies) { plots += s.plots; tables += s.tables; other += s.other; if (s.fewer.length) process.stdout.write(`fewer steps ${id} ${s.id} (${s.steps}): ${s.fewer.join('; ')}\n`); }
		for (const f of r.faults) { bad.push(id); process.stdout.write(`ERROR       ${id} ${f.study} ${f.plot}${f.item ? `.${f.item}` : ''}${f.step >= 0 ? ` at step ${f.step}` : ''}: ${f.message}\n`); }
	}
	process.stdout.write(`${ids.length} models, ${plots} plots and ${tables} evaluation groups at every step, ${other} of studies that are not solved: ${new Set(bad).size} models with an error, ${failed} not solved\nlog: logs/${log.split('/').at(-1)}\n`);
	return bad.length ? 2 : failed ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e: Error) => { process.stderr.write(`${e.stack ?? e.message}\n`); process.exitCode = 1; });
