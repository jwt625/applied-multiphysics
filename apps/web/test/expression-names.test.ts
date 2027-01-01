// SPDX-License-Identifier: GPL-3.0-or-later
// The list of names in expression fields (src/lib/results/expression-names.ts): every name it offers on a solved model has a
// value on its dataset and passes the check of the model; the names offered before Compute are there after it; every result
// name of a registered physics has plain words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams, resolveQuantity, RESULT_FUNCTIONS, validateSpec, type EvalGroup } from '@amp/spec';
import { physicsRegistry, prepareRun, RESULT_NAMES, RESULT_WORDS, resultWord, runStudy, sureResults } from '@amp/physics';
import { defaultLibrary } from '@amp/materials/node';
import type { Mesh, Solution } from '@amp/spec/types';
import { evalItemAt, indexSpec, type AdapterRun } from '../src/lib/results/adapter.ts';
import { namesIn } from '../src/lib/state/pick.ts';
import { fitting, formulaNames, FUNCTION_WORDS, resultNames, wordAt, type ExprGroup } from '../src/lib/results/expression-names.ts';

const { comboAttrs } = await import('../src/lib/ui/combo.ts').catch(() => ({ comboAttrs: () => ({}) as never }));

type O = Record<string, any>;
const words = { resultWord, sureResults }, reg = physicsRegistry(), library = defaultLibrary();
const TAIL = new Set(['place', 'params', 'functions']);
const own = (g: ExprGroup[]) => g.filter((x) => !TAIL.has(x.id)).flatMap((x) => x.names);
const ITEMS = ['max', 'global', 'deformation'] as const;

/** small library models: one of each kind of physics, study and dimension (model, study) */
const MODELS: Array<[string, string]> = [
	['acoustic-duct', 's3'], ['argon-sphere-resonances', 'eig'], ['sic-ring-heater-mode', 'mode'], ['aln-on-soi-surface-waves', 'view'], ['surface-wave-cell', 'path'],
	['anti-reflection-quarter-wave-layer', 's'], ['heated-plate-thermal-stress', 'std1'], ['half-wave-dipole', 's'], ['cylinder-cavity-axisym', 'eig'], ['ln-to-silicon-sound-guide', 'driven'],
	['micro-coax-lgeom', 'std1'], ['helmholtz-em04', 'std1'], ['eddy-hollow-cylinder', 'std'], ['cu-tsv-rc', 'std_r'], ['two-spheres', 'std1'], ['pn-junction', 's'], ['complex-potential-levels', 'one'],
	['package-moisture-warpage', 'soak'], ['line-between-capacitors', 'peak'], ['egg-in-changing-water', 'periodic'], ['tsv-stress-axisym', 'std1'], ['nafems-le10', 'std1'],
];

const read = (id: string): O => parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as O;
/** the model with one dataset of each kind that fits, and one item of each kind on each of them */
function withItems(spec: O, study: string, line: [number[], number[]]): O {
	const turned = !!spec.geometry.axisym, mm = (p: number[]) => ({ value: p, unit: 'm' });
	const datasets = [{ id: 'whole', type: 'solution', data: study }, { id: 'cut', type: 'cutline', data: 'whole', from: mm(line[0]), to: mm(line[1]) }, ...(turned ? [{ id: 'turned', type: 'revolve', data: 'whole', sweep: '360 deg', layers: 8 }] : [])];
	return { ...spec, results: { datasets, evaluations: datasets.map((d) => ({ id: `e_${d.id}`, data: d.id, items: ITEMS.slice(0, 2).map((t) => ({ id: `${d.id}_${t}`, type: t, expr: '1' })) })), plots: [{ id: 'pg', type: spec.geometry.dim === 3 ? 'plot3d' : 'plot2d', data: 'whole', items: [{ id: 'def', type: 'deformation', expr: '1' }] }] } };
}
/** some of a long list: the ends, and every n-th between */
const some = <T>(a: T[], n: number): T[] => (a.length <= n ? a : a.filter((_, i) => i < 4 || i >= a.length - 4 || i % Math.ceil(a.length / (n - 8)) === 0));

const seen = new Set<string>();
for (const [id, study] of MODELS) test(`${id}: every offered name has a value and passes the check`, async () => {
	const spec = read(id), st = spec.studies.find((s: O) => s.id === study);
	const ctx = await prepareRun({ spec, studyId: study, physicsId: st.physics[0], hFactor: 3, level: 0, library } as never), sol = (await runStudy(ctx, { studyId: study } as never)) as Solution, mesh = ctx.mesh as Mesh;
	for (const p of st.physics) seen.add(spec.physics.find((x: O) => x.id === p).type);
	const D = mesh.dim, at = (k: number, f: number) => { let a = Infinity, b = -Infinity; for (let i = k; i < mesh.nodes.length; i += D) { a = Math.min(a, mesh.nodes[i]!); b = Math.max(b, mesh.nodes[i]!); } return a + (b - a) * f; };
	const data = withItems(spec, study, [Array.from({ length: D }, (_, k) => at(k, 0.41)), Array.from({ length: D }, (_, k) => at(k, k ? 0.43 : 0.62))]);
	const { scope, info } = resolveParams(data.params), run: AdapterRun = { key: id, solution: sol, mesh, params: scope, studies: [study], label: '' };
	const list = (pointer: string, solved: boolean) => resultNames({ data, pointer, params: info, words, ...(solved ? { sol, mesh, solved: study } : {}) });
	const doms = namesIn(mesh.entities).filter((n) => n.startsWith('dom:'));
	const extra = (type: string, g: number) => (type === 'max' ? { method: g === 1 ? 'points' : 'nodal', ...(g ? {} : { over: doms }) } : {});
	const tries: Array<{ g: number; type: string; expr: string }> = [], words1 = new Map<string, string>();
	data.results.evaluations.forEach((g: O, i: number) => ITEMS.slice(0, 2).forEach((type, j) => {
		const pointer = `/results/evaluations/${i}/items/${j}/expr`, after = list(pointer, true), names = own(after);
		for (const n of names) { assert.ok(n.text, `${n.insert}: no plain words`); words1.set(n.insert, n.text); }
		const before = own(list(pointer, false)).map((n) => n.insert), have = new Set(names.map((n) => n.insert));
		if (g.id !== 'e_turned') assert.deepEqual(before.filter((n) => !have.has(n)), [], `offered before Compute, not there after it (${g.id}, ${type})`);
		const place = after.find((x) => x.id === 'place')?.names ?? [], pars = after.find((x) => x.id === 'params')!.names;
		for (const n of [...some(names, 24), ...place, ...pars.slice(0, 1)]) tries.push({ g: i, type, expr: n.insert });
	}));
	assert.ok(tries.length > 4);
	// a wave is no number: the field takes a function of it, as its words say
	for (const t of tries) if (/; complex: /.test(words1.get(t.expr) ?? '')) t.expr = `abs(${t.expr})`;
	// the check of the model on all of them at once
	const all = { ...data, results: { ...data.results, plots: [], evaluations: data.results.evaluations.map((g: O, i: number) => ({ ...g, items: tries.filter((t) => t.g === i).map((t, k) => ({ id: `t${i}_${k}`, type: t.type, expr: t.expr, ...extra(t.type, i) })) })) } };
	assert.deepEqual(validateSpec(all, reg).issues.filter((x) => x.pointer.startsWith('/results')).map((x) => x.message), []);
	const c = { ix: indexSpec(data), run, memo: new Map() }, last = Math.max(0, (sol.steps?.values.length ?? 1) - 1);
	// some fields belong to some of the steps only (the list says so)
	const stepOf = (e: string) => { const [pid, name] = e.replace(/^abs\(|\)$/g, '').split('.'), on = sol.fields.filter((f) => (f.name === name || f.name === `${name}_re`) && (f.physics ?? pid) === pid).map((f) => f.step ?? (f.physics ? last : 0)); return on.length ? Math.max(...on) : last; };
	for (const t of tries) {
		const g = data.results.evaluations[t.g] as EvalGroup, got = evalItemAt(c, { id: 't', type: t.type, expr: t.expr, ...extra(t.type, t.g) } as never, g, t.type === 'max' ? stepOf(t.expr) : last)[0]!;
		// a line may run past the bodies in which a field is solved
		assert.ok('si' in got || (g.id !== 'e_whole' && /no finite value|not defined/.test(got.error)), `${t.expr} (${g.id}, ${t.type}): ${'error' in got ? got.error : ''}`);
	}
	for (const n of own(list('/results/plots/0/items/0/expr', true))) { const f = sol.fields.find((x) => n.insert.endsWith(`.${x.name.replace(/_re$/, '')}`) && x.components > 1); assert.ok(f && f.unit === 'm', `${n.insert} does not move a body`); }
});

test('every registered physics and every result name has plain words', () => {
	for (const { type } of reg.list('physics')) assert.ok(RESULT_NAMES[type] && RESULT_WORDS[type], `physics '${type}': give its names in RESULT_NAMES and their words in result-words.ts`);
	for (const [type, n] of Object.entries(RESULT_NAMES)) for (const x of [...n.fields, ...n.scalars]) {
		const w = RESULT_WORDS[type] ?? {}, one = w[x] ?? (x.endsWith('_<s>') ? w[x.slice(0, -4)] : undefined);
		assert.ok(one?.text, `${type}: '${x}' has no plain words in result-words.ts`);
	}
	assert.ok(seen.size >= 12, `only ${seen.size} kinds of physics were solved`);
});

test('names of the model and steps in the words', () => {
	const ids = new Set(['left_pad', 'right', 'gate', 'sym_y']);
	assert.equal(resultWord(['electrostatics'], 'C_left_pad_right', ids)?.text, 'capacitance between left_pad and right (Maxwell matrix)');
	assert.equal(resultWord(['elastic'], 'f_2')?.text, 'frequency of mode 3');
	assert.equal(resultWord(['elastic'], 'Rx_sym_y', ids)?.text, 'force of support sym_y on the solid along x');
	assert.equal(resultWord(['semiconductor'], 'V_gate_3', ids)?.text, 'voltage at gate, step 4');
	assert.equal(resultWord(['emw-2d'], 'R_m1')?.text, 'reflected share in diffraction order -1');
	assert.equal(resultWord(['heat'], 'nothing'), null);
});

test('a formula gets parameters, functions and constants, without itself and what is made from it', () => {
	const data = { params: { a: { value: 2, unit: 'mm', description: 'width' }, b: '2*a', c: 'b + a', k: 3 } }, { info, scope } = resolveParams(data.params);
	const names = (but?: string) => formulaNames(data, info, but).find((g) => g.id === 'params')!.names.map((n) => n.insert);
	assert.deepEqual(names(), ['a', 'b', 'c', 'k']);
	assert.deepEqual(names('b'), ['a', 'k']);
	assert.deepEqual(names('a'), ['k']);
	const args: Record<string, string> = { atan2: '1, 2', if: '1 > 2, 1, 2' };
	for (const g of formulaNames(data, info)) for (const n of g.names) assert.doesNotThrow(() => resolveQuantity(n.back ? n.insert.replace('()', `(${args[n.insert.slice(0, -2)] ?? '0.5'})`) : n.insert, scope), n.insert);
	for (const f of RESULT_FUNCTIONS) assert.ok(FUNCTION_WORDS[f], `function ${f} has no words`);
});

test('typing finds names and plain words; a picked name takes the place of the one at the cursor', () => {
	const g: ExprGroup[] = [{ id: 'ht', title: 'Heat', names: [{ insert: 'ht.T_max', text: 'highest temperature', unit: 'K' }, { insert: 'ht.T', text: 'temperature', unit: 'K' }] }, { id: 'functions', title: 'F', names: [{ insert: 'sqrt()', text: 'square root', unit: '' }] }];
	const got = (t: string) => fitting(g, t).flatMap((x) => x.names.map((n) => n.insert));
	assert.deepEqual(got(''), ['ht.T_max', 'ht.T', 'sqrt()']);
	assert.deepEqual(got('T'), ['ht.T', 'ht.T_max', 'sqrt()']);
	assert.deepEqual(got('highest'), ['ht.T_max']);
	assert.deepEqual(got('root'), ['sqrt()']);
	assert.deepEqual(wordAt('2*ht.T + 1', 6), { from: 2, to: 6, typed: 'ht.T' });
	assert.deepEqual(wordAt('2*ht.T + 1', 2), { from: 2, to: 6, typed: '' });
	assert.deepEqual(wordAt('2*', 2), { from: 2, to: 2, typed: '' });
	assert.deepEqual(wordAt('a + mises', 4, 9), { from: 4, to: 9, typed: 'mises' });
	assert.deepEqual(wordAt('5 mm', 4), { from: 0, to: 4, typed: '' });
});

test('a parameter with the name of a result is not offered: the evaluator refuses it, or reads the result', async () => {
	const spec = read('silicon-plate-waves'), ctx = await prepareRun({ spec, studyId: 'x_point', physicsId: 'solid', hFactor: 3, level: 0, library } as never), sol = (await runStudy(ctx, { studyId: 'x_point' } as never)) as Solution;
	const data = { ...spec, results: { datasets: [{ id: 'd', type: 'solution', data: 'x_point' }], evaluations: [{ id: 'e', data: 'd', items: [{ id: 'a', type: 'max', expr: '1' }, { id: 'b', type: 'global', expr: '1' }] }] } };
	for (const i of [0, 1]) {
		const names = resultNames({ data, pointer: `/results/evaluations/0/items/${i}/expr`, params: resolveParams(spec.params).info, words, sol, mesh: ctx.mesh as Mesh, solved: 'x_point' }).find((g) => g.id === 'params')!.names.map((n) => n.insert);
		assert.deepEqual(names, ['a', 't_si', 'h']);
	}
});

test('the field says to a screen reader that its list is open and which name is chosen', () => {
	assert.deepEqual(comboAttrs(false, 'c1', 0), { 'aria-expanded': 'false', 'aria-controls': null, 'aria-activedescendant': null });
	assert.deepEqual(comboAttrs(true, 'c1', 3), { 'aria-expanded': 'true', 'aria-controls': 'c1-l', 'aria-activedescendant': 'c1-3' });
	assert.equal(comboAttrs(true, 'c1', -1)['aria-activedescendant'], null, 'nothing is chosen');
});
