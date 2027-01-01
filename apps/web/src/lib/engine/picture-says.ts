// SPDX-License-Identifier: GPL-3.0-or-later
// What the picture of a geometry says about the mesh of the model (picture.ts).
/** a run that was not started because its mesh would be very large, or its memory above the limit: the visitor can go on */
export const isLarge = (reasons: readonly string[]): boolean => /^(the mesh size of the model gives about |this run needs about .* of memory)/.test(reasons[0] ?? '');
/** a run whose mesh is above what the mesher can build: only a larger element size helps */
export const isOver = (reasons: readonly string[]): boolean => /^this element size needs .* can be built /.test(reasons[0] ?? '');
import type { Picture } from './picture';

/** The mesh of the model cannot be built, so Compute would stop: the picture has a size of its own then. A size that is
 *  not typed yet, or one too fine to be drawn, is no fault of the model. */
export const meshFault = (p: Pick<Picture, 'auto'> | null | undefined): string =>
	(!p?.auto || /^(no mesh size yet|the mesh size of the model gives about |sketches over each other|bodies lie in each other)/.test(p.auto) ? '' : p.auto);
