// SPDX-License-Identifier: GPL-3.0-or-later
// Model Builder tree generated from the spec data (not a fixed tree): one node per spec block and per element of its
// lists, labelled by id and type; issue counts from the validation issues under each node's JSON Pointer.
// Results (DevLog-027): fixed folders with "+" menus (plot-ops.ts) and nodes flagged for the context actions.
import { chainText } from '../results/chains.ts';
import type { SpecIssue } from '@amp/spec';
import { isUnfinished } from './open-items.ts';
import type { SolveStep } from '../engine/physics.ts';
import { COUPLINGS, physicsInfo } from '../icons/map.ts';

export interface TreeNode {
	key: string;
	label: string;
	sub?: string;
	pointer: string;
	kind: 'params' | 'param' | 'geometry' | 'feature' | 'materials' | 'material' | 'physics' | 'phys' | 'bc' | 'couplings' | 'coupling' | 'mesh' | 'meshsize' | 'refine' | 'studies' | 'study' | 'step' | 'results' | 'rfolder' | 'result' | 'provenance' | 'assumptions' | 'missing' | 'model';
	children: TreeNode[];
	issues: number;
	/** keys of the object shown as child nodes (not as form fields) */
	childKeys?: string[];
	/** results (DevLog-027): section of a folder, group or node; id of the node; its group's id (items); "+" menu; disabled */
	/** hover detail: what a plot, evaluation or dataset reads */
	tip?: string;
	section?: 'datasets' | 'evaluations' | 'tables' | 'plots';
	rid?: string;
	group?: string;
	addable?: boolean;
	off?: boolean;
	/** only because its group is: its own switch is on */
	offByGroup?: boolean;
	/** a solver step: its study, and the places of its settings in the model (nothing is copied) */
	study?: string;
	forms?: Array<{ title: string; pointer: string; keys?: readonly string[] }>;
	/** everything that counts here is only not filled in yet; nothing is wrong */
	unfinished?: boolean;
	/** a block the model does not have yet */
	empty?: boolean;
}

/** Folder labels of the Results branch (DevLog-023 s.3.4). */
export const RESULT_FOLDERS = [['datasets', 'Datasets'], ['evaluations', 'Evaluations'], ['tables', 'Tables'], ['plots', 'Plots']] as const;

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);
const arr = (x: unknown): O[] => (Array.isArray(x) ? (x.filter(isObj) as O[]) : []);
const s = (x: unknown) => (typeof x === 'string' ? x : '');

/** `steps`: solver steps of a study from the engine, once it is loaded */
export function buildTree(data: unknown, issues: readonly SpecIssue[], steps?: (study: string) => readonly SolveStep[]): TreeNode[] {
	if (!isObj(data)) return [];
	const here = (p: string) => issues.filter((i) => i.severity !== 'notice' && (i.pointer === p || i.pointer.startsWith(p + '/'))), count = (p: string) => here(p).length;
	const node = (kind: TreeNode['kind'], pointer: string, label: string, sub = '', children: TreeNode[] = [], childKeys?: string[]): TreeNode => ({
		key: pointer || '/', kind, pointer, label, ...(sub ? { sub } : {}), children, issues: count(pointer), ...(count(pointer) && here(pointer).every((i) => isUnfinished(i, data)) ? { unfinished: true } : {}), ...(childKeys ? { childKeys } : {})
	});
	const list = (kind: TreeNode['kind'], ptr: string, items: O[], child: (o: O, i: number) => TreeNode[] = () => [], childKeys?: string[]) =>
		items.map((o, i) => node(kind, `${ptr}/${i}`, s(o.id) || `#${i}`, s(o.type), child(o, i), childKeys));
	/** the dataset a results node reads, down to the solution */
	const reads = (o: O, group?: O): { tip?: string } => { const id = s(o.data) || s(group?.data), t = id ? chainText(data, id) : ''; return t ? { tip: `reads ${t}` } : {}; };
	const out: TreeNode[] = [];
	out.push(node('model', '', s(data.title) || s(data.id), s(data.id), [], ['params', 'geometry', 'materials', 'physics', 'couplings', 'mesh', 'studies', 'results', 'provenance', 'assumptions', 'missing', 'views']));
	// every block of a model is a row, also while it is empty: "+" on the row adds to it (DevLog-089 s.8)
	const params = isObj(data.params) ? data.params : {}, names = Object.keys(params);
	const block = (n: TreeNode): TreeNode => (n.children.length ? n : { ...n, empty: true });
	const g = isObj(data.geometry) ? data.geometry : {}, m = isObj(data.mesh) ? data.mesh : {};
	const offs = (ns: TreeNode[], os: O[]) => ns.map((n, i) => (os[i]?.enabled === false ? { ...n, off: true } : n));
	const feats = arr(g.features);
	out.push(block(node('params', '/params', 'Parameters', names.length ? String(names.length) : '', names.map((k) => node('param', `/params/${k}`, k)))));
	out.push(block(node('geometry', '/geometry', 'Geometry', g.dim ? `${g.dim}D${g.axisym ? ' axisym' : ''}` : '', offs(list('feature', '/geometry/features', feats), feats), ['features'])));
	out.push(block(node('materials', '/materials', 'Materials', '', list('material', '/materials', arr(data.materials)))));
	out.push(block(node('physics', '/physics', 'Physics', '', list('phys', '/physics', arr(data.physics), (p, i) => offs(list('bc', `/physics/${i}/bcs`, arr(p.bcs)), arr(p.bcs)), ['bcs']))));
	out.push(block(node('couplings', '/couplings', 'Couplings', '', list('coupling', '/couplings', arr(data.couplings)))));
	const cells: TreeNode[] = isObj(m.size) ? [node('meshsize', '/mesh/size', 'Size')] : [];
	cells.push(...arr(m.refine).map((r, i) => node('refine', `/mesh/refine/${i}`, `Refine ${i + 1}`, Array.isArray(r.select) ? r.select.join(' ') : '')));
	out.push(block(node('mesh', '/mesh', 'Mesh', s(m.mesher), cells, ['size', 'refine'])));
	out.push(block(node('studies', '/studies', 'Studies', '', list('study', '/studies', arr(data.studies), (st, i) => stepNodes(st, `/studies/${i}`)))));
	/** what a study solves one after the other: rows only where there is more than one physics. A sweep repeats those of its study */
	function stepNodes(st: O, ptr: string): TreeNode[] {
		const all = st.type === 'parametric' || !steps ? [] : steps(s(st.id)), P = arr(data && isObj(data) ? data.physics : []), C = arr(isObj(data) ? data.couplings : []);
		if (all.length < 2 && !(all[0]?.physics.length! > 1)) return [];
		const typeOf = (id: string) => s(P.find((p) => p.id === id)?.type), full = (id: string) => { const t = typeOf(id); return `${physicsInfo(t).full}${P.filter((p) => p.type === t).length > 1 ? ` (${id})` : ''}`; };
		return all.map((x, k) => {
			const forms = x.settings.flatMap((f) => {
				const L = f.kind === 'physics' ? P : C, j = L.findIndex((o) => o.id === f.id), list = f.kind === 'physics' ? 'physics' : 'couplings';
				return j < 0 ? [] : [{ title: f.kind === 'physics' ? full(f.id) : (COUPLINGS[s(L[j]!.type)]?.label ?? f.id), pointer: `/${list}/${j}/settings`, ...(f.keys ? { keys: f.keys } : {}) }];
			});
			const label = x.label ?? x.physics.map(full).join(' + ');
			return { ...node('step', `${ptr}/#${k}`, label, x.physics.map(typeOf).join(' + ')), study: s(st.id), forms, tip: `step ${k + 1} of ${all.length}: ${x.physics.join(' + ')}`, issues: 0 };
		});
	}
	// results (CONTRACTS C10, DevLog-027): folders Datasets / Evaluations / Tables / Plots (also when the block is absent),
	// one node per dataset, evaluation group, table and plot group, items under their group; "+" on folders and groups
	{
		const r = isObj(data.results) ? data.results : {};
		const folders: TreeNode[] = [];
		for (const [sec, label] of RESULT_FOLDERS) {
			const grouped = sec === 'evaluations' || sec === 'plots';
			const items = arr(r[sec]);
			const offOf = (o: O) => o.enabled === false;
			const kids = items.map((o, i) => {
				const ptr = `/results/${sec}/${i}`, gid = s(o.id);
				const sub = sec === 'tables' ? `table of ${s(o.from)}` : sec === 'evaluations' ? 'group' : s(o.type);
				const ch = grouped ? arr(o.items).map((it, j) => ({ ...node('result', `${ptr}/items/${j}`, s(it.id) || `#${j}`, s(it.type)), section: sec, rid: s(it.id), group: gid, off: offOf(o) || offOf(it), ...(offOf(o) && !offOf(it) ? { offByGroup: true } : {}), ...reads(it, o) })) : [];
				return { ...node('result', ptr, gid || `#${i}`, sub, ch, grouped ? ['items', 'view'] : undefined), section: sec, rid: gid, addable: grouped || sec === 'datasets', off: offOf(o), ...(sec !== 'tables' && o.type !== 'solution' && o.type !== 'join' ? reads(o) : {}) };
			});
			folders.push({ ...node('rfolder', `/results/${sec}`, label, items.length ? String(items.length) : '', kids), section: sec, addable: true });
		}
		out.push({ ...node('results', '/results', 'Results', '', folders, ['datasets', 'evaluations', 'tables', 'plots']), addable: true });
	}
	// notes: their entries are rows of the form (workbench/NotesForm.svelte), not of the tree
	const values = isObj(data.provenance) ? Object.keys((data.provenance.values as O) ?? {}) : null;
	for (const [kind, label, list] of [['provenance', 'Sources', values], ['assumptions', 'Assumptions', data.assumptions], ['missing', 'Open points', data.missing]] as const)
		out.push({ ...node(kind, `/${kind}`, label, Array.isArray(list) ? String(list.length) : ''), addable: true, ...(Array.isArray(list) ? {} : { empty: true }) });
	return out;
}

export function findNode(nodes: TreeNode[], pointer: string): TreeNode | null {
	for (const n of nodes) {
		if (n.pointer === pointer) return n;
		const c = findNode(n.children, pointer);
		if (c) return c;
	}
	return null;
}
