// SPDX-License-Identifier: GPL-3.0-or-later
// Everything a study still needs before it can be solved, as one list (DevLog-089 s.9), each with the place that
// settles it. Read from the model alone, after every edit: the check of the model, the readiness of the engine for the
// chosen study, and what neither of them says: bodies without a material, library materials that do not exist, names
// that fit nothing drawn, and a steady solid or heat problem that nothing holds.
import { activeData, couplingHints, resolveDotted, runnable, type Registry, type Spec, type SpecIssue } from '@amp/spec';
import type { Mesh } from '@amp/spec/types';
import type { LibraryGap } from '../engine/props-in-use.ts';
import { axesOf } from './crystal-axes.ts';
import { PLAIN } from './setup-recipes.ts';
import { arr, getKeys, isObj, keysAt, ptrOf, str, type O, type TreeOp } from './edit-base.ts';
import { isSketch, solidType } from '@amp/geom/spec';
import { meaning, wholeOf } from './pick.ts';
import { unitLabel } from '../gfx/units.ts';

export interface OpenItem {
	/** the entry or field; with `key` '+' the list of what can be added there, 'prop:<name>' a value of a material */
	pointer: string;
	key?: string;
	text: string;
	/** stop: the study cannot be solved; note: it can, and this is worth knowing */
	kind: 'stop' | 'note';
	/** settles it at once */
	add?: { name: string; op: TreeOp };
}
export interface OpenInput {
	data: unknown;
	reg: Registry;
	issues: readonly SpecIssue[];
	study: string | null;
	/** @amp/physics studyReadiness */
	ready?: (spec: Spec, study?: string) => { reasons: string[] };
	/** ids of the materials library; null = not loaded */
	library?: ReadonlySet<string> | null;
	/** values the study needs and the materials do not give (engine/props-in-use.ts) */
	gaps?: ReadonlyArray<LibraryGap>;
	/** what the last Compute of this very model was refused for */
	refused?: readonly string[];
	/** parts of the drawn geometry when it is the present one; null = not known */
	parts?: Mesh['entities'] | null;
	/** shapes the picture leaves out, with the reason */
	left?: ReadonlyArray<{ id: string; why: string }>;
	/** why Compute cannot mesh the model as it stands; '' = it can, or not known */
	meshFault?: string;
	/** the mesh is estimated to be very large: Compute asks first */
	large?: string;
	/** typed words that no field could store, by the place of the field */
	typed?: ReadonlyMap<string, readonly string[]>;
	/** stored names of pieces whose number changed */
	moved?: readonly string[];
}

const ENTRY = /^\/(geometry\/features\/\d+|materials\/\d+|physics\/\d+\/bcs\/\d+|physics\/\d+|couplings\/\d+|studies\/\d+|mesh\/refine\/\d+|params\/[^/]+|results\/\w+\/\d+(\/items\/\d+)?|mesh\/size)/;
export const entryPtr = (p: string) => ENTRY.exec(p)?.[0] ?? p;
/** conditions that hold a steady problem: without any of them it has no single solution */
const HOLDS: Readonly<Record<string, { types: readonly string[]; text: string }>> = {
	elastic: { types: ['fixed', 'roller', 'displacement', 'periodic'], text: 'nothing holds the solid: add a fixed face, a roller or a displacement' },
	heat: { types: ['temperature', 'convection', 'surface-radiation', 'heat-exchange', 'inlet', 'flow'], text: 'nothing fixes the temperature: add a temperature, convection or radiation' },
	moisture: { types: ['saturation', 'surface-transfer'], text: 'nothing fixes the moisture: add a saturation or a surface transfer' },
};
/** shapes that are bodies of a 3D model; all others are sketches for them */
const BODIES = new Set(['box', 'cylinder', 'extrude', 'revolve']);
/** physics that read nothing from a material */
const BARE = new Set(['equation', 'circuit']);
const strs = (x: unknown) => arr(x).filter((v): v is string => typeof v === 'string');

/** place of an entry of the model by its id */
function placeOf(data: O, id: string): string | null {
	const find = (list: unknown, at: string): string | null => { const i = arr(list).findIndex((x) => isObj(x) && x.id === id); return i >= 0 ? `${at}/${i}` : null; };
	for (const k of ['physics', 'couplings', 'studies', 'materials'] as const) { const p = find(data[k], `/${k}`); if (p) return p; }
	for (const [i, p] of arr(data.physics).entries()) { const b = isObj(p) ? find(p.bcs, `/physics/${i}/bcs`) : null; if (b) return b; }
	return find(isObj(data.geometry) ? data.geometry.features : null, '/geometry/features');
}

/** Where a reason of the engine leads: the field it names, else the entry, else the study. */
export function leadOf(reason: string, data: unknown, study: string | null): { pointer: string; key?: string } {
	if (!isObj(data)) return { pointer: '' };
	const home = (study && placeOf(data, study)) || '/studies';
	if (/^the mesh size of the model/.test(reason)) return { pointer: '/mesh/size' };
	if (/^no study in the spec/.test(reason)) return { pointer: '/studies', key: '+' };
	const said = reason.replace(/^[\w-]+: /, (m) => (placeOf(data, m.slice(0, -2)) ? '' : m)), own = said !== reason ? placeOf(data, reason.slice(0, reason.indexOf(':'))) : null;
	const mat = /materials\.([\w-]+)(?: has no (\w+)|\.override\.(\w+))/.exec(said);
	if (mat) { const p = placeOf(data, mat[1]!); if (p) return { pointer: p, key: `prop:${mat[2] ?? mat[3]}` }; }
	const path = /(?:^|\s)((?:physics|materials|studies|couplings)(?:\.[\w-]+)+)/.exec(said)?.[1];
	if (path) for (let seg = path.split('.'); seg.length > 1; seg = seg.slice(0, -1)) {
		const keys = resolveDotted(data, seg.join('.'));
		// a field that is not there yet still has its place in the form
		if (keys) { const rest = path.split('.').slice(seg.length); return { pointer: rest.length ? `${ptrOf(keys)}/${rest.join('/')}` : ptrOf(keys) }; }
	}
	if (own && /^no |nothing fixes/.test(said)) return { pointer: own, key: '+' };
	const quoted = [...said.matchAll(/'([\w-]+)'|\bstudy ([\w-]+) needs/g)].map((m) => placeOf(data, (m[1] ?? m[2])!)).find((p) => p !== null);
	const setting = /settings\.(\w+)/.exec(said)?.[1], at = quoted ?? own ?? home;
	return setting && at !== '/studies' ? { pointer: `${at}/settings/${setting}` } : { pointer: at, ...(at === '/studies' ? { key: '+' } : {}) };
}

const WORDS: Array<[RegExp, string]> = [
	[/^missing required key '([^']+)'( \[.*\])?$/, '$1 missing'],
	[/^(nothing selected yet|the list is empty)( \[.*\])?$/, 'nothing selected yet'],
	[/ \[physics '[^']+'\]$/, ''],
	[/^[\w-]+(?: study)?: (?=give )/, ''],
	[/^a material needs ref or override$/, 'choose a library material or give values'],
];
export const plainWhy = (m: string) => WORDS.reduce((t, [a, b]) => t.replace(a, b), m);
/** "give one of ux, uy": not filled in while the entry has none of the settings that are named, wrong with too many */
function toGive(i: { message: string; pointer?: string }, data: unknown): boolean {
	if (!/^(?:[\w -]+: )?(?:give |an element is exactly one of)/.test(i.message) || / not both/.test(i.message) || i.pointer === undefined || data === undefined) return false;
	const k = keysAt(data, i.pointer), at = k ? getKeys(data, k) : undefined;
	return !isObj(at) || !Object.keys(at).some((x) => new RegExp(`\\b${x}\\b`).test(i.message));
}
/** an entry that is not filled in yet, as against one that is wrong; `data`: the model it is said of */
export const isUnfinished = (i: { message: string; pointer?: string }, data?: unknown) => toGive(i, data) || /^no value yet|^missing required key|nothing selected yet|^the list is empty|is missing$|required|^a material needs ref or override/.test(i.message);

/** the messages at a field, joined by line ends, all say that it is not filled in yet */
export const onlyOpen = (messages: string) => !!messages && messages.split('\n').every((message) => isUnfinished({ message }));

/** short words for the entry a pointer is in: "pad_v of ec" */
export function entryName(data: unknown, pointer: string): string {
	const p = entryPtr(pointer), k = keysAt(data, p);
	if (p === '/mesh/size') return 'mesh size';
	if (!k || !isObj(data)) return p.replace(/^\//, '').replaceAll('/', ' ') || 'model';
	if (k[0] === 'params') return `parameter ${String(k[1] ?? '')}`.trim();
	const get = (n: number) => k.slice(0, n).reduce<unknown>((v, x) => (v as Record<string | number, unknown>)[x], data);
	const id = str((get(k.length) as O | undefined)?.id);
	if (k[0] === 'mesh') return `refinement ${Number(k[2]) + 1}`;
	if (k[2] === 'bcs') return `${id} of ${str((get(2) as O).id)}`;
	return id || String(k[0] ?? 'model');
}
/** "no face or edge selected yet": what the list at `pointer` can hold */
function noneYet(data: O, reg: Registry, pointer: string): string {
	const k = keysAt(data, pointer.replace(/\/select$/, '')), flat = isObj(data.geometry) && data.geometry.dim === 2, at = k ? getKeys(data, k) : undefined;
	if (/\/physics$/.test(pointer)) return 'no physics chosen yet';
	if (/^\/results\/evaluations\/.*\/over$/.test(pointer)) return 'no body selected yet';
	if (!/\/select$/.test(pointer) || !k || !isObj(at)) return `no ${pointer.split('/').at(-1)} yet`;
	const phys = k[0] === 'physics' ? arr(data.physics)[Number(k[1])] : null, type = isObj(phys) ? str(phys.type) : '';
	const kinds = k[0] === 'physics' ? (k[2] === 'bcs' ? reg.getBc(type, str(at.type))?.select : (reg.get('physics', type)?.select ?? ['dom'])) : k[0] === 'mesh' ? ['dom', 'bnd'] : ['dom'];
	const words = [...new Set((kinds ?? ['dom']).map((x) => ({ dom: 'body', bnd: flat ? 'edge' : 'face', edg: 'edge', pnt: 'point' })[x as 'dom']))];
	return `no ${words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words.at(-1)}` : (words[0] ?? 'part')} selected yet`;
}
/** the entry and its field: "pad_v of ec, V" */
export const placeSaid = (data: unknown, pointer: string): string => { const f = fieldOf(pointer); return `${entryName(data, pointer)}${f ? `, ${f.replaceAll('.', ' ')}` : ''}`; };
const fieldOf = (pointer: string) => pointer.slice(entryPtr(pointer).length).split('/').filter((x) => x && !['settings', 'override', 'select'].includes(x)).join('.');

export function openItems(o: OpenInput): OpenItem[] {
	const { data, reg, study } = o, out: OpenItem[] = [];
	if (!isObj(data)) return out;
	const seen = new Set<string>();
	const put = (i: OpenItem) => { const k = `${i.pointer} ${i.key ?? ''} ${i.kind === 'note' ? i.text : ''}`; if (!seen.has(k)) { seen.add(k); out.push(i); } };
	const feats = arr(isObj(data.geometry) ? data.geometry.features : null).filter(isObj);
	if (!feats.length) put({ pointer: '/geometry', key: '+', text: 'geometry: no shape yet', kind: 'stop' });
	else if (isObj(data.geometry) && data.geometry.dim === 3 && !feats.some((f) => f.enabled !== false && (BODIES.has(str(f.type)) || solidType(feats as never, f as never) !== null))) put({ pointer: '/geometry', key: '+', text: 'geometry: only sketches so far, extrude or revolve them', kind: 'stop' });

	// ---- what the check of the model says: entries this study does not read are notes
	const run = runnable(data, reg, study === null ? {} : { study });
	// what the run is refused for; a parameter without a value is said by itself, not by every place that uses it
	const lost = new Set(run.left.flatMap((l) => (l.pointer.startsWith('/params/') ? [l.pointer.split('/')[2]!] : [])));
	const unknown = (why: string) => /unknown (?:variable|parameter) '([^']+)'/.exec(why)?.[1] ?? '';
	const needs = run.data ? [] : run.needs, stops = new Set(needs.flatMap((n) => [entryPtr(n.pointer), ...(lost.has(unknown(n.why)) ? [entryPtr(`/params/${unknown(n.why)}`)] : [])]));
	const covered = new Set<string>();
	for (const i of o.issues) {
		if (i.severity === 'notice') continue;
		const at = entryPtr(i.pointer), said = plainWhy(i.message), none = said === 'nothing selected yet', f = none ? '' : fieldOf(i.pointer), why = none ? noneYet(data, reg, i.pointer) : said;
		covered.add(at);
		// "give exactly one of values or wavelengths" is said of the whole group: lead to the first one it names
		const first = i.pointer.endsWith('/settings') ? /^give (?:exactly |at least )?(?:one of )?(\w+)/.exec(said)?.[1] : undefined;
		put({ pointer: first ? `${i.pointer}/${first}` : i.pointer, text: `${entryName(data, i.pointer)}: ${f && !why.startsWith(f.split('.').at(-1)!) ? `${f} ` : ''}${why}`, kind: stops.has(at) ? 'stop' : 'note' });
	}
	for (const n of needs) if (!covered.has(entryPtr(n.pointer)) && !lost.has(unknown(n.why))) { covered.add(entryPtr(n.pointer)); put({ pointer: n.pointer, text: `${entryName(data, n.pointer)}: ${plainWhy(n.why)}`, kind: 'stop' }); }
	for (const l of o.left ?? []) { const p = placeOf(data, l.id); if (p && !covered.has(p)) put({ pointer: p, text: `${l.id}: ${l.why}`, kind: 'stop' }); }

	for (const [p, w] of o.typed ?? []) { const k = keysAt(data, entryPtr(p)); if (w.length && k && isObj(getKeys(data, k))) put({ pointer: p, key: 'typed', text: `${entryName(data, p)}: ${w.join(', ')} is no name of a part; choose one below the field`, kind: 'stop' }); }

	if (o.large && !o.refused?.length) put({ pointer: '/mesh/size', text: `mesh: ${o.large.replace(/^the mesh size of the model gives /, '')}, a length or a size may have the wrong unit`, kind: 'note' });
	for (const [i, m] of arr(data.materials).entries()) if (isObj(m) && axesOf(data, m)?.twice) put({ pointer: `/materials/${i}`, key: 'prop:axes', text: `${str(m.id)}: its direction is set in two places, choose one`, kind: 'stop' });

	// ---- the mesh: the picture is drawn with another one, Compute would stop
	if (o.meshFault) {
		const name = /refine selection '([^']+)'/.exec(o.meshFault)?.[1], i = name === undefined ? -1 : arr(isObj(data.mesh) ? data.mesh.refine : null).findIndex((r) => isObj(r) && strs(r.select).includes(name));
		const at = i < 0 ? '/mesh/size' : `/mesh/refine/${i}`;
		if (![...covered].some((c) => c.startsWith('/mesh/refine') || c === at)) put({ pointer: i < 0 ? at : `${at}/select`, text: `mesh: ${o.meshFault}`, kind: 'stop' });
	}

	// ---- what the chosen study solves
	const live = activeData(data) as O, st = arr(live.studies).filter(isObj);
	let s = study === null ? st[0] : st.find((x) => x.id === study);
	const solved = new Set<string>();
	for (let n = 0; s && n < 3; n++) { strs(s.physics).forEach((p) => solved.add(p)); const inner = s.type === 'parametric' && isObj(s.settings) ? s.settings.study : null; if (typeof inner !== 'string') break; s = st.find((x) => x.id === inner); }
	const phys = arr(live.physics).filter(isObj).filter((p) => solved.has(str(p.id)));
	if (feats.length && isObj(data.geometry) && data.geometry.dim === 3 && !(isObj(data.mesh) && isObj(data.mesh.size))) put({ pointer: '/mesh', key: '+', text: 'mesh: no size yet', kind: 'stop' });
	if (!st.length) put({ pointer: '/studies', key: '+', text: 'no study yet', kind: 'stop' });
	if (!arr(live.physics).length) put({ pointer: '/physics', key: '+', text: 'no physics yet', kind: 'stop' });

	// ---- values of the materials, each by its name and unit
	for (const g of o.gaps ?? []) {
		const at = placeOf(data, g.mat), to = g.setting && placeOf(data, g.setting.physics);
		if (g.prop === 'orientation' && at) put({ pointer: at, key: 'prop:axes', text: `${g.mat}: direction missing; its values depend on the direction, choose how it lies`, kind: 'stop' });
		else if (g.setting && to) put({ pointer: `${to}/settings/${g.setting.key}`, text: `${g.mat}: ${SETTING[g.prop] ?? g.prop}`, kind: 'stop' });
		else if (at) put(g.needsT ? { pointer: `${at}/T`, text: `${g.mat}: temperature missing (T, in K)${g.prop === 'T' ? '' : `; ${PLAIN[g.prop] ?? g.prop} of the library depends on it`}`, kind: 'stop' } : { pointer: at, key: `prop:${g.prop}`, text: `${g.mat}: ${valueText(g.prop, reg, g.zero)}${g.why ? `; ${g.why}` : ''}`, kind: g.note ? 'note' : 'stop' });
	}
	// ---- the readiness of the engine; an unfinished model is asked too, as far as it answers
	if (o.ready && phys.length && s) {
		let reasons: string[] = [];
		try { reasons = o.ready((run.data ?? live) as unknown as Spec, study ?? undefined).reasons; } catch { /* values are missing: said above */ }
		for (const r of reasons) {
			const l = leadOf(r, data, study);
			// said by the check of the model already
			if (!run.data && [...seen].some((k) => k.startsWith(`${l.pointer} `) || k.startsWith(`${l.pointer}/`))) continue;
			put({ ...l, text: plainReason(r), kind: 'stop' });
		}
	}

	// ---- steady problems that nothing holds
	const coupled = new Set(arr(live.couplings).filter(isObj).flatMap((c) => [str(c.from), str(c.to)]));
	if (s?.type === 'stationary') for (const p of phys) {
		const h = HOLDS[str(p.type)], id = str(p.id);
		if (!h || arr(p.bcs).some((b) => isObj(b) && h.types.includes(str(b.type)))) continue;
		// a coupled partner can hold it (a solid in a fluid, a chain of heat problems): the engine decides
		if (coupled.has(id) && arr(live.couplings).some((c) => isObj(c) && (c.from === id || c.to === id) && !ONE_WAY.has(str(c.type)))) continue;
		put({ pointer: placeOf(data, id) ?? '/physics', key: '+', text: `${id}: ${h.text}`, kind: 'stop' });
	}

	// ---- materials
	const mats = arr(live.materials).filter(isObj);
	if (o.library) for (const m of mats) {
		const ref = str(m.ref), id = ref.replace(/^materials\//, '');
		if (ref && !o.library.has(id)) put({ pointer: `${placeOf(data, str(m.id))}/ref`, text: `${str(m.id)}: the library has no material ${id}`, kind: 'stop' });
	}
	// what only the run could tell; not said twice
	if (!out.some((i) => i.kind === 'stop')) for (const r of o.refused ?? []) put({ ...leadOf(r, data, study), text: plainReason(r), kind: 'stop' });
	const T = o.parts ?? null;
	if (T) {
		const has = new Set([...meaning(T, mats.flatMap((m) => strs(m.select))).values()].flat());
		const want = new Set([...meaning(T, phys.filter((p) => !BARE.has(str(p.type))).flatMap((p) => strs(p.select))).values()].flat());
		const bare = [...want].filter((d) => !has.has(d)), names = bare.map((d) => d.slice(4));
		if (bare.length) put({ ...(mats.length ? { pointer: `${placeOf(data, str(mats.at(-1)!.id))}/select` } : { pointer: '/materials', key: '+' }), text: `no material for ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''}`, kind: 'stop' });

		// ---- names that fit nothing drawn, and pieces that were counted anew
		const names1 = (list: unknown, at: string, kind: 'stop' | 'note') => {
			const S = strs(list), m = meaning(T, S), gone = S.filter((x) => !m.get(x)!.length), moved = S.filter((x) => o.moved?.includes(x));
			if (gone.length) put({ pointer: `${at}/select`, text: `${entryName(data, at)}: ${gone.slice(0, 3).join(', ')} names nothing in the picture`, kind });
			else if (moved.length) put({ pointer: `${at}/select`, text: `${entryName(data, at)}: the pieces of ${[...new Set(moved.map((x) => (wholeOf(x) ?? x).replace(/^\w+:/, '')))].slice(0, 3).join(', ')} were counted anew; look if the right one is chosen`, kind: 'note' });
		};
		for (const [i, m] of arr(data.materials).entries()) if (isObj(m)) names1(m.select, `/materials/${i}`, 'stop');
		for (const [i, p] of arr(data.physics).entries()) if (isObj(p)) {
			const kind = solved.has(str(p.id)) ? 'stop' : 'note';
			names1(p.select, `/physics/${i}`, kind);
			for (const [j, b] of arr(p.bcs).entries()) if (isObj(b) && b.enabled !== false) names1(b.select, `/physics/${i}/bcs/${j}`, kind);
		}
		for (const [i, r] of arr(isObj(data.mesh) ? data.mesh.refine : null).entries()) if (isObj(r)) names1(r.select, `/mesh/refine/${i}`, 'stop');
	}

	// ---- shapes of a 3D model that no body takes: the model solves without them
	for (const id of loose(live)) {
		const all = arr((data.geometry as O).features).filter(isObj), k = all.findLastIndex((f) => f.enabled !== false && (f.type === 'extrude' || f.type === 'revolve')), t = all[k]!;
		put({ pointer: `/geometry/features/${k}/settings/${t.type === 'extrude' ? 'layers' : 'sketch'}`, text: `${id}: not a part of the model; ${t.type === 'extrude' ? `no layer of ${str(t.id)} uses it` : `${str(t.id)} does not turn it`}`, kind: 'note' });
	}

	// ---- couplings that exist and are not used
	const inner = s ? str(s.id) : null;
	for (const h of couplingHints(live, reg)) if (h.study === inner) put({
		pointer: '/couplings', key: '+', kind: 'note', text: `${h.from} and ${h.to} are solved without a coupling between them`,
		add: { name: `Add ${h.types[0]}`, op: { op: 'add', parent: '/couplings', type: h.types[0]!, from: h.from, to: h.to } },
	});
	return [...out.filter((i) => i.kind === 'stop'), ...out.filter((i) => i.kind === 'note')];
}
/** Sketches of a 3D model with an extrusion or a turned body that neither these nor a shape in them take. */
function loose(live: O): string[] {
	const geo = isObj(live.geometry) ? live.geometry : null, feats = arr(geo?.features).filter(isObj);
	if (geo?.dim !== 3 || !feats.some((f) => f.type === 'extrude' || f.type === 'revolve')) return [];
	const used = new Set<string>(), names = (v: unknown): void => { if (typeof v === 'string') used.add(v); else if (Array.isArray(v)) v.forEach(names); else if (isObj(v)) Object.values(v).forEach(names); };
	for (const f of feats) names(f.settings);
	return feats.filter((f) => isSketch(feats as never, f as never) && !used.has(str(f.id))).map((f) => str(f.id));
}
/** couplings that only bring a source or a strain: they hold nothing */
const ONE_WAY = new Set(['joule-heating', 'thermal-expansion', 'moisture-swelling', 'thermo-optic', 'electro-optic']);

/** "speed of sound missing (c, in m/s)" */
export function valueText(prop: string, reg: Registry, zero = false): string {
	const r = reg.get('property', prop), unit = r?.unit && r.unit !== '1' ? `, in ${prop === 'C' ? 'GPa, a matrix' : unitLabel(r.unit)}` : '';
	return `${PLAIN[prop] ?? r?.description?.split(/[(;,:]/)[0]!.trim().toLowerCase() ?? prop} ${zero ? 'must be 0 for this study' : 'missing'} (${prop}${unit})`;
}
const SETTING: Readonly<Record<string, string>> = {
	intrinsic_density: 'intrinsic carrier density missing (ni, in 1/cm^3)',
	mobility_low_field: 'carrier mobility missing (mobility: {kind: constant, mu_n: ..., mu_p: ...}, in cm^2/(V*s))',
};
/** a reason of the engine in the words of the page */
export const plainReason = (r: string) => r
	.replace(/^physics\.([\w-]+)\.settings\.(\w+) is required by the time study(?: '[^']*')? \((.*?)\)(, or startFrom in that study)?$/, (_, p, k, w, or) => `${p}: ${k} missing for the time study (${w})${or ? ', or start it from another study' : ''}`)
	.replace(/^([\w-]+): physics\.\1\.settings\.(\w+) is required by the time study(?: '[^']*')? \((.*?)\)(, or startFrom in that study)?$/, (_, p, k, w, or) => `${p}: ${k} missing for the time study (${w})${or ? ', or start it from another study' : ''}`)
	.replace(/ needs settings\.nModes >= 1$/, ' needs the number of modes (nModes)')
	.replace(/(?<=\bsettings\.)(\w+) is missing/, '$1 missing').replace(/ \(settings\.\w+\)/, '').replace(/\bsettings\.(?=\w)/g, '')
	.replace(/^([\w-]+): materials\.([\w-]+) has no (\w+).*$/, '$2 has no $3, which $1 needs').replace(/materials\.([\w-]+) has no (\w+) \(no override and no materials\/ ref\)/, '$1 has no $2').replace(/ in the spec\b/, '');
