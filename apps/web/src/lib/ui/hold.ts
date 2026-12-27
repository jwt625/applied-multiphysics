// SPDX-License-Identifier: GPL-3.0-or-later
// Folds or opens a section without moving its title under the pointer. When the rest of the page is too short to keep
// the title in place, empty room is added at the end of the page; it goes away as the visitor scrolls up.
import { flushSync } from 'svelte';

const room = new WeakMap<Element, HTMLElement>();

function fit(view: HTMLElement, el: HTMLElement): void {
	// a page that is not scrolled keeps its titles in place by itself
	const need = view.scrollTop <= 0 ? 0 : Math.max(0, view.scrollTop + view.clientHeight - (view.scrollHeight - el.offsetHeight));
	if (need < el.offsetHeight) el.style.height = `${need}px`;
}
/** empty room at the end of `view`, px */
export const heldRoom = (view: HTMLElement): number => room.get(view)?.offsetHeight ?? 0;

export function foldInPlace(view: HTMLElement, title: HTMLElement, change: () => void): void {
	let el = room.get(view);
	if (!el?.isConnected) {
		const add = document.createElement('div');
		view.append(add);
		view.addEventListener('scroll', () => fit(view, add), { passive: true });
		room.set(view, add);
		el = add;
	}
	const at = title.getBoundingClientRect().top;
	el.style.height = `${el.offsetHeight + view.scrollHeight}px`;
	flushSync(change);
	view.scrollTop += title.getBoundingClientRect().top - at;
	fit(view, el);
}
