// SPDX-License-Identifier: GPL-3.0-or-later
// The text of a new model (DevLog-089 s.8): the space it lives in and nothing else. No size, material, physics or value
// is filled in; each block is added from the model tree.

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
