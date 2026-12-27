// SPDX-License-Identifier: GPL-3.0-or-later
// Examples panel: width and hidden state of the examples page (kept between visits), its state on
// phones and in the workbench (`over`, not kept), which sections of the tree are open (kept in the tab) and which
// sections of the page are folded and which show all their examples instead of one row (kept between visits).
import { Folds } from '../ui/folds.svelte.ts';
import { Panes } from '../ui/panes.svelte.ts';

const OPEN = 'amp-examples-open';
class ExamplesSide {
	over = $state(false);
	panes = new Panes<'tree'>('amp-examples-panes', { tree: 280 }, { tree: 160 });
	/** px */
	max = 460;
	/** sections the visitor opened (true) or folded (false) */
	open = $state<Record<string, boolean>>({});
	folds = new Folds('amp-examples-folded');
	/** the listed sections show all examples, the others one row */
	all = new Folds('amp-examples-all');
	restore(): void {
		this.folds.restore();
		this.all.restore();
		try { this.open = JSON.parse(sessionStorage.getItem(OPEN) ?? '{}') as Record<string, boolean>; } catch { /* storage unavailable */ }
	}
	setOpen(id: string, open: boolean): void {
		this.open[id] = open;
		try { sessionStorage.setItem(OPEN, JSON.stringify(this.open)); } catch { /* storage unavailable */ }
	}
}
export const examples = new ExamplesSide();
