// SPDX-License-Identifier: GPL-3.0-or-later
// The colours of app.css for code that draws on a canvas or with WebGL, where CSS variables do not reach. app.css is the
// one place that states them; each is read at its first use. Colour maps (gfx/colormaps.ts) are data and not among them.
/** colour of a token as `#rrggbb` (grey where there is no page: tests, workers) */
const seen = new Map<string, string>();
export function token(name: string): string {
	if (typeof document === 'undefined') return '#888888';
	const had = seen.get(name);
	if (had) return had;
	const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
	if (v) seen.set(name, v);
	return v || '#888888';
}
/** `#rrggbb` with an opacity, for a 2D canvas */
export const alpha = (hex: string, a: number): string => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')}, ${a})`;
/** colour of drawn lines and arrows, for a material */
export const drawHex = (): number => parseInt(token('--draw').slice(1), 16);
/** axes x, y, z: red, green, blue */
export const AXES = ['var(--crit)', 'var(--green)', 'var(--blue)'] as const;
/** number of curve colours, --series-1 to --series-6; further curves repeat them dashed */
export const SERIES_N = 6;
/** as CSS values; a canvas takes them through paint() */
export const SERIES: string[] = Array.from({ length: SERIES_N }, (_, i) => `var(--series-${i + 1})`);
/** a colour for a canvas: `var(--name)` becomes its value */
export const paint = (color: string): string => (color.startsWith('var(') ? token(color.slice(4, -1)) : color);
