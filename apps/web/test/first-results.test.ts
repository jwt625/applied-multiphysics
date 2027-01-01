// SPDX-License-Identifier: GPL-3.0-or-later
// "Keep as plot and table": one small model of the library for each type of study. Its plots and tables are taken away,
// it is solved, and what the operation makes has to have values, to survive save and reopen, and to go with one Undo.
// More models: scripts/first-results-check.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOpLog } from '@amp/spec';
import { physicsRegistry } from '@amp/physics';
import { AgentSession, MemoryStore, memoryBackend, RecordingNavHost } from '@amp/agent';
import { keepAndCheck, readSim, stripped, type Kept } from '../scripts/first-results-check.ts';
const { modelEditor } = await import('../src/lib/agent/editor.ts');
const { evalsOfTable, mergeTables, NOT_HELD, presentEvals, tableOverSweep } = await import('../src/lib/workbench/sweep-evals.ts');
const { itemSources, withReading } = await import('../src/lib/state/read-from.ts');
const { treeOpPatch } = await import('../src/lib/state/edit-ops.ts');
const { onEarlier } = await import('../src/lib/results/first-results.ts');

const quick = (physics: string, field: string, more: object = {}) => ({ physics, field, comp: -1, components: 1, axisym: false, step: 0, nSteps: 1, unit: '', rule: 'full', log: false, colormap: 'auto', contours: false, levels: 14, wire: false, ...more });
const keep = async (id: string, study: string, q: object | null = null): Promise<Kept> => { const r = await keepAndCheck(readSim(id), study, { coarse: 3, quick: q as never }); assert.deepEqual(r.faults, [], id); return r; };

test('static, two physics: a plot of each, the shown one first, and one table', async () => {
	const r = await keep('molded-silicon-strip-heating', 'heating', quick('ht', 'T', { unit: 'degC' }));
	assert.equal(r.plots.length, 2);
	assert.match(r.plots[0]!, /ht\.T$/);
	assert.match(r.plots[1]!, /solid\.u/);
	assert.equal(r.numbers.length, 1);
	assert.match(r.numbers[0]!, /mises_max [\d.]+ MPa.*T_max [\d.]+ degC, T_min/);
});
test('time: the table has a row per step, and a line plot over time', async () => {
	const r = await keep('sic-ring-heater-step', 'step');
	assert.ok(r.plots.some((p) => /^plot1d "Main numbers over time"/.test(p)), r.plots.join());
	assert.match(r.numbers[0]!, /over time" \d\d row\(s\): T_max/);
});
test('frequency: rows and a line plot over the frequency', async () => {
	const r = await keep('acoustic-duct', 's3');
	assert.ok(r.plots.some((p) => /^plot1d "Main numbers over frequency"/.test(p)), r.plots.join());
	assert.match(r.numbers[0]!, / 3 row\(s\)/);
});
/** every mode of the solver stands in the table under its number from 1, with the solver's values */
const modesAre = (r: Kept, pre: string, names: readonly string[], n: number): void => {
	assert.equal(r.sol.steps!.values.length, n);
	for (let k = 0; k < n; k++) for (const b of names) assert.equal(r.si[`mode${k + 1}_${b}`], r.sol.scalars[`${pre}${b}_${k}`]!.value, `${b} of mode ${k + 1}`);
	assert.deepEqual(Object.keys(r.si).filter((x) => /^mode\d+_/.test(x)).length, n * names.length, 'nothing else of a mode');
	assert.ok(!r.numbers.some((x) => /powerW|(max|min) [^"]*mode/.test(x)), 'no size of a field that is only normalised');
};
test('a mode study: the index and the other values of every mode, each under the number of its mode', async () => {
	const r = await keep('hadley-square-core', 'modes', quick('ewg', 'Ex', { nSteps: 2, step: 1 }));
	modesAre(r, '', ['neff', 'teFraction', 'ng'], 2);
	assert.match(r.numbers[0]!, /^"Main numbers" 1 row\(s\): mode1_neff 1\.\d+, mode2_neff 0\.9\d+, mode1_teFraction/);
	assert.match(r.plots[0]!, /"Electric field along x" step 1/);
});
test('modes beside a steady field: its largest value is in a table of its own, which names no mode', async () => {
	const r = await keep('doped-si-heater-rib', 'mode', quick('ht', 'T', { unit: 'K' }));
	modesAre(r, 'ewg.', ['neff', 'teFraction', 'ng', 'neff0', 'dneff', 'dneffPert', 'dphidz', 'Ppi'], 2);
	assert.equal(r.numbers.length, 2);
	assert.match(r.numbers[1]!, /^"Largest and smallest value" 1 row\(s\): T_max 3\d\d\.\d K, T_min 300\.0 K$/);
});
test('a solid: the frequency of every mode, also those at 0 Hz', async () => {
	const r = await keep('steel-bar-lengthwise', 'long_even');
	modesAre(r, '', ['f'], r.sol.steps!.values.length);
	assert.ok(r.sol.steps!.values.length > 6);
	assert.match(r.numbers[0]!, /mode1_f 0\.000 kHz, mode2_f 3\d\.\d+ kHz/);
});
test('light and motion in one study: one numbering for the modes of both, as in the table of modes', async () => {
	const r = await keep('gaas-microdisk-om', 'eig'), s = r.sol.scalars, f = r.sol.steps!.values, moves = f.findIndex((v) => v < 1e12);
	assert.ok(moves > 0);
	f.forEach((v, k) => assert.equal(r.si[`mode${k + 1}_f`], v));
	assert.equal(r.si[`mode${moves + 2}_meff`], s['mech.meff_1']!.value);
	assert.equal(r.si[`g0_mode1_mode${moves + 2}`], Object.entries(s).find(([k]) => /(^|\.)g0_0_1$/.test(k))![1].value);
});
test('a band structure: the edges of whole bands, no single points', async () => {
	const r = await keep('phc-square-rods-bands', 'bands');
	assert.match(r.numbers[0]!, /fmin_0 [\d.]+ .?Hz, fmax_0 [\d.]+ THz.*fmin_5 .*fmax_5/);
	assert.doesNotMatch(r.numbers[0]!, / f_\d/);
});
test('a sweep: its values stand on the sweep, with a line plot over it, and no curve lies on another', async () => {
	const r = await keep('niobium-line-slotted-planes', 'sweep', quick('mf', 'A_z'));
	assert.match(r.plots[0]!, /"Magnetic vector potential along z"/);
	assert.ok(r.plots.some((p) => /^plot1d "Main numbers over the sweep": L_signal$/.test(p)), r.plots.join());
	assert.match(r.numbers[0]!, /L_signal .*L_per_m /);
});
test('curves are compared over all points: what differs at one of them stays', () => {
	const c = (name: string, y: number[]) => ({ name, unit: 'H', y });
	assert.deepEqual(onEarlier([c('a', [1, 2]), c('b', [1, 2 + 1e-7]), c('d', [1, 2.1]), { ...c('e', [1, 2]), unit: 'F' }, c('g', [1, NaN])]), ['b']);
});

test('the agent keeps them with the same tree operation, as one entry of the log', async () => {
	const reg = physicsRegistry(), text = await stripped(readSim('hadley-square-core'));
	const log = await createOpLog(text, { registry: reg }), asked: string[] = [];
	const patch = [{ op: 'add' as const, path: '/results', value: { datasets: [{ id: 'sol1', type: 'solution', data: 'modes' }] } }];
	const session = (first?: Parameters<typeof modelEditor>[3]) => MemoryStore.open(memoryBackend({})).then((memory) => new AgentSession({ log, registry: reg, memory, nav: new RecordingNavHost(), editor: modelEditor(reg, undefined, undefined, first), sessionId: 'w1' }));
	const call = { op: 'add', parent: '/results', type: 'plot-and-table', reason: 'keep the result' };
	const head = (o: { content: Array<{ type: string }> }) => (o.content[0] as { text?: string }).text ?? '';
	assert.match(head(await (await session()).execute('edit_tree', call)), /not computed/);
	const s = await session({ prepare: async () => { asked.push('prepare'); }, patch: () => { asked.push('patch'); return { ok: true, patch, id: 'sol1', pointer: '/results/datasets/0' }; } });
	assert.match(head(await s.execute('edit_tree', call)), /"ok":true/);
	assert.deepEqual(asked, ['prepare', 'patch']);
	assert.equal(log.ops.length, 1);
	await log.undo({ actor: 'user' });
	assert.equal(log.text, text);
	const wrong = treeOpPatch(log.data, { op: 'add', parent: '/results', type: 'plot2d' }, { reg });
	assert.ok(!wrong.ok && /plot-and-table/.test(wrong.reason));
});

test('a group added after a sweep: only it is read again, and its table has a row per point', () => {
	const spec = (items: string[], more: object[] = []) => ({ results: { datasets: [{ id: 'd', type: 'solution', data: 'sw' }, { id: 'c', type: 'cutpoint', data: 'd' }], evaluations: [{ id: 'a', data: 'c', items: items.map((id) => ({ id })) }, ...more] } });
	const b = { id: 'b', data: 'd', items: [{ id: 'P' }] };
	// a point that was read with `was` and is shown with `now`: items with their value, null where none holds
	const params = new Map([['p', { si: 1 }]]) as never, of = (group: string, id: string) => ({ [`eval:${group}/${id}`]: { name: id, group, groupLabel: group, unit: '', value: 1, tip: '' } });
	const at = (was: unknown, now: unknown, held = false, after = params) => {
		let read: never[] = [];
		for (const x of itemSources(was)) read = withReading(read, x, params, of(x.group, x.item)) as never;
		return Object.values(presentEvals([{ status: 'solved', held, params: after, read }], now, ['sw'])[0]!.evals!).map((e) => [e.name, e.value, e.why]);
	};
	assert.deepEqual(at(spec(['x']), spec(['x'], [b])), [['x', 1, undefined], ['P', null, NOT_HELD]], 'a group that was added');
	assert.deepEqual(at(spec(['x', 'z']), spec(['x', 'y'])), [['x', 1, undefined], ['y', null, NOT_HELD]], 'a value read before stays when another item is added');
	const moved = spec(['x']); (moved.results.datasets[1] as { data: string; points?: string }).points = 'p';
	assert.deepEqual(at(spec(['x']), moved, true), [['x', null, 'waiting for evaluation']], 'a dataset it stands on');
	assert.deepEqual([at(moved, moved), at(moved, moved, false, new Map([['p', { si: 2 }]]) as never)], [[['x', 1, undefined]], [['x', null, NOT_HELD]]], 'a param that it names');
	(moved.results.datasets[0] as { data: string }).data = 'other';
	assert.deepEqual(at(spec(['x']), moved), [], 'another study');
	assert.deepEqual(mergeTables([{ id: 't', dataset: 'One', columns: [{ key: '#', kind: 'index', unit: '' }, { key: 'P', kind: 'item', unit: '' }], rows: [{ cells: [1, null], meta: [null, null], errors: [null, 'no'] }], errors: [], runs: ['a'], ms: 1 }, { id: 't', dataset: 'Two', columns: [{ key: '#', kind: 'index', unit: '' }, { key: 'P', kind: 'item', unit: 'W' }], rows: [{ cells: [1, 5], meta: [null, null], errors: [null, null] }], errors: [], runs: ['b'], ms: 1 }] as never).rows.map((r) => r.cells), [[1, 'One', null], [2, 'Two', 5]], 'a table over two studies has the rows of both');
	const table = (v: number) => ({ id: 't', group: 'b', label: '', orient: 'rows', errors: [], hash: '', runs: ['r'], ms: 0, cached: false, columns: [{ key: '#', name: '#', unit: '', kind: 'index', tip: '' }, { key: 'dataset', name: 'dataset', unit: '', kind: 'dataset', tip: '' }, { key: 'P', name: 'P', unit: 'W', kind: 'item', item: 'P', tip: '' }], rows: [{ cells: [1, 'w = 2', v], meta: [null, null, null], errors: [null, null, null], run: 'r', step: 0 }] }) as never;
	const g = { id: 'b', label: 'b' }, pt = (label: string, status: string, v: number | null) => ({ label, status, scalars: null, evals: v === null ? { 'eval:b/P': { name: 'P', group: 'b', groupLabel: 'b', unit: 'W', value: null, why: NOT_HELD, tip: '' } } : evalsOfTable(table(v), g) });
	const t = tableOverSweep(table(5), { points: [pt('w = 1', 'solved', 3), pt('w = 2', 'solved', 5), pt('w = 3', 'solved', null), pt('w = 4', 'error', null)] }, 1);
	assert.deepEqual(t.rows.map((r) => r.cells), [[1, 'w = 1', 3], [2, 'w = 2', 5], [3, 'w = 3', null]]);
	assert.equal(t.rows[2]!.errors[2], NOT_HELD);
});
