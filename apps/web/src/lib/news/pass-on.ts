// SPDX-License-Identifier: GPL-3.0-or-later
// A turn of the wheel or a swipe that begins on the box of "What is new" is meant for the page behind it. The browser ties
// such a gesture to the place where it began, so all of it is handed on here: to the element behind as an event (a
// picture zooms), and if nobody takes that, as scrolling.

const can = (e: Element, dx: number, dy: number): boolean => (dy < 0 ? e.scrollTop > 0 : dy > 0 && e.scrollTop + e.clientHeight < e.scrollHeight - 1) || (dx < 0 ? e.scrollLeft > 0 : dx > 0 && e.scrollLeft + e.clientWidth < e.scrollWidth - 1);
/** the box itself has more to show that way */
export const moves = (box: Element | null | undefined, dx: number, dy: number): boolean => !!box && can(box, dx, dy);
/** how far a key scrolls a box of this height, px; 0: it does not */
export function keyStep(e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>, height: number): number {
	if (e.ctrlKey || e.metaKey || e.altKey) return 0;
	const page = height * 0.85;
	return e.key === ' ' ? (e.shiftKey ? -page : page) : e.shiftKey ? 0 : e.key === 'PageDown' ? page : e.key === 'PageUp' ? -page : e.key === 'ArrowDown' ? 40 : e.key === 'ArrowUp' ? -40 : 0;
}

const SIDES = ['textarea', 'select', 'audio', 'video', 'input:not([type=button], [type=submit], [type=reset], [type=checkbox], [type=image], [type=file], [type=color])', '[contenteditable]:not([contenteditable=false])', '[data-side-keys]', ...['textbox', 'searchbox', 'combobox', 'listbox', 'spinbutton', 'slider', 'separator', 'radio', 'radiogroup', 'tablist', 'menu', 'menubar', 'tree', 'treegrid', 'grid'].map((r) => `[role=${r}]`)].join();
/** What has the key uses the left and right arrows itself: fields, sliders, tabs, menus, trees. Anything else that does so
 *  without such a role says it with data-side-keys. */
export const ownSides = (on: EventTarget | null): boolean => !!(on as Partial<Element> | null)?.closest?.(SIDES);
/** what a key does to the pages of "What is new": 1 = on, -1 = back, 0 = nothing of theirs */
export const sideKey = (e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target'>): -1 | 0 | 1 => (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !/^Arrow(Left|Right)$/.test(e.key) || ownSides(e.target) ? 0 : e.key === 'ArrowRight' ? 1 : -1);

const behind = (x: number, y: number, box: Element | undefined): Element | null => document.elementsFromPoint(x, y).find((e) => !box?.contains(e)) ?? null;
function scroll(from: Element | null, dx: number, dy: number): void {
	for (let e = from; e; e = e.parentElement) {
		const root = e === document.scrollingElement, s = getComputedStyle(e);
		if ((root || /auto|scroll/.test(s.overflowY + s.overflowX)) && can(e, dx, dy)) { e.scrollBy({ left: dx, top: dy, behavior: 'instant' }); return; }
	}
}
function wheelOn(e: WheelEvent, box: Element | undefined): void {
	e.preventDefault();
	const to = behind(e.clientX, e.clientY, box);
	if (!to) return;
	const copy = new WheelEvent('wheel', { bubbles: true, cancelable: true, composed: true, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey });
	if (!to.dispatchEvent(copy)) return;
	const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1, turned = e.shiftKey && !e.deltaX;
	scroll(to, (turned ? e.deltaY : e.deltaX) * unit, (turned ? 0 : e.deltaY) * unit);
}
/** hands on this turn of the wheel and the rest of the same movement */
export function passWheel(first: WheelEvent, box: Element | undefined): void {
	let last = performance.now();
	const end = () => removeEventListener('wheel', next, true);
	const next = (e: WheelEvent) => {
		if (!e.isTrusted) return;
		const now = performance.now();
		if (now - last > 250 || e.ctrlKey) { end(); return; }
		last = now;
		wheelOn(e, box);
	};
	wheelOn(first, box);
	addEventListener('wheel', next, { capture: true, passive: false });
}
/** One finger that goes sideways over the box: `turn` gets 1 for a movement to the left, which brings what comes after, or -1. */
export function sideways(start: TouchEvent, turn: (way: 1 | -1) => void): void {
	const on = start.target, t = start.touches[0];
	if (!on || !t || start.touches.length > 1) return;
	const end = () => { on.removeEventListener('touchmove', move as EventListener); on.removeEventListener('touchend', end); on.removeEventListener('touchcancel', end); };
	const move = (e: TouchEvent) => {
		const f = [...e.touches].find((q) => q.identifier === t.identifier);
		if (!f || e.touches.length > 1) { end(); return; }
		const dx = t.clientX - f.clientX, dy = t.clientY - f.clientY;
		if (Math.hypot(dx, dy) < 10) return;
		if (!level(dx, dy)) { end(); return; }
		if (e.cancelable) e.preventDefault();
		if (Math.abs(dx) >= 40) { end(); turn(dx > 0 ? 1 : -1); }
	};
	on.addEventListener('touchmove', move as EventListener, { passive: false });
	on.addEventListener('touchend', end);
	on.addEventListener('touchcancel', end);
}
/** a movement is meant sideways */
export const level = (dx: number, dy: number): boolean => Math.abs(dx) > 1.5 * Math.abs(dy);
/** Watches one finger from its touch on the box. `begin` is asked once it has moved like a swipe: true = the page gets it. */
export function passSwipe(start: TouchEvent, box: Element | undefined, begin: (dx: number, dy: number) => boolean): void {
	const on = start.target, t = start.touches[0];
	if (!on || !t || start.touches.length > 1) return;
	const id = t.identifier, to = behind(t.clientX, t.clientY, box);
	let x = t.clientX, y = t.clientY, at = performance.now(), taken = false, vx = 0, vy = 0;
	// on the touched element: once the box is gone its events reach nobody else
	const end = () => { on.removeEventListener('touchmove', move as EventListener); on.removeEventListener('touchend', lift); on.removeEventListener('touchcancel', end); };
	const move = (e: TouchEvent) => {
		const f = [...e.touches].find((q) => q.identifier === id);
		if (!f || e.touches.length > 1) { end(); return; }
		const dx = x - f.clientX, dy = y - f.clientY, now = performance.now();
		if (!taken) { if (Math.hypot(dx, dy) < 10) return; if (!begin(dx, dy)) { end(); return; } taken = true; }
		if (e.cancelable) e.preventDefault();
		const dt = Math.max(1, now - at);
		vx = dx / dt; vy = dy / dt; x = f.clientX; y = f.clientY; at = now;
		scroll(to, dx, dy);
	};
	// it runs on a little, as a list does under a finger
	const lift = () => {
		end();
		if (!taken || performance.now() - at > 80) return;
		let was = performance.now(), stop = false;
		const halt = () => { stop = true; };
		addEventListener('pointerdown', halt, { capture: true, once: true });
		const run = (now: number) => {
			const dt = Math.min(50, now - was); was = now;
			const k = Math.exp(-dt / 325); vx *= k; vy *= k;
			if (stop || Math.hypot(vx, vy) < 0.03) { removeEventListener('pointerdown', halt, true); return; }
			scroll(to, vx * dt, vy * dt); requestAnimationFrame(run);
		};
		requestAnimationFrame(run);
	};
	on.addEventListener('touchmove', move as EventListener, { passive: false });
	on.addEventListener('touchend', lift);
	on.addEventListener('touchcancel', end);
}
