// SPDX-License-Identifier: GPL-3.0-or-later
// Writes src/lib/library/solver-levels.json: levels of the models compared with another solver whose values are not
// published (DevLog-091, last section). Input is a local file that is never tracked:
//   node scripts/solver-levels.ts <levels.json>
//   { models: { <sims id>: { date, setup, left_out, metrics: [{ name, of, info, cause, pairs: [[reference, value]] | errors: [relative] }] } } }
// Same rule as everywhere: error = |value - reference| / |reference|, level of the point furthest off (accuracy.ts).
// Only words, levels and numbers of points leave this script.
import { readFileSync, writeFileSync } from 'node:fs';
import { countLevels, errorOf, levelOf, worstOf } from '../src/lib/library/accuracy.ts';

interface Metric { name: string; of?: string; info?: boolean; cause?: string | null; pairs?: [number, number][]; errors?: number[] }
interface Model { date: string; setup?: string; left_out?: string[]; metrics: Metric[] }
const from = process.argv[2];
if (!from) { console.error('usage: node scripts/solver-levels.ts <levels.json>'); process.exit(2); }
const { models } = JSON.parse(readFileSync(from, 'utf8')) as { models: Record<string, Model> };

function metric(id: string, m: Metric) {
	const errors = m.errors ?? m.pairs!.map(([reference, simulated]) => errorOf({ simulated, reference, unit: '', metric: m.name, series: '' }));
	if (!errors.length || errors.some((e) => e === null || !Number.isFinite(e))) throw new Error(`${id}, ${m.name}: a point without an error`);
	const points = countLevels(errors.map((e) => levelOf(e!))), level = worstOf(points)!;
	if (level === 'off' && !m.cause) throw new Error(`${id}, ${m.name}: worse than 10 % and no cause stated`);
	return { name: m.name, level, ...(errors.length > 1 ? { of: m.of, points: Object.fromEntries(Object.entries(points).filter(([, n]) => n)) } : {}), ...(m.info ? { info: true } : {}), ...(level === 'off' ? { cause: m.cause } : {}) };
}
const out = Object.fromEntries(Object.entries(models).map(([id, m]) => [id, { date: m.date, ...(m.setup ? { setup: m.setup } : {}), metrics: m.metrics.map((x) => metric(id, x)), ...(m.left_out?.length ? { left_out: m.left_out } : {}) }]));
const file = new URL('../src/lib/library/solver-levels.json', import.meta.url);
writeFileSync(file, `${JSON.stringify(out, null, '\t')}\n`);
console.log(`${Object.keys(out).length} models, ${Object.values(out).reduce((n, m) => n + m.metrics.length, 0)} quantities`);
