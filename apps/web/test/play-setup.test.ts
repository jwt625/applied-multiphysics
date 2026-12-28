// SPDX-License-Identifier: GPL-3.0-or-later
// Play views (DevLog-096): conditions in words, choices and presets as patches, solved plates and cavities against
// closed formulas, names of modes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { activeData, applyPatch, parseSpecText, resolveParams, validateSpec } from '@amp/spec';
import { physicsRegistry, prepareRun, runStudy } from '@amp/physics';
import { decodeShare, encodeShare, jsonEq } from '../src/lib/state/diff.ts';
import { conditionsOf, edgeTags, outlineOf } from '../src/lib/play/conditions.ts';
import { axisField, changedOf, choicesOf, editPatch, heatByCondition, jumps, loopsOf, nameOf, paramsInUse, presetPatch, SETUP, type Data, type Now, type Setup } from '../src/lib/play/setup.ts';
import { HANDLES } from '../src/lib/play/heroes.ts';
import { interpolate, locatePoints } from '@amp/post';
import { cavityChart, cavityF, holeHoop, holePeakSxx, loopsBz, singleModeWidth } from '../src/lib/play/closed.ts';

const reg = physicsRegistry();
const FILE: Record<string, string> = { 'cylinder-cavity': 'cylinder-cavity-axisym' };
const load = (id: string) => parseSpecText(readFileSync(new URL(`../../../sims/${FILE[id] ?? id}.yaml`, import.meta.url), 'utf8'), reg).data as unknown as Data;
const apply = (d: Data, p: ReturnType<typeof presetPatch>) => applyPatch(d, p).doc as Data;
const paramsOf = (d: Data) => { const r = validateSpec(structuredClone(d), reg); assert.ok(r.ok, JSON.stringify(r.issues)); return resolveParams(d.params).info; };
async function solve(d: Data, hFactor = 1) {
	const spec = activeData(d) as unknown as { studies: Array<{ id: string; physics: string[] }> }, st = spec.studies[0]!;
	const prep = await prepareRun({ spec: spec as never, physicsId: st.physics[0]!, studyId: st.id, hFactor });
	return { mesh: prep.mesh, sol: await runStudy(prep, {}) };
}
async function now(s: Setup, d: Data, original: Data, hFactor = 1): Promise<Now> {
	const params = paramsOf(d), r = await solve(d, hFactor), base = { data: d, params, changed: changedOf(s, d, original), sol: r.sol, mesh: r.mesh, step: 0, kase: null };
	return { ...base, modes: s.modes?.(base) ?? [] };
}
const preset = (s: Setup, original: Data, name: string) => apply(original, presetPatch(original, original, s, s.presets.find((p) => p.name === name)!));

test('every preset and every choice gives a valid model, and the first preset is the model file', () => {
	for (const [id, s] of Object.entries(SETUP)) {
		const o = load(id);
		assert.deepEqual(presetPatch(o, o, s, s.presets[0]!), [], `${id}: the first preset is the model as it is`);
		assert.equal(new Set(s.presets.map((p) => p.name)).size, s.presets.length);
		for (const p of s.presets) {
			const d = apply(o, presetPatch(o, o, s, p));
			paramsOf(d);
			for (const k of Object.keys(p.values ?? {})) { const def = d.params[k] as { value: number; range?: [number, number] }; assert.ok(def.range && def.value >= def.range[0] && def.value <= def.range[1], `${id}, ${p.name}: ${k} = ${def.value} is inside its slider`); }
			for (const [c, v] of Object.entries(p.choices ?? {})) assert.equal(choicesOf(s).find((x) => x.id === c)!.get(d), v);
			assert.ok(jsonEq(apply(d, presetPatch(d, o, s, s.presets[0]!)), o), `${id}: back from ${p.name}`);
			assert.ok(jsonEq(apply(o, decodeShare(encodeShare(presetPatch(o, o, s, p)))), d), `${id}: ${p.name} through a link`);
		}
		for (const c of choicesOf(s)) for (const op of c.options) { const d = apply(o, editPatch(o, (x) => c.set(x, op.id))); assert.equal(c.get(d), op.id); paramsOf(d); }
		// every parameter that is offered exists and has a plain name of its own
		const names = [...new Set([...s.groups.flatMap((g) => g.params ?? []), ...s.advanced])].map((k) => { assert.ok(k in o.params, `${id}: ${k}`); return nameOf(o, k); });
		assert.equal(new Set(names).size, names.length, `${id}: ${names.join(', ')}`);
		assert.deepEqual(changedOf(s, o, o), []);
	}
});

test('the conditions are those that are on, with their present values', () => {
	const o = load('heat-plate-fin'), s = SETUP['heat-plate-fin']!;
	const text = (d: Data) => conditionsOf(d, paramsOf(d)).map((c) => `${c.where}: ${c.short}`);
	assert.deepEqual(text(o), ['Bottom edge: 100 °C', 'Right edge: air 0 °C, h 750 W/(m²·K)', 'Top edge: air 0 °C, h 750 W/(m²·K)', 'Left edge: insulated']);
	const d = apply(o, editPatch(o, (x) => { choicesOf(s)[0]!.set(x, 'air'); (x.params.h_bottom as { value: number }).value = 0; choicesOf(s)[1]!.set(x, 'on'); }));
	assert.deepEqual(text(d).filter((t) => /ottom/.test(t) || /eater/.test(t)), ['Bottom edge: insulated (h = 0)', 'Bottom heater: heater 100 °C']);
	assert.ok(paramsInUse(s, d).includes('T_hot') && !paramsInUse(s, o).includes('T_hot'));
	assert.deepEqual(conditionsOf(load('helmholtz-coil'), paramsOf(load('helmholtz-coil'))).filter((c) => c.short).map((c) => c.short), ['1 A', '1 A']);
});

test('plate: marks lie on their edges, also on the edge that is split', async () => {
	const s = SETUP['heat-plate-fin']!, o = load('heat-plate-fin'), d = preset(s, o, 'Hot patch'), { mesh } = await solve(d), list = conditionsOf(d, paramsOf(d)), tags = edgeTags(mesh, list);
	assert.deepEqual(tags.map((t) => t.side).sort(), ['b', 'b', 'l', 'r', 't']);
	assert.equal(outlineOf(mesh, list.find((c) => c.id === 'patch_fixed')!.select).length, 1);
	assert.equal(outlineOf(mesh, list.find((c) => c.id === 'bottom_none')!.select).length, 2);
	assert.equal(outlineOf(mesh, ['bnd:plate.bottom']).length, 3);
});

test('plate: as much heat goes in as comes out, for every preset', async () => {
	const s = SETUP['heat-plate-fin']!, o = load('heat-plate-fin');
	for (const p of s.presets) {
		const d = apply(o, presetPatch(o, o, s, p)), n = await now(s, d, o), heat = heatByCondition(n), into = heat.reduce((a, h) => a + Math.max(0, h.P), 0), sum = heat.reduce((a, h) => a + h.P, 0);
		assert.equal(s.problem!(n), '');
		assert.ok(into > 1 && Math.abs(sum) < 1e-9 * into, `${p.name}: in ${into} W/m, left over ${sum} W/m`);
		assert.equal(jumps(n).length, p.name === 'Three cold, one hot' ? 2 : 0, p.name);
		assert.equal(!!s.note!(n), p.name === 'Three cold, one hot');
	}
});

test('plate: three cold edges and a hot one against the series, away from the two singular corners', async () => {
	const s = SETUP['heat-plate-fin']!, o = load('heat-plate-fin'), { mesh, sol } = await solve(preset(s, o, 'Three cold, one hot'));
	const T = sol.fields.find((f) => f.name === 'T')!.data, W = 0.6, H = 1;
	// T = sum over odd n of 4 T0 / (n pi) sin(n pi x / W) sinh(n pi (H - y) / W) / sinh(n pi H / W)
	const exact = (x: number, y: number) => { let v = 0; for (let n = 1; n < 400; n += 2) { const k = (n * Math.PI) / W; v += (400 / (n * Math.PI)) * Math.sin(k * x) * Math.exp(-k * y) * ((1 - Math.exp(-2 * k * (H - y))) / (1 - Math.exp(-2 * k * H))); } return v; };
	let worst = 0, seen = 0;
	for (let i = 0; i < T.length; i++) {
		const x = mesh.nodes[2 * i]!, y = mesh.nodes[2 * i + 1]!;
		if (y < 0.05 || Math.min(Math.hypot(x, y), Math.hypot(W - x, y)) < 0.15) continue;
		seen++; worst = Math.max(worst, Math.abs(T[i]! - 273.15 - exact(x, y)));
	}
	assert.ok(seen > 1000 && worst < 1e-3, `largest difference ${worst} K at ${seen} nodes`);
});

test('plate: hot and cold side is a straight line with k (T1 - T2) H / W', async () => {
	const s = SETUP['heat-plate-fin']!, o = load('heat-plate-fin'), n = await now(s, preset(s, o, 'Hot and cold side'), o);
	const q = (52 * 100 * 1) / 0.6;
	for (const h of heatByCondition(n)) assert.ok(Math.abs(Math.abs(h.P) - q) < 1e-6 * q, `${h.where}: ${h.P}`);
});

// ---- heaters on the edges (DevLog-096)
const plate = SETUP['heat-plate-fin']!, plateFile = load('heat-plate-fin');
const SIDES = ['bottom', 'right', 'top', 'left'] as const, KIND = ['fixed', 'air', 'none'] as const;
const tail = (e: string) => (e === 'bottom' ? '' : `_${e}`);
/** The plate with a condition on every edge, heaters on some, and values. */
const heated = (kinds: readonly string[], on: readonly string[], values: Record<string, number> = {}) => apply(plateFile, editPatch(plateFile, (d) => {
	const c = new Map(choicesOf(plate).map((x) => [x.id, x]));
	SIDES.forEach((e, i) => { c.get(e)!.set(d, kinds[i]!); c.get(`heater_${e}`)!.set(d, on.includes(e) ? 'on' : 'off'); });
	for (const [k, v] of Object.entries(values)) (d.params[k] as { value: number }).value = v;
}));
const same = (k: string) => [k, k, k, k], subsets = Array.from({ length: 16 }, (_, m) => SIDES.filter((_e, i) => m & (1 << i)));

test('heaters: every combination of the four with every condition of the edges is a valid model, and goes back', () => {
	let n = 0;
	for (let q = 0; q < 81; q++) for (const on of subsets) {
		const kinds = [0, 1, 2, 3].map((i) => KIND[Math.floor(q / 3 ** i) % 3]!), d = heated(kinds, on), v = validateSpec(structuredClone(d), reg);
		assert.ok(v.ok, `${kinds} ${on}: ${JSON.stringify(v.issues)}`);
		const c = choicesOf(plate);
		SIDES.forEach((e, i) => { assert.equal(c.find((x) => x.id === e)!.get(d), kinds[i]); assert.equal(c.find((x) => x.id === `heater_${e}`)!.get(d), on.includes(e) ? 'on' : 'off'); });
		assert.ok(jsonEq(apply(plateFile, decodeShare(encodeShare(editPatch(plateFile, (x) => Object.assign(x, structuredClone(d)))))), d), 'through a link');
		assert.ok(jsonEq(apply(d, presetPatch(d, plateFile, plate, plate.presets[0]!)), plateFile));
		n++;
	}
	assert.equal(n, 1296);
});

test('heaters: heat in = heat out for each edge, for all four and for every set of them, with every condition beside them', async () => {
	for (const kind of KIND) for (const on of subsets) {
		if (kind === 'none' && !on.length) continue;
		const d = heated(same(kind), on, { T_hot: 150, T_hot_right: 60, T_hot_top: 110, T_hot_left: 80, T_bottom: 0, h_right: 100, x_hot_top: 0.01, w_hot_top: 0.98, x_hot_left: 0.6, w_hot_left: 0.98 });
		const n = await now(plate, d, plateFile, 2), heat = heatByCondition(n), into = heat.reduce((a, h) => a + Math.max(0, h.P), 0), sum = heat.reduce((a, h) => a + h.P, 0), what = `${kind}, heaters ${on.join(' ')}`;
		// one heater in an insulated plate has nowhere to send its heat
		const alone = kind === 'none' && on.length === 1;
		for (const e of on) assert.ok(alone || heat.some((h) => h.where === `${e[0]!.toUpperCase()}${e.slice(1)} heater` && Math.abs(h.P) > 1), `${what}: ${e} has heat`);
		if (alone) assert.ok(into < 1e-6, `${what}: ${into} W/m`);
		else if (on.length) assert.ok(into > 1 && Math.abs(sum) < 1e-9 * into, `${what}: in ${into}, left over ${sum} W/m`);
		// neither two heaters nor a heater and another edge touch; an edge held at another temperature touches its own heater
		assert.equal(jumps(n).length, kind === 'fixed' ? on.length : 0, what);
	}
});

test('heaters: no slider and no handle brings one to a corner, and the panel shows the length in use', () => {
	for (const e of SIDES) for (const a of [0.01, 0.05, 0.3, 0.9, 0.94]) for (const w of [0.05, 0.4, 0.98]) {
		const s = tail(e), p = paramsOf(heated(same('none'), [e], { [`x_hot${s}`]: a, [`w_hot${s}`]: w })), from = p.get(`x_from${s}`)!.si, end = p.get(`x_end${s}`)!.si;
		assert.ok(from >= 0.05 - 1e-12 && end <= 0.95 + 1e-12 && end - from >= 0.05 - 1e-9, `${e} ${a} ${w}: ${from} to ${end}`);
		const u = plate.used!(p), x = u[`x_hot${s}`]!, l = u[`w_hot${s}`]!;
		assert.ok(Math.abs(x.value - from) < 1e-6 && Math.abs(x.value + l.value - end) < 1e-6);
		for (const q of [x, l]) assert.ok(q.span[0] <= q.value + 1e-9 && q.value <= q.span[1] + 1e-9, `${e} ${a} ${w}: ${q.value} in ${q.span}`);
		if (a >= 0.05 && a + w <= 0.95) assert.ok(Math.abs(x.value - a) < 1e-9 && Math.abs(l.value - w) < 1e-9, 'away from the corners nothing is limited');
		for (const h of HANDLES['heat-plate-fin']!.filter((q) => q.id === `start_${e}` || q.id === `end_${e}`)) for (const to of [-1, 0, 0.5, 1, 3]) {
			const v = h.set(to * p.get('Lx')!.si, to * p.get('Ly')!.si, p), q = paramsOf(heated(same('none'), [e], { [`x_hot${s}`]: a, [`w_hot${s}`]: w, ...v }));
			assert.ok(q.get(`x_from${s}`)!.si >= 0.05 - 1e-12 && q.get(`x_end${s}`)!.si <= 0.95 + 1e-12);
			assert.ok(Math.abs(q.get(`x_from${s}`)!.si - (v[`x_hot${s}`] ?? from)) < 1e-9 && Math.abs(q.get(`x_end${s}`)!.si - q.get(`x_from${s}`)!.si - v[`w_hot${s}`]!) < 1e-9, 'what the handle writes is what is used');
			assert.ok(h.at(q, (id) => id === `heater_${e}`) && !h.at(q, () => false));
		}
	}
});

test('heaters: the same one on another edge of a square plate gives the turned or mirrored field', async () => {
	const pts: number[][] = [];
	for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) pts.push([i / 10, j / 10]);
	const field = async (e: string, start: number) => {
		const s = tail(e), { mesh, sol } = await solve(heated(same('air'), [e], { Lx: 1, Ly: 1, [`T_hot${s}`]: 150, [`x_hot${s}`]: start, [`w_hot${s}`]: 0.3, ...Object.fromEntries(SIDES.flatMap((q) => [[`h_${q}`, 100], [`Tair_${q}`, 20]])) }));
		return (at: number[][]) => interpolate(sol.fields.find((f) => f.name === 'T')!, locatePoints(mesh, at)).values;
	};
	const base = (await field('bottom', 0.2))(pts);
	// where a point of the plate with the bottom heater lies in the other plate
	const cases: Array<[string, number, (x: number, y: number) => number[]]> = [['top', 0.2, (x, y) => [x, 1 - y]], ['right', 0.2, (x, y) => [1 - y, x]], ['left', 0.5, (x, y) => [y, 1 - x]], ['left', 0.2, (x, y) => [y, x]]];
	for (const [e, start, to] of cases) {
		const T = (await field(e, start))(pts.map(([x, y]) => to(x!, y!))), worst = Math.max(...pts.map((_, i) => Math.abs(T[i]! - base[i]!)));
		assert.ok(worst < 0.15, `${e} from ${start}: ${worst} K`);
	}
	assert.ok(Math.max(...base) - Math.min(...base) > 40);
});

test('heaters: links made with the first version of the heated part keep their meaning', () => {
	// link of 0.2.15: heated part of the bottom edge on, edge insulated, start 0.2, length 0.5, 150 °C
	const old = decodeShare('W3sib3AiOiJyZXBsYWNlIiwicGF0aCI6Ii9wYXJhbXMveF9ob3QvdmFsdWUiLCJ2YWx1ZSI6MC4yfSx7Im9wIjoicmVwbGFjZSIsInBhdGgiOiIvcGFyYW1zL3dfaG90L3ZhbHVlIiwidmFsdWUiOjAuNX0seyJvcCI6InJlcGxhY2UiLCJwYXRoIjoiL3BhcmFtcy9UX2hvdC92YWx1ZSIsInZhbHVlIjoxNTB9LHsib3AiOiJyZW1vdmUiLCJwYXRoIjoiL2dlb21ldHJ5L2ZlYXR1cmVzLzEvZW5hYmxlZCJ9LHsib3AiOiJyZXBsYWNlIiwicGF0aCI6Ii9waHlzaWNzLzAvYmNzLzAvc2VsZWN0IiwidmFsdWUiOlsiYm5kOnBsYXRlLmJvdHRvbSMxIiwiYm5kOnBsYXRlLmJvdHRvbSMzIl19LHsib3AiOiJhZGQiLCJwYXRoIjoiL3BoeXNpY3MvMC9iY3MvMC9lbmFibGVkIiwidmFsdWUiOmZhbHNlfSx7Im9wIjoicmVwbGFjZSIsInBhdGgiOiIvcGh5c2ljcy8wL2Jjcy8xL3NlbGVjdCIsInZhbHVlIjpbImJuZDpwbGF0ZS5ib3R0b20jMSIsImJuZDpwbGF0ZS5ib3R0b20jMyJdfSx7Im9wIjoicmVtb3ZlIiwicGF0aCI6Ii9waHlzaWNzLzAvYmNzLzIvZW5hYmxlZCJ9LHsib3AiOiJyZXBsYWNlIiwicGF0aCI6Ii9waHlzaWNzLzAvYmNzLzIvc2VsZWN0IiwidmFsdWUiOlsiYm5kOnBsYXRlLmJvdHRvbSMxIiwiYm5kOnBsYXRlLmJvdHRvbSMzIl19LHsib3AiOiJyZW1vdmUiLCJwYXRoIjoiL3BoeXNpY3MvMC9iY3MvMTIvZW5hYmxlZCJ9XQ');
	const d = apply(plateFile, old), p = paramsOf(d);
	assert.ok(jsonEq(d, heated(['none', 'air', 'air', 'none'], ['bottom'], { x_hot: 0.2, w_hot: 0.5, T_hot: 150 })));
	assert.deepEqual([p.get('x_from')!.si, p.get('x_end')!.si], [0.2, 0.7]);
	// the ends of the old ranges still open
	for (const v of [{ x_hot: 0.01, w_hot: 0.98 }, { x_hot: 0.94, w_hot: 0.05 }]) paramsOf(heated(same('air'), ['bottom'], v));
});

test('plate: nothing sets the temperature: said in words', () => {
	const s = SETUP['heat-plate-fin']!, o = load('heat-plate-fin'), all = (kind: string, more: (d: Data) => void = () => {}) => { const d = apply(o, editPatch(o, (x) => { for (const c of choicesOf(s)) if (!c.id.startsWith('heater')) c.set(x, kind); more(x); })); return s.problem!({ data: d, params: paramsOf(d) }); };
	assert.match(all('none'), /Nothing sets the temperature/);
	assert.match(all('air', (d) => { for (const e of ['bottom', 'right', 'top', 'left']) (d.params[`h_${e}`] as { value: number }).value = 0; }), /Nothing sets/);
	assert.equal(all('air'), '');
	assert.equal(all('none', (d) => choicesOf(s).find((c) => c.id === 'heater_bottom')!.set(d, 'on')), '');
});

test('cavity: every solved mode has its name and frequency from the formula at six heights, through the crossings', async () => {
	const s = SETUP['cylinder-cavity']!, o = load('cylinder-cavity'), a = 0.0274, place: number[] = [];
	for (const d of [2, 2.74, 5.48, 5.564, 7, 9]) {
		const m = apply(o, editPatch(o, (x) => { (x.params.d as { value: number }).value = d; })), n = await now(s, m, o, 0.5), f = Array.from(n.sol!.steps!.values);
		assert.equal(n.modes.length, 18);
		n.modes.forEach((q, i) => { assert.ok(q?.f, `d ${d}: mode ${i} at ${f[i]} Hz has no name`); assert.ok(Math.abs(q.f! - f[i]!) < 1e-3 * q.f!, `d ${d}: ${q.name} ${f[i]} against ${q.f}`); });
		assert.equal(new Set(n.modes.map((q) => q!.name)).size, 18, 'no name twice');
		for (const k of ['TM010', 'TE111']) { const i = n.modes.findIndex((q) => q!.name === k), want = k === 'TM010' ? cavityF('TM', 0, 1, 0, a, d / 100, 2.08) : cavityF('TE', 1, 1, 1, a, d / 100, 2.08); assert.ok(Math.abs(f[i]! / want - 1) < 1e-4, `d ${d}: ${k}`); }
		place.push(n.modes.findIndex((q) => q!.name === 'TM010') - n.modes.findIndex((q) => q!.name === 'TE111'));
	}
	assert.ok(place[0]! < 0 && place.at(-1)! > 0, 'TE111 falls below TM010 as the cavity grows');
	const c = cavityChart(a, 2.08, 1, [0.5, 5]);
	assert.ok(c.lines.some((l) => l.name === 'TM010') && c.lines.every((l) => l.pts.length > 1));
	// for d >= 2.03 a TE111 is the lowest mode (Pozar, Microwave Engineering, circular cavity)
	const x = 2.0302; assert.ok(Math.abs(cavityF('TM', 0, 1, 0, 1, x) / cavityF('TE', 1, 1, 1, 1, x) - 1) < 1e-3);
});

test('room: names for every preset, one frequency, one name', async () => {
	const s = SETUP['box-acoustics']!, o = load('box-acoustics');
	for (const p of s.presets) { const n = await now(s, apply(o, presetPatch(o, o, s, p)), o), names = n.modes.slice(1).map((m) => m?.name); assert.ok(names.every(Boolean) && names.every((x) => names.filter((y) => y === x).length <= x!.split(' + ').length), `${p.name}: ${names.join(', ')}`); }
});

test('coils and holes: closed formulas against known cases and the solved field', async () => {
	// Helmholtz coil: B = (4/5)^(3/2) mu0 I / R
	assert.ok(Math.abs(loopsBz(0, 0.1, 0.1, 1, 1) / ((0.8 ** 1.5 * 1.25663706127e-6) / 0.1) - 1) < 1e-12);
	assert.ok(Math.abs(loopsBz(0, 0.1, 0.2, 1, -1)) < 1e-20);
	assert.ok(Math.abs(holeHoop(Math.PI / 2, 1, 1, 1, 0) - 3) < 1e-12 && Math.abs(holePeakSxx(1, 3, 1, 0) - 7) < 1e-6 && Math.abs(holePeakSxx(1, 1, 1, -1) - 4) < 1e-6);
	assert.equal(singleModeWidth(1e-6, 0.1e-6, 1.15e-6, 1.2, 3.4, 1), null, 'no guide, no estimate');
	const s = SETUP['helmholtz-coil']!, o = load('helmholtz-coil');
	for (const name of ['Too far', 'Opposite currents']) {
		const n = await now(s, preset(s, o, name), o, 0.5), f = loopsOf(n.params), top = Math.max(...axisField(n.mesh!, n.sol!).map((q) => Math.abs(q.B)));
		for (const q of axisField(n.mesh!, n.sol!).filter((v) => Math.abs(v.z) < 0.1)) assert.ok(Math.abs(q.B - f(q.z)) < 6e-3 * top, `${name}: ${q.B} at ${q.z}, formula ${f(q.z)}`);
		assert.equal(!!s.other!(n), name === 'Opposite currents');
	}
});
