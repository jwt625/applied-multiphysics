// SPDX-License-Identifier: GPL-3.0-or-later
// One name for a complex result (DevLog-102) in tables, plots and the animation over the phase: a driven solid in water, as in
// the workbench. The reference of a moving picture is the formula written out with the stored parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseYaml, resolveParams, validateSpec } from '@amp/spec';
import { physicsRegistry, prepareRun, resultWord, runStudy, sureResults } from '@amp/physics';
import type { Mesh, Solution } from '@amp/spec/types';
import { evalDataset, evalNodal, evalTable, type AdapterRun } from '../src/lib/results/adapter.ts';
import { datasetShape } from '../src/lib/results/chains.ts';
import { exprOfLabel } from '../src/lib/results/eval-pin.ts';
import { fitting, resultNames } from '../src/lib/results/expression-names.ts';
import { formulaNotes } from '../src/lib/results/formula-notes.ts';
import { COUNTS, DIFFERS, NO_VALUE } from '../src/lib/results/moving.ts';
import { componentExpr } from '../src/lib/results/plot-ops.ts';
import { baseField, overlay2d, storedGroup } from '../src/lib/results/plot-data.ts';
import { pictureAsk, pictureOf } from '../src/lib/gfx/dataset-picture.ts';
import { atInstant } from '../src/lib/gfx/cut-values.ts';
import { GoOn } from '../src/lib/gfx/go-on.ts';
import { displacement, vectorAt } from '../src/lib/gfx/motion.ts';
import { exprSteps } from '../src/lib/gfx/step-list.ts';
import { drawnAs, waveLabel, waveOf, waveOfFormula, wavePeak, waveValue } from '../src/lib/gfx/wave.ts';

type O = Record<string, any>;
const spec = parseYaml(readFileSync(new URL('../../../sims/sapphire-lens-in-water.yaml', import.meta.url), 'utf8')).data as O, study = spec.studies[0];
const ctx = await prepareRun({ spec, physicsId: study.physics[0], studyId: study.id, hFactor: 5, level: 0 } as never), sol = (await runStudy(ctx, { studyId: study.id } as never)) as Solution, mesh = ctx.mesh as Mesh;
const run: AdapterRun = { key: 'k', solution: sol, mesh, params: resolveParams(spec.params).scope as never, studies: [study.id], label: '' };
const root = spec.results.datasets.find((d: O) => d.type === 'solution').id as string, MEAN = '-(solid.sxx + solid.syy + solid.szz)/3', field = (n: string) => sol.fields.find((f) => f.name === n && (f.physics ?? 'solid') !== 'ac')!;
const finite = (a: ArrayLike<number>, b: ArrayLike<number>, tol: number, what: string) => { let n = 0, top = 0; for (let i = 0; i < b.length; i++) if (Number.isFinite(b[i]!)) top = Math.max(top, Math.abs(b[i]!)); for (let i = 0; i < b.length; i++) { assert.equal(Number.isFinite(a[i]!), Number.isFinite(b[i]!), what); if (Number.isFinite(b[i]!)) { n++; assert.ok(Math.abs(a[i]! - b[i]!) <= tol * top, `${what}: ${a[i]} vs ${b[i]}`); } } assert.ok(n > 20 && top > 0, what); };
const turned = (phase: number) => `-(cos(${phase})*(solid.sxx_re + solid.syy_re + solid.szz_re) - sin(${phase})*(solid.sxx_im + solid.syy_im + solid.szz_im))/3`;

test('the formula of the plot moves as the formula of the turned parts, over the whole period', () => {
	const v = evalNodal(spec, MEAN, run, { dataset: root, unit: 'kPa', motion: true }), m = v.motion;
	assert.equal(v.error, undefined); assert.ok(m?.kind === 'linear' && m.of === 'part' && m.im);
	// the still picture is that of the old spelling, to the last bit
	assert.deepEqual(v.values, evalNodal(spec, '-(solid.sxx_re + solid.syy_re + solid.szz_re)/3', run, { dataset: root, unit: 'kPa' }).values);
	const w = waveOfFormula(m, { space: 'H1P2' }, MEAN);
	for (const phase of [0, 0.3, Math.PI / 2, 2, Math.PI, 5.5]) {
		const as = drawnAs(w, { phase }), want = evalNodal(spec, turned(phase), run, { dataset: root }).values!;
		finite(Float64Array.from(m.re, (x, i) => waveValue([x], [m.im![i]!], as.mode, as.cs)), want, 1e-12, `phase ${phase}`);
	}
	assert.equal(waveLabel(w), MEAN);
	// no instant passes the one colour range, and it is reached
	const re = Float32Array.from(m.re, (x) => (Number.isFinite(x) ? x : 0)), im = Float32Array.from(m.im, (x) => (Number.isFinite(x) ? x : 0)), peak = wavePeak(re, im, 1, 'signed');
	let top = 0; for (let i = 0; i < re.length; i++) top = Math.max(top, Math.hypot(re[i]!, im[i]!));
	assert.ok(Math.abs(peak - top) < 1e-5 * top);
});

test('a formula that is not linear is computed at each instant; the phase and steady results do not move', () => {
	const e = 'solid.sxx*solid.syy', v = evalNodal(spec, e, run, { dataset: root, motion: true });
	assert.equal(v.motion?.kind, 'formula');
	for (const phase of [0, 0.7, 4]) {
		const c = Math.cos(phase), s = Math.sin(phase), part = (n: string) => `(${c}*solid.${n}_re - (${s})*solid.${n}_im)`;
		finite(evalNodal(spec, e, run, { dataset: root, phase }).values!, evalNodal(spec, `${part('sxx')}*${part('syy')}`, run, { dataset: root }).values!, 1e-12, `phase ${phase}`);
	}
	assert.equal(evalNodal(spec, 'x', run, { dataset: root, motion: true }).motion, null);
	const size = evalNodal(spec, 'abs(solid.sxx)', run, { dataset: root, motion: true }).motion;
	assert.ok(size?.kind === 'linear' && size.of === 'abs');
	assert.deepEqual(evalNodal(spec, 'solid.sxx + solid.normu*(1[Pa/m])', run, { dataset: root, motion: true }).motion?.still, ['solid.normu']);
});

test('what does not move says why: amplitudes, and a root without a real value at some instant', () => {
	const data = { ...spec, results: { ...spec.results, datasets: [...spec.results.datasets, { id: 'both', type: 'mirror', data: root, normal: [1, 0] }] } };
	// the mirrored body with the first formula of each group: it asks the same question of its own values
	const why = (e: string, i: number) => [evalNodal(spec, e, run, { dataset: root, motion: true }), ...(i ? [] : [evalDataset(data, 'both', e, run, { motion: true })])].map((v) => { assert.equal(v.error, undefined, e); assert.ok(v.values!.some(Number.isFinite)); return v.motion?.kind === 'none' ? v.motion.why : v.motion?.kind; });
	for (const [i, e] of ['ac.p*conj(ac.p)/2', 'real(ac.p*conj(ac.p))/2', '(ac.p_re^2 + ac.p_im^2)/2', 'real(solid.sxx)*2', 'arg(solid.sxx)', 'abs(solid.sxx + solid.syy)'].entries()) assert.deepEqual(why(e, i), i ? [COUNTS] : [COUNTS, COUNTS], e);
	for (const [i, e] of ['sqrt(ac.p/(1[Pa]))', 'log(ac.p/(1[Pa]))', '(ac.p/(1[Pa]))^0.5', 'log10(solid.sxx*solid.syy/(1[Pa^2]))'].entries()) assert.deepEqual(why(e, i), i ? [NO_VALUE] : [NO_VALUE, NO_VALUE], e);
	for (const [i, e] of ['sqrt(solid.u.x^2 + solid.u.y^2)', 'solid.u.norm', 'sqrt(1 + (ac.p/(1[Pa]))^2)'].entries()) assert.deepEqual(why(e, i), i ? ['formula'] : ['formula', 'formula'], e);
});

test('slices, isosurfaces and arrows take the instant of the frame; another quantity without a value there stands still', async () => {
	const ask = (e: string) => async (at: unknown, phase: number | null) => evalNodal(spec, e, run, { dataset: root, ...(at ? { at } : {}), ...(phase !== null ? { phase } : {}) } as never);
	const nc = mesh.cells.domain.length, points = { cell: Int32Array.from({ length: nc }, (_, i) => i), ref: Float64Array.from({ length: 3 * nc }, (_, i) => [0.2, 0.3, 0][i % 3]!) };
	for (const at of [undefined, points]) finite((await atInstant(ask('solid.sxx^2'), 2, true)(at)).values!, (await ask(`(cos(2)*solid.sxx_re - sin(2)*solid.sxx_im)^2`)(at, null)).values!, 1e-12, 'slice');
	const root1 = 'sqrt(ac.p/(1[Pa]))'; assert.ok((await atInstant(ask(root1), 2, true)()).error); assert.deepEqual((await atInstant(ask(root1), 2, false)()).values, (await ask(root1)(undefined, null)).values);
	const re = { ...field('u_re'), components: 3 as const, data: Float64Array.of(1, 0, 2), step: 0 }, im = { ...re, name: 'u_im', data: Float64Array.of(0, 1, 2) }, near = (a: Float64Array, b: number[]) => b.forEach((x, i) => assert.ok(Math.abs(a[i]! - x) < 1e-15));
	near(vectorAt([re, im], re, 0.8, false).data, [Math.cos(0.8), -Math.sin(0.8), 2 * (Math.cos(0.8) - Math.sin(0.8))]); near(vectorAt([re, im], im, 0.8, false).data, [Math.sin(0.8), Math.cos(0.8), 2 * (Math.cos(0.8) + Math.sin(0.8))]);
	assert.equal(vectorAt([re, im], re, 0.8, false).peak, Math.sqrt(10));
	const real = { ...re, name: 'u' }; assert.deepEqual([...vectorAt([real], real, Math.PI, true).data], [-1, -0, -2]); assert.deepEqual([...vectorAt([real], real, 1, false).data], [1, 0, 2]);
});

test('notes under a formula, only where they apply', () => {
	const say = (e: string) => formulaNotes(e, sol, mesh, { params: run.params });
	assert.deepEqual(say('solid.sxx*solid.syy'), [DIFFERS]); assert.match(say('sqrt(solid.u.x^2 + solid.u.y^2)').join(), /length of the vector is solid\.u\.norm/);
	for (const e of ['solid.sxx', MEAN, 'solid.u.norm', 'abs(solid.sxx)^2', 'sqrt(real(solid.u.x)^2 + real(solid.u.y)^2)', 'x', 'nothing', 'solid.normu', 'solid.sxx + 1[Pa]']) assert.deepEqual(say(e), [], e);
	const half = { ...sol, fields: sol.fields.filter((f) => f.name !== 'sxx_re') };
	assert.match(formulaNotes('2*solid.sxx', half, mesh).join(), /solid\.sxx is drawn as zero.*Write imag\(solid\.sxx\)/); assert.deepEqual(formulaNotes('imag(solid.sxx)', half, mesh), []);
});

test('the displacement goes with the instant of a frame', () => {
	const d = displacement([{ ...field('u_re'), components: 3, data: Float64Array.of(1, 0, 2), step: 0 }, { ...field('u_im'), components: 3, data: Float64Array.of(0, 1, 2), step: 0 }], 0, undefined, undefined, 0.8)!;
	[1, 0, 2].forEach((r, i) => assert.ok(Math.abs(d.field.data[i]! - (Math.cos(0.8) * r - Math.sin(0.8) * [0, 1, 2][i]!)) < 1e-15));
	const mode = { ...field('u_re'), name: 'u', components: 3 as const, data: Float64Array.of(1, 0, 2), step: 0 };
	assert.deepEqual([...displacement([mode], 0, undefined, undefined, Math.PI)!.field.data], [-1, -0, -2]);
});

test('plots: both spellings are one picture, also on a mirrored body', () => {
	const g = (o: O[]) => ({ id: 'g', type: 'plot2d', data: root, items: o.map((x, i) => ({ id: `i${i}`, ...x })) }) as never;
	const st = storedGroup(g([{ type: 'surface', expr: 'solid.sxx' }, { type: 'deformation', expr: 'solid.u' }, { type: 'arrow', expr: 'imag(solid.u)' }, { type: 'contour', expr: 'abs(ac.p)' }, { type: 'surface', expr: MEAN }]), sol.fields, 0);
	assert.deepEqual(st.items.map((i) => i.expr), ['solid.sxx_re', 'solid.u_re', 'solid.u_im', 'ac.p_abs', MEAN]);
	assert.equal(baseField(spec, st, String(st.items[0]!.expr), sol, study.id, ['ac', 'solid'], false).ref?.name, 'sxx_re');
	assert.deepEqual(exprSteps('solid.sxx + solid.syy', sol), exprSteps('solid.sxx_re', sol));
	const data = { ...spec, results: { ...spec.results, datasets: [...spec.results.datasets, { id: 'both', type: 'mirror', data: root, normal: [1, 0] }] } }, sh = datasetShape(data, 'both');
	const parts = (e: string, d: string) => { const a = pictureAsk(sol, 0, e, sh, ['ac', 'solid'], false, d); return [a.wave?.parts.map((p) => p.re.name), a.more, a.move?.phase]; };
	assert.deepEqual(parts('solid.sxx', 'solid.u'), parts('solid.sxx_re', 'solid.u_re')); assert.deepEqual(parts('abs(ac.p)', 'imag(solid.u)'), parts('ac.p_abs', 'solid.u_im'));
	const ask = pictureAsk(sol, 0, MEAN, sh, ['ac', 'solid'], false, null), v = evalDataset(data, 'both', MEAN, run, { unit: 'kPa', motion: true }), p = pictureOf(v, ask, { label: 'mean', expr: MEAN, eigen: false, axisym: false });
	assert.ok(!('error' in p) && p.formula && p.wave?.nc === 1);
	const as = drawnAs(p.formula, { phase: 1.1 });
	finite(Float64Array.from(p.wave.re, (x, i) => waveValue([x], [p.wave!.im![i]!], as.mode, as.cs)), evalDataset(data, 'both', turned(1.1), run, { unit: 'kPa' }).values!, 1e-5, 'mirrored');
});

test('tables refuse a complex result and say what to write; marks of a plot are those of its picture', async () => {
	const over = mesh.entities.domains.map((d) => d.id), table = (expr: string, type = 'max') => evalTable({ ...spec, results: { ...spec.results, evaluations: [{ id: 'e', data: root, items: [{ id: 'a', type, expr, over, ...(type === 'max' ? { method: 'nodal' } : {}) }] }] } }, 'e', [run]);
	for (const type of ['max', 'integral', 'average']) assert.match(String(table('solid.sxx', type).rows[0]?.errors.find(Boolean)), /abs\(solid\.sxx\).*real\(solid\.sxx\)/);
	const num = (t: ReturnType<typeof table>) => t.rows[0]!.cells.find((c) => typeof c === 'number');
	assert.ok(num(table('solid.sxx_re'))); assert.equal(num(table('real(solid.sxx)')), num(table('solid.sxx_re'))); assert.equal(num(table('abs(ac.p)')), num(table('ac.p_abs')));
	const rc = { evaluate: async (_s: unknown, q: O) => table(q.expr, q.kind) } as never, marks = async (expr: string) => (await overlay2d(rc, spec, { id: 'g', type: 'plot2d', data: root, items: [{ id: 'm', type: 'maxmin', show: 'max', expr }] } as never, run as never, () => '', { unit: 'm', f: 1 })).markers.map((x) => [x.x, x.y]);
	const a = await marks(MEAN); assert.equal(a.length, 1); assert.deepEqual(a, await marks(`real(${MEAN})`));
});

test('the list has one entry for each quantity, and says how to get its parts', () => {
	const data = { ...spec, results: { datasets: [{ id: 'd', type: 'solution', data: study.id }], evaluations: [], plots: [{ id: 'p', type: 'plot2d', data: 'd', items: [{ id: 's', type: 'surface', expr: '1' }, { id: 'u', type: 'deformation', expr: '1' }] }] } };
	for (const solved of [true, false]) {
		const list = (i: number) => resultNames({ data, pointer: `/results/plots/0/items/${i}/expr`, words: { resultWord, sureResults }, params: resolveParams(spec.params).info, ...(solved ? { sol, mesh, solved: study.id } : {}) }).filter((g) => ['ac', 'solid'].includes(g.id)).flatMap((g) => g.names);
		const names = list(0), all = names.map((n) => n.insert);
		assert.deepEqual(all.filter((n) => /_(re|im|abs|phase)\b/.test(n)), []); assert.equal(new Set(all).size, all.length);
		if (!solved) continue;
		for (const n of ['ac.p', 'solid.sxx', 'solid.u.x']) { const e = names.find((x) => x.insert === n); assert.ok(e, n); assert.match(e.text, /complex: real\(\), imag\(\), abs\(\) and arg\(\)/); assert.doesNotMatch(e.text, /real part,|imaginary part/); }
		assert.deepEqual(list(1).map((n) => n.insert), ['solid.u']);
		// the note on the parts stands behind the direction, and its words are not searched
		assert.match(names.find((x) => x.insert === 'solid.u.x')!.text, / along x; complex: [^;]*give its parts$/);
		assert.ok(!fitting([{ id: 'a', title: '', names }], 'arg').some((g) => g.names.some((n) => n.insert === 'solid.sxx')));
	}
});

test('what the program writes itself uses the one name, and passes the check of the model', () => {
	const f = sol.fields.filter((x) => x.physics === undefined || x.physics === 'solid');
	assert.equal(componentExpr('solid', 'sxx_re', -1, 1, false, f), 'solid.sxx'); assert.equal(componentExpr('solid', 'u_im', 1, 2, false, f), 'imag(solid.u.y)');
	assert.equal(componentExpr('solid', 'u_re', -1, 2, false, f), 'sqrt(real(solid.u.x)^2 + real(solid.u.y)^2)'); assert.equal(componentExpr('solid', 'u_re', 0, 2, false), 'solid.u_re.x');
	const o = { axisym: false, dim: 2, components: 2 };
	assert.deepEqual(['Re sxx', 'Im u component 1', '|p|', 'sxx', 'Re u magnitude', 'Re(p e^jφ)'].map((l) => exprOfLabel(l, 's', o)), ['real(s.sxx)', 'imag(s.u.y)', 'abs(s.p)', 's.sxx', 'sqrt(real(s.u.x)^2 + real(s.u.y)^2)', null]);
	const items = ['solid.sxx', 'arg(ac.p)', 'imag(solid.u.x)', 'real(ac.p*conj(ac.p))', MEAN].map((expr, i) => ({ id: `n${i}`, type: 'surface', expr }));
	const check = validateSpec({ ...spec, results: { datasets: [{ id: 'd', type: 'solution', data: study.id }], plots: items.map((it, i) => ({ id: `p${i}`, type: 'plot2d', data: 'd', items: [it] })) } }, physicsRegistry());
	assert.deepEqual(check.issues.filter((x) => x.pointer.startsWith('/results')).map((x) => x.message), []);
});

test('a mode with loss moves with its stored imaginary part; its permittivity never moves', () => {
	const F = (name: string, v: number) => ({ name, unit: 'V/m', space: 'DG0', components: 1, step: 0, data: Float64Array.of(v) }) as never, fields = [F('Ex', 3), F('ExIm', 4), F('eps_r', 2), F('eps_r_im', -1)];
	const at = (i: number, phase: number | null) => { const w = waveOf(fields, fields[i]!, 0, true); if (!w) return null; const as = drawnAs(w, phase === null ? null : { phase }); return waveValue([w.parts[0]!.re.data[0]!], [w.parts[0]!.im!.data[0]!], as.mode, as.cs); };
	assert.deepEqual([at(0, null), at(2, 0), at(3, 0)], [3, null, null]); assert.ok(Math.abs(at(0, Math.PI / 2)! + 4) < 1e-12); assert.ok(Math.abs(at(1, null)! - 4) < 1e-12);
});

test('the field along a guide: the still picture is its amplitude, the moving one a quarter period ahead, and the formula says so', () => {
	const F = (name: string, v: number) => ({ name, unit: 'V/m', space: 'DG0', components: 1, step: 0, data: Float64Array.from({ length: mesh.cells.domain.length }, () => v) }), six = [F('Ex', 3), F('Ey', 0), F('Ez', 2), F('Hx', 0), F('Hy', 1), F('Hz', 5)], all = [...six, F('EzIm', 0.5)] as never;
	const draw = (fields: never, i: number, phase: number | null) => { const w = waveOf(fields, (fields as unknown as Parameters<typeof waveOf>[0])[i]!, 0, true)!, as = drawnAs(w, phase === null ? null : { phase }); return waveValue([w.parts[0]!.re.data[0]!], w.parts[0]!.im && [w.parts[0]!.im.data[0]!], as.mode, as.cs); }, near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-12, `${a}, ${b}`);
	for (const p of [0, 0.7, Math.PI / 2, 4]) { near(draw(six as never, 2, p), -2 * Math.sin(p)); near(draw(all, 2, p), -2 * Math.sin(p) - 0.5 * Math.cos(p)); near(draw(all, 0, p), 3 * Math.cos(p)); }
	assert.deepEqual([draw(all, 2, null), draw(six as never, 0, null)], [2, 3]); near(draw(all, 2, -Math.PI / 2), 2);
	assert.equal(waveLabel(waveOf(all, (all as unknown as Parameters<typeof waveOf>[0])[2]!, 0, true)!), 'Re(j Ez e^jφ)');
	const s = { ...sol, fields: all, scalars: {}, steps: { kind: 'eigen', values: Float64Array.of(1.5), unit: '1' } } as unknown as Solution, say = (e: string) => formulaNotes(e, s, mesh, { physicsId: 'wg', step: 0 }), said = (n: string, x: string) => `This field along the guide is out of step with ${x}; the plain name ${n} shows its imaginary part.`, blank = ' Its real part is zero at phase 0, where the still picture is taken.';
	assert.deepEqual([say('wg.Ez'), say('real(Ez)'), say('Ex + Ez'), say('Ey*Hz')], [[said('wg.Ez', 'wg.Ex')], [said('Ez', 'Ex')], [said('Ez', 'Ex')], [said('Hz', 'Ex'), DIFFERS]]); assert.deepEqual([say('abs(wg.Ez)'), say('wg.Ex'), say('Ex*Hy'), say('wg.EzIm'), say('2*EzIm')], [[], [], [], [], []]);
	// without loss the still picture of the real part is blank
	const clean = { ...s, fields: six } as unknown as Solution, of = (e: string) => formulaNotes(e, clean, mesh, { physicsId: 'wg', step: 0 });
	assert.deepEqual([of('real(wg.Ez)'), of('wg.Ez'), of('imag(Ez)')], [[said('wg.Ez', 'wg.Ex') + blank], [said('wg.Ez', 'wg.Ex')], [said('Ez', 'Ex')]]);
	// a formula agrees with the picture of the field alone
	const at = { key: 'm', solution: s, mesh, params: run.params, studies: run.studies, label: '' } as AdapterRun, m = evalNodal({ ...spec, physics: [{ id: 'wg', type: 'em-modes' }] }, '1*Ez', at, { motion: true });
	assert.equal(m.values![0], 2); assert.ok(m.motion?.kind === 'linear'); near(m.motion.re[0]!, -0.5); near(m.motion.im![0]!, 2);
});

test('a paused period keeps its instant over several changes of the frequency; one that plays goes on', async () => {
	let frame = 8, token = 0, playing = false, on = true;
	const wait = () => new Promise<void>((r) => setImmediate(r)), show = async (i: number, t: number) => { if (t !== token) return false; frame = i; await wait(); return t === token; };
	const go = new GoOn({ frame: () => frame, playing: () => playing, on: () => on, token: () => token, show, run: async () => { const t = ++token; for (let i = 0; i < 32; i++) if (!(await show(i, t))) return; } });
	const change = () => { token++; go.change(); return go.again(); }, some = async (n: number) => { for (let i = 0; i < n; i++) await wait(); };
	// the second and the third change come while the frames of the one before are read
	const a = change(); await some(6); assert.ok(frame > 0 && frame < 8); const b = change(); await some(4); const c = change(); await Promise.all([a, b, c]); assert.equal(frame, 8);
	// an instant chosen afterwards counts for the next change
	frame = 20; await change(); assert.equal(frame, 20);
	const d = change(); await some(3); go.drop(); frame = 5; token++; await d; await change(); assert.equal(frame, 5);
	playing = true; await change(); assert.equal(frame, 31); playing = false; on = false; await change(); assert.equal(frame, 31);
});
