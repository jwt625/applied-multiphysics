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
const unit = (v: unknown): Dir | null => { const d = arr(v).map((x) => (x === '' ? NaN : Number(x))), n = Math.hypot(...d); return d.length === 3 && n > 0 ? (d.map((x) => x / n) as unknown as Dir) : null; };
const cross = (p: Dir, q: Dir): Dir => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const signed = (s: unknown): Dir | null => { const m = /^([+-]?)([xyz])$/.exec(str(s)); return m ? (m[1] === '-' ? less(UNIT[m[2]!]!) : UNIT[m[2]!]!) : null; };
/** the third axis to two that are perpendicular, as the solver wants them (elastic/crystal.ts); null while they are not */
const third = (p: Dir, q: Dir): Dir | null => (Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) > 1e-6 ? null : cross(p, q));
/** the axes that an entry of `crystals` stands for; null: of another form, not complete, or no axes of a crystal */
function rowsOf(e: O): Rows | null {
	if (e.cut !== undefined) { const y = signed(e.cut), z = signed(e.propagation); const x = y && z && third(y, z); return x ? [x, y, z] : null; }
	const x = unit(e.x), y = unit(e.y), z = unit(e.z);
	const r = x && y ? [x, y, third(x, y)] : y && z ? [third(y, z), y, z] : x && z ? [x, third(z, x), z] : [null];
	return r.every((d) => d) ? (r as unknown as Rows) : null;
}
const near = (p: Dir, q: Dir) => p.every((v, i) => Math.abs(v - q[i]!) < 1e-6);
const same = (p: Rows, q: Rows) => p.every((r, i) => near(unit(r)!, unit(q[i]!)!));
const nameOfDir = (d: Dir): string => { const i = d.findIndex((v) => Math.abs(Math.abs(v) - 1) < 1e-6); return i >= 0 ? `${d[i]! < 0 ? '-' : ''}${NAMES[i]}` : `(${d.map((v) => Number(v.toFixed(3)) + 0).join(', ')})`; };
const col = (R: Rows, j: number) => R.map((r) => r[j]!) as unknown as Dir;

interface Node extends O { id?: unknown; type?: unknown; select?: unknown; from?: unknown; to?: unknown; settings?: unknown }
/** what is switched off is not solved */
const nodes = (x: unknown) => (arr(x).filter(isObj) as Node[]).filter((n) => n.enabled !== false);
const listOf = (n: Node): O[] => (isObj(n.settings) ? arr((n.settings as O).crystals).filter(isObj) : []);
export type Joins = (physics: readonly string[], material: readonly string[]) => boolean;
const byName: Joins = (p, m) => !p.length || !m.length || p.some((x) => m.some((y) => x === y || x.startsWith(`${y}.`) || y.startsWith(`${x}.`) || x.startsWith(`${y}#`) || y.startsWith(`${x}#`)));
const dimOf = (data: O) => Number((data.geometry as O | undefined)?.dim ?? 3);

const entriesOf = (data: O, id: string) => [...nodes(data.physics), ...nodes(data.couplings)].flatMap(listOf).filter((e) => str(e.material) === id);
/** no library material, and nothing typed for its stiffness: values for each direction can still come */
const blank = (m: O) => !str(m.ref) && !(isObj(m.override) && ['E', 'nu', 'C', 'compliance'].some((k) => (m.override as O)[k] !== undefined));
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
	if (!has.size && blank(m) && entriesOf(data, str(m.id)).length) return { kind: 'poled', cuts: false, has: new Set(['C', 'e_piezo', 'eps_r']) };
	return kind && has.size ? { kind, cuts: !lib || !!lib.cuts, has } : null;
}
const names = (p: Node, id: string) => listOf(p).find((e) => str(e.material) === id);
/** One reading of the directions: of a physics, in the studies that solve it alone or together with its partner. Where it
 *  looks for the entry is what the engine does (packages/physics: elastic/crystal.ts, couplings/twoway.ts,
 *  electrostatics/aniso.ts, modes/coupled.ts, em3d/bloch.ts); test/crystal-axes.test.ts compares the two. */
export interface AxesRead {
	node: Node; what: 'stiffness' | 'permittivity' | 'index' | 'piezoelectric solid';
	/** the entry that counts */ entry: O | null;
	/** without one: the axes of the model, the average of E and nu, or it cannot be solved ('') */ free: 'model' | 'average' | '';
	/** angles of the coupling turn the whole solid: its axes, null where they are no plain numbers */ euler?: { rows: Rows | null };
	/** the values can turn out to be one number: nothing is set before it is asked for */ unsure?: true;
	/** no study lists this solid yet */ waits?: true;
}
/** both sides of a coupling are solved in one study */
const together = (data: O, c: Node): boolean => { const st = nodes(data.studies).filter((s) => s.type !== 'parametric'); return !st.length || st.some((s) => !Array.isArray(s.physics) || [c.from, c.to].every((x) => (s.physics as unknown[]).includes(x))); };
export function axesReads(data: O, m: O, joins: Joins = byName): AxesRead[] {
	const has = tensorsOf(data, m)?.has;
	if (!has || (data.geometry as O | undefined)?.axisym) return [];
	const all = nodes(data.physics), cs = nodes(data.couplings), dim = dimOf(data), id = str(m.id), sel = arr(m.select).map(String), own = isObj(m.override) ? m.override : {}, out: AxesRead[] = [];
	const on = all.filter((p) => joins(arr(p.select).map(String), sel)), studies = nodes(data.studies).filter((s) => s.type !== 'parametric');
	const ids = (s: Node): unknown[] | null => (Array.isArray(s.physics) ? s.physics : null), solves = (p: Node, alone: readonly Node[]) => alone.length === 0 && !studies.length ? true : studies.some((s) => (!ids(s) || ids(s)!.includes(p.id)) && !alone.some((c) => !ids(s) || [c.from, c.to].every((x) => ids(s)!.includes(x))));
	// a solid that no study lists yet counts as solved alone: it has its direction before it is ticked in a study, and keeps it when it is taken off and put back
	const waits = (p: Node, alone: readonly Node[]) => !alone.length && studies.length > 0 && !studies.some((s) => !ids(s) || ids(s)!.includes(p.id));
	const both = (c: Node) => together(data, c);
	const of = (p: Node, types: readonly string[]) => cs.filter((c) => types.includes(str(c.type)) && (c.from === p.id || c.to === p.id));
	const around = (p: Node) => cs.filter((c) => c.from === p.id || c.to === p.id).map((c) => names(c, id)).find(Boolean) ?? null;
	// a stiffness of the model itself counts in its own axes, also without an entry
	const tensor = own.C !== undefined || own.compliance !== undefined;
	for (const p of on) {
		const pz = of(p, ['piezoelectric']);
		if (p.type === 'elastic') {
			for (const c of pz.filter((x) => x.from === p.id && both(x))) {
				const es = all.find((x) => x.id === c.to), euler = isObj(c.settings) ? c.settings.euler : undefined, mine = names(p, id);
				if (has.has('C') || has.has('e_piezo') || (has.has('eps_r') && es && on.includes(es))) out.push({ node: p, what: 'piezoelectric solid', entry: mine ?? (euler !== undefined || !es ? null : (names(es, id) ?? around(es))), free: 'model', ...(euler !== undefined && !mine ? { euler: { rows: turnOf(euler) } } : {}) });
			}
			const partners = of(p, ['piezoelectric', 'acoustic-structure', 'optomechanical']);
			if (has.has('C') && (solves(p, partners) || waits(p, partners))) out.push({ node: p, what: 'stiffness', entry: names(p, id) ?? null, free: tensor ? 'model' : 'average', ...(waits(p, partners) ? { waits: true as const } : {}) });
		} else if (p.type === 'electrostatics' && has.has('eps_r') && solves(p, pz)) out.push({ node: p, what: 'permittivity', entry: names(p, id) ?? around(p), free: '' });
		else if (p.type === 'em-modes' && (has.has('n') || (has.has('r_eo') && of(p, ['electro-optic']).length))) out.push({ node: p, what: 'index', entry: names(p, id) ?? of(p, ['thermo-optic', 'electro-optic']).map((c) => names(c, id)).find(Boolean) ?? null, free: '' });
		else if (p.type === 'emw' && dim === 3 && (has.has('n') || has.has('eps_r')) && !(own.eps_r !== undefined && !has.has('eps_r')) && (!studies.length || studies.some((s) => ['eigen', 'bands'].includes(str(s.type)) && (!ids(s) || ids(s)!.includes(p.id))))) out.push({ node: p, what: 'permittivity', entry: names(p, id) ?? null, free: '', ...(has.has('eps_r') ? {} : { unsure: true as const }) });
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
	/** a piezoelectric pair has an entry on both sides, which the solver refuses */
	twice?: true;
}
/** the axes after three angles (about z, x, z); null where one is an expression */
function turnOf(v: unknown): Rows | null {
	const unit = (u: unknown) => (/^(deg|°)$/.test(str(u)) ? Math.PI / 180 : /^(1|rad|)$/.test(str(u)) ? 1 : NaN);
	const one = (x: unknown): number => (typeof x === 'number' ? x : isObj(x) ? Number(x.value) * unit(x.unit) : ((m) => (m ? Number(m[1]) * unit(m[2]) : NaN))(/^\s*([-+]?[\d.]+(?:e[-+]?\d+)?)\s*([a-z°]*)\s*$/i.exec(str(x))));
	const t = Array.isArray(v) ? v.map(one) : isObj(v) ? arr(v.value).map((x) => Number(x) * unit(v.unit)) : [];
	if (t.length !== 3 || !t.every(Number.isFinite)) return null;
	const [s1, s2, s3] = t.map(Math.sin) as [number, number, number], [c1, c2, c3] = t.map(Math.cos) as [number, number, number];
	return [[c1 * c3 - s1 * c2 * s3, -c1 * s3 - s1 * c2 * c3, s1 * s2], [s1 * c3 + c1 * c2 * s3, -s1 * s3 + c1 * c2 * c3, -c1 * s2], [s2 * s3, s2 * c3, c2]];
}
const turned = (r: AxesRead) => r.entry?.rotation !== undefined;
/** the axes that one reading takes; null: an average, not chosen, or an entry of another form */
export const rowsRead = (r: AxesRead): Rows | null => (r.euler ? r.euler.rows : r.entry ? rowsOf(r.entry) : r.free === 'model' ? [a, b, c] : null);
/** How a material lies in the model, and what it can be changed to; null when no physics reads a direction of it. */
export function axesOf(data: unknown, m: O, joins: Joins = byName): AxesState | null {
	if (!isObj(data)) return null;
	const t = tensorsOf(data, m);
	if (!t) return null;
	// what is solved is said; a solid that no study lists yet only where nothing else reads the material
	const all = axesReads(data, m, joins), now = all.filter((r) => !r.waits), at = now.length ? now : all;
	if (!at.length) return null;
	const dim = dimOf(data), list = choicesFor(data, t, at, t.has), name = t.kind === 'poled' ? 'Polarisation' : 'Crystal axes', open = at.filter((r) => !r.entry && !r.euler && !r.free);
	if (doubled(data, str(m.id)).length) return { name, id: '', words: 'set in two places, choose one direction', choices: list, open: true, twice: true };
	if (open.length) { const unsure = open.every((r) => r.unsure); return { name, id: '', words: 'not chosen', choices: list, open: !unsure, ...(at.every((r) => r.unsure) ? { unsure: true as const } : {}) }; }
	const known = choices(t.kind, t.cuts, dim, at.some((r) => r.node.type === 'em-modes')), one = at.map((r): { id: string; words: string } => {
		const e = r.entry, rows = rowsRead(r);
		if (!e && r.free === 'average') return { id: t.kind === 'cubic' ? AVERAGE : '', words: 'average over all directions' };
		if (!rows) return { id: '', words: 'as entered in the physics' };
		if (turned(r)) return { id: '', words: `${sayRows(rows, t.kind, dim)}, turned by ${isObj(e!.rotation) ? `${str((e!.rotation as O).value) || String((e!.rotation as O).value)} ${str((e!.rotation as O).unit)}` : String(e!.rotation)} about z` };
		// a poled ceramic is alike all around its axis
		const hit = known.find((x) => x.rows && (t.kind === 'poled' ? near(col(x.rows, 2), col(rows, 2)) : same(x.rows, rows)));
		return { id: hit?.id ?? '', words: hit?.label ?? sayRows(rows, t.kind, dim) };
	});
	// each physics can have an entry of its own, and a solid alone another rule than one with a partner
	if (one.some((x) => x.words !== one[0]!.words)) return { name, id: '', words: one.map((x, i) => `${at[i]!.what} of ${str(at[i]!.node.id)}: ${x.words}`).join('; '), choices: list, open: false };
	// the average of a crystal that is not cubic is not offered, and is no answer
	if (at.every((r) => !r.entry && r.free === 'average') && t.kind !== 'cubic') return { name, id: '', words: 'not chosen', choices: list, open: true };
	return { name, ...one[0]!, choices: list, open: false };
}
function sayRows(R: Rows, kind: Kind, dim: number): string {
	const ax = nameOfDir(col(R, 2)), out = dim === 2 && /^-?z$/.test(ax) ? ', out of the section' : '';
	return kind === 'poled' ? `Polarisation along ${ax}${out}` : kind === 'uniaxial' ? `C axis along ${ax}${out}, crystal x along ${nameOfDir(col(R, 0))}` : `crystal x along ${nameOfDir(col(R, 0))}, y along ${nameOfDir(col(R, 1))}, z along ${ax}`;
}
/** every axis of the crystal along one of the model: other directions a section takes at a solid only */
const straight = (R: Rows) => R.every((d) => d.filter((v) => v).length === 1);
/** the average only where leaving the entry out gives it; nothing where the angles of a coupling hold and the solid takes no entry */
const choicesFor = (data: O, t: { kind: Kind; cuts: boolean }, at: readonly AxesRead[], has: ReadonlySet<string>) => choices(t.kind, t.cuts, dimOf(data), at.some((r) => r.node.type === 'em-modes')).filter((x) => (at.some((r) => r.euler) && !has.has('C') ? false : x.rows ? dimOf(data) === 3 || straight(x.rows) || (has.has('C') && at.every((r) => r.node.type === 'elastic')) : at.every((r) => r.free === 'average')));

/** an entry of `crystals`; a section and a coupling take the crystal axes along y and z, a solid also two directions */
function entryOf(material: string, R: Rows, dim: number, named: boolean): O {
	const word = (d: Dir) => nameOfDir(d);
	if (named && straight(R)) return { material, cut: word(R[1]), propagation: word(R[2]) };
	return dim === 3 ? { material, x: [...R[0]], z: [...R[2]] } : { material, x: [...R[0]], y: [...R[1]] };
}
/** Writes a choice into a copy of the model: where the material has an entry already, else at the physics that read it. */
export function putAxes(doc: O, m: O, choice: string, joins: Joins = byName): void {
	const t = tensorsOf(doc, m);
	if (!t) return;
	const id = str(m.id), pick = choicesFor(doc, t, axesReads(doc, m, joins), t.has).find((x) => x.id === choice);
	if (!pick) return;
	if (!pick.rows) { dropAxes(doc, id); return; }
	place(doc, m, pick.rows, t, joins);
}
/** the electrostatics and the couplings around it that a piezoelectric coupling reads entries from */
const sidesOf = (doc: O, c: Node): Node[] => [...nodes(doc.physics).filter((n) => n.id === c.to), ...nodes(doc.couplings).filter((n) => n.from === c.to || n.to === c.to)];
const pairsOf = (doc: O) => nodes(doc.couplings).filter((c) => c.type === 'piezoelectric' && together(doc, c));
/** the pairs that have an entry of the material on both sides */
const doubled = (doc: O, id: string) => pairsOf(doc).filter((c) => !(isObj(c.settings) && c.settings.euler !== undefined) && nodes(doc.physics).some((p) => p.id === c.from && names(p, id)) && sidesOf(doc, c).some((n) => names(n, id)));
/** Writes one direction to where the solver reads it. `keep`: entries that it can read stay as they are. */
function place(doc: O, m: O, rows: Rows, t: { kind: Kind; has: ReadonlySet<string> }, joins: Joins, keep = false, rotation?: unknown): void {
	const has = t.has;
	// what stands beside a piezoelectric solid is read in one form only: crystal axes along y and z
	const id = str(m.id), dim = dimOf(doc), cs = nodes(doc.couplings), besides = new Set(pairsOf(doc).flatMap((c) => sidesOf(doc, c))), beside = (n: Node) => besides.has(n);
	// of a crystal with one axis a permittivity and an index read that axis only: a turn about it can be left out there
	const level = t.kind === 'cubic' ? null : (choices('uniaxial', false, dim, false).find((x) => near(col(x.rows!, 2), col(rows, 2)))?.rows ?? null), axis = (n: Node) => (straight(rows) || dim === 3 || beside(n) ? rows : (level ?? rows));
	const write = (n: Node) => {
		const was = names(n, id);
		if (keep && was && !(beside(n) && was.cut === undefined)) return;
		const old = listOf(n), e = { ...entryOf(id, n.type === 'elastic' ? rows : axis(n), dim, dim === 2 || cs.includes(n) || beside(n)), ...(rotation === undefined ? {} : { rotation }) };
		n.settings = { ...(isObj(n.settings) ? n.settings : {}), crystals: was ? old.map((x) => (x === was ? e : x)) : [...old, e] };
		dropOrigin(doc, [`${cs.includes(n) ? 'couplings' : 'physics'}.${str(n.id)}.settings.crystals`]);
	};
	const all = [...nodes(doc.physics), ...cs], held = (n: Node) => !!names(n, id), reads = axesReads(doc, m, joins), alone = (n: Node | undefined, what: AxesRead['what']) => reads.some((r) => r.node.id === n?.id && r.what === what);
	const fits = (n: Node) => (n.type === 'elastic' ? has.has('C') : false) || (n.type !== 'elastic' && ((dim === 3 && !beside(n)) || straight(axis(n)))), at = new Set(all.filter((n) => held(n) && fits(n))), off = new Set(all.filter((n) => held(n) && !fits(n)));
	const pairs = pairsOf(doc), done = new Set<Node>();
	// a pair solved together takes the entry from the solid or from the other side, never from both: from the one that is also solved alone
	for (const r of reads.filter((x) => x.what === 'piezoelectric solid')) {
		const mine = pairs.filter((c) => c.from === r.node.id), es = nodes(doc.physics).filter((n) => mine.some((c) => c.to === n.id)), other = all.filter((n) => es.includes(n) || es.some((e) => cs.includes(n) && (n.from === e.id || n.to === e.id)));
		const there = !r.euler && !alone(r.node, 'stiffness') && es.every(fits) && (!has.has('C') || es.some((e) => alone(e, 'permittivity')) || (!held(r.node) && other.some(held)));
		for (const n of there ? [r.node] : r.euler ? [] : other) { at.delete(n); off.add(n); }
		if (!there) { if (fits(r.node)) at.add(r.node); }
		else for (const e of es) if (!other.some((n) => at.has(n) && (n === e || n.from === e.id || n.to === e.id))) at.add(e);
		done.add(r.node); if (!r.euler) for (const e of es) done.add(e);
	}
	for (const r of reads) if (!r.entry && !done.has(r.node) && fits(r.node)) at.add(r.node);
	dropAxes(doc, id, (n) => off.has(n) && !at.has(n));
	for (const n of at) write(n);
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
	const kind = !axesOf(doc, m) && blank(m) && poledIn(doc, m, byName), at = kind ? choices('poled', false, dimOf(doc), false)[0]! : null;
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
	// a material of the library without a direction takes the entry away: the solver would stop at it
	if (!lib) { if (was && !tensorsOf(doc, m)) dropAxes(doc, str(m.id)); settleAxes(null, doc, m, joins); return; }
	const now = axesOf(doc, m, joins);
	// of another kind of crystal, and nothing reads it: no direction that was chosen for this one
	if (!now && entry && was && was.kind !== lib.kind) dropAxes(doc, str(m.id));
	if (!now || now.unsure || axesReads(doc, m, joins).some((r) => r.euler) || (now.id === AVERAGE && own.E !== undefined)) return;
	// the direction that was chosen stays, also where the new values are read for the first time
	if (entry && (was ? was.kind === lib.kind : lib.kind !== 'cubic')) { settleAxes(null, doc, m, joins); return; }
	putAxes(doc, m, now.choices[0]!.id, joins);
}
/** After a physics, a coupling or a value was added, changed or taken away: an entry that the solver would stop at goes,
 *  a pair keeps one of two, and what is solved for the first time takes the direction that the material has already. */
export function settleAxes(before: O | null, doc: O, m: O, joins: Joins = byName): void {
	const id = str(m.id), t = tensorsOf(doc, m), solids = (n: Node) => n.type === 'elastic', all = () => [...nodes(doc.physics), ...nodes(doc.couplings)];
	if (!t) { dropAxes(doc, id, solids); return; }
	const old = before && arr(before.materials).filter(isObj).find((x) => x.id === m.id), was = before && old ? axesReads(before, old, joins) : [], now = axesReads(doc, m, joins);
	const twice = doubled(doc, id), first = now.filter((r) => !r.entry && !r.euler && !was.some((w) => w.node.id === r.node.id && w.what === r.what && !w.entry));
	const beside = pairsOf(doc).flatMap((c) => sidesOf(doc, c)).some((n) => { const e = names(n, id); return !!e && e.cut === undefined; });
	const stops = !t.has.has('C') && all().some((n) => solids(n) && names(n, id));
	if (!twice.length && !first.length && !beside && !stops) return;
	const from = [...all().filter(solids), ...all()].map((n) => names(n, id)).find(Boolean) ?? was.map((r) => r.entry).find(Boolean), rows = from && rowsOf(from);
	if (rows) place(doc, m, rows, t, joins, true, from.rotation);
	// a material of the library that nothing read before: its usual direction
	else if (!from && before && old && !was.length && str(m.ref)) { const a = axesOf(doc, m, joins); if (a && !a.unsure && !now.some((r) => r.euler) && a.choices[0]) putAxes(doc, m, a.choices[0].id, joins); }
	else for (const c of twice) dropAxes(doc, id, (n) => sidesOf(doc, c).includes(n));
	if (!t.has.has('C')) dropAxes(doc, id, solids);
}
