// SPDX-License-Identifier: GPL-3.0-or-later
// The guide of a first visit once more, from its first step: the page of examples. The link of the header goes there, it
// keeps the changes of the open model.
import { guide } from './bench.svelte';
import { writeGuide } from './store';

export function guideAgain(examples: boolean): void {
	writeGuide({ at: 'welcome' });
	if (!examples) { document.querySelector<HTMLAnchorElement>('header .brand')?.click(); return; }
	document.querySelector('.land .view')?.scrollTo({ top: 0, behavior: 'instant' });
	guide.again++;
}
