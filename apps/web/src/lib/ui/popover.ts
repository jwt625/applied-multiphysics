// SPDX-License-Identifier: GPL-3.0-or-later
// What every opened text of the page has in common (InfoPop.svelte, Tip.svelte, the readouts of the plots): how it closes
// and where it stands. No timer closes it: a tap or click elsewhere does, Escape does, and opening another one does.

/** a finger or pen that moved farther than this (px) between down and up has scrolled or dragged, not tapped */
const TAP_MOVE = 10;

/** Calls `tap` for each press that ends where it began. Works from pointer events: Safari on a phone sends no click to the
 *  document for a tap on plain text. A press that turns into a scroll ends with pointercancel and does not count. */
export function onTap(tap: (e: PointerEvent, from: Element | null) => void): () => void {
	let at: { id: number; x: number; y: number; el: Element | null } | null = null;
	const down = (e: PointerEvent) => { at = e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, el: e.target as Element | null } : null; };
	const up = (e: PointerEvent) => {
		const a = at;
		at = null;
		if (a && a.id === e.pointerId && Math.hypot(e.clientX - a.x, e.clientY - a.y) <= TAP_MOVE) tap(e, a.el);
	};
	const cancel = () => { at = null; };
	addEventListener('pointerdown', down, true);
	addEventListener('pointerup', up, true);
	addEventListener('pointercancel', cancel, true);
	return () => { removeEventListener('pointerdown', down, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', cancel, true); };
}

/** what is open now; a box opened from inside another one stands on it and closes first */
const open: Array<{ close: () => void; holds: (n: Node | null) => boolean }> = [];

/** Keeps a text open until a tap or click outside `inside`, Escape, or the opening of another one; returns the clean-up.
 *  A finger that scrolls the page leaves it open; a mouse button closes it as soon as it is pressed. */
export function keepOpen(inside: () => Array<Element | null | undefined>, close: () => void): () => void {
	const outside = (n: EventTarget | null) => !inside().some((x) => x?.contains(n as Node | null));
	const me = { close, holds: (n: Node | null) => !outside(n) }, from = inside()[0] ?? null;
	while (open.length && open.at(-1)!.close !== close && !open.at(-1)!.holds(from)) { const had = open.at(-1)!; had.close(); if (open.at(-1) === had) open.pop(); }
	open.push(me);
	const press = (e: PointerEvent) => { if (e.pointerType === 'mouse' && outside(e.target)) close(); };
	const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && open.at(-1) === me) { e.stopImmediatePropagation(); close(); } };
	const offTap = onTap((_, from) => { if (outside(from)) close(); });
	addEventListener('pointerdown', press, true);
	document.addEventListener('keydown', key);
	return () => {
		const at = open.indexOf(me);
		if (at >= 0) open.splice(at, 1);
		offTap();
		removeEventListener('pointerdown', press, true);
		document.removeEventListener('keydown', key);
	};
}

/** Holds a fixed box next to its anchor, whole on the screen, while the page scrolls, the window or the box changes its
 *  size; `set` gets the style. An anchor that a re-render took away leaves the box where it was. */
export function follow(anchor: Element, box: HTMLElement, set: (style: string) => void, minWidth = 0): () => void {
	const place = () => {
		const r = anchor.getBoundingClientRect();
		if (!anchor.isConnected || (!r.width && !r.height)) return;
		const w = Math.max(minWidth, box.offsetWidth), h = box.scrollHeight + box.offsetHeight - box.clientHeight;
		const under = innerHeight - r.bottom - 8, over = r.top - 8;
		const below = h <= under || under >= over;
		const max = Math.min(innerHeight - 8, below ? under : over), top = below ? r.bottom + 4 : Math.min(innerHeight, r.top) - 4 - Math.min(h, max);
		set(`left: ${Math.max(4, Math.min(r.left, innerWidth - w - 4))}px; top: ${Math.max(4, top)}px; max-height: ${max}px`);
	};
	place();
	const scroll = (e: Event) => { if (!box.contains(e.target as Node)) place(); };
	const size = new ResizeObserver(place);
	size.observe(box);
	addEventListener('resize', place);
	addEventListener('scroll', scroll, true);
	return () => { size.disconnect(); removeEventListener('resize', place); removeEventListener('scroll', scroll, true); };
}
