// SPDX-License-Identifier: GPL-3.0-or-later
// The starting shape of each space on the start page. The sizes are example values. `parts` names the faces and bodies by
// what they are in the shape, so that one recipe (setup-recipes.ts) puts its conditions on every shape: `a` and `b` the two
// ends, `side` the rest of the outside.
import type { O } from './edit-base.ts';
import type { Space } from './new-model.ts';
import type { Example } from './setup-recipes.ts';

export interface Shape {
	name: string; params: Example[]; features: O[];
	/** a solid comes first, a fluid on it second */
	bodies: string[]; parts: { a: string[]; b: string[]; side: string[] };
	/** direction from end `a` to end `b` */
	axis: 'x' | 'y' | 'z';
	/** the two ends are flat and each is the other one moved along */
	repeats?: boolean;
	/** a size that gives about the same number of elements whatever the sizes are */
	hmax: string;
}
const mm = (name: string, value: number, label: string): Example => ({ name, value, unit: 'mm', label });
const bnd = (id: string, ...s: string[]) => s.map((x) => `bnd:${id}.${x}`);

const ONE: Readonly<Record<Space, Shape>> = {
	'2d': { axis: 'x', repeats: true, name: 'rectangle', params: [mm('L', 40, 'Length'), mm('H', 20, 'Height')], hmax: 'sqrt(L*H)/15',
		features: [{ id: 'plate', type: 'rect', settings: { size: ['L', 'H'], center: ['L/2', 'H/2'] } }], bodies: ['dom:plate'],
		parts: { a: bnd('plate', 'left'), b: bnd('plate', 'right'), side: bnd('plate', 'top', 'bottom') } },
	'2d-axisym': { axis: 'y', name: 'cylinder', params: [mm('R', 10, 'Radius'), mm('H', 40, 'Height')], hmax: 'sqrt(R*H)/12',
		features: [{ id: 'rod', type: 'rect', settings: { size: ['R', 'H'], center: ['R/2', 'H/2'] } }], bodies: ['dom:rod'],
		parts: { a: bnd('rod', 'bottom'), b: bnd('rod', 'top'), side: bnd('rod', 'right') } },
	'3d': { axis: 'x', repeats: true, name: 'block', params: [mm('L', 40, 'Length'), mm('W', 20, 'Width'), mm('H', 10, 'Height')], hmax: '(L*W*H)^(1/3)/8',
		features: [{ id: 'block', type: 'box', settings: { size: ['L', 'W', 'H'], center: ['L/2', 'W/2', 'H/2'] } }], bodies: ['dom:block'],
		parts: { a: bnd('block', 'xmin'), b: bnd('block', 'xmax'), side: bnd('block', 'zmax', 'zmin', 'ymin', 'ymax') } },
};
/** a solid with a fluid on it */
const WET: Readonly<Record<Space, Shape>> = {
	'2d': { axis: 'y', name: 'rectangle', params: [mm('L', 40, 'Length'), mm('H1', 10, 'Height of the solid'), mm('H2', 5, 'Height of the fluid')], hmax: 'sqrt(L*(H1+H2))/15',
		features: [{ id: 'solid', type: 'rect', settings: { size: ['L', 'H1'], center: ['L/2', 'H1/2'] } }, { id: 'fluid', type: 'rect', settings: { size: ['L', 'H2'], center: ['L/2', 'H1+H2/2'] } }], bodies: ['dom:solid', 'dom:fluid'],
		parts: { a: bnd('solid', 'bottom'), b: bnd('fluid', 'top'), side: [...bnd('solid', 'left', 'right'), ...bnd('fluid', 'left', 'right')] } },
	'2d-axisym': { axis: 'y', name: 'cylinder', params: [mm('R', 10, 'Radius'), mm('H1', 10, 'Height of the solid'), mm('H2', 5, 'Height of the fluid')], hmax: 'sqrt(R*(H1+H2))/12',
		features: [{ id: 'solid', type: 'rect', settings: { size: ['R', 'H1'], center: ['R/2', 'H1/2'] } }, { id: 'fluid', type: 'rect', settings: { size: ['R', 'H2'], center: ['R/2', 'H1+H2/2'] } }], bodies: ['dom:solid', 'dom:fluid'],
		parts: { a: bnd('solid', 'bottom'), b: bnd('fluid', 'top'), side: [...bnd('solid', 'right'), ...bnd('fluid', 'right')] } },
	'3d': { axis: 'z', name: 'block', params: [mm('L', 40, 'Length'), mm('W', 20, 'Width'), mm('H1', 10, 'Height of the solid'), mm('H2', 5, 'Height of the fluid')], hmax: '(L*W*(H1+H2))^(1/3)/9',
		features: [{ id: 'solid', type: 'box', settings: { size: ['L', 'W', 'H1'], center: ['L/2', 'W/2', 'H1/2'] } }, { id: 'fluid', type: 'box', settings: { size: ['L', 'W', 'H2'], center: ['L/2', 'W/2', 'H1+H2/2'] } }], bodies: ['dom:solid', 'dom:fluid'],
		parts: { a: bnd('solid', 'zmin'), b: bnd('fluid', 'zmax'), side: [...bnd('solid', 'xmin', 'xmax', 'ymin', 'ymax'), ...bnd('fluid', 'xmin', 'xmax', 'ymin', 'ymax')] } },
};
/** a plate with an electrode on each of its two large faces */
const PLATE: Readonly<Partial<Record<Space, Shape>>> = {
	'2d': { ...ONE['2d'], axis: 'y', parts: { a: bnd('plate', 'bottom'), b: bnd('plate', 'top'), side: bnd('plate', 'left', 'right') } },
	'3d': { ...ONE['3d'], axis: 'z', parts: { a: bnd('block', 'zmin'), b: bnd('block', 'zmax'), side: bnd('block', 'xmin', 'xmax', 'ymin', 'ymax') } },
};
/** The shape a choice starts with. */
export const shapeFor = (space: Space, couplings: readonly string[]): Shape => (couplings.includes('acoustic-structure') ? WET : couplings.includes('piezoelectric') ? { ...ONE, ...PLATE } : ONE)[space];
