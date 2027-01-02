// SPDX-License-Identifier: GPL-3.0-or-later
// What can be done with a row of the model tree (DevLog-088): one list in one order for the menu of the tree and the
// buttons of the Settings panel. An action that does not apply stays in its place, with the reason in a few words.
import { parseYamlDocument } from '@amp/spec/yaml-edit';
import type { IconName } from '../icons/map';
import type { TreeNode } from './tree';
import { repeatNo } from './array-ops.ts';

export type TreeAction = 'show' | 'rename' | 'duplicate' | 'repeat' | 'toggle' | 'up' | 'down' | 'yaml' | 'delete';
export interface NodeAction { id: TreeAction; icon: IconName; name: string; tip?: string; key?: string; /** why it does not apply ('' = it does) */ no: string }

const NAMED = new Set(['param', 'feature', 'material', 'phys', 'bc', 'coupling', 'study', 'result']);
/** the name can be changed in the tree: the references follow */
export const renamable = (n: TreeNode) => NAMED.has(n.kind);
const keysOf = (pointer: string) => pointer.split('/').slice(1).map((k) => (/^\d+$/.test(k) ? Number(k) : k.replaceAll('~1', '/').replaceAll('~0', '~')));

/** `siblings`: length of the list that holds the node; `also`: how many other nodes a Delete takes with it; `from`: what a Delete takes it out of, "3 selections" */
export function nodeActions(n: TreeNode, siblings: number, also = 0, from = ''): NodeAction[] {
	const result = n.kind === 'result', mesh = n.kind === 'meshsize' || n.kind === 'refine';
	const at = Number(/\/(\d+)$/.exec(n.pointer)?.[1] ?? 0);
	const fixed = renamable(n) || mesh ? '' : 'not for this row';
	const order = fixed || (n.kind === 'param' || n.kind === 'meshsize' ? 'has no order' : '');
	/** its own switch: that of its group is at the group */
	const off = !!n.off && !n.offByGroup;
	const twice = n.kind === 'coupling' ? 'would count twice' : n.kind === 'meshsize' ? 'one per model' : '';
	return [
		{ id: 'show', icon: 'show', name: 'Show', tip: 'in the graphics', no: result && n.section === 'plots' ? '' : 'plots only' },
		{ id: 'rename', icon: 'rename', name: 'Rename', key: 'F2', no: fixed || (mesh ? 'has no name' : '') },
		{ id: 'duplicate', icon: 'duplicate', name: 'Duplicate', no: fixed || twice },
		{ id: 'repeat', icon: 'copies', name: 'Repeat', tip: 'a row or a lattice of copies; what uses the shape then uses all of them', no: n.kind === 'feature' ? repeatNo(n.sub ?? '') : 'shapes only' },
		{ id: 'toggle', icon: 'disable', name: off ? 'Enable' : 'Disable', tip: result ? (off ? 'compute it again' : n.offByGroup ? 'its group is switched off already; enable that one to see it' : 'not computed, nor what reads it') : off ? 'use it again' : 'left out of the geometry and the solve', no: fixed || (result || n.kind === 'feature' || n.kind === 'bc' ? '' : 'shapes, conditions and results') },
		{ id: 'up', icon: 'up', name: 'Move up', no: order || (at === 0 ? 'already first' : '') },
		{ id: 'down', icon: 'down', name: 'Move down', no: order || (at >= siblings - 1 ? 'already last' : '') },
		{ id: 'yaml', icon: 'yaml', name: 'Copy as YAML', no: '' },
		{ id: 'delete', icon: 'delete', name: also ? `Delete (+${also})` : from ? `Delete and take it out of ${from}` : 'Delete', key: 'Del', tip: also ? 'with the nodes that read it' : '', no: fixed },
	];
}

/** the part of the model file under `pointer`, as written there (comments included), moved to the left margin */
export function nodeYaml(text: string, pointer: string): string {
	if (!pointer) return text;
	const node = parseYamlDocument(text).getIn(keysOf(pointer), true) as { range?: [number, number, number] | null } | undefined;
	if (!node?.range) return '';
	const from = node.range[0], indent = from - (text.lastIndexOf('\n', from - 1) + 1);
	const margin = new RegExp(`^ {0,${indent}}`);
	return `${text.slice(from, node.range[1]).trimEnd().split('\n').map((l, i) => (i ? l.replace(margin, '') : l)).join('\n')}\n`;
}

/** length of the list that holds the node */
export function siblingsOf(data: unknown, pointer: string): number {
	let v: unknown = data;
	for (const k of keysOf(pointer).slice(0, -1)) v = (v as Record<string, unknown> | null | undefined)?.[k];
	return Array.isArray(v) ? v.length : 0;
}
