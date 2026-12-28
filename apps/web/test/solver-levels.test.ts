// SPDX-License-Identifier: GPL-3.0-or-later
// Models compared with another solver whose values are not published (src/lib/library/solver-levels.json, DevLog-091):
// the tracked file holds names, levels and numbers of points, and nothing from which a value could be worked out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS, totalOf, worstOf, noCounts, type Level } from '../src/lib/library/accuracy.ts';
import { gradesOf, levelTags } from '../src/lib/library/grades.ts';
import { pointsText, SOLVER_LEVEL_IDS, solverLevelsOf, type SolverMetric } from '../src/lib/library/solver-levels.ts';

const data = JSON.parse(readFileSync(new URL('../src/lib/library/solver-levels.json', import.meta.url), 'utf8')) as Record<string, Record<string, unknown>>;
const levels = LEVELS.map((l) => l.id as string);
const POINTS = ['points', 'frequencies', 'angles and wavelengths', 'oxide thicknesses', 'arms', 'directions of the wave', 'shapes', 'shapes and wavelengths', 'waves', 'phases', 'resonances', 'parts', 'planes', 'notches'];

test('the tracked file holds only allowed fields, levels and numbers of points', () => {
	const words = (id: string, t: unknown) => { assert.equal(typeof t, 'string', id); assert.doesNotMatch(t as string, /\d|%|\.mph|\bdB\b|[\\/]|\.$/, `${id}: ${t}`); };
	const only = (id: string, o: object, keys: string[]) => assert.deepEqual(Object.keys(o).filter((k) => !keys.includes(k)), [], id);
	for (const [id, m] of Object.entries(data)) {
		only(id, m, ['date', 'setup', 'metrics', 'left_out']);
		assert.match(m.date as string, /^\d{4}-\d{2}-\d{2}$/);
		if ('setup' in m) words(id, m.setup);
		for (const x of (m.left_out ?? []) as string[]) words(id, x);
		const metrics = m.metrics as Array<SolverMetric & Record<string, unknown>>, counted = metrics.filter((x) => !x.info);
		assert.ok(metrics.length === 0 ? m.setup : counted.length > 0 && counted.length <= 6, `${id}: one to six quantities that count`);
		assert.equal(new Set(metrics.map((x) => x.name)).size, metrics.length, id);
		for (const x of metrics) {
			only(id, x, ['name', 'level', 'of', 'points', 'info', 'cause']);
			words(id, x.name);
			assert.ok(levels.includes(x.level), id);
			if (x.cause !== undefined) words(id, x.cause);
			assert.equal(x.cause !== undefined, x.level === 'off', `${id}, ${x.name}: a cause where it is worse than 10 %, and only there`);
			if (x.info !== undefined) assert.equal(x.info, true);
			if (!x.points) { assert.equal(x.of, undefined); continue; }
			assert.ok(POINTS.includes(x.of!), `${id}: ${x.of}`);
			for (const [k, n] of Object.entries(x.points)) assert.ok(levels.includes(k) && Number.isInteger(n) && n > 0, id);
			assert.equal(worstOf({ ...noCounts(), ...x.points }), x.level, `${id}, ${x.name}`);
			assert.ok(totalOf({ ...noCounts(), ...x.points }) > 1, id);
		}
	}
});

test('tags of these models state a level, never an error', () => {
	for (const id of SOLVER_LEVEL_IDS) {
		const g = gradesOf(id), m = solverLevelsOf(id)!;
		if (!m.metrics.length) continue;
		assert.equal(totalOf(g!.unpublished!), m.metrics.filter((x) => !x.info).length, id);
		if (g!.unpublished!.off) assert.match(levelTags(g!).at(-1)!.text, /^> 10 %/, id);
	}
	const tags = levelTags({ counts: { l3: 0, l2: 1, l1: 0, off: 2 }, max: 0.4, unpublished: { ...noCounts(), off: 1 } });
	assert.deepEqual(tags.map((t) => [t.text, t.tip]), [['1 %', '1 value within 1 % of the reference'], ['> 10 % ×2', '2 values more than 10 % from the reference']]);
});

test('points in words', () => {
	const m = (points: Partial<Record<Level, number>>, level: Level): SolverMetric => ({ name: 'x', level, of: 'frequencies', points });
	assert.equal(pointsText(m({ l1: 9, off: 1 }, 'off')), '9 of 10 frequencies within 10 %, 1 worse than 10 %');
	assert.equal(pointsText(m({ l3: 4 }, 'l3')), 'All 4 frequencies within 0.1 %');
	assert.equal(pointsText(m({ l1: 2 }, 'l1')), 'Both frequencies within 10 %');
	assert.equal(pointsText({ name: 'x', level: 'l3' }), '');
});
