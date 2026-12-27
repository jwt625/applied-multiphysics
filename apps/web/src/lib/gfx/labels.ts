// SPDX-License-Identifier: GPL-3.0-or-later
// Label boxes of the point markers of the 2D view (px): beside their point, inside the picture, none over another one.

export interface LabelBox { lx: number; ly: number; tw: number; th: number; /** end of the line from the point */ ax: number; ay: number }
const TH = 17, GAP = 12, ROW = TH + 2;
/** The toolbar stands above this height. */
export const LABEL_TOP = 40;

const covers = (a: LabelBox, b: LabelBox): number => Math.max(0, Math.min(a.lx + a.tw, b.lx + b.tw) - Math.max(a.lx, b.lx)) * Math.max(0, Math.min(a.ly + a.th, b.ly + b.th) - Math.max(a.ly, b.ly));

/**
 * One box per point, null for a point outside the picture. A label stands above right of its point; left where the right
 * edge is near, below where the toolbar is near. One that would cover an earlier label moves away from the point row by
 * row, up to the edge of the picture, then tries the other side in height, then the other side in width. Where nothing
 * is free it takes the place that covers least.
 */
export function placeLabels(points: ReadonlyArray<{ px: number; py: number; label: string }>, w: number, h: number): Array<LabelBox | null> {
	const placed: LabelBox[] = [];
	return points.map(({ px, py, label }) => {
		if (!(px > -20 && px < w + 20 && py > -20 && py < h + 20)) return null;
		const tw = 6.7 * label.length + 8, right = px + GAP + tw < w - 4, up = py - GAP - TH > LABEL_TOP;
		const at = (r: boolean, u: boolean, row: number): LabelBox => {
			// row 0 is moved into the picture, the rows count from there
			const lx = Math.max(2, Math.min(w - 3 - tw, r ? px + GAP : px - GAP - tw));
			const ly = u ? Math.min(py - GAP - TH, h - 3 - TH) - row * ROW : Math.max(py + GAP, LABEL_TOP) + row * ROW;
			return { lx: Math.round(lx) + 0.5, ly: Math.round(ly) + 0.5, tw, th: TH, ax: Math.round(r ? lx : lx + tw) + 0.5, ay: Math.round(u ? ly + TH : ly) + 0.5 };
		};
		let best = at(right, up, 0), least = Infinity;
		search: for (const r of [right, !right]) for (const u of [up, !up]) {
			// an earlier label can block two rows (its window is 2 TH high, a row less), so 2 n + 1 rows always hold a free one
			for (let row = 0; row <= 2 * placed.length; row++) {
				const b = at(r, u, row), first = r === right && u === up && !row;
				if (!first && (b.ly < LABEL_TOP || b.ly + TH > h - 2 || b.lx < 2 || b.lx + tw > w - 2)) break;
				const area = placed.reduce((s, o) => s + covers(b, o), 0);
				if (area < least) { least = area; best = b; }
				if (!area) break search;
			}
		}
		placed.push(best);
		return best;
	});
}
