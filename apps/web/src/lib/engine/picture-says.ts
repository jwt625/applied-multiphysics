// SPDX-License-Identifier: GPL-3.0-or-later
// What the picture of a geometry says about the mesh of the model (picture.ts).
import type { Picture } from './picture';

/** The mesh of the model cannot be built, so Compute would stop: the picture has a size of its own then. A size that is
 *  not typed yet, or one too fine to be drawn, is no fault of the model. */
export const meshFault = (p: Pick<Picture, 'auto'> | null | undefined): string =>
	(!p?.auto || /^(no mesh size yet|the mesh size of the model gives about |sketches over each other|bodies lie in each other)/.test(p.auto) ? '' : p.auto);
