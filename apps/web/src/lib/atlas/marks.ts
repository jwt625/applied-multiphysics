// SPDX-License-Identifier: GPL-3.0-or-later
// Colour and mark of a category: the eight series colours of the app in their order; from the ninth category on the
// colours repeat with another mark shape. Status is the fill (filled, hollow, crossed) and the line pattern.
import { token } from '../ui/palette.ts';
import type { Row, Status } from './types.ts';

export type Shape = 0 | 1 | 2 | 3;
export interface Mark { key: string; color: string; shape: Shape }
export const SIM_COLOR = 'var(--ink)';
export const DASH: Record<Status, number[]> = { measured: [], calculated: [7, 4], quoted: [1.5, 3] };

/** Categories by number of rows, most first. */
export function marksFor(rows: readonly Row[], keyOf: (r: Row) => string, colors: readonly string[]): Map<string, Mark> {
	const n = new Map<string, number>();
	for (const r of rows) if (r.lib !== 'default') n.set(keyOf(r), (n.get(keyOf(r)) ?? 0) + 1);
	return new Map([...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en')).map(([key], i) => [key, { key, color: colors[i % colors.length]!, shape: (Math.floor(i / colors.length) % 4) as Shape }]));
}

export function drawMark(ctx: CanvasRenderingContext2D, x: number, y: number, shape: Shape, status: Status, color: string, r = 3.5): void {
	ctx.beginPath();
	if (shape === 0) ctx.arc(x, y, r, 0, 7);
	else if (shape === 1) ctx.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
	else if (shape === 2) { ctx.moveTo(x, y - r * 1.2); ctx.lineTo(x + r * 1.15, y + r * 0.85); ctx.lineTo(x - r * 1.15, y + r * 0.85); ctx.closePath(); }
	else { ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r * 1.3, y); ctx.lineTo(x, y + r * 1.3); ctx.lineTo(x - r * 1.3, y); ctx.closePath(); }
	ctx.lineWidth = 1.4;
	ctx.fillStyle = status === 'measured' ? color : token('--bg');
	ctx.strokeStyle = color;
	ctx.fill();
	ctx.stroke();
	if (status === 'quoted') { const q = r * 0.6; ctx.beginPath(); ctx.moveTo(x - q, y - q); ctx.lineTo(x + q, y + q); ctx.moveTo(x + q, y - q); ctx.lineTo(x - q, y + q); ctx.lineWidth = 1.1; ctx.stroke(); }
}
