#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The defaults of the start page: every space, shape, physics, coupling (one, and two together) and study it offers. Each model is complete, solves, has finite values, and its first plot shows more than one value. A choice whose
// defaults cannot be solved says so beforehand and is listed with that sentence. No browser.
//   nice -n 10 node --max-old-space-size=1536 apps/web/scripts/setup-check.ts [part of a line to run only those]
// exit: 0 every choice solves or says why not, 1 one does not
import { parseYaml, resolveParams, resultsOf, validateSpec } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy, studyReadiness, studyUse } from '@amp/physics';
import type { Mesh, Solution } from '@amp/spec/types';
import { SPACES } from '../src/lib/state/new-model.ts';
import { couplingsFor, defaultModel, physicsIn, physicsOf, studiesOf, type Picks } from '../src/lib/state/setup.ts';
import { SHAPES } from '../src/lib/state/setup-shapes.ts';
import { evalNodal, type AdapterRun } from '../src/lib/results/adapter.ts';
import { plot1dData } from '../src/lib/results/plot-data.ts';
import { checkPlots, localClient } from './plot-check.ts';

const reg = physicsRegistry(), only = process.argv[2] ?? '';
const use = studyUse as never, list: Array<Picks & { no: string }> = [], seen = new Set<string>();
for (const { id: space } of SPACES) for (const shape of SHAPES.filter((s) => s.spaces.includes(space))) for (const main of physicsIn(reg, space)) {
	const base = { space, shape: shape.id, main, couplings: [] as string[] }, one = couplingsFor(base, reg, use).map((c) => [c.type]);
	const two = one.flatMap(([a]) => couplingsFor({ ...base, couplings: [a!] }, reg, use).filter((c) => !c.on).map((c) => [a!, c.type]));
	for (const couplings of [[], ...one, ...two]) {
		const p = { ...base, couplings }, x = physicsOf(p, reg), key = JSON.stringify([space, shape.id, x.physics, [...x.couplings].sort()]);
		if (seen.has(key)) continue;
		seen.add(key);
		// a study that does not exist for the physics at all is no line of its own
		const st = studiesOf(p, reg, use), exist = new Set(studiesOf({ ...p, shape: 'empty' }, reg, use).filter((y) => !y.no).map((y) => y.type));
		for (const y of st) if (exist.has(y.type)) list.push({ ...p, material: '', study: y.type, no: y.no });
	}
}
let solved = 0, said = 0, bad = 0;
const t0 = Date.now();
for (const p of list) {
	const name = `${p.space} ${p.shape} ${physicsOf(p, reg).physics.join('+')} ${p.study}`;
	if (only && !name.includes(only)) continue;
	if (p.no) { said++; console.log(`says  ${name}: ${p.no}`); continue; }
	const fail = (what: string) => { bad++; console.log(`FAIL  ${name}: ${what}`); };
	try {
		const spec = defaultModel(p, reg) as any, issues = validateSpec(spec, reg).issues.filter((i) => i.severity !== 'notice');
		if (issues.length) { fail(issues.slice(0, 3).map((i) => `${i.pointer} ${i.message}`).join('; ')); continue; }
		const ready = studyReadiness(spec, undefined as never);
		if (!ready.ready) { fail(`not ready: ${ready.reasons.join('; ')}`); continue; }
		const study = spec.studies[0], t = Date.now();
		const ctx = await prepareRun({ spec, physicsId: study.physics[0], studyId: study.id } as never) as any, mesh = ctx.mesh as Mesh;
		const sols: Solution[] = [];
		for (const id of study.physics as string[]) if (!sols.some((s) => s.fields.some((f) => f.physics === id))) sols.push(await runStudy({ ...ctx, physicsId: id }, { studyId: study.id }) as Solution);
		const sol = sols[0]!;
		const wrong = sols.flatMap((s) => [...s.fields.filter((f) => !f.data.some(Number.isFinite)).map((f) => `${f.name} has no finite value`), ...Object.entries(s.scalars).filter(([, v]) => !Number.isFinite(v.value)).map(([k]) => `${k} is not finite`)]);
		const plot = resultsOf(spec).plots[0]! as any, run: AdapterRun = { key: study.id, solution: sol, mesh, params: resolveParams(spec.params).scope as AdapterRun['params'], studies: [study.id], label: '' };
		const line = plot.type === 'plot1d' ? await plot1dData(localClient(), spec, plot, run as never) : null;
		const v = line ? { values: line.series[0]?.y ?? [], unit: plot.items[0].unit, error: line.errors[0]?.message } : evalNodal(spec, plot.items[0].expr, run, { dataset: 'sol1', step: plot.steps ?? 'last', unit: plot.items[0].unit });
		const y = Array.from(v.values ?? []).filter(Number.isFinite), lo = y.reduce((a, b) => Math.min(a, b), Infinity), hi = y.reduce((a, b) => Math.max(a, b), -Infinity);
		if (v.error) wrong.push(`plot: ${v.error}`); else if (!(hi - lo > 1e-6 * Math.max(Math.abs(hi), Math.abs(lo)))) wrong.push(`the plot shows one value only, ${hi}`);
		// kx, ky of a band structure are counted twice by the check of the Modes table, for the models of the library too
		if (sols.length === 1) wrong.push(...(await checkPlots(spec, study.id, sol, mesh)).faults.filter((f) => !(f.plot === 'Modes table' && /^k[xyz]$/.test(f.item))).map((f) => `${f.plot} ${f.item}: ${f.message}`));
		if (wrong.length) fail([...new Set(wrong)].slice(0, 4).join('; '));
		else { solved++; console.log(`ok    ${name}: ${plot.label} ${lo.toPrecision(4)} to ${hi.toPrecision(4)} ${v.unit}, ${sol.stats?.dof ?? '?'} unknowns, ${Date.now() - t} ms${sol.steps ? `, ${sol.steps.kind} ${Array.from(sol.steps.values).slice(0, 3).map((x) => Number(x).toPrecision(4)).join(' ')}` : ''}`); }
	} catch (e) { fail(e instanceof Error ? e.message.slice(0, 300) : String(e)); }
}
console.log(`${solved} solved, ${said} say beforehand why not, ${bad} failed; ${Math.round((Date.now() - t0) / 1000)} s`);
process.exitCode = bad ? 1 : 0;
