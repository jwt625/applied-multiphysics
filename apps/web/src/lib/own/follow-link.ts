// SPDX-License-Identifier: GPL-3.0-or-later
// A link pasted into the address of an open workbench that differs only after the "#" does not load the page by itself:
// the model of the new link is opened here. The open one stays when it is kept nowhere and the visitor says so.
import { own } from './store.svelte';
import { drafts } from './drafts.svelte';
import type { ModelState } from '../state/model.svelte';

export const linkCode = (hash: string, key: 'm' | 'd'): string => new RegExp(`(?:^#|&)${key}=([^&]+)`).exec(hash)?.[1] ?? '';

/** Another model in the new address than in the old one. */
export function otherModel(now: URL, opened: { carried: string; share: string }): boolean {
	const m = linkCode(now.hash, 'm'), d = linkCode(now.hash, 'd');
	return !now.searchParams.get('own') && ((m !== '' && m !== opened.carried) || (d !== '' && d !== opened.share));
}

export function followLinks(opened: { carried: string; share: string }, model: () => ModelState | undefined): () => void {
	const go = async (e: HashChangeEvent) => {
		const to = location.href;
		if (!otherModel(new URL(to), opened)) return;
		const el = document.activeElement;
		if (el instanceof HTMLInputElement && el.type !== 'range') el.blur();
		await model()?.edit(() => null, '');
		if ((!(await own.settled()) || drafts.unkept) && !confirm('The link opens another model. The changes of the open one are not saved and will be lost. Open the link?')) {
			history.replaceState(history.state, '', e.oldURL);
			return;
		}
		own.leaving = true;
		// saving the last edit may have given the open model an address of its own
		history.replaceState(history.state, '', to);
		location.reload();
	};
	const on = (e: HashChangeEvent) => void go(e);
	addEventListener('hashchange', on);
	return () => removeEventListener('hashchange', on);
}
