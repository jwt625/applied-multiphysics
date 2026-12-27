// SPDX-License-Identifier: GPL-3.0-or-later
// Tree panel of the Materials pages: width and hidden state, kept between visits. On a phone the tree is an overlay
// (`over`) that starts closed and is not kept. `folds`: folded sections of the material pages, by foldKey.
import { Folds } from '../ui/folds.svelte.ts';
import { Panes } from '../ui/panes.svelte.ts';

/** entry kept until 2026-12-26: {open, width} */
function older(): unknown {
	const v = JSON.parse(localStorage.getItem('amp.materials.tree') ?? 'null') as { open?: boolean; width?: number } | null;
	return v && { tree: v.width, shut: v.open === false ? ['tree'] : [] };
}

class Side {
	over = $state(false);
	panes = new Panes<'tree'>('amp-materials-panes', { tree: 200 }, { tree: 150 }, older);
	/** px */
	max = 460;
	folds = new Folds('amp-material-folded');
}
export const side = new Side();
/** `anchor`: element id of the section */
export const foldKey = (material: string, anchor: string): string => `${material} ${anchor}`;
