// SPDX-License-Identifier: GPL-3.0-or-later
// The picture on the card of a model is its first plot, and the first Compute opens that plot (DevLog-095).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { parseYaml } from '@amp/spec';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const { firstPlot, openingPlot, plotStays, studyAtOpen, studyOfPlot } = await import('../src/lib/state/study-results.ts');
const { nodeInView, treeFollows } = await import('../src/lib/state/tree-follow.ts');
const { LISTED_ENTRIES } = await import('../src/lib/library/catalog.ts');
const at = (p: string) => new URL(p, import.meta.url);
type Study = { id: string; type: string; settings?: { study?: string } };
/** the study of a run without a choice: a sweep, else the first (session.svelte.ts runStudy) */
const byDefault = (studies: Study[]) => (studies.find((s) => s.type === 'parametric') ?? studies[0])?.id ?? null;

test('every listed model: its card shows its first plot, and the first Compute opens that plot', () => {
	const made = (JSON.parse(readFileSync(at('../src/lib/landing/previews.json'), 'utf8')) as { sims: Record<string, { plot?: string; line?: boolean }> }).sims, no: string[] = [];
	for (const e of LISTED_ENTRIES) {
		const text = readFileSync(at(`../../../sims/${e.id}.yaml`), 'utf8'), d = parseYaml(text).data as { studies: Study[] }, p = firstPlot(d);
		if (!p) { no.push(`${e.id}: no plot in the model file`); continue; }
		const study = studyAtOpen(d, byDefault(d.studies), /^# eval: .*\bMEAS-/m.test(text) || e.evalCases.some((c) => /^MEAS-/.test(c))), opens = openingPlot(d, study);
		if (opens?.id !== p.id) no.push(`${e.id}: Compute opens ${opens?.id}, the first plot is ${p.id}`);
		if (made[e.id]?.plot !== p.id || !!made[e.id]?.line !== (p.type === 'plot1d')) no.push(`${e.id}: the card shows ${made[e.id]?.plot}, the first plot is ${p.id}; run scripts/previews.ts --only ${e.id}`);
	}
	assert.deepEqual(no, []);
});

/** The first Compute solves a sweep, and the first plot reads only the study that the sweep runs: it shows the LAST point of
 *  the sweep, whatever the values of the model are. A new model gives its sweep an inner study of its own, or puts a plot
 *  of the sweep first (example: silicon-unlike-guides). */
const showsLastPoint = (d: { studies: Study[] }, measured: boolean): string | null => {
	const p = firstPlot(d), run = byDefault(d.studies), solved = studyAtOpen(d, run, measured) ?? run, reads = p && studyOfPlot(d, p.id);
	return p && reads && reads !== solved && d.studies.find((s) => s.id === solved)?.settings?.study === reads ? `plot ${p.id} reads '${reads}', the first Compute solves '${solved}'` : null;
};
/** Published before this check (2026-12-28). The picture on their card is this last point too, so card and first Compute agree. */
const LAST_POINT_ON_CARD: readonly string[] = [
	'si-rib-waveguide', 'hadley-rib-wo02', 'si-nanowire-scattering', 'pec-post-scattering', 'bragg-mirror-ports', 'mmi-1x2-splitter',
	'glass-disc-two-wires', 'ring-resonator-bus', 'si-wire-bend', 'thin-nitride-strip-top-oxide', 'thin-nitride-strip-substrate-leakage',
	'slow-strip-guided-waves', 'wave-ring', 'micro-coax-superconducting', 'package-moisture-warpage', 'silicon-diode',
];

test('a first plot does not read the inner study of a sweep by accident', () => {
	const found: string[] = [], why: string[] = [];
	for (const e of LISTED_ENTRIES) {
		const text = readFileSync(at(`../../../sims/${e.id}.yaml`), 'utf8');
		const no = showsLastPoint(parseYaml(text).data as { studies: Study[] }, /^# eval: .*\bMEAS-/m.test(text) || e.evalCases.some((c) => /^MEAS-/.test(c)));
		if (no) { found.push(e.id); if (!LAST_POINT_ON_CARD.includes(e.id)) why.push(`${e.id}: ${no} and shows its last point; give the sweep an inner study of its own`); }
	}
	assert.deepEqual(why, []);
	assert.deepEqual(LAST_POINT_ON_CARD.filter((id) => !found.includes(id)), [], 'no longer the case: take them off the list');
	const model = (inner: string) => ({ studies: [{ id: 'a', type: 'mode' }, { id: 'b', type: 'mode' }, { id: 'w', type: 'parametric', settings: { study: inner } }], results: { datasets: [{ id: 'd', type: 'solution', data: 'a' }], plots: [{ id: 'p', type: 'plot2d', data: 'd' }] } });
	assert.match(showsLastPoint(model('a'), false) ?? '', /solves 'w'/);
	assert.equal(showsLastPoint(model('b'), false), null);
});

test('the first Compute: the study of the first plot, a study or plot that was picked wins', () => {
	const solution = (id: string) => ({ id: `d_${id}`, type: 'solution', data: id }), plot = (id: string, study: string) => ({ id, type: 'plot2d', data: `d_${study}` });
	const m = { studies: [{ id: 'a', type: 'stationary' }, { id: 'b', type: 'eigen' }], results: { datasets: [solution('a'), solution('b')], plots: [plot('pb', 'b'), plot('pa', 'a')] } };
	assert.equal(studyAtOpen(m, 'a', false), 'b');
	assert.equal(studyAtOpen(m, 'b', false), null);
	assert.equal(studyAtOpen(m, 'b', true), 'b');
	assert.equal(openingPlot(m, null)?.id, 'pb');
	assert.equal(openingPlot(m, 'a')?.id, 'pa');
	assert.equal(plotStays(m, 'pa', undefined, 'a'), true);
	assert.equal(openingPlot({ ...m, results: {} }, null), null);
});

test('the tree follows the plot in view', () => {
	const m = { studies: [{ id: 'a' }, { id: 'b' }], results: { datasets: [{ id: 'da', type: 'solution', data: 'a' }, { id: 'cut', type: 'cutline', data: 'db' }, { id: 'db', type: 'solution', data: 'b' }], plots: [{ id: 'p' }, { id: 'q' }] } };
	assert.equal(nodeInView(m, 'q', 'a'), '/results/plots/1');
	// the quick view: the solution of the solved study, else the study
	assert.equal(nodeInView(m, null, null), '/results/datasets/0');
	assert.equal(nodeInView(m, null, 'b'), '/results/datasets/2');
	assert.equal(nodeInView({ studies: m.studies }, null, 'b'), '/studies/1');
	assert.equal(nodeInView(null, null, null), '');
	const free = { picked: false, typing: false };
	assert.equal(treeFollows('/params', '/results/plots/1', free), '/results/plots/1');
	assert.equal(treeFollows('/results/plots/1/items/0', '/results/plots/1', free), null);
	assert.equal(treeFollows('/results/plots/10', '/results/plots/1', free), '/results/plots/1');
	assert.equal(treeFollows('/params', '/results/plots/1', { ...free, picked: true }), null);
	assert.equal(treeFollows('/params', '/results/plots/1', { ...free, typing: true }), null);
});
