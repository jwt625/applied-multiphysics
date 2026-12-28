// SPDX-License-Identifier: GPL-3.0-or-later
// What each Play view offers: groups of parameters, choices of a condition, presets, results in plain words, the
// reference that holds for the present settings, and the short text of the description. Names, units and ranges of the
// parameters and the conditions themselves are read from the model files; no physical value is introduced here except
// the settings of the presets, which are free choices.
import { units, type ParamInfo } from '@amp/spec';
import type { Mesh, Solution } from '@amp/spec/types';
import { diffPatch } from '../state/diff.ts';
import type { JsonPatchOp } from '@amp/spec/types';
import { fmt, fmtEng } from '../gfx/ticks.ts';
import { unitLabel } from '../gfx/units.ts';
import { conditionsOf } from './conditions.ts';
import { cavityF, holePeakSxx, loopsBz, nameCavityModes, nameRoomModes, singleModeWidth, uniformLength } from './closed.ts';

type P = ReadonlyMap<string, ParamInfo>;
interface Node { id: string; type?: string; enabled?: boolean; select?: string[]; settings?: Record<string, unknown> }
export interface Data { params: Record<string, unknown>; geometry: { features: Node[] }; physics: Array<{ bcs: Node[] }> }
const si = (p: P, k: string) => p.get(k)?.si ?? NaN;
const copy = <T>(x: T): T => structuredClone(x);
const bcs = (d: Data) => d.physics[0]?.bcs ?? [];
const node = (list: Node[], id: string) => list.find((n) => n.id === id);
const isOn = (n: Node | undefined) => !!n && n.enabled !== false;
const turn = (n: Node | undefined, on: boolean) => { if (!n) return; if (on) delete n.enabled; else n.enabled = false; };

export interface Option { id: string; label: string; tip: string; params: string[] }
/** One of several conditions or shapes; `set` changes a copy of the model. */
export interface Choice { id: string; name: string; options: Option[]; get(d: Data): string; set(d: Data, option: string): void }
export interface Group { title: string; params?: string[]; choice?: Choice; /** a part of the edge with a temperature of its own, on or off */ heater?: Choice }
export interface Preset { name: string; tip: string; values?: Record<string, number>; choices?: Record<string, string>; /** mode to show */ mode?: string }
export interface Row { label: string; num: string; unit: string; tip?: string }
/** What a number is compared with now: a value (SI) and where it comes from, or why there is none. */
export type Reference = { value: number; from: string; /** metric of the paired case whose limit applies */ metric?: string } | { none: string };
export interface Now {
	data: Data;
	params: P;
	/** names of the settings that differ from the model file */
	changed: string[];
	sol: Solution | null;
	mesh: Mesh | null;
	step: number;
	modes: Array<ModeName | null>;
	/** paired evaluation case */
	kase: Record<string, unknown> | null;
}
export interface Used { value: number; span: [number, number] }
export interface ModeName { name: string; /** closed formula, Hz; null = none */ f: number | null }
export interface Setup {
	groups: Group[];
	advanced: string[];
	/** values in use and their limits (SI), where they are not simply those of the model file */
	used?(p: P): Record<string, Used>;
	/** letters of the parameters, shown after their names */
	symbols: Record<string, string>;
	presets: Preset[];
	/** name of the headline; for modes it is the name of the mode */
	headline: string;
	/** what the model is, in one or two sentences */
	about: string;
	/** where the headline is read */
	read: string;
	symmetry?: string;
	source: string;
	reference(n: Now): Reference;
	results(n: Now): Row[];
	modes?(n: Omit<Now, 'modes'>): Array<ModeName | null>;
	/** mode shown first */
	mode?: string;
	/** takes the place of the headline where that number says nothing */
	other?(n: Now): { name: string; num: string; unit: string; si: number; tip: string } | null;
	/** why these settings have no solution, in plain words */
	problem?(n: Pick<Now, 'data' | 'params'>): string;
	/** something to know about the present settings */
	note?(n: Pick<Now, 'data' | 'params' | 'mesh'>): string;
}

const row = (label: string, v: number | undefined, unit: string, tip = '', sig = 4): Row[] => {
	if (v === undefined || !Number.isFinite(v)) return [];
	const e = unit === 'degC' ? { num: fmt(v - 273.15, sig), unit } : fmtEng(v, unit, sig);
	return [{ label, num: e.num, unit: unitLabel(e.unit), ...(tip ? { tip } : {}) }];
};
const sc = (n: Now, k: string) => n.sol?.scalars[k]?.value;

// ---------------------------------------------------------------- plate
const EDGES = ['bottom', 'right', 'top', 'left'] as const;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const KINDS = [['fixed', 'Fixed', 'The edge is held at a temperature'], ['air', 'Air', 'Air of a given temperature takes the heat away'], ['none', 'Insulated', 'No heat passes']] as const;
const edgeChoice = (e: string): Choice => ({
	id: e, name: `${cap(e)} edge`,
	options: KINDS.map(([id, label, tip]) => ({ id, label, tip, params: id === 'fixed' ? [`T_${e}`] : id === 'air' ? [`h_${e}`, `Tair_${e}`] : [] })),
	get: (d) => KINDS.find(([k]) => isOn(node(bcs(d), `${e}_${k}`)))?.[0] ?? 'none',
	set: (d, o) => { for (const [k] of KINDS) turn(node(bcs(d), `${e}_${k}`), k === o); }
});
/** Names in the model file. Those of the bottom edge are older than the other three heaters; links hold them. */
const HEATERS = EDGES.map((e) => { const s = e === 'bottom' ? '' : `_${e}`; return { e, line: s ? `heater${s}` : 'patch', T: `T_hot${s}`, start: `x_hot${s}`, length: `w_hot${s}`, from: `x_from${s}`, end: `x_end${s}` }; });
/** shortest heater, as a share of its edge (lower end of the range of w_hot) */
export const SHORTEST = 0.05;
/** Condition of every heater that is on. */
export const heatersOn = (list: readonly { id: string; select: string[] }[]) => list.filter((c) => HEATERS.some((h) => c.id === `${h.line}_fixed`));
/** A heater splits its edge in three; the conditions of the edge then hold on the outer two. */
const heater = ({ e, line, T, start, length }: (typeof HEATERS)[number]): Choice => ({
	id: `heater_${e}`, name: `${cap(e)} heater`,
	options: [{ id: 'off', label: 'Off', tip: 'The whole edge has one condition', params: [] }, { id: 'on', label: 'On', tip: 'A part of this edge has a temperature of its own, the rest keeps its condition. Drag its ends in the picture; near the corners the edge stays free', params: [T, start, length] }],
	get: (d) => (isOn(node(bcs(d), `${line}_fixed`)) ? 'on' : 'off'),
	set: (d, o) => {
		const on = o === 'on';
		turn(node(bcs(d), `${line}_fixed`), on);
		turn(node(d.geometry.features, line), on);
		for (const [k] of KINDS) { const b = node(bcs(d), `${e}_${k}`); if (b) b.select = on ? [`bnd:plate.${e}#1`, `bnd:plate.${e}#3`] : [`bnd:plate.${e}`]; }
	}
});
/** Start and length as the model uses them: a part of the edge next to each corner stays free. */
const usedHeaters = (p: P): Record<string, Used> => Object.fromEntries(HEATERS.flatMap((h) => {
	const free = si(p, 'free'), a = si(p, h.from), r = (v: number) => Math.round(1e6 * v) / 1e6;
	return [[h.start, { value: a, span: [free, r(1 - free - SHORTEST)] }], [h.length, { value: r(si(p, h.end) - a), span: [SHORTEST, r(1 - free - a)] }]] as Array<[string, Used]>;
}));
/** Heat into the plate through each condition (W per m of depth): convection from its own integral, a fixed edge from the solver's balance. */
export function heatByCondition(n: Pick<Now, 'data' | 'params' | 'mesh' | 'sol'>): Array<{ id: string; where: string; P: number }> {
	const T = n.sol?.fields.find((f) => f.name === 'T')?.data, m = n.mesh;
	if (!n.sol || !T || !m) return [];
	const list = conditionsOf(n.data, n.params), fixed = list.filter((c) => c.type === 'temperature'), out: Array<{ id: string; where: string; P: number }> = [];
	for (const c of list) {
		if (c.type === 'temperature') { const v = n.sol.scalars[fixed.length > 1 ? `P_fixed_${c.id}` : 'P_fixed']?.value; out.push({ id: c.id, where: c.where, P: v ?? 0 }); }
		else if (c.type === 'convection') {
			const e = c.id.slice(0, c.id.indexOf('_')), h = si(n.params, `h_${e}`), Ta = si(n.params, `Tair_${e}`), on = sides(m, c.select);
			let P = 0;
			// Simpson's rule: exact for the quadratic temperature along a side of a cell
			for (let i = 0; i < m.facets.boundary.length; i++) {
				if (!on.has(m.facets.boundary[i]!)) continue;
				const [a, b, q] = [0, 1, 2].map((j) => m.facets.conn[3 * i + j]!) as [number, number, number];
				const L = Math.hypot(m.nodes[2 * a]! - m.nodes[2 * b]!, m.nodes[2 * a + 1]! - m.nodes[2 * b + 1]!);
				P += h * L * (Ta - (T[a]! + T[b]! + 4 * T[q]!) / 6);
			}
			out.push({ id: c.id, where: c.where, P });
		}
	}
	return out;
}
function sides(m: Mesh, select: readonly string[]): Set<number> {
	return new Set(m.entities.boundaries.flatMap((b, i) => (select.includes(b.id) || b.parent?.some((x) => select.includes(x)) ? [i] : [])));
}
/** Pairs of held edges with different temperatures that touch: the heat between them has no finite value. */
export function jumps(n: Pick<Now, 'data' | 'params' | 'mesh'>): Array<[string, string]> {
	const m = n.mesh;
	if (!m) return [];
	const k = m.facets.type === 'line3' ? 3 : 2;
	const held = conditionsOf(n.data, n.params).filter((c) => c.type === 'temperature').map((c) => {
		const on = sides(m, c.select), v = new Set<number>();
		m.facets.boundary.forEach((b, i) => { if (on.has(b)) { v.add(m.facets.conn[k * i]!); v.add(m.facets.conn[k * i + 1]!); } });
		return { c, v, T: c.text };
	});
	const out: Array<[string, string]> = [];
	held.forEach((a, i) => held.slice(i + 1).forEach((b) => { if (a.T !== b.T && [...a.v].some((x) => b.v.has(x))) out.push([a.c.where, b.c.where]); }));
	return out;
}
const plateResults = (n: Now): Row[] => {
	const heat = heatByCondition(n), bad = jumps(n), W = 'W/m of depth', tip = 'Positive: heat enters the plate. Per metre of depth';
	const num = (v: number) => { const k = Math.abs(v) >= 1000; return { num: fmt(k ? v / 1000 : v, 4), unit: k ? 'kW/m' : 'W/m' }; };
	const rows = [...row('Hottest point', sc(n, 'T_max'), 'degC'), ...row('Coldest point', sc(n, 'T_min'), 'degC')];
	const none = `No finite value: ${bad.map(([a, b]) => `${a.toLowerCase()} and ${b.toLowerCase()}`).join('; ')} touch at different temperatures, and the heat between them grows with every finer mesh`;
	const inBad = new Set(bad.flat());
	for (const h of heat) rows.push(inBad.has(h.where) ? { label: `Heat, ${h.where.toLowerCase()}`, num: 'N/A', unit: '', tip: none } : { label: `Heat, ${h.where.toLowerCase()}`, ...num(h.P), tip });
	if (heat.length) {
		const into = heat.reduce((s, h) => s + Math.max(0, h.P), 0), out = heat.reduce((s, h) => s - Math.min(0, h.P), 0), off = Math.max(into, out) > 0 ? Math.abs(into - out) / Math.max(into, out) : 0;
		const t = `Heat in and heat out (${W}) differ by ${fmt(100 * off, 2)} %`;
		if (bad.length) rows.push({ label: 'Heat in and out', num: 'N/A', unit: '', tip: `${none}. In and out still agree to ${fmt(100 * off, 2)} %` });
		else rows.push({ label: 'Heat in, all edges', ...num(into), tip: t }, { label: 'Heat out, all edges', ...num(out), tip: t });
	}
	return rows;
};
const COLD = { right: 'fixed', top: 'fixed', left: 'fixed' }, AIR = { right: 'air', top: 'air', left: 'air' };
const plate: Setup = {
	groups: [{ title: 'Plate', params: ['Lx', 'Ly', 'k_plate'] }, ...HEATERS.map((h) => ({ title: `${cap(h.e)} edge`, choice: edgeChoice(h.e), heater: heater(h) }))],
	advanced: ['x_mark', 'y_mark'],
	used: usedHeaters,
	symbols: { k_plate: 'k', ...Object.fromEntries(EDGES.flatMap((e) => [[`T_${e}`, 'T'], [`h_${e}`, 'h'], [`Tair_${e}`, 'T']])), x_mark: 'x/Lx', y_mark: 'y/Ly' },
	presets: [
		{ name: 'Published case', tip: 'Bottom held at 100 °C, left insulated, right and top cooled by air' },
		{ name: 'Hot and cold side', tip: 'Left 100 °C, right 0 °C, top and bottom insulated: straight lines of equal temperature, the same heat through every section', values: { T_left: 100, T_right: 0, x_mark: 0.5, y_mark: 0.5 }, choices: { left: 'fixed', right: 'fixed', bottom: 'none', top: 'none' } },
		{ name: 'Hot patch', tip: 'A heated part of the bottom edge, the rest of that edge and both sides insulated, the top cooled by air', values: { T_hot: 150, x_mark: 0.5, y_mark: 0.5 }, choices: { heater_bottom: 'on', bottom: 'none', right: 'none', left: 'none', top: 'air' } },
		{ name: 'Air all round, hot patch', tip: 'All edges cooled by air of 20 °C, a heated part at the bottom: how far the heat gets', values: { T_hot: 150, h_bottom: 100, h_right: 100, h_top: 100, h_left: 100, Tair_bottom: 20, Tair_right: 20, Tair_top: 20, Tair_left: 20, x_mark: 0.5, y_mark: 0.5 }, choices: { heater_bottom: 'on', bottom: 'air', ...AIR } },
		{ name: 'Four heaters', tip: 'A heater on every edge, 150 °C at the bottom and the top, 50 °C at the sides; the rest of each edge insulated', values: { T_hot: 150, T_hot_top: 150, T_hot_right: 50, T_hot_left: 50, x_mark: 0.5, y_mark: 0.5 }, choices: { ...Object.fromEntries(EDGES.flatMap((e) => [[e, 'none'], [`heater_${e}`, 'on']])) } },
		{ name: 'Three cold, one hot', tip: 'Bottom 100 °C, the other three edges 0 °C. The corners at the bottom are singular', values: { x_mark: 0.5, y_mark: 0.5 }, choices: { bottom: 'fixed', ...COLD } },
		{ name: 'Poor conductor', tip: 'The published case with a conductivity of 2 W/(m·K): the heat stays near the hot edge', values: { k_plate: 2 } }
	],
	headline: 'Temperature at the marked point',
	about: 'A flat plate conducts heat from its warm edges to its cold ones. Nothing changes in time and there is no heat source inside; the picture shows the temperature, dark lines of equal temperature and light lines along which the heat flows.',
	read: 'the point can be dragged in the picture; in the published case it is on the right edge, 0.2 m above the bottom',
	source: 'NAFEMS benchmark T4 (temperature at point E); the value compared with is its exact series, 18.254 °C',
	reference: (n) => (n.changed.length ? { none: `not the published case, which differs in: ${listed(n.changed)}` } : fromCase(n, 'T_E', 'exact series of the published case')),
	results: plateResults,
	problem: ({ data, params }) => (conditionsOf(data, params).every((c) => c.type === 'insulation' || c.short === 'insulated (h = 0)') ? 'Nothing sets the temperature: every edge is insulated. No heat can enter or leave, and any even temperature would do. Hold one edge at a temperature, or let air touch it.' : ''),
	note: (n) => { const j = jumps(n); return j.length ? `Temperature jump where ${j.map(([a, b]) => `${a.toLowerCase()} and ${b.toLowerCase()}`).join(', and ')} meet: the heat flux there has no finite value, and no accuracy holds at that point.` : ''; }
};
/** Value of a metric of the paired case, SI. */
function fromCase(n: Now, metric: string, from: string): Reference {
	const r = ((n.kase?.references ?? []) as Array<{ metric_id?: string; value?: number; unit?: string }>).find((x) => x.metric_id === metric);
	if (typeof r?.value !== 'number') return { none: 'the case has no such value' };
	const u = units.parseUnit(r.unit ?? '1');
	return { value: r.value * u.factor + u.offset, from, metric };
}
function listed(a: readonly string[]): string { const l = a.map((x) => x[0]!.toLowerCase() + x.slice(1)); return l.length > 2 ? `${l.slice(0, 2).join(', ')} and ${l.length - 2} more` : l.join(' and '); }

// ---------------------------------------------------------------- plate with a hole
const shape: Choice = {
	id: 'shape', name: 'Shape of the hole',
	options: [{ id: 'round', label: 'Round', tip: 'Circular hole', params: [] }, { id: 'ellipse', label: 'Elliptical', tip: 'Ellipse with its axes along the edges of the plate', params: ['q_hole'] }],
	get: (d) => (node(d.geometry.features, 'hole')?.type === 'ellipse' ? 'ellipse' : 'round'),
	set: (d, o) => {
		const h = node(d.geometry.features, 'hole');
		if (!h) return;
		const c = h.settings?.center;
		h.type = o === 'ellipse' ? 'ellipse' : 'circle';
		h.settings = o === 'ellipse' ? { center: c, semiAxes: ['D/2', 'q_hole*D/2'] } : { center: c, radius: 'D/2' };
		const q = d.params.q_hole as { value: number };
		if (o === 'round') d.params.q_hole = { ...q, value: 1 }; else if (q.value === 1) d.params.q_hole = { ...q, value: 2 };
	}
};
const hole: Setup = {
	groups: [{ title: 'Hole', choice: shape, params: ['D'] }, { title: 'Load', params: ['load_ratio'] }],
	advanced: ['W', 'sigma_inf'],
	symbols: { D: 'D', W: 'W', sigma_inf: 'σ', load_ratio: 'σy/σx', q_hole: 'b/a' },
	presets: [
		{ name: 'Round hole, one pull', tip: 'The classical case: three times the applied stress' },
		{ name: 'Pulled both ways', tip: 'Equal pull along and across: twice the applied stress, all round the hole', values: { D: 5, load_ratio: 1 } },
		{ name: 'Pull and push', tip: 'Pull along, equal push across, the same as shear: four times the applied stress', values: { D: 5, load_ratio: -1 } },
		{ name: 'Slit across the pull', tip: 'Hole three times as high as wide: seven times the applied stress at its tips', values: { D: 3, q_hole: 3 }, choices: { shape: 'ellipse' } },
		{ name: 'Slit along the pull', tip: 'Hole three times as wide as high: 1.7 times the applied stress', values: { D: 9, q_hole: 0.33 }, choices: { shape: 'ellipse' } }
	],
	headline: 'Peak stress over applied stress',
	about: 'A wide plate with a small hole is pulled at its edges. The stress has to go round the hole and rises beside it; the picture shows the stress along the first load.',
	read: 'the largest stress along x on the edge of the hole, divided by the stress applied at the left and right edges',
	symmetry: 'One quarter of the plate is solved; the picture shows all four by mirroring at the two middle lines.',
	source: 'Kirsch (round hole) and Inglis (elliptical hole), closed formulas for an infinite plate',
	reference: (n) => {
		const D = si(n.params, 'D'), W = si(n.params, 'W'), q = shape.get(n.data) === 'ellipse' ? si(n.params, 'q_hole') : 1, big = D * Math.max(1, q), r = W / big;
		if (r < 20 * (1 - 1e-9)) return { none: `the formula is for an infinite plate, and this one is only ${fmt(r)} times as wide as the hole` };
		return { value: holePeakSxx(1, q, 1, si(n.params, 'load_ratio')), from: `closed formula for an infinite plate; this one is ${fmt(r)} times as wide as the hole` };
	},
	results: (n) => [...row('Highest von Mises stress', sc(n, 'mises_max'), 'Pa', 'The value a yield limit is compared with, anywhere in the plate'), ...row('Largest displacement', sc(n, 'u_max'), 'm')]
};

// ---------------------------------------------------------------- coils
/** Nodes on the axis: height and axial flux density, lowest first. */
export function axisField(mesh: Mesh, sol: Solution): Array<{ z: number; B: number }> {
	const B = sol.fields.find((f) => f.name === 'Bz')?.data, out: Array<{ z: number; B: number }> = [];
	if (!B || sol.meshHash !== mesh.hash) return out;
	for (let i = 0; i < B.length; i++) if (Math.abs(mesh.nodes[2 * i]!) < 1e-12) out.push({ z: mesh.nodes[2 * i + 1]!, B: B[i]! });
	return out.sort((a, b) => a.z - b.z);
}
export const loopsOf = (p: P) => (z: number) => loopsBz(z, si(p, 'R'), si(p, 'd'), si(p, 'I'), si(p, 'dir2') * si(p, 'I'));
/** no field in the middle: the two coils cancel there */
export const cancels = (p: P) => si(p, 'dir2') < -0.95;
const coil: Setup = {
	groups: [{ title: 'Coils', params: ['R', 'd', 'dir2'] }],
	advanced: ['I', 's', 'Rair', 'Zair'],
	symbols: { R: 'R', d: 'd', dir2: 'I₂/I₁', I: 'I', s: 's' },
	presets: [
		{ name: 'Distance = radius', tip: 'Helmholtz coil: the flattest field in the middle' },
		{ name: 'Too close', tip: 'Distance half the radius: one hump in the middle', values: { d: 0.05 } },
		{ name: 'Too far', tip: 'Distance twice the radius: a dip in the middle', values: { d: 0.2 } },
		{ name: 'Opposite currents', tip: 'The fields cancel in the middle and grow evenly to both sides', values: { d: 0.173, dir2: -1 } },
		{ name: 'One coil', tip: 'No current in the lower coil', values: { dir2: 0 } }
	],
	headline: 'Field at the centre',
	about: 'Two coils on one axis carry a current. At a distance equal to their radius the field between them is as even as two coils can make it. The picture is a section through the axis: colour is the strength of the field, light lines run along it, and the yellow line encloses the region within 1 % of the centre.',
	read: 'the field along the axis, on the axis halfway between the coils',
	symmetry: 'The model is one half of the section, turned about the axis; the picture shows the other half by mirroring.',
	source: 'Biot-Savart law for two loops of thin wire, closed formula on the axis',
	other: (n) => { const v = n.sol && n.mesh && cancels(n.params) ? rise(axisField(n.mesh, n.sol), n.params) : NaN; return Number.isFinite(v) ? { name: 'Rise of the field at the centre', num: fmt(1e6 * v, 4), unit: 'µT/m', si: v, tip: 'The two fields cancel at the centre. This is the mean slope of the field along the axis between a quarter radius below and above it' } : null; },
	reference: (n) => { const far = si(n.params, 'd') / 2 / si(n.params, 'Zair'), h = si(n.params, 'R') / 4, B = loopsOf(n.params); return far > 0.5 ? { none: 'the coils are too close to the end of the air' } : { value: cancels(n.params) ? (B(h) - B(-h)) / (2 * h) : B(0), from: `closed formula for thin wires in open space; the model has coils with a section of ${fmt(si(n.params, 's') * 1000)} mm and air up to ${fmt(si(n.params, 'Rair') / si(n.params, 'R'))} radii` }; },
	results: (n) => {
		if (!n.sol || !n.mesh) return [];
		if (cancels(n.params)) return [];
		const a = axisField(n.mesh, n.sol), zmax = si(n.params, 'Zair'), u = a.length ? uniformLength((z) => near(a, z), 0.01, zmax) : null, f = uniformLength(loopsOf(n.params), 0.01, zmax);
		return u === null ? [] : row('Even within 1 % over', u, 'm', `Length on the axis around the centre on which the field stays within 1 % of its value there. Closed formula: ${f === null ? 'N/A' : `${fmt(100 * f)} cm`}`, 3);
	}
};
const rise = (a: ReturnType<typeof axisField>, p: P): number => { const h = si(p, 'R') / 4; return a.length > 1 ? (near(a, h) - near(a, -h)) / (2 * h) : NaN; };
function near(a: ReadonlyArray<{ z: number; B: number }>, z: number): number {
	let lo = 0, hi = a.length - 1;
	while (hi - lo > 1) { const c = (lo + hi) >> 1; if (a[c]!.z <= z) lo = c; else hi = c; }
	const p = a[lo]!, q = a[hi]!, t = q.z > p.z ? (z - p.z) / (q.z - p.z) : 0;
	return p.B + (q.B - p.B) * Math.min(1, Math.max(0, t));
}

// ---------------------------------------------------------------- rib waveguide
const index = (d: Data, id: string) => (d as unknown as { materials: Array<{ id: string; override: { n: number } }> }).materials.find((m) => m.id === id)!.override.n;
const rib: Setup = {
	groups: [{ title: 'Waveguide', params: ['w_rib', 'H', 't_slab'] }, { title: 'Light', params: ['lambda0'] }],
	advanced: ['W_win', 'D_sub', 'H_cov'],
	symbols: { w_rib: 'w', H: 'H', t_slab: 't', lambda0: 'λ' },
	presets: [
		{ name: 'Deep etch', tip: 'Slab of 0.1 µm: the first point of the published table' },
		{ name: 'Half etch', tip: 'Slab of 0.5 µm', values: { t_slab: 0.5 } },
		{ name: 'Shallow etch', tip: 'Slab of 0.7 µm: the light spreads sideways', values: { t_slab: 0.7 } },
		{ name: 'Narrow', tip: 'Rib of 1.5 µm: below the width that guides one mode only', values: { w_rib: 1.5 } },
		{ name: 'Wide', tip: 'Rib of 5 µm', values: { w_rib: 5 } }
	],
	headline: 'Effective index',
	about: 'Light travels along a rib, out of the picture. The rib has a slightly higher refractive index than the substrate below it and holds the light. The picture shows the strength of the electric field of one mode over the section.',
	read: 'the refractive index the light of this mode sees along the guide',
	source: 'Hadley, J. Lightwave Technol. 20, 1219 (2002), table for a 3 µm x 1 µm rib and slabs of 0.1 to 0.7 µm, as printed in the benchmarks of femwell',
	mode: 'TE-like',
	modes: ({ sol }) => { const seen = { TE: 0, TM: 0 }; return Array.from(sol?.steps?.values ?? [], (_, k) => { const t = (sol!.scalars[`teFraction_${k}`]?.value ?? 1) > 0.5 ? 'TE' : 'TM', i = ++seen[t]; return { name: `${t}-like${i > 1 ? ` ${i}` : ''}`, f: null }; }); },
	reference: (n) => {
		const others = n.changed.filter((c) => c !== THICK);
		if (others.length) return { none: `not in the published table, which differs in: ${listed(others)}` };
		if (n.modes[n.step]?.name !== 'TE-like') return { none: 'the published table has the mode with the highest index only' };
		const r = ((n.kase?.references ?? []) as Array<{ metric_id?: string; at?: { slab_thickness_um?: number[] }; value?: number[] }>).find((x) => x.metric_id === 'neff_fund_vs_t_slab'), t = 1e6 * si(n.params, 't_slab');
		const i = r?.at?.slab_thickness_um?.findIndex((x) => Math.abs(x - t) < 1e-6) ?? -1;
		return i >= 0 && r?.value ? { value: r.value[i]!, from: `published table, slab ${fmt(t)} µm` } : { none: 'the published table has slabs of 0.1, 0.2 ... 0.7 µm only' };
	},
	results: (n) => {
		const k = n.step, p = n.params, w = singleModeWidth(si(p, 'H'), si(p, 't_slab'), si(p, 'lambda0'), index(n.data, 'core'), index(n.data, 'substrate'), index(n.data, 'cover'));
		const te = sc(n, `teFraction_${k}`);
		return [
			...row('Group index', sc(n, `ng_${k}`), '1', 'Sets the speed of a pulse; the materials are taken without dispersion'),
			...(te === undefined ? [] : [{ label: 'Electric field level', num: fmt(100 * te, 3), unit: '%', tip: 'Share of the electric field parallel to the substrate' }]),
			...(w === null ? [] : [{ label: 'One mode up to a width of', num: `about ${fmt(1e6 * w, 2)}`, unit: 'µm', tip: 'Estimate by the effective index method, not solved: a wider rib guides more than one mode side by side' }])
		];
	}
};
const THICK = 'Thickness of the slab';

// ---------------------------------------------------------------- cavity
const eps = (d: Data) => { const o = (d as unknown as { materials: Array<{ override: { eps_r: number; mu_r?: number } }> }).materials[0]!.override; return [o.eps_r, o.mu_r ?? 1] as const; };
const place = (n: Now): Row[] => (n.modes[n.step] ? [{ label: 'Place in the list', num: `${n.step + 1} of ${n.modes.length}`, unit: '', tip: 'By frequency, lowest first, among the modes that were solved' }] : []);
const cavity: Setup = {
	groups: [{ title: 'Cavity', params: ['a', 'd'] }],
	advanced: [],
	symbols: { a: 'a', d: 'd' },
	presets: [
		{ name: 'Height = diameter', tip: 'The published case, d/a = 2' },
		{ name: 'Flat', tip: 'd/a = 0.73: TM010 is far below all others', values: { d: 2 } },
		{ name: 'Crossing', tip: 'd/a = 2.03: TM010 and TE111 have the same frequency', values: { d: 5.564 } },
		{ name: 'Long', tip: 'd/a = 3.28: TE111 comes first, then TM010', values: { d: 9 } }
	],
	headline: '',
	about: 'A closed metal can filled with a dielectric rings at certain frequencies, as a bell does. Each mode has a name: TM or TE (electric or magnetic field along the axis) and three counts, around the axis, outwards and along the height. The height moves the modes by different amounts, so their order changes.',
	read: 'the frequency of the chosen mode; the mode is followed by its name when radius or height change',
	symmetry: 'The section from the axis to the wall is solved once for each count around the axis (0, 1 and 2). The picture shows the full section by mirroring at the axis.',
	source: 'closed formula f = c / (2π √(εr)) · √((x/a)² + (pπ/d)²), x a zero of a Bessel function (TM) or of its derivative (TE); radius and filling as in the cylinder example of the Palace documentation',
	mode: 'TM010',
	modes: ({ sol, params, data }) => {
		if (sol?.steps?.kind !== 'eigen' || sol.scalars.m_0 === undefined) return [];
		const [e, m] = eps(data), s = Array.from(sol.steps.values, (f, k) => ({ f, m: sol.scalars[`m_${k}`]!.value, ezFraction: sol.scalars[`ezFraction_${k}`]!.value }));
		return nameCavityModes(s, si(params, 'a'), si(params, 'd'), e, m);
	},
	reference: (n) => { const m = n.modes[n.step]; return m?.f ? { value: m.f, from: `closed formula of ${m.name} for this radius and height`, metric: `f_${m.name}` } : { none: 'this mode could not be named' }; },
	results: (n) => [...place(n), ...(sc(n, `ezFraction_${n.step}`) === undefined ? [] : [{ label: 'Electric field along the axis', num: fmt(Math.round(1000 * sc(n, `ezFraction_${n.step}`)!) / 10, 3), unit: '%', tip: 'Share of the electric energy in the component along the axis: none in TE modes' }])]
};
/** Names for the 3D solver, which gives both partners of a pair and no count around the axis: the nearest formula. */
export function nameFull(f: readonly number[], a: number, d: number, e: number, m: number): Array<ModeName | null> {
	const all: ModeName[] = [];
	for (const t of ['TM', 'TE'] as const) for (let i = 0; i < 6; i++) for (let j = 1; j < 4; j++) for (let p = t === 'TE' ? 1 : 0; p < 6; p++) all.push({ name: `${t}${i}${j}${p}`, f: cavityF(t, i, j, p, a, d, e, m) });
	return f.map((v) => {
		const by = all.map((x) => ({ x, r: Math.abs(x.f! - v) / x.f! })).sort((p, q) => p.r - q.r), b = by[0]!;
		if (b.r > 0.01) return null;
		const same = by.filter((q) => Math.abs(q.x.f! - b.x.f!) < 1e-6 * b.x.f!).map((q) => q.x.name);
		return { name: same.join(' + '), f: b.x.f };
	});
}

// ---------------------------------------------------------------- room
const room: Setup = {
	groups: [{ title: 'Room', params: ['Lx', 'Ly', 'Lz'] }],
	advanced: [],
	symbols: { Lx: 'Lx', Ly: 'Ly', Lz: 'Lz' },
	presets: [
		{ name: 'Small room', tip: '1.0 m x 0.8 m x 0.6 m, all sides different' },
		{ name: 'Cube', tip: 'All sides 1 m: modes come in groups with one frequency, and the room booms there', values: { Lx: 1, Ly: 1, Lz: 1 } },
		{ name: 'Flat', tip: 'Low ceiling: the lowest modes run along the floor only', values: { Lx: 1.4, Ly: 1.1, Lz: 0.4 } },
		{ name: 'Corridor', tip: 'One long side: a ladder of nearly even steps', values: { Lx: 2, Ly: 0.5, Lz: 0.5 } }
	],
	headline: '',
	about: 'Sound in a closed room stands still at certain frequencies: loud at some places, silent at others. The three numbers of a mode count the silent planes across the length, the depth and the height. Red and blue are pressures of opposite sign.',
	read: 'the frequency of the chosen mode; the mode is followed by its name when a side changes',
	source: 'closed formula f = (c/2) √((nx/Lx)² + (ny/Ly)² + (nz/Lz)²)',
	mode: '1 0 0',
	modes: ({ sol, params, data }) => {
		if (sol?.steps?.kind !== 'eigen') return [];
		const c = (data as unknown as { materials: Array<{ override: { c: { value: number } } }> }).materials[0]!.override.c.value;
		return nameRoomModes(Array.from(sol.steps.values), [si(params, 'Lx'), si(params, 'Ly'), si(params, 'Lz')], c).map((m) => (m && m.f > 0 ? m : null));
	},
	reference: (n) => { const m = n.modes[n.step]; return m?.f ? { value: m.f, from: `closed formula of mode ${m.name} for these sides`, ...(n.changed.length ? {} : { metric: `f_mode${n.step}` }) } : { none: 'this mode could not be named' }; },
	results: (n) => (n.modes[n.step] ? [{ label: 'Place in the list', num: `${n.step} of ${n.modes.length - 1}`, unit: '', tip: 'By frequency, lowest first, among the modes that were solved' }] : [])
};

export const SETUP: Readonly<Record<string, Setup>> = { 'heat-plate-fin': plate, 'kirsch-plate': hole, 'helmholtz-coil': coil, 'si-rib-waveguide': rib, 'cylinder-cavity': cavity, 'box-acoustics': room };

// ---------------------------------------------------------------- edits and names
export const choicesOf = (s: Setup): Choice[] => s.groups.flatMap((g) => [...(g.choice ? [g.choice] : []), ...(g.heater ? [g.heater] : [])]);
/** Patch from the present model to itself with `f` applied. */
export function editPatch(data: unknown, f: (d: Data) => void): JsonPatchOp[] { const d = copy(data) as Data; f(d); return diffPatch(data, d); }
/** Patch from the present model to a preset, which always starts from the model file. */
export function presetPatch(data: unknown, original: unknown, s: Setup, p: Preset): JsonPatchOp[] {
	const d = copy(original) as Data;
	for (const [k, o] of Object.entries(p.choices ?? {})) choicesOf(s).find((c) => c.id === k)?.set(d, o);
	const from = (d as { provenance?: { values?: Record<string, unknown> } }).provenance?.values;
	// a value of the preset does not have the source of the value it replaces
	for (const [k, v] of Object.entries(p.values ?? {})) { d.params[k] = { ...(d.params[k] as object), value: v }; if (from) delete from[`params.${k}`]; }
	return diffPatch(data, d);
}
/** Plain name of a parameter: its text in the model file up to the first comma, without the edge its group already names. */
export function nameOf(data: Data, k: string): string {
	const d = data.params[k] as { description?: string } | undefined, t = (typeof d === 'object' && d.description ? d.description : k).split(/[,;]/)[0]!;
	return cap(t.replace(/ of the (bottom|right|top|left) edge$/, '').trim());
}
/** Name of a parameter outside its group. */
export const full = (data: Data, k: string): string => { const h = HEATERS.find((x) => [x.T, x.start, x.length].includes(k)); if (h) return `${cap(h.e)} heater, ${nameOf(data, k).toLowerCase()}`; const d = data.params[k] as { description?: string }; return EDGES.some((e) => k.endsWith(`_${e}`)) ? `${nameOf(data, k)} (${k.split('_').at(-1)} edge)` : nameOf(data, k) || (d?.description ?? k); };
/** Settings that differ from the model file and are in use, by name. */
export function changedOf(s: Setup, data: Data, original: Data): string[] {
	const out: string[] = [], shown = new Set(paramsInUse(s, data));
	for (const c of choicesOf(s)) if (c.get(data) !== c.get(original)) out.push(c.name);
	for (const k of [...shown, ...s.advanced]) if (diffPatch({ v: (original.params[k] as { value?: unknown })?.value }, { v: (data.params[k] as { value?: unknown })?.value }).length) out.push(full(data, k));
	return out;
}
/** Parameters that act now: those of the groups and of the chosen options. */
export function paramsInUse(s: Setup, data: Data): string[] {
	return s.groups.flatMap((g) => [...(g.params ?? []), ...[g.choice, g.heater].flatMap((c) => c?.options.find((o) => o.id === c.get(data))?.params ?? [])]);
}
