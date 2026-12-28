// SPDX-License-Identifier: GPL-3.0-or-later
// The text of a new model (DevLog-089 s.8): the space it lives in and nothing else. No size, material, physics or value
// is filled in; each block is added from the model tree.
import { applyPatch, type Registry } from '@amp/spec';
import type { JsonPatchOp } from '@amp/spec/types';
import { diffPatch } from './diff.ts';
import { treeOpPatch } from './edit-ops.ts';

export const SPACES = [
	{ id: '2d', name: '2D', tip: 'a cross-section, the same along the third direction' },
	{ id: '2d-axisym', name: '2D axisymmetric', tip: 'a cross-section turned about the z axis; r is the first coordinate' },
	{ id: '3d', name: '3D', tip: 'a body with three lengths' }
] as const;
export type Space = (typeof SPACES)[number]['id'];

/** Id of a model from its title: letters, digits and dashes. */
export const modelIdOf = (title: string): string => title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 60).replace(/-+$/, '') || 'model';

export function newModelText(space: Space, title: string): string {
	const t = title.trim() || 'New model';
	return `schema: amp-spec/0\nid: ${modelIdOf(t)}\ntitle: ${JSON.stringify(t)}\ngeometry:\n  dim: ${space === '3d' ? 3 : 2}\n${space === '2d-axisym' ? '  axisym: true\n' : ''}  features: []\nmaterials: []\nphysics: []\n`;
}

/** What New puts into a model beside its space: physics types, couplings (by type), the study type ('' = none). */
export interface NewPicks { physics: string[]; couplings: string[]; study: string }

/**
 * One patch over an empty model with the chosen parts, all without values: physics on no domain yet, the couplings between
 * them, one study that lists them all, and the mesh size to be typed. Undo leaves the empty model.
 */
export function newModelPatch(empty: unknown, reg: Registry, p: NewPicks): JsonPatchOp[] {
	let data = empty;
	const add = (parent: string, type: string) => {
		const r = treeOpPatch(data, { op: 'add', parent, type }, { reg });
		if (r.ok) data = applyPatch(data, r.patch).doc;
	};
	for (const t of p.physics) add('/physics', t);
	for (const t of p.couplings) add('/couplings', t);
	if (p.physics.length) add('/mesh', 'size');
	if (p.study && p.physics.length) add('/studies', p.study);
	return diffPatch(empty, data);
}

/** Couplings that exist between these physics in this space, sources first. */
export function couplingsBetween(reg: Registry, space: Space, physics: readonly string[]): string[] {
	return reg.list('coupling').filter((r) => !r.planned && r.for?.length === 2 && r.for.every((t) => physics.includes(t)) && (!r.dims || (r.dims.includes(space) && !r.plannedDims?.includes(space)))).map((r) => r.type);
}

type StudyUse = (spec: never, study: never, physicsId: string) => { reason?: string };
/** the usual study first: the first that fits is the one New offers */
const ORDER = ['stationary', 'mode', 'frequency', 'eigen', 'time', 'bands'];
/** Study types that can solve all chosen physics together; the others with the reason. */
export function studyChoices(empty: unknown, reg: Registry, p: Omit<NewPicks, 'study'>, use: StudyUse | undefined): Array<{ type: string; no: string }> {
	return reg.list('study').filter((r) => !r.planned && r.type !== 'parametric').map((r) => {
		const d = applyPatch(empty, newModelPatch(empty, reg, { ...p, study: r.type })).doc as { studies?: unknown[]; physics?: Array<{ id: string }> };
		const no = (use && d.studies?.[0] ? (d.physics ?? []).map((x) => use(d as never, d.studies![0] as never, x.id).reason).find((x) => x) : '') ?? '';
		return { type: r.type, no };
	}).sort((a, b) => (ORDER.indexOf(a.type) + 9) % 9 - (ORDER.indexOf(b.type) + 9) % 9);
}
