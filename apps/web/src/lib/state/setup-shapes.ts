// SPDX-License-Identifier: GPL-3.0-or-later
// Starting shapes of the start page. The sizes are example values. `parts` names the faces and bodies by what they are in
// the shape, so that a condition finds its place again on another shape: `a` and `b` the two ends, `side` the rest of the
// outside, `body` the bodies.
import type { IconName } from '../icons/map.ts';
import type { O } from './edit-base.ts';
import type { Space } from './new-model.ts';
import type { Example } from './setup-recipes.ts';

export interface Shape {
	id: string; name: string; icon: IconName; spaces: readonly Space[];
	/** the same kind of shape in another space */
	like: 'bar' | 'round' | 'two';
	params: Example[]; features: O[]; bodies: string[]; parts: { a: string[]; b: string[]; side: string[]; body: string[] };
	/** direction from end `a` to end `b` */
	axis: 'x' | 'y' | 'z';
	/** two flat faces opposite each other, each the other one moved along */
	repeats?: string[];
	/** a size that gives about the same number of elements whatever the sizes are */
	hmax: string;
}
const mm = (name: string, value: number, label: string): Example => ({ name, value, unit: 'mm', label });
const bnd = (id: string, ...s: string[]) => s.map((x) => `bnd:${id}.${x}`);
const shape = (s: Omit<Shape, 'bodies'>): Shape => ({ ...s, bodies: s.parts.body });

export const SHAPES: readonly Shape[] = [
	shape({ id: 'block', axis: 'x', repeats: bnd('block', 'xmin', 'xmax'), name: 'Block', icon: 'box', spaces: ['3d'], like: 'bar', params: [mm('L', 40, 'Length'), mm('W', 20, 'Width'), mm('H', 10, 'Height')], hmax: '(L*W*H)^(1/3)/8',
		features: [{ id: 'block', type: 'box', settings: { size: ['L', 'W', 'H'], center: ['L/2', 'W/2', 'H/2'] } }],
		parts: { a: bnd('block', 'xmin'), b: bnd('block', 'xmax'), side: bnd('block', 'zmax', 'zmin', 'ymin', 'ymax'), body: ['dom:block'] } }),
	shape({ id: 'cylinder', axis: 'z', repeats: bnd('cylinder', 'bottom', 'top'), name: 'Cylinder', icon: 'cylinder', spaces: ['3d'], like: 'round', params: [mm('R', 10, 'Radius'), mm('H', 40, 'Height')], hmax: '(R^2*H)^(1/3)/4',
		features: [{ id: 'cylinder', type: 'cylinder', settings: { radius: 'R', height: 'H', base: ['0 m', '0 m', '0 m'], axis: 'z' } }],
		parts: { a: bnd('cylinder', 'bottom'), b: bnd('cylinder', 'top'), side: bnd('cylinder', 'side'), body: ['dom:cylinder'] } }),
	shape({ id: 'layers', axis: 'z', name: 'Two layers', icon: 'extrude', spaces: ['3d'], like: 'two', params: [mm('L', 40, 'Length'), mm('W', 20, 'Width'), mm('H1', 10, 'Height of the lower layer'), mm('H2', 5, 'Height of the upper layer')], hmax: '(L*W*(H1+H2))^(1/3)/9',
		features: [{ id: 'lower', type: 'box', settings: { size: ['L', 'W', 'H1'], center: ['L/2', 'W/2', 'H1/2'] } }, { id: 'upper', type: 'box', settings: { size: ['L', 'W', 'H2'], center: ['L/2', 'W/2', 'H1+H2/2'] } }],
		parts: { a: bnd('lower', 'zmin'), b: bnd('upper', 'zmax'), side: [...bnd('lower', 'xmin', 'xmax', 'ymin', 'ymax'), ...bnd('upper', 'xmin', 'xmax', 'ymin', 'ymax')], body: ['dom:lower', 'dom:upper'] } }),
	shape({ id: 'plate', axis: 'x', repeats: bnd('plate', 'left', 'right'), name: 'Rectangle', icon: 'rect', spaces: ['2d'], like: 'bar', params: [mm('L', 40, 'Length'), mm('H', 20, 'Height')], hmax: 'sqrt(L*H)/15',
		features: [{ id: 'plate', type: 'rect', settings: { size: ['L', 'H'], center: ['L/2', 'H/2'] } }],
		parts: { a: bnd('plate', 'left'), b: bnd('plate', 'right'), side: bnd('plate', 'top', 'bottom'), body: ['dom:plate'] } }),
	shape({ id: 'ring', axis: 'y', name: 'Ring', icon: 'circle', spaces: ['2d'], like: 'round', params: [mm('R', 20, 'Outer radius'), mm('Ri', 8, 'Inner radius')], hmax: 'R/10',
		features: [{ id: 'disc', type: 'circle', settings: { center: ['0 m', '0 m'], radius: 'R' } }, { id: 'hole', type: 'circle', settings: { center: ['0 m', '0 m'], radius: 'Ri' } }, { id: 'ring', type: 'difference', settings: { base: 'disc', tools: ['hole'] } }],
		parts: { a: bnd('hole', 'edge'), b: bnd('disc', 'edge'), side: [], body: ['dom:ring'] } }),
	shape({ id: 'strips', axis: 'y', name: 'Two layers', icon: 'fragment', spaces: ['2d'], like: 'two', params: [mm('L', 40, 'Length'), mm('H1', 10, 'Height of the lower layer'), mm('H2', 5, 'Height of the upper layer')], hmax: 'sqrt(L*(H1+H2))/15',
		features: [{ id: 'lower', type: 'rect', settings: { size: ['L', 'H1'], center: ['L/2', 'H1/2'] } }, { id: 'upper', type: 'rect', settings: { size: ['L', 'H2'], center: ['L/2', 'H1+H2/2'] } }],
		parts: { a: bnd('lower', 'bottom'), b: bnd('upper', 'top'), side: [...bnd('lower', 'left', 'right'), ...bnd('upper', 'left', 'right')], body: ['dom:lower', 'dom:upper'] } }),
	shape({ id: 'rod', axis: 'y', name: 'Cylinder', icon: 'rect', spaces: ['2d-axisym'], like: 'bar', params: [mm('R', 10, 'Radius'), mm('H', 40, 'Height')], hmax: 'sqrt(R*H)/12',
		features: [{ id: 'rod', type: 'rect', settings: { size: ['R', 'H'], center: ['R/2', 'H/2'] } }],
		parts: { a: bnd('rod', 'bottom'), b: bnd('rod', 'top'), side: bnd('rod', 'right'), body: ['dom:rod'] } }),
	shape({ id: 'tube', axis: 'x', name: 'Tube', icon: 'rect', spaces: ['2d-axisym'], like: 'round', params: [mm('Ri', 10, 'Inner radius'), mm('R', 20, 'Outer radius'), mm('H', 40, 'Height')], hmax: 'sqrt((R-Ri)*H)/12',
		features: [{ id: 'tube', type: 'rect', settings: { size: ['R-Ri', 'H'], center: ['(R+Ri)/2', 'H/2'] } }],
		parts: { a: bnd('tube', 'left'), b: bnd('tube', 'right'), side: bnd('tube', 'bottom', 'top'), body: ['dom:tube'] } }),
];
export const shapeOf = (id: string): Shape | null => SHAPES.find((s) => s.id === id) ?? null;
/** no shape: a model without bodies, whose conditions are set in the workbench */
export const EMPTY: Shape = { id: 'empty', name: 'Empty', icon: 'close', spaces: [], like: 'bar', params: [], features: [], bodies: [], parts: { a: [], b: [], side: [], body: [] }, axis: 'x', hmax: '' };
