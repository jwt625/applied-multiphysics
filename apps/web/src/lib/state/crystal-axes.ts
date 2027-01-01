// SPDX-License-Identifier: GPL-3.0-or-later
// How a material whose values depend on the direction lies in the model. The model file keeps it in the settings of the
// physics that read it (`crystals`); the start page and the form of the material set it here and say it in words. The usual
// directions: a poled ceramic, a z-cut crystal and a c-plane film have their axis normal to the plate, silicon is a (100)
// wafer with <110> along x. "Normal" is z in 3D and y in a section. Without an entry a piezoelectric run takes the axes of
// the model, and a solid alone the average of E and nu.
import { arr, isObj, str, type O } from './edit-base.ts';
import { dropOrigin } from './origins.ts';

type Dir = readonly [number, number, number];
/** what lies along the axes x, y, z of the model, in the axes of the crystal */
type Rows = readonly [Dir, Dir, Dir];
type Kind = 'poled' | 'uniaxial' | 'cubic';
/** materials of the library with values for each direction (a test compares this list with the library) */
export const DIRECTIONAL: Readonly<Record<string, { kind: Kind; /** wafers named by their cut, and x-cut film for waveguides */ cuts?: true; tensors: readonly string[] }>> = {
	'pzt-4': { kind: 'poled', tensors: ['C', 'e_piezo', 'eps_r'] },
	'linbo3-congruent': { kind: 'uniaxial', cuts: true, tensors: ['C', 'e_piezo', 'eps_r', 'n', 'r_eo'] },
	litao3: { kind: 'uniaxial', cuts: true, tensors: ['n'] },
	aln: { kind: 'uniaxial', tensors: ['n'] },
	'sic-4h': { kind: 'uniaxial', tensors: ['n'] },
	sapphire: { kind: 'uniaxial', tensors: ['C', 'eps_r'] },
	silicon: { kind: 'cubic', tensors: ['C'] }
};
const a: Dir = [1, 0, 0], b: Dir = [0, 1, 0], c: Dir = [0, 0, 1], less = (d: Dir): Dir => d.map((v) => (v ? -v : 0)) as unknown as Dir;
/** E and nu in place of the stiffness of the crystal */
export const AVERAGE = 'average';
export interface AxesChoice { id: string; /** in words, as shown */ label: string; rows: Rows | null }
const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const axisWord = (kind: Kind) => (kind === 'poled' ? 'polarisation' : 'c axis');

/** The directions offered for a material, the usual one first. */
function choices(kind: Kind, cuts: boolean, dim: number, guided: boolean): AxesChoice[] {
	const up = dim === 3 ? 'z' : 'y';
	if (kind === 'cubic') {
		const rows = (x: Dir): Rows => (dim === 3 ? [x, [-x[1], x[0], 0], c] : [x, c, [x[1], -x[0], 0]]);
		return [{ id: 'wafer-110', label: '(100) wafer, <110> along x', rows: rows([1, 1, 0]) }, { id: 'wafer-100', label: '(100) wafer, <100> along x', rows: rows(a) }, { id: AVERAGE, label: 'average over all directions', rows: null }];
	}
	const cut = (s: 'z' | 'x') => (kind === 'poled' ? '' : cuts ? ` (${s}-cut)` : ` (${s === 'z' ? 'c' : 'a'}-plane)`), w = upper(axisWord(kind));
	const normal: AxesChoice = { id: 'normal', label: `${w} along ${up}${cut('z')}`, rows: dim === 3 ? [a, b, c] : [b, c, a] };
	const along: AxesChoice = { id: 'along-x', label: `${w} along x${cut('x')}`, rows: dim === 3 ? [c, less(b), a] : [c, a, b] };
	const across: AxesChoice = { id: 'across', label: dim === 3 ? `${w} along y${cut('x')}` : `${w} along z, out of the section${cut('x')}`, rows: dim === 3 ? [b, c, a] : [less(b), a, c] };
	// a waveguide of lithium niobate or tantalate is usually of x-cut film, with the field between electrodes beside it
	return guided && cuts ? [along, normal, across] : [normal, along, across];
}

const NAMES = ['x', 'y', 'z'] as const, UNIT: Record<string, Dir> = { x: a, y: b, z: c };
const unit = (v: unknown): Dir | null => { const d = arr(v).map(Number), n = Math.hypot(...d); return d.length === 3 && n > 0 ? (d.map((x) => x / n) as unknown as Dir) : null; };
const cross = (p: Dir, q: Dir): Dir => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const signed = (s: unknown): Dir | null => { const m = /^([+-]?)([xyz])$/.exec(str(s)); return m ? (m[1] === '-' ? less(UNIT[m[2]!]!) : UNIT[m[2]!]!) : null; };
/** the axes that an entry of `crystals` stands for; null: of another form, or not complete */
function rowsOf(e: O): Rows | null {
	if (e.cut !== undefined) { const y = signed(e.cut), z = signed(e.propagation); return y && z ? [cross(y, z), y, z] : null; }
	const x = unit(e.x), y = unit(e.y), z = unit(e.z);
	return x && y ? [x, y, cross(x, y)] : y && z ? [cross(y, z), y, z] : x && z ? [x, cross(z, x), z] : null;
}
const near = (p: Dir, q: Dir) => p.every((v, i) => Math.abs(v - q[i]!) < 1e-6);
const same = (p: Rows, q: Rows) => p.every((r, i) => near(unit(r)!, unit(q[i]!)!));
const nameOfDir = (d: Dir): string => { const i = d.findIndex((v) => Math.abs(Math.abs(v) - 1) < 1e-6); return i >= 0 ? `${d[i]! < 0 ? '-' : ''}${NAMES[i]}` : `(${d.map((v) => Number(v.toFixed(3)) + 0).join(', ')})`; };
const col = (R: Rows, j: number) => R.map((r) => r[j]!) as unknown as Dir;

interface Node extends O { id?: unknown; type?: unknown; select?: unknown; from?: unknown; to?: unknown; settings?: unknown }
const nodes = (x: unknown) => arr(x).filter(isObj) as Node[];
const listOf = (n: Node): O[] => (isObj(n.settings) ? arr((n.settings as O).crystals).filter(isObj) : []);
export type Joins = (physics: readonly string[], material: readonly string[]) => boolean;
const byName: Joins = (p, m) => !p.length || !m.length || p.some((x) => m.some((y) => x === y || x.startsWith(`${y}.`) || y.startsWith(`${x}.`) || x.startsWith(`${y}#`) || y.startsWith(`${x}#`)));
const dimOf = (data: O) => Number((data.geometry as O | undefined)?.dim ?? 3);

const entriesOf = (data: O, id: string) => [...nodes(data.physics), ...nodes(data.couplings)].flatMap(listOf).filter((e) => str(e.material) === id);
/** Tensors of a material: of its library entry, and own values given for each direction. One without any that has an
 *  entry all the same, as the body of a new piezoelectric model has, is taken as poled: its values are still to come. */
function tensorsOf(data: O, m: O): { kind: Kind; cuts: boolean; has: Set<string> } | null {
	const lib = DIRECTIONAL[str(m.ref).replace(/^materials\//, '')], own = isObj(m.override) ? m.override : {}, has = new Set(lib?.tensors ?? []);
	let kind = lib?.kind;
	for (const [k, v] of Object.entries(own)) {
		const sym = isObj(v) && v.symmetry !== undefined ? str(v.symmetry) : '';
		if (!sym || sym === 'isotropic') { if (k !== 'e_piezo') has.delete(k); continue; }
		has.add(k === 'compliance' ? 'C' : k);
		kind ??= sym.startsWith('cubic') ? 'cubic' : 'uniaxial';
	}
	if (!has.size && entriesOf(data, str(m.id)).length) return { kind: 'poled', cuts: false, has: new Set(['C', 'e_piezo', 'eps_r']) };
	return kind && has.size ? { kind, cuts: !lib || !!lib.cuts, has } : null;
}
/** The physics that read the directions of a material, and where its entry stands or belongs. */
function readers(data: O, m: O, has: ReadonlySet<string>, joins: Joins): Array<{ node: Node; /** it runs without an entry */ free: 'model' | 'average' | ''; /** the values can turn out to be one number: nothing is set before it is asked for */ unsure?: true }> {
	const all = nodes(data.physics), cs = nodes(data.couplings), dim = dimOf(data), axisym = !!(data.geometry as O | undefined)?.axisym, sel = arr(m.select).map(String), out: ReturnType<typeof readers> = [];
	const on = all.filter((p) => joins(arr(p.select).map(String), sel)), tied = (p: Node, type: string) => cs.find((x) => x.type === type && (x.from === p.id || x.to === p.id));
	const studies = nodes(data.studies), runs = (p: Node, types: string[]) => !studies.length || studies.some((s) => types.includes(str(s.type)) && (!Array.isArray(s.physics) || s.physics.includes(p.id)));
	if (axisym) return out;
	for (const p of on) {
		const pz = tied(p, 'piezoelectric'), whole = pz && on.some((x) => x.id === (pz.from === p.id ? pz.to : pz.from));
		if (p.type === 'elastic' && has.has('C') && !tied(p, 'acoustic-structure') && !tied(p, 'optomechanical')) out.push({ node: p, free: whole ? 'model' : 'average' });
		else if (p.type === 'electrostatics' && has.has('eps_r') && !(whole && has.has('C'))) out.push({ node: p, free: '' });
		else if (p.type === 'em-modes' && (has.has('n') || has.has('r_eo'))) out.push({ node: p, free: '' });
		else if (p.type === 'emw' && dim === 3 && (has.has('n') || has.has('eps_r')) && runs(p, ['eigen', 'bands'])) out.push({ node: p, free: '', ...(has.has('eps_r') ? {} : { unsure: true as const }) });
	}
	return out;
}

export interface AxesState {
	/** heading of the row */
	name: string;
	/** the choice the model has, '' = none of them or not chosen */
	id: string;
	/** how it lies, in words */
	words: string;
	choices: AxesChoice[];
	/** it has to be chosen before the model can be solved */
	open: boolean;
	/** whether the directions count shows only when the values are read */
	unsure?: true;
}
/** How a material lies in the model, and what it can be changed to; null when no physics reads a direction of it. */
export function axesOf(data: unknown, m: O, joins: Joins = byName): AxesState | null {
	if (!isObj(data)) return null;
	const t = tensorsOf(data, m);
	if (!t) return null;
	const at = readers(data, m, t.has, joins);
	if (!at.length) return null;
	const dim = dimOf(data), id = str(m.id), list = choicesFor(data, t, at.map((x) => x.node)), name = t.kind === 'poled' ? 'Polarisation' : 'Crystal axes';
	const entry = entriesOf(data, id)[0], R = entry ? rowsOf(entry) : null, turned = entry?.rotation !== undefined;
	const model = !entry && at.some((x) => x.free === 'model'), rows: Rows | null = model ? [a, b, c] : R;
	if (!entry && !model) { const mean = at.every((x) => x.free === 'average') && t.kind === 'cubic'; return { name, id: mean ? AVERAGE : '', words: mean ? list.find((x) => x.id === AVERAGE)!.label : 'not chosen', choices: list, open: !mean && !at.every((x) => x.unsure), ...(at.every((x) => x.unsure) ? { unsure: true as const } : {}) }; }
	if (!rows || turned) return { name, id: '', words: rows ? `${sayRows(rows, t.kind, dim)}, turned by ${isObj(entry!.rotation) ? `${str((entry!.rotation as O).value)} ${str((entry!.rotation as O).unit)}` : String(entry!.rotation)} about z` : 'as entered in the physics', choices: list, open: false };
	// a poled ceramic is alike all around its axis
	const hit = list.find((x) => x.rows && (t.kind === 'poled' ? near(col(x.rows, 2), col(rows, 2)) : same(x.rows, rows)));
	return { name, id: hit?.id ?? '', words: hit?.label ?? sayRows(rows, t.kind, dim), choices: list, open: false };
}
function sayRows(R: Rows, kind: Kind, dim: number): string {
	const ax = nameOfDir(col(R, 2)), out = dim === 2 && /^-?z$/.test(ax) ? ', out of the section' : '';
	return kind === 'poled' ? `Polarisation along ${ax}${out}` : kind === 'uniaxial' ? `C axis along ${ax}${out}, crystal x along ${nameOfDir(col(R, 0))}` : `crystal x along ${nameOfDir(col(R, 0))}, y along ${nameOfDir(col(R, 1))}, z along ${ax}`;
}
const choicesFor = (data: O, t: { kind: Kind; cuts: boolean }, at: readonly Node[]) => choices(t.kind, t.cuts, dimOf(data), at.some((n) => n.type === 'em-modes'));

/** an entry of `crystals`; a section and a coupling take the crystal axes along y and z, a solid also two directions */
function entryOf(material: string, R: Rows, dim: number, named: boolean): O {
	const word = (d: Dir) => nameOfDir(d);
	if (named && R.every((d) => d.filter((v) => v).length === 1)) return { material, cut: word(R[1]), propagation: word(R[2]) };
	return dim === 3 ? { material, x: [...R[0]], z: [...R[2]] } : { material, x: [...R[0]], y: [...R[1]] };
}
/** Writes a choice into a copy of the model: where the material has an entry already, else at the physics that read it. */
export function putAxes(doc: O, m: O, choice: string, joins: Joins = byName): void {
	const t = tensorsOf(doc, m);
	if (!t) return;
	const id = str(m.id), dim = dimOf(doc), at = readers(doc, m, t.has, joins), pick = choicesFor(doc, t, at.map((x) => x.node)).find((x) => x.id === choice);
	if (!pick) return;
	if (!pick.rows) { dropAxes(doc, id); return; }
	const cs = nodes(doc.couplings), held = [...nodes(doc.physics), ...cs].filter((n) => listOf(n).some((e) => str(e.material) === id)), near2 = (p: Node) => cs.filter((x) => x.from === p.id || x.to === p.id).flatMap((x) => [x, ...nodes(doc.physics).filter((q) => x.type === 'piezoelectric' && (q.id === x.from || q.id === x.to))]);
	for (const n of new Set([...held, ...at.map((x) => x.node).filter((p) => !held.includes(p) && !near2(p).some((x) => held.includes(x)))])) {
		const old = listOf(n), e = entryOf(id, pick.rows, dim, dim === 2 || cs.includes(n));
		n.settings = { ...(isObj(n.settings) ? n.settings : {}), crystals: old.some((x) => str(x.material) === id) ? old.map((x) => (str(x.material) === id ? e : x)) : [...old, e] };
		dropOrigin(doc, [`${cs.includes(n) ? 'couplings' : 'physics'}.${str(n.id)}.settings.crystals`]);
	}
}
/** Takes the entries of a material away. */
export function dropAxes(doc: O, id: string, of: (n: Node) => boolean = () => true): void {
	for (const n of [...nodes(doc.physics), ...nodes(doc.couplings)].filter(of)) {
		const old = listOf(n), left = old.filter((e) => str(e.material) !== id);
		if (left.length === old.length) continue;
		const { crystals: _, ...rest } = n.settings as O;
		n.settings = left.length ? { ...rest, crystals: left } : rest;
		if (!Object.keys(n.settings as O).length) delete n.settings;
	}
}
/** the solid of a piezoelectric coupling that the material lies in */
const poledIn = (doc: O, m: O, joins: Joins) => nodes(doc.physics).some((p) => p.type === 'elastic' && joins(arr(p.select).map(String), arr(m.select).map(String)) && nodes(doc.couplings).some((c) => c.type === 'piezoelectric' && c.from === p.id));
/** The one body of a new piezoelectric model is poled through the plate, also where its values are still to be typed. */
export function startAxes(doc: O, m: O, choice = ''): void {
	const kind = !axesOf(doc, m) && poledIn(doc, m, byName), at = kind ? choices('poled', false, dimOf(doc), false)[0]! : null;
	if (at) for (const p of nodes(doc.physics).filter((x) => x.type === 'elastic')) p.settings = { ...(isObj(p.settings) ? p.settings : {}), crystals: [entryOf(str(m.id), at.rows!, dimOf(doc), dimOf(doc) === 2)] };
	const now = axesOf(doc, m);
	if (now && !now.unsure) putAxes(doc, m, now.choices.some((x) => x.id === choice) ? choice : now.choices[0]!.id);
}
/** One number typed for the permittivity: waves take no entry of the material any more. */
export function onePermittivity(doc: O, m: O): void {
	const v = isObj(m.override) ? m.override.eps_r : undefined;
	if (v === undefined || (isObj(v) && v.symmetry !== undefined)) return;
	dropAxes(doc, str(m.id), (n) => n.type === 'emw');
}
/** After another library material was chosen: the usual directions of the new one, unless the visitor chose some. */
export function fitAxes(doc: O, m: O, before: string, joins: Joins = byName): void {
	const was = DIRECTIONAL[before.replace(/^materials\//, '')], lib = DIRECTIONAL[str(m.ref).replace(/^materials\//, '')], own = isObj(m.override) ? m.override : {}, entry = entriesOf(doc, str(m.id)).length > 0;
	// values for each direction can still be typed for a piezoelectric body: its entry stays
	if (!lib) { if (was && !poledIn(doc, m, joins) && !Object.values(own).some((v) => isObj(v) && v.symmetry !== undefined)) dropAxes(doc, str(m.id)); return; }
	const now = axesOf(doc, m, joins);
	if (!now || now.unsure || (now.id === AVERAGE && own.E !== undefined) || (entry && (was ? was.kind === lib.kind : lib.kind !== 'cubic'))) return;
	putAxes(doc, m, now.choices[0]!.id, joins);
}
