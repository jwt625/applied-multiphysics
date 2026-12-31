// SPDX-License-Identifier: GPL-3.0-or-later
// Accuracy of the models (src/lib/library/accuracy.ts, grades.ts): the rule and its scales, bounds, what counts, and
// that every listed model has an accuracy or a stated reason why not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dbSign, errorOf, isBelowUncertainty, levelOf, noCounts, worstOf, type Pair } from '../src/lib/library/accuracy.ts';
import { COMPARED_IDS, comparedOf, shownRow, type ComparedRow } from '../src/lib/library/compared.ts';
import { boundsReason, collect, errorText, gradeRecords, gradeRow, gradesOfCompared, gradesOfRecord, gradeTarget, infoText, KEEP, levelMoved, levelTags, merge, smallReason, smallText } from '../src/lib/library/grades.ts';
import { besideAccuracy, NOT_COMPARABLE, SETUP, UNGRADED } from '../src/lib/library/accuracy-notes.ts';
import { parseRecord, shown, summarize } from '../src/lib/measured/record.ts';
import { FILE as TEMPERATURES, text } from '../scripts/temperatures.ts';

registerHooks({ resolve: (s, c, next) => (/^\.\.?\//.test(s) && !/\.\w+$/.test(s) && c.parentURL?.includes('/src/lib/') ? next(`${s}.ts`, c) : next(s, c)) });
const cat = await import('../src/lib/library/catalog.ts');
const repo = new URL('../../../', import.meta.url), dir = new URL('eval/measured/', repo);
const records = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => parseRecord(readFileSync(new URL(f, dir), 'utf8')).record!);
const grades = gradeRecords(records), sums = Object.fromEntries(Object.entries(summarize(records)).map(([k, s]) => [k, { ...s, grades: grades[k] ?? null }]));
const LISTED = cat.withMeasured(cat.LISTED_ENTRIES, sums);

const pair = (simulated: number | null, reference: number | null, o: Partial<Pair> = {}): Pair => ({ simulated, reference, unit: 'V', metric: 'x', series: 's', ...o });
const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('a temperature in mK counts from the coldest surroundings, as in K', () => {
	near(errorOf(pair(48, 58, { unit: 'mK', metric: 'T_a', base: 0.02 })), -10 / 38);
	near(errorOf(pair(-3, -2, { unit: 'mK', metric: 'dT_a', base: 0.02 })), -0.5);
});

test('levels: the limits belong to the better level', () => {
	assert.deepEqual([0, 0.001, 0.0011, -0.01, 0.011, 0.1, -0.11, 5].map(levelOf), ['l3', 'l3', 'l2', 'l2', 'l1', 'l1', 'off', 'off']);
	assert.equal(levelOf(errorOf(pair(1.1, 1))!), 'l1');
	near(errorOf(pair(-1.1, -1)), -0.1);
	assert.equal(errorOf(pair(null, 1)), null);
	assert.equal(errorOf(pair(1, null)), null);
});

test('scales: temperatures count from the surroundings of the model, a reference of zero from the largest of its series, a small one from itself', () => {
	near(errorOf(pair(31, 30, { unit: 'degC', base: 293.15 })), 0.1);
	near(errorOf(pair(31, 30, { unit: 'degC' })), 1 / 30);
	near(errorOf(pair(304.15, 303.15, { unit: 'K', metric: 'T_max', base: 293.15 })), 0.1);
	// a difference of temperatures is a value like any other
	near(errorOf(pair(11, 10, { unit: 'K', metric: 'dT' })), 0.1);
	const curve = [pair(0.1, 0), pair(0.3, 0.05), pair(9, 10), pair(1, 0, { series: 'alone' })];
	near(errorOf(curve[0]!, curve), 0.01);
	near(errorOf(curve[1]!, curve), 5);
	near(errorOf(curve[2]!, curve), -0.1);
	assert.equal(errorOf(curve[3]!, curve), null);
});

test('dB: compared as power, the direction from the name of the quantity', () => {
	const db = (s: number, r: number, label: string) => errorOf(pair(s, r, { unit: 'dB', label }));
	near(db(3, 0, 'Excess loss'), 10 ** -0.3 - 1);
	near(db(3, 0, 'Coupling'), 10 ** 0.3 - 1);
	near(db(-3, -2, 'Transmission'), 10 ** -0.1 - 1);
	near(db(0.05, 0.1, 'Loss of a bend'), 10 ** 0.005 - 1);
	assert.equal(db(1, 2, 'Phase'), null);
	// a loss per length is a value like any other
	near(errorOf(pair(1.1, 1, { unit: 'dB/cm', label: 'Loss' })), 0.1);
	const seen = [...records.flatMap((r) => r.targets.map(shown)), ...COMPARED_IDS.flatMap((id) => comparedOf(id)!.rows.map(shownRow))].filter((v) => v.unit === 'dB');
	assert.ok(seen.length > 0);
	assert.deepEqual(seen.filter((v) => dbSign(v.label) === null).map((v) => v.label), []);
	const g = gradesOfCompared('si-wire-bend')[0]!;
	assert.match(g.note, /dB apart, compared as power/);
});

test('a reference smaller than its uncertainty has no level and says why; no other uncertainty changes one', () => {
	assert.equal(isBelowUncertainty(pair(1, 0.2, { uncertainty: 0.5 })), true);
	assert.equal(isBelowUncertainty(pair(1, -0.5, { uncertainty: 0.5 })), false);
	assert.equal(isBelowUncertainty(pair(1, 0.2)), false);
	// from the zero of the error: 21 degC is 1 K above the surroundings
	assert.equal(isBelowUncertainty(pair(22, 21, { unit: 'degC', base: 293.15, uncertainty: 2 })), true);
	// 0 dB is all of the power, not a small value
	assert.equal(isBelowUncertainty(pair(0.1, 0, { unit: 'dB', uncertainty: 0.1 })), false);
	const r = records.find((x) => x.sims.includes('heated-plate-thermal-stress'))!, small = r.targets.filter(smallReason);
	assert.equal(small.length, 12);
	for (const t of r.targets) assert.equal(gradeTarget(t, r.targets) === null, small.includes(t), t.id);
	assert.match(smallReason(small[0]!)!, /^the reference is smaller than its uncertainty \(-0\.1 ± 0\.5 ksi\)$/);
	assert.match(smallText(r.targets), /^12 values have no level: .*\(for example -0\.1 ± 0\.5 ksi\)$/);
	assert.equal(grades['heated-plate-thermal-stress']!.small, smallText(r.targets));
	assert.ok(cat.gradeNotes(LISTED.find((e) => e.id === 'heated-plate-thermal-stress')!).includes(smallText(r.targets)));
	assert.equal(smallText([]), '');
	for (const t of records.flatMap((x) => x.targets)) if (t.measured_unc !== null && !smallReason(t)) assert.equal(gradeTarget({ ...t, measured_unc: null }, [t])?.error, gradeTarget(t, [t])?.error, t.id);
});

test('bounds: the farther one inside, the nearer one outside, no level when they are far apart', () => {
	const row = (computed: number, bounds: [number, number], reference: number): ComparedRow => ({ case: 'x', metric: 'R', form: 'closed_form', reference, unit: 'K/W', limit: {}, gated: true, computed, bounds, label: 'R' });
	const at = (r: ComparedRow) => gradeRow('no-such-model', r, [r]);
	assert.equal(at(row(1.01, [1, 1.05], 1.05))?.level, 'l1');
	assert.equal(at(row(1.2, [1, 1.05], 1.05))?.level, 'off');
	assert.equal(at(row(1.2, [1, 1.5], 1.5)), null);
	for (const id of COMPARED_IDS) for (const r of comparedOf(id)!.rows) if (r.bounds) {
		const [lo, hi] = r.bounds, inside = r.computed >= lo && r.computed <= hi, d = (b: number) => Math.abs(r.computed - b);
		assert.equal(r.reference, (inside ? d(lo) > d(hi) : d(lo) < d(hi)) ? lo : hi, `${id} ${r.metric}`);
	}
});

test('values with a limit count, the others are stated; no level is hidden behind another', () => {
	const r = comparedOf('tfln-mzm-eo')!.rows, all = gradesOfCompared('tfln-mzm-eo'), g = collect(all)!;
	assert.equal(g.limited, true);
	const n = (c: typeof g.counts) => Object.values(c).reduce((a, b) => a + b, 0);
	assert.equal(n(g.counts), r.filter((x) => x.gated).length);
	assert.equal(n(g.info), r.filter((x) => !x.gated).length);
	assert.match(infoText(g.info), /^\d+ more for information: /);
	assert.equal(infoText(noCounts()), '');
	const free = collect(all.map((x) => ({ ...x, counts: false })))!;
	assert.deepEqual([free.limited, n(free.counts), n(free.info)], [false, r.length, 0]);
	// two sources: the one without limits does not count beside the other
	assert.deepEqual(merge(g, free)!.counts, g.counts);
	assert.equal(n(merge(free, g)!.info), n(g.info) + r.length);
	const tags = levelTags({ counts: { l3: 2, l2: 0, l1: 1, off: 3 }, max: 0.714 });
	assert.deepEqual(tags.map((t) => [t.kind, t.text]), [['l3', '0.1 % ×2'], ['l1', '10 %'], ['off', 'off 71 % ×3']]);
});

test('an absolute limit: the difference is shown, the level stays with the percentage', () => {
	const m = 'tes-chip-steady', all = gradesOfCompared(m), g = collect(all)!, pad = all.find((x) => /^Printed.*square pad/.test(x.label))!;
	assert.equal(errorText(pad), '-15.4 mK');
	assert.equal(pad.level, levelOf(pad.error));
	assert.match(pad.note, /^-670 %, which gives the level/);
	assert.equal(errorText(all.find((x) => /^Printed.*heat/.test(x.label))!), '-4.3 %');
	// both kinds in one tag, and which value each belongs to
	const tag = levelTags(g).at(-1)!;
	assert.equal(tag.text, 'off 110 %, 15.8 mK ×16');
	assert.match(tag.tip, /110 % \(Perfect joint, solid chip: heat into the sensor\) and 15\.8 mK \(Printed joint, open chip: absorber minus sensor\)$/);
	// two sources: a percentage of one stays beside a difference of the other
	const other = collect([{ ...pad, diff: undefined, label: 'x', error: 9, level: 'off' as const }])!;
	assert.equal(levelTags(merge(g, other)!).at(-1)!.text, 'off 900 %, 15.8 mK ×17');
	assert.equal(other.offs, undefined);
	// units that stand in the label are kept apart
	const wheel = LISTED.find((e) => e.id === 'railway-wheel-hot-rim')!.grades!;
	assert.deepEqual(wheel.offs!.map((o) => o.unit).sort(), ['in', 'psi']);
	// every value that a tag names is named on the card
	for (const e of LISTED) for (const o of e.grades?.offs ?? []) assert.ok(e.grades!.worst.some((w) => w.label === o.label) || cat.gradeNotes(e).some((t) => t.endsWith(o.label)), `${e.id}: ${o.label}`);
	// a limit in percent, a range and a value without a counted limit stay in percent
	for (const r of records) for (const t of r.targets) if (/%|\d to \d/.test(shown(t).limit)) assert.equal(gradeTarget(t, r.targets)?.diff, undefined, t.id);
	for (const id of COMPARED_IDS) for (const r of comparedOf(id)!.rows) if (!r.gated || r.limit.rel !== undefined) assert.equal(gradeRow(id, r, [r])?.diff, undefined, `${id} ${r.metric}`);
});

test('a point solved with clamped and unclamped constants is one value, the worse', () => {
	const r = records.find((x) => x.sims.includes('visible-ln-mzm-oxide-gap'))!, g = gradesOfRecord(r, 'visible-ln-mzm-oxide-gap');
	assert.equal(g.length, r.targets.length / 2);
	for (const x of g) {
		const two = r.targets.map((t) => gradeTarget(t, r.targets)!).filter((y) => y.label === x.label && y.reference === x.reference);
		assert.ok(two.every((y) => Math.abs(y.error) <= Math.abs(x.error)), x.label);
	}
});

const gradesOfRows = (id: string) => { const rows = comparedOf(id)!.rows; return rows.map((r) => gradeRow(id, r, rows)).filter((g) => g !== null); };
test('one result compared twice is one value, the one further off', () => {
	for (const [id, n] of [['tfln-rib-air', 3], ['tfln-rib-oxide', 3], ['anti-reflection-quarter-wave-layer', 1], ['anti-reflection-glass-wedges', 1]] as const) {
		const g = gradesOfCompared(id);
		assert.equal(g.length, n, id);
		assert.equal(Math.max(...g.map((x) => Math.abs(x.error))), Math.max(...gradesOfRows(id).map((x) => Math.abs(x.error))), id);
	}
	for (const id of COMPARED_IDS) { const all = gradesOfRows(id), g = gradesOfCompared(id); if (all.length) assert.equal(collect(g)!.max, collect(all)!.max, `${id}: the largest error stays`); }
});

test('a zero that the model assumes has no accuracy, a computed zero has one', () => {
	const of = (sim: string) => { const r = records.find((x) => x.sims.includes(sim))!; return r.targets.filter((t) => t.simulated === 0).map((t) => gradeTarget(t, r.targets)); };
	assert.deepEqual(of('pin-loaded-reinforced-hole'), [null, null]);
	const zero = of('inp-multimode-coupler-overlap');
	assert.ok(zero.length > 0 && zero.every((g) => g !== null));
});

test('every listed model has an accuracy, or a reason of its own why not', () => {
	const bad: string[] = [], listed = new Set(LISTED.map((e) => e.id));
	for (const e of LISTED) {
		const t = cat.resultTag(e);
		if (e.grades) {
			if (UNGRADED[e.id]) bad.push(`${e.id}: graded, but a reason why not is stated`);
			if (t.kind !== worstOf(e.grades.counts) || t.tags.length !== Object.values(e.grades.counts).filter(Boolean).length) bad.push(`${e.id}: ${t.text} does not show every level`);
			const only = !!e.grades.unpublished && !gradesOfCompared(e.id).length;
			if (only ? e.grades.worst.length || e.grades.max : !e.grades.worst.length || e.grades.worst.length > KEEP || Math.abs(e.grades.worst[0]!.error) !== e.grades.max) bad.push(`${e.id}: values furthest off`);
		} else if (e.types?.includes('solver')) {
			// rebuilt, comparison not finished or not possible: shown as such
			if (t.text !== (NOT_COMPARABLE.has(e.id) ? 'no result to compare with' : 'comparison not finished')) bad.push(`${e.id}: ${t.text}`);
		} else if (!UNGRADED[e.id] && !boundsReason(e.id)) bad.push(`${e.id}: no accuracy and no reason (library/accuracy-notes.ts)`);
	}
	for (const id of [...Object.keys(SETUP), ...Object.keys(UNGRADED)]) if (!listed.has(id)) bad.push(`${id}: noted but not listed`);
	for (const x of [...LISTED.flatMap((e) => besideAccuracy(e.id)), ...Object.values(UNGRADED)]) if (/\b[A-Z]{2,4}-\d{2}|DevLog|\.$/.test(x)) bad.push(`text: ${x}`);
	assert.deepEqual(bad, []);
});

test('a value that moves into another level is noticed', () => {
	const r = comparedOf('coax-line')!.rows[0]!, x = { case: r.case, metric: r.metric, reference: r.reference };
	assert.equal(levelMoved('coax-line', { ...x, value: r.computed }), null);
	assert.match(levelMoved('coax-line', { ...x, value: 1.5 * r.reference })!, /accuracy \+50 % \(> 10 %\), recorded/);
});

test('the surrounding temperatures are those of the model files', () => assert.equal(readFileSync(TEMPERATURES, 'utf8'), text(), 'run: node scripts/temperatures.ts'));

test('comparisons written for the library: a source each, no limit, the model exists', () => {
	for (const id of COMPARED_IDS) for (const r of comparedOf(id)!.rows) if (r.case.startsWith('LIB-')) {
		assert.ok(r.label && r.source && !r.gated, `${id} ${r.metric}`);
		assert.ok(existsSync(new URL(`sims/${id}.yaml`, repo)), id);
	}
});
