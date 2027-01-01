// SPDX-License-Identifier: GPL-3.0-or-later
// Writes src/lib/library/temperatures.json: the temperature of the surroundings of every model that has a compared
// absolute temperature, read from the model file. It is the zero that the accuracy of such a value counts from.
// The lowest of what the model states: air or room of a convection or radiation condition, fixed temperature, start. Usage: node scripts/temperatures.ts [--check]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { classifyString, parseYaml, units } from '@amp/spec';
import { isTemperature } from '../src/lib/library/accuracy.ts';
import type { ComparedModel } from '../src/lib/library/compared.ts';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export const FILE = at('../src/lib/library/temperatures.json');
export interface Base { K: number; what: 'air' | 'cold side' | 'start' }
type Obj = Record<string, unknown>;
const toK = (v: number, unit: string): number => { const u = units.parseUnit(unit); return v * u.factor + (u.offset ?? 0); };

/** Value in K of "300 K", {value, unit} or a parameter name; null for anything else (a formula, a field). */
function kelvin(v: unknown, params: Obj, depth = 0): number | null {
	if (depth > 5 || v === undefined || v === null) return null;
	if (typeof v === 'object') { const o = v as Obj; return typeof o.value === 'number' ? toK(o.value, String(o.unit ?? 'K')) : kelvin(o.value, params, depth + 1); }
	if (typeof v === 'number') return v;
	const c = classifyString(String(v));
	return c.kind === 'literal' ? toK(c.value, c.unit) : kelvin(params[String(v).trim()], params, depth + 1);
}
export function baseOf(model: unknown): Base | null {
	const m = model as { params?: Obj; physics?: Array<{ type?: string; settings?: Obj; bcs?: Array<{ type?: string; settings?: Obj }> }> }, p = m.params ?? {};
	const heat = (m.physics ?? []).filter((x) => x.type === 'heat'), bcs = heat.flatMap((x) => x.bcs ?? []);
	const lowest = (vs: unknown[]) => { const n = vs.map((v) => kelvin(v, p)).filter((x): x is number => x !== null); return n.length ? Math.min(...n) : null; };
	const air = lowest(bcs.flatMap((b) => [b.settings?.T_ext, b.settings?.T_amb])), side = lowest(bcs.filter((b) => b.type === 'temperature').map((b) => b.settings?.T)), start = lowest(heat.map((x) => x.settings?.T0));
	// below the boiling point of nitrogen, 77 K, the surroundings are a cryostat
	const all = ([[air !== null && air < 77 ? 'cold side' : 'air', air], ['cold side', side], ['start', start]] as const).flatMap(([what, K]) => (K === null ? [] : [{ K, what }]));
	return all.sort((a, b) => a.K - b.K)[0] ?? null;
}
export function build(): Record<string, Base> {
	const ids = new Set<string>(), repo = at('../../..');
	for (const [id, m] of Object.entries(JSON.parse(readFileSync(at('../src/lib/library/compared.json'), 'utf8')) as Record<string, ComparedModel>)) if (m.rows.some(isTemperature)) ids.add(id);
	for (const f of readdirSync(`${repo}/eval/measured`)) for (const t of (JSON.parse(readFileSync(`${repo}/eval/measured/${f}`, 'utf8')) as { targets: Array<{ sim: string | null; unit: string; id: string }> }).targets) if (t.sim && isTemperature({ unit: t.unit, metric: t.id })) ids.add(t.sim);
	return Object.fromEntries([...ids].sort().flatMap((id) => { const b = baseOf(parseYaml(readFileSync(`${repo}/sims/${id}.yaml`, 'utf8')).data); return b ? [[id, b]] : []; }));
}
export const text = (): string => `${JSON.stringify(build(), null, '\t')}\n`;
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	if (process.argv[2] === '--check') process.exit(readFileSync(FILE, 'utf8') === text() ? 0 : 1);
	writeFileSync(FILE, text());
	console.log(text());
}
