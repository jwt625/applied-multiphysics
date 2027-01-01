// SPDX-License-Identifier: GPL-3.0-or-later
// Where the speech bubble of the guide stands: beside its element, or farther away with a line to it, where it hides the
// fewest texts and controls. Pure but for busyRects, which reads the page (test/guide.test.ts has the rest).

export interface Box { x: number; y: number; w: number; h: number }
/** something the bubble should not hide; `cost` per px: 1 for texts and controls, less for pictures */
export interface Busy extends Box { cost: number }
export type Side = 'below' | 'above' | 'right' | 'left' | 'inside';
export interface Spot { x: number; y: number; side: Side; /** where the line to the element leaves the bubble, px along its edge */ tip: number; /** length of that line */ gap: number; /** the line crosses no text and no control, so it can be drawn */ clear?: boolean }

const shared = (a: Box, b: Box): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** something of a bubble at `b` is seen in `room`, the part of the window or of a scrolled panel it can appear in */
export const inSight = (b: Box, room: Box): boolean => shared(b, room) > 0;
const GAPS = [14, 22, 34, 50, 70, 95, 125, 160, 200, 250, 300, 340, 380, 420];

/** `t`: the element, `size`: the bubble, `room`: what of the window can be used. Null only for a bubble larger than the room */
export function findRoom(t: Box, size: { w: number; h: number }, room: Box, sides: readonly Side[], busy: readonly Busy[]): Spot | null {
	const { w, h } = size;
	let best: Spot | null = null, least = Infinity;
	const take = (s: Spot, far: number) => {
		if (s.x < room.x || s.y < room.y || s.x + w > room.x + room.w || s.y + h > room.y + room.h) return;
		const b = { x: s.x - 3, y: s.y - 2, w: w + 6, h: h + 4 };
		// hiding something counts far more than distance
		let cost = far;
		// nor does the line to the element run over a text
		const { side, gap, tip } = s, line = side === 'below' ? { x: s.x + tip - 3, y: s.y - gap, w: 7, h: gap } : side === 'above' ? { x: s.x + tip - 3, y: s.y + h, w: 7, h: gap } : side === 'right' ? { x: s.x - gap, y: s.y + tip - 2, w: gap, h: 5 } : { x: s.x + w, y: s.y + tip - 2, w: gap, h: 5 };
		for (const q of busy) { cost += 4 * q.cost * (shared(b, q) + shared(line, q)); if (cost >= least) return; }
		least = cost; best = { ...s, clear: !busy.some((q) => q.cost >= 1 && shared(line, q) > 0) };
	};
	sides.forEach((side, i) => {
		if (side === 'inside') {
			// over the picture itself: along its rim; a little over the middle rather than over a control at the rim
			const from = Math.max(t.x + 6, room.x), to = Math.min(t.x + t.w - 6, room.x + room.w) - w;
			for (let y = t.y + 6; y + h <= t.y + t.h - 6; y += 8) for (let x = from; x <= to; x += 8) {
				const mid = shared({ x, y, w, h }, { x: t.x + 0.15 * t.w, y: t.y + 0.2 * t.h, w: 0.7 * t.w, h: 0.6 * t.h });
				take({ x, y, side, tip: 0, gap: 0 }, 300 * i + 0.5 * mid + 0.2 * Math.abs(x + w / 2 - t.x - t.w / 2) + 0.5 * Math.min(y - t.y, t.y + t.h - y - h));
			}
			return;
		}
		const across = side === 'below' || side === 'above', long = across ? t.w : t.h, own = across ? w : h;
		for (const gap of GAPS) for (const part of long < 40 ? [0.5] : [0.5, 0.25, 0.75, 0.1, 0.9, 0.05, 0.95]) for (let tip = across ? 12 : Math.round(h / 2); tip <= own - 10; tip += across ? 12 : own) {
			const on = (across ? t.x : t.y) + part * long;
			// a bubble as wide as the room has one place only: it is moved in, and the line leaves it where the element is
			const x = across ? Math.max(room.x, Math.min(room.x + room.w - w, on - tip)) : side === 'right' ? t.x + t.w + gap : t.x - gap - w, y = across ? (side === 'below' ? t.y + t.h + gap : t.y - gap - h) : on - tip;
			const leaves = across ? on - x : tip;
			if (leaves < 10 || leaves > own - 8) continue;
			take({ x, y, side, tip: leaves, gap }, 300 * i + 3 * gap + 20 * Math.abs(part - 0.5) + 0.1 * tip);
		}
	});
	// no place beside the element or on it: anywhere in the room, without a line, the element covered last
	if (!best && w <= room.w && h <= room.h) for (let j = 0, rows = Math.ceil((room.h - h) / 8); j <= rows; j++) for (let i = 0, cols = Math.ceil((room.w - w) / 8); i <= cols; i++) {
		const x = Math.min(room.x + 8 * i, room.x + room.w - w), y = Math.min(room.y + 8 * j, room.y + room.h - h);
		take({ x, y, side: 'inside', tip: 0, gap: 0 }, 8 * shared({ x, y, w, h }, t) + Math.hypot(x + w / 2 - t.x - t.w / 2, y + h / 2 - t.y - t.h / 2));
	}
	return best;
}

/** texts, controls and pictures that can be seen inside `area` of the window; `not`: what lies in it does not count */
export function busyRects(area: Box, not: Element): Busy[] {
	const out: Busy[] = [];
	const put = (r: DOMRect, e: Element, cost: number) => {
		const b = { x: r.left, y: r.top, w: r.width, h: r.height };
		if (!b.w || !b.h || !shared(b, area)) return;
		// what another element covers, or its panel cuts off, is not seen
		const top = document.elementsFromPoint(Math.max(1, Math.min(innerWidth - 2, b.x + b.w / 2)), Math.max(1, Math.min(innerHeight - 2, b.y + b.h / 2))).find((x) => !not.contains(x));
		if (top && (top === e || top.contains(e) || e.contains(top))) out.push({ ...b, cost });
	};
	const near = (e: Element) => { const r = e.getBoundingClientRect(); return !!shared({ x: r.left, y: r.top, w: r.width, h: r.height }, area) && !not.contains(e) && e.checkVisibility({ visibilityProperty: true }); };
	const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
	for (let n = texts.nextNode(); n; n = texts.nextNode()) {
		const e = n.parentElement;
		if (!e || !n.nodeValue?.trim() || /^(SCRIPT|STYLE|OPTION)$/.test(e.tagName) || !near(e)) continue;
		range.selectNodeContents(n);
		for (const r of range.getClientRects()) put(r, e, 1);
	}
	for (const e of document.querySelectorAll('button, input, select, textarea, a.btn, summary, svg, [role="separator"]')) if (near(e)) { const r = e.getBoundingClientRect(); /* a drawing over the whole picture is no icon */ if (e.tagName !== 'svg' || r.width * r.height < 12000) put(r, e, 1); }
	for (const e of document.querySelectorAll('img')) if (near(e)) put(e.getBoundingClientRect(), e, 0.02);
	return out;
}
