// SPDX-License-Identifier: GPL-3.0-or-later
// Place of the model shown large in a section of the examples page (DevLog-090): about half of the width, at the left, two
// rows of cards high, the next examples beside it without a gap. Pure (test/banner.test.ts).

export interface HeroPlace { /** top: over the full width, one row of cards below; flat: one row high; tall: two */ shape: 'top' | 'flat' | 'tall'; /** columns and rows it takes */ span: number; rows: number; /** cards beside it, or in the row below it */ cards: number }

/** `cols` columns of the grid, `n` other examples of the section */
export function heroPlace(cols: number, n: number): HeroPlace {
	// half would be too narrow: over the full width, one row of cards below
	if (cols < 4) return { shape: 'top', span: Math.max(1, cols), rows: 1, cards: Math.min(n, cols) };
	let beside = cols - Math.floor(cols / 2);
	// few examples: it gets wider, up to two thirds, so that both rows are full
	if (n < 2 * beside) { const two = Math.floor(n / 2); if (two && cols - two <= (2 / 3) * cols) beside = two; else return { shape: 'flat', span: cols - Math.min(beside, n), rows: 1, cards: Math.min(beside, n) }; }
	return { shape: 'tall', span: cols - beside, rows: 2, cards: 2 * beside };
}
