#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// The choices of the start page: every space, physics, coupling (one, and two together) and study it offers. No browser.
//   - With the usual material the model is complete, solves, has finite values, and its first plot shows more than one.
//   - With any other material it solves, or the missing list names what is missing before Compute. Then test values are
//     typed at the places the list leads to, and it has to solve. A refusal that the list did not announce is a fault.
//   nice -n 10 node --max-old-space-size=1536 apps/web/scripts/setup-check.ts [part of a line to run only those]
// Each choice with its usual material and one other in turn: about a minute. Everything with every material, in parts:
//   ... setup-check.ts --materials logs/setup-materials-<time>.jsonl [--part 1/3]
// and the notes that the page shows, of the files of all parts: ... setup-check.ts --write <file> [<file> ...]
// exit: 0 no fault, 1 a fault
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolveParams, resultsOf, validateSpec } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy, studyReadiness, studyUse } from '@amp/physics';
import type { Mesh, Solution } from '@amp/spec/types';
import { SPACES } from '../src/lib/state/new-model.ts';
import { couplingsFor, defaultModel, materialKey, physicsFor, physicsOf, studiesOf, type Picks } from '../src/lib/state/setup.ts';
import { PLAIN, usualOf, VACUUM_ID } from '../src/lib/state/setup-recipes.ts';
import { evalNodal, type AdapterRun } from '../src/lib/results/adapter.ts';
import { plot1dData } from '../src/lib/results/plot-data.ts';
import { checkPlots, localClient } from './plot-check.ts';

import { shapeFor } from '../src/lib/state/setup-shapes.ts';
import { openItems } from '../src/lib/state/open-items.ts';
import { libraryGaps, type LibraryGap } from '../src/lib/engine/props-in-use.ts';
import { defaultLibrary } from '@amp/materials/node';

const reg = physicsRegistry(), args = process.argv.slice(2), lib = defaultLibrary();
const part = (() => { const i = args.indexOf('--part'); return i < 0 ? [1, 1] : args.splice(i, 2)[1]!.split('/').map(Number); })() as [number, number];
const flag = args[0]?.startsWith('--') ? args.shift()! : '', only = flag ? '' : (args[0] ?? '');
const use = studyUse as never, list: Picks[] = [], seen = new Set<string>();
for (const { id: space } of SPACES) for (const main of physicsFor(reg, space, use)) {
	const base = { space, main, couplings: [] as string[] }, one = couplingsFor(base, reg, use).map((c) => [c.type]);
	const two = one.flatMap(([a]) => couplingsFor({ ...base, couplings: [a!] }, reg, use).filter((c) => !c.on).map((c) => [a!, c.type]));
	for (const couplings of [[], ...one, ...two]) {
		const p = { ...base, couplings }, x = physicsOf(p, reg), key = JSON.stringify([space, x.physics, [...x.couplings].sort()]);
		if (seen.has(key)) continue;
		seen.add(key);
		for (const study of studiesOf(p, reg, use)) list.push({ ...p, material: '', study });
	}
}
const nameOf = (p: Picks) => `${p.space} ${physicsOf(p, reg).physics.join('+')} ${p.study}`;
/** Solves a model as the workbench would; `fault`: what went wrong, '' = nothing. */
async function solve(spec: any): Promise<{ fault: string; text: string }> {
	const no = (fault: string) => ({ fault, text: '' }), t = Date.now();
	try {
		const issues = validateSpec(spec, reg).issues.filter((i) => i.severity !== 'notice');
		if (issues.length) return no(issues.slice(0, 3).map((i) => `${i.pointer} ${i.message}`).join('; '));
		const ready = studyReadiness(spec, undefined as never);
		if (!ready.ready) return no(`not ready: ${ready.reasons.join('; ')}`);
		const study = spec.studies[0];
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
		// kx, ky of a band structure are a known fault of the check of the Modes table (DevLog-089)
		if (sols.length === 1) wrong.push(...(await checkPlots(spec, study.id, sol, mesh)).faults.filter((f) => !(f.plot === 'Modes table' && /^k[xyz]$/.test(f.item))).map((f) => `${f.plot} ${f.item}: ${f.message}`));
		if (wrong.length) return no([...new Set(wrong)].slice(0, 4).join('; '));
		return { fault: '', text: `${plot.label} ${lo.toPrecision(4)} to ${hi.toPrecision(4)} ${v.unit}, ${sol.stats?.dof ?? '?'} unknowns, ${Date.now() - t} ms${sol.steps ? `, ${sol.steps.kind} ${Array.from(sol.steps.values).slice(0, 3).map((x) => Number(x).toPrecision(4)).join(' ')}` : ''}` };
	} catch (e) { return no(e instanceof Error ? e.message.slice(0, 300) : String(e)); }
}


/** what the missing list says of a model before any Compute */
async function missing(spec: any): Promise<{ gaps: LibraryGap[]; says: string[] }> {
	const gaps = await libraryGaps({ prepareRun } as never, spec, spec.studies[0].id, null, lib as never);
	return { gaps, says: openItems({ data: spec, reg, issues: validateSpec(spec, reg).issues, study: spec.studies[0].id, ready: studyReadiness as never, library: new Set(lib.ids()), gaps }).filter((i) => i.kind === 'stop').map((i) => i.text) };
}
/** numbers of no material, only to see that a typed value settles the line */
const cubic = { symmetry: 'cubic', unit: 'GPa', components: { C11: 100, C12: 40, C44: 30 } }, piezo = { symmetry: 'hexagonal-6mm', unit: 'C/m^2', components: { e31: -1, e33: 2, e15: 1 } };
const TEST: Record<string, unknown> = { k: 1, rho: 2000, cp: 1000, E: 1e10, nu: 0.3, alpha: 1e-5, sigma: 1e5, eps_r: 2, mu_r: 1, c: 1500, n: 1.5, dndT: 1e-5, D_moisture: 1e-9, C_sat: 10, beta_moisture: 1e-4, C10: 1e6, C01: 1e5, bulk_modulus: 1e8, tan_delta: 0, kappa: 0, C: cubic, e_piezo: piezo };
function type(spec: any, g: LibraryGap): string {
	const m = spec.materials.find((x: any) => x.id === g.mat);
	if (g.setting) {
		const s = (spec.physics.find((x: any) => x.id === g.setting!.physics).settings ??= {});
		if (g.setting.key === 'ni') s.ni = '1e10 1/cm^3';
		else if (g.setting.key === 'mobility') s.mobility = { kind: 'constant', mu_n: '1000 cm^2/(V*s)', mu_p: '400 cm^2/(V*s)' };
		else if (g.setting.key === 'crystals') s.crystals = [...(s.crystals ?? []), { material: g.mat, ...(spec.geometry.dim === 3 ? { x: [1, 0, 0], z: [0, 0, 1] } : { cut: 'x', propagation: 'z' }) }];
		else return `no test value for the setting ${g.setting.key}`;
		return '';
	}
	if (g.needsT) { m.T = '300 K'; return ''; }
	const unit = reg.get('property', g.prop)?.unit ?? '1', v = TEST[g.prop];
	if (v === undefined) return `no test value for ${g.prop}`;
	(m.override ??= {})[g.prop] = typeof v === 'number' ? { value: v, unit } : v;
	return '';
}
/** '' = solves, or says what is missing and solves once it is typed; `note`: what is missing, for the page */
async function choice(p: Picks, run = true): Promise<{ fault: string; note: string; text: string }> {
	const spec = defaultModel(p, reg) as any, says: string[] = [], all: LibraryGap[] = [];
	for (let n = 0; n < 5; n++) {
		const x = await missing(spec);
		if (!x.says.length) break;
		says.push(...x.says);
		if (!x.gaps.length) return { fault: `nothing to type for: ${x.says.join('; ')}`, note: '', text: '' };
		for (const g of x.gaps) { all.push(g); const no = type(spec, g); if (no) return { fault: no, note: '', text: '' }; }
	}
	const r = run ? await solve(spec) : { fault: '', text: '' };
	return { fault: r.fault ? `${r.fault}${says.length ? ` [after ${says.join('; ')}]` : ''}` : '', note: noteOf(all), text: says.length ? `says ${says.join('; ')}; typed: ${r.text}` : r.text };
}
/** short words for the page */
function noteOf(gaps: LibraryGap[]): string {
	const word = (g: LibraryGap) => (g.prop === 'orientation' ? 'direction of the crystal axes' : g.prop === 'T' ? 'temperature' : PLAIN[g.prop] ?? g.prop), zero = (g: LibraryGap) => !!g.zero;
	const none = gaps.filter((g) => !g.why && !g.zero), rest = gaps.filter((g) => g.why);
	return [none.length ? `no ${[...new Set(none.map(word))].join(', ')}` : '', ...rest.map((g) => `${word(g)}: ${g.why}`), gaps.some(zero) ? 'has losses, which this study does not take' : ''].filter(Boolean).join('; ');
}
const ids = [VACUUM_ID, ...lib.ids()].sort();
const usualMaterial = (p: Picks) => usualOf({ space: p.space, shape: shapeFor(p.space, p.couplings), ...physicsOf(p, reg), study: p.study }).every((x) => x !== undefined);

if (flag === '--materials') {
	const file = args[0]!, done = new Set(existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { const r = JSON.parse(l) as { k: string; m: string }; return `${r.k}|${r.m}`; }) : []);
	const mine = list.flatMap((p) => ids.map((m) => ({ p, m, k: materialKey(p, reg) }))).filter((_, i) => i % part[1] === part[0] - 1);
	let bad = 0, n = 0;
	for (const { p, m, k } of mine) {
		if (done.has(`${k}|${m}`)) continue;
		const r = await choice({ ...p, material: m }); n++;
		if (r.fault) { bad++; console.log(`FAIL  ${k} with ${m}: ${r.fault}`); }
		appendFileSync(file, `${JSON.stringify({ k, m, f: r.fault, n: r.note })}\n`);
	}
	console.log(`part ${part.join(' of ')}: ${n} run, ${bad} faults`);
	process.exit(bad ? 1 : 0);
}
if (flag === '--write') {
	const got = new Map<string, { f: string; n: string }>();
	for (const file of args) for (const l of readFileSync(file, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l) as { k: string; m: string; f: string; n: string }; got.set(`${r.k}|${r.m}`, r); }
	const notes: string[] = [], sets: string[] = [], where: Record<string, number> = {};
	let whole = 0, some = 0, bad = 0, unrun = 0;
	for (const p of list) {
		const k = materialKey(p, reg), row: Record<string, number> = {};
		for (const m of ids) {
			let r = got.get(`${k}|${m}`);
			if (!r) { const x = await choice({ ...p, material: m }, false); r = { f: x.fault, n: x.note }; unrun++; }
			if (r.f) { bad++; console.log(`FAIL  ${k} with ${m}: ${r.f}`); } else if (r.n) some++; else whole++;
			if (r.n) { if (!notes.includes(r.n)) notes.push(r.n); row[m] = notes.indexOf(r.n); }
		}
		const set = JSON.stringify(row); if (!sets.includes(set)) sets.push(set);
		where[k] = sets.indexOf(set);
	}
	writeFileSync(new URL('../src/lib/state/setup-materials.ts', import.meta.url), `// SPDX-License-Identifier: GPL-3.0-or-later\n// Made by scripts/setup-check.ts --write; do not edit. What a material does not give for a choice on the start page, as the\n// missing list of the workbench has it: only said beside the material. A new material or a changed value needs a new run.\nexport const MATERIALS: readonly string[] = ${JSON.stringify(ids)};\nexport const NOTES: readonly string[] = ${JSON.stringify(notes, null, '\t')};\n/** material to the index of its note */\nexport const SETS: ReadonlyArray<Readonly<Record<string, number>>> = [\n${sets.map((x) => `\t${x}`).join(',\n')}\n];\n/** space, physics and study to the index of its set */\nexport const USE: Readonly<Record<string, number>> = ${JSON.stringify(where, null, '\t')};\n`);
	console.log(`${whole + some + bad} choices with a material: ${whole} solve, ${some} say what is missing and solve once it is typed, ${bad} faults${unrun ? `; ${unrun} of them only looked at, not solved` : ''}`);
	process.exit(bad || unrun ? 1 : 0);
}

let solved = 0, others = 0, typed = 0, bad = 0;
const t0 = Date.now();
for (const [i, p] of list.entries()) {
	const name = nameOf(p);
	if (only && !name.includes(only)) continue;
	for (const x of [p, { ...p, material: ids[(7 * i) % ids.length]! }]) {
		// band structures take most of the time: with the usual material only
		if (x.material && p.study === 'bands') continue;
		const r = await choice(x), end = x.material ? ` with ${x.material}` : '';
		const fault = r.fault || (!x.material && r.note && usualMaterial(p) ? `the usual material lacks: ${r.note}` : '');
		if (fault) { bad++; console.log(`FAIL  ${name}${end}: ${fault}`); continue; }
		if (r.note) typed++; else if (x.material) others++; else solved++;
		console.log(`${r.note ? 'says ' : 'ok   '} ${name}${end}: ${r.text}`);
	}
}
console.log(`${list.length} choices: ${solved} solve with the usual material; with others ${others} solve; ${typed} say what is missing and solve once it is typed; ${bad} faults; ${Math.round((Date.now() - t0) / 1000)} s`);
process.exitCode = bad ? 1 : 0;
