// SPDX-License-Identifier: GPL-3.0-or-later
// Tree panel of the Materials pages: width and hidden state, kept between visits. On a phone the tree is an overlay
// (`over`) that starts closed and is not kept.
import { Panes } from '../ui/panes.svelte';

class Side {
	over = $state(false);
	panes = new Panes<'tree'>('amp-materials-panes', { tree: 200 }, { tree: 150 });
	/** px */
	max = 460;
}
export const side = new Side();
