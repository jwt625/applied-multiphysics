// SPDX-License-Identifier: GPL-3.0-or-later
// The list of modes, frequencies and times: names, entries from 1, the entry before and after, a plot at another step
// (the model stays), that step written into the model, and `steps` in the settings, which opening never changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import type { FieldData, Solution } from '@amp/spec/types';
import { entry, exprSteps, keyIsTaken, itemNames, lineSteps, missingStep, newName, nextStep, plotAt, saveStep, stepKey, stepsAt, stepValue, stepWord, studySteps, tellsOther, withValue } from '../src/lib/gfx/step-list.ts';
import { formFromText, severalFromText, stepForm, valuesFromText } from '../src/lib/ui/step-form.ts';

const f = (name: string, step?: number, physics = 'p'): FieldData => ({ name, unit: '1', space: 'H1P1', components: 1, data: Float64Array.of(0), physics, ...(step !== undefined ? { step } : {}) });
const steps = (kind: 'eigen' | 'freq' | 'time' | 'param', values: number[], unit: string, name?: string) => ({ kind, values: Float64Array.from(values), unit, ...(name ? { name } : {}) });

test('names per kind of study, solved and not solved, and the entries', () => {
	assert.deepEqual([steps('eigen', [1], 'Hz'), steps('freq', [1], 'Hz'), steps('time', [1], 's'), steps('param', [1], '1', 'angle'), steps('param', [1], '1'), null].map(stepWord), ['Mode', 'Frequency', 'Time', 'Angle', 'Step', 'Step']);
	const data = { studies: [{ id: 'e', type: 'eigen', settings: { nModes: 10 } }, { id: 'm', type: 'mode', settings: { nModes: 2 } }, { id: 'q', type: 'frequency' }, { id: 't', type: 'time' }, { id: 's', type: 'stationary' }, { id: 'w', type: 'parametric', settings: { study: 'e' } }] };
	assert.deepEqual(['e', 'm', 'q', 't', 's', 'w', 'none'].map((x) => { const r = studySteps(data, x); return [r.word, r.count]; }), [['Mode', 10], ['Mode', 2], ['Frequency', 0], ['Time', 0], ['Step', 0], ['Mode', 10], ['Step', 0]]);
	const st = steps('eigen', [1e6, 1.2344e6], 'Hz');
	assert.equal(entry(1, stepValue(st, 1)), '2: 1.234 MHz');
	assert.equal(entry(6, ''), '7');
	assert.equal(stepValue(steps('eigen', [2.41], '1'), 0), '2.41');
	assert.equal(missingStep('mech.u', 'Mode', 7, [4, 5, 6]), 'mech.u has no mode 8 (it has 5 to 7)');
});

test('before and after: stops at the ends, passes over steps without a field, comes back into the list', () => {
	assert.deepEqual([nextStep([0, 2, 5], 0, 1), nextStep([0, 2, 5], 2, 1), nextStep([0, 2, 5], 5, 1), nextStep([0, 2, 5], 0, -1), nextStep([0, 2, 5], 3, -1), nextStep([], 0, 1)], [2, 5, null, null, 2, null]);
	const key = (k: string, o: Record<string, unknown> = {}) => stepKey({ key: k, metaKey: false, ctrlKey: false, getModifierState: () => false, ...o } as never);
	assert.deepEqual([key('['), key(']'), key('ArrowLeft'), key(']', { metaKey: true }), key(']', { ctrlKey: true }), key(']', { ctrlKey: true, getModifierState: () => true })], [-1, 1, 0, 0, 0, 1]);
	const el = (tagName: string, inside = '', type = '') => ({ tagName, type, isContentEditable: false, closest: (q: string) => (q.split(', ').some((x) => x === tagName.toLowerCase() || x === inside) ? {} : null) }) as never;
	assert.deepEqual([el('INPUT', '', 'text'), el('TEXTAREA'), el('SELECT'), el('BUTTON', '[role=dialog]'), el('INPUT', '', 'range'), el('BUTTON'), null].map(keyIsTaken), [true, true, true, true, false, false, false]);
});

test('steps of a formula: those at which every field in it is stored', () => {
	const sol = { fields: [f('V', undefined, 'es'), f('E', 0, 'opt'), f('E', 1, 'opt'), f('u', 1, 'mech'), f('u', 2, 'mech'), f('p_re', 2, 'ac'), f('p_im', 2, 'ac')] };
	assert.deepEqual(['opt.E', 'mech.u.x', 'opt.E * mech.u.x', 'es.V', 'es.V + opt.E', 'ac.p_abs', 'x + 1', 'sqrt(mech.u.x^2 + mech.u.y^2)'].map((e) => exprSteps(e, sol)), [[0, 1], [1, 2], [1], [], [0, 1], [2], [0, 1, 2], [1, 2]]);
});

const line = () => ({ studies: [{ id: 's', type: 'eigen' }], results: { datasets: [{ id: 'sol', type: 'solution', data: 's' }, { id: 'cut', type: 'cutline', data: 'sol' }], plots: [{ id: 'g', type: 'plot1d', data: 'cut', steps: 1, items: [{ id: 'a', type: 'linegraph', expr: 'p.u' }, { id: 'b', type: 'global', data: 'sol', expr: 'p.f' }] }] } });
const sol3 = { fields: [0, 1, 2].map((k) => f('u', k)), steps: steps('eigen', [1, 2, 3], 'Hz') } as unknown as Solution;

test('a line plot at another step: only what is drawn at one step follows, and the model stays', () => {
	const d = line(), was = JSON.stringify(d), g = d.results.plots[0] as never as Parameters<typeof plotAt>[0];
	assert.deepEqual(lineSteps(d, g, sol3, ['s']), { have: [0, 1, 2], named: [1], ids: ['a'] });
	assert.equal(lineSteps(d, g, sol3, ['other']), null);
	assert.deepEqual(lineSteps(d, { ...g, steps: undefined } as never, sol3, ['s'])!.named, [2], 'the last one when none is named');
	assert.deepEqual(lineSteps(d, { ...g, steps: 'all' } as never, sol3, ['s'])!.named, [0, 1, 2]);
	assert.deepEqual(plotAt(g, 2).items.map((i) => i.steps), [2, undefined]);
	assert.equal(JSON.stringify(d), was);
});

test('one quantity drawn at three modes: at a chosen mode it is one curve, not three with the names of other modes', () => {
	const c = (id: string, steps: number, expr = 'solid.normU') => ({ id, type: 'linegraph', label: `mode ${steps + 1}`, steps, x: 'y', expr }), g = { id: 'g', type: 'plot1d', items: [c('a', 0), c('b', 1), c('c', 2), c('d', 0, 'es.V')] } as never as Parameters<typeof plotAt>[0];
	assert.deepEqual(plotAt(g, 3, steps('eigen', [1, 2, 3, 4], 'Hz')).items.map((i) => [i.id, i.label, i.steps]), [['a', undefined, 3], ['d', undefined, 3]]);
	assert.deepEqual(plotAt({ ...g, items: g.items.slice(2) }, 2, steps('eigen', [1, 2, 3, 4], 'Hz')).items.map((i) => [i.id, i.label]), [['c', 'mode 3'], ['d', undefined]], 'the one that has this mode keeps its name');
});

test('the shown step goes where the plot names its own', () => {
	const at = (o: object[], steps?: unknown) => ({ results: { plots: [{ id: 'p', type: 'plot2d', ...(steps !== undefined ? { steps } : {}), items: o }] } });
	assert.deepEqual(saveStep(at([{ id: 's', type: 'surface' }], 6), 'p', 2, undefined, ['s']), [{ op: 'replace', path: '/results/plots/0/steps', value: 2 }]);
	assert.deepEqual(saveStep(at([{ id: 's', type: 'surface' }]), 'p', 2, undefined, ['s']), [{ op: 'add', path: '/results/plots/0/steps', value: 2 }]);
	assert.deepEqual(saveStep(at([{ id: 's', type: 'surface', steps: 1 }], 6), 'p', 2, undefined, ['s']), [{ op: 'replace', path: '/results/plots/0/items/0/steps', value: 2 }]);
	// stated by its value: it stays so
	assert.deepEqual(saveStep(at([{ id: 's', type: 'surface' }], { values: [2.2], unit: 'GHz' }), 'p', 1, steps('freq', [2.2e9, 2.4e9], 'Hz'), ['s']), [{ op: 'replace', path: '/results/plots/0/steps', value: { values: [2.4], unit: 'GHz' } }]);
	// a curve over the modes in the same plot keeps its selection
	assert.deepEqual(saveStep(line(), 'g', 2, undefined, ['a']), [{ op: 'add', path: '/results/plots/0/items/0/steps', value: 2 }]);
	assert.deepEqual(saveStep(line(), 'none', 2, undefined, ['a']), []);
});

test('a name tells another mode by its number, or another frequency or time by its value', () => {
	const m = steps('eigen', [1e6, 2.5e6, 162.4e6], 'Hz'), q = steps('freq', [1.62e9, 1.64e9], 'Hz'), t = steps('time', [0.001, 0.02], 's');
	for (const [s, k, no, yes] of [
		[m, 1, ['Wave 1, movement', 'Wave 2, movement', 'Second bending tone', 'Pair 2', 'mode 3', 'First tone, movement', 'Field of the first bending wave', 'Lowest mode', '16th wave', 'tone_1', 'Second mode, 162 MHz', 'Swinging, 162 MHz', 'modes 1 to 3'], ['Mode 2, movement', '2nd mode', 'Second mode, 2.5 MHz', 'Swinging sideways', 'Potential 50 nm above the film, 1 V', 'Three nodal lines', 'u_mode', 'V_line2']],
		[q, 1, ['along the top, 1.62 GHz', '1620 MHz', '1 GHz'], ['1.64 GHz, 1 V', '2 GHz', '1640 MHz', 'mode 1 at the port', 'sideways']],
		[t, 1, ['after 1 ms'], ['after 20 ms', '0.02 s', 'after the pulse']],
	] as const) {
		for (const x of no) assert.equal(tellsOther(x, k, s), true, x);
		for (const x of yes) assert.equal(tellsOther(x, k, s), false, x);
	}
	assert.equal(tellsOther('mode 1', 1, undefined), false);
});

test('a step saved in a line plot: curves of another study and hidden ones keep theirs, and no name tells another mode', () => {
	const st = steps('eigen', [1, 2, 3], 'Hz'), c = (id: string, data: string, more: object) => ({ id, type: 'linegraph', data, expr: 'p.u', ...more });
	const d = { studies: [{ id: 's', type: 'eigen' }, { id: 'z', type: 'eigen' }], results: { datasets: [{ id: 'sol', type: 'solution', data: 's' }, { id: 'zol', type: 'solution', data: 'z' }], plots: [{ id: 'g', type: 'plot1d', label: 'Mode 1 along the row', steps: 0, items: [c('a', 'sol', { label: 'mode 1' }), c('b', 'sol', { label: 'sideways', steps: 0, expr: 'p.w' }), c('o', 'zol', { label: 'other mode 1', steps: 0 }), c('i', 'zol', {}), c('h', 'sol', { label: 'mode 1 hidden', enabled: false })] }] } };
	const g = d.results.plots[0] as never as Parameters<typeof lineSteps>[1], can = lineSteps(d, g, sol3, ['s'])!;
	assert.deepEqual([can.named, can.ids], [[0], ['a', 'b']]);
	const at = '/results/plots/0';
	assert.deepEqual(saveStep(d, 'g', 2, st, can.ids), [
		{ op: 'add', path: `${at}/items/0/steps`, value: 2 }, { op: 'replace', path: `${at}/items/1/steps`, value: 2 },
		{ op: 'replace', path: `${at}/label`, value: 'Mode 3' }, { op: 'remove', path: `${at}/items/0/label` },
	]);
	assert.deepEqual(saveStep(d, 'g', 0, st, can.ids).filter((o) => o.path.endsWith('label')), [], 'true names stay');
	assert.deepEqual(itemNames(d, 'g', 2, st, can.ids), [{ id: 'a', old: 'mode 1', to: '' }]);
	assert.equal(newName(d, 'g', 2, st, ['a']), 'Mode 3, p.u');
	assert.equal(stepsAt(d, 'g', can.ids), `${at}/items/1`);
	assert.equal(stepsAt(d, 'g', ['a']), at, 'given by the plot');
	// a map without a label is called by its id
	const m = { results: { plots: [{ id: 'tone_1', type: 'plot2d', items: [{ id: 's', type: 'surface', expr: 'p.u', steps: 0 }] }] } };
	assert.deepEqual(saveStep(m, 'tone_1', 1, st, ['s']), [{ op: 'replace', path: `${at}/items/0/steps`, value: 1 }, { op: 'add', path: `${at}/label`, value: 'Mode 2, p.u' }]);
});

test('driven steps: only the value in a name changes, the words stay; modes and unclear names keep the other rule', () => {
	const q = steps('freq', [1.42e9, 1.62e9, 0.25e9], 'Hz'), t = steps('time', [0.001, 0.0205], 's'), a = steps('param', [1, 2.5], 'V', 'voltage'), m = steps('eigen', [1.42e9, 1.62e9], 'Hz');
	for (const [text, k, s, was, to] of [
		['Movement along the top of the silicon, 1.62 GHz', 0, q, 1, 'Movement along the top of the silicon, 1.42 GHz'],
		['at 1620 MHz, 1 V', 0, q, 1, 'at 1420 MHz, 1 V'], ['1.620GHz', 0, q, 1, '1.420GHz'], ['1.62 GHz', 0, q, undefined, '1.42 GHz'],
		['2 GHz', 2, q, 1, '0.25 GHz'], ['after 1 ms', 1, t, 0, 'after 20.5 ms'], ['Potential at 1.0 V', 1, a, 0, 'Potential at 2.5 V'],
		['1.62 GHz, five times 0.324 GHz', 0, q, 1, ''], ['1.42 and 1.62 GHz', 0, q, 1, ''], ['1.42-1.62 GHz', 0, q, 1, ''], ['-1 V', 1, a, 0, ''],
		['end of the pulse of 5 ms', 1, t, 0, ''], ['Swinging sideways, 1.62 GHz', 0, m, 1, ''], ['sideways', 0, q, 1, ''],
	] as const) assert.equal(withValue(text, k, s, was), to, text);
	const at = '/results/plots/0', val = { values: [1.62], unit: 'GHz' }, d = { results: { plots: [{ id: 'g', type: 'plot1d', label: 'Along the top, 1.62 GHz', items: [{ id: 'a', type: 'linegraph', expr: 'p.u', label: 'up, 1.62 GHz', steps: val }, { id: 'b', type: 'linegraph', expr: 'p.w', label: '1.42 and 1.62 GHz', steps: val }] }] } };
	assert.deepEqual(saveStep(d, 'g', 0, q, ['a', 'b']).slice(2), [{ op: 'replace', path: `${at}/label`, value: 'Along the top, 1.42 GHz' }, { op: 'replace', path: `${at}/items/0/label`, value: 'up, 1.42 GHz' }, { op: 'remove', path: `${at}/items/1/label` }]);
	assert.deepEqual(plotAt(d.results.plots[0] as never, 0, q).items.map((i) => i.label), ['up, 1.42 GHz', undefined]);
	assert.equal(newName({ results: { plots: [{ ...d.results.plots[0], label: '1 to 1.62 GHz' }] } }, 'g', 0, q, ['a']), '1.42 GHz, p.u');
});

test('settings: every form of the format reads and goes back as it was; texts are typed from 1', () => {
	assert.deepEqual([undefined, 'all', 'first', 'last', 6, [6], [0, 2], { values: [1.2, 3], unit: 'MHz' }, 'odd', [], { values: [1] }].map((v) => { const s = stepForm(v); return 'text' in s ? [s.kind, s.text] : s.kind === 'one' ? [s.kind, s.step] : [s.kind]; }),
		[['unset'], ['all'], ['first'], ['last'], ['one', 6], ['one', 6], ['several', '1, 3'], ['values', '1.2, 3 MHz'], ['text', 'odd'], ['text', '[]'], ['text', '{"values":[1]}']]);
	assert.deepEqual(['1, 3, 5', '1 3 to 5', '2-4', '0', 'x', '', '3 to 1'].map(severalFromText), [[0, 2, 4], [0, 2, 3, 4], [1, 2, 3], null, null, null, null]);
	assert.deepEqual([valuesFromText('1.2, 3 MHz', 'Hz'), valuesFromText('5', 'GHz'), valuesFromText('1e3 eV', '1'), valuesFromText('MHz', 'Hz'), valuesFromText('1'.repeat(60) + ',,x,', 'Hz')?.unit], [{ values: [1.2, 3], unit: 'MHz' }, { values: [5], unit: 'GHz' }, { values: [1000], unit: 'eV' }, null, undefined]);
	assert.deepEqual(['', '[1, 2]', 'last'].map(formFromText), [undefined, [1, 2], 'last']);
	// all shipped models: what the settings show, typed again, is the same value
	const dir = new URL('../../../sims/', import.meta.url);
	let seen = 0;
	const walk = (x: unknown): void => {
		if (!x || typeof x !== 'object') return;
		for (const [k, v] of Object.entries(x)) {
			if (k !== 'steps') { walk(v); continue; }
			const s = stepForm(v); seen++;
			assert.notEqual(s.kind, 'text', JSON.stringify(v));
			assert.deepEqual(s.kind === 'several' ? severalFromText(s.text) : s.kind === 'values' ? valuesFromText(s.text, '') : s.kind === 'one' ? (Array.isArray(v) ? [s.step] : s.step) : s.kind, v);
		}
	};
	for (const n of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) walk((parseYaml(readFileSync(new URL(n, dir), 'utf8')).data as { results?: unknown }).results);
	assert.ok(seen > 200);
});
