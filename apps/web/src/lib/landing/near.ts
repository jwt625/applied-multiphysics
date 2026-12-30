// SPDX-License-Identifier: GPL-3.0-or-later
// Tells once when an element comes near the visible part of the examples. loading="lazy" of the browser starts up to
// 2500 px ahead, which on the landing page is most of the sections, so a visit fetched about 170 card pictures.
/** how far ahead a picture starts to load, px */
const AHEAD = 300;
const observers = new Map<Element | null, IntersectionObserver>();
const calls = new WeakMap<Element, () => void>();

export function whenNear(el: Element, then: () => void): () => void {
	const root = el.closest('.view');
	let io = observers.get(root);
	if (!io) {
		const made: IntersectionObserver = new IntersectionObserver((seen) => {
			for (const r of seen) if (r.isIntersecting) { made.unobserve(r.target); calls.get(r.target)?.(); calls.delete(r.target); }
		}, { root, rootMargin: `${AHEAD}px 0px` });
		observers.set(root, (io = made));
	}
	calls.set(el, then); io.observe(el);
	return () => { io.unobserve(el); calls.delete(el); };
}
