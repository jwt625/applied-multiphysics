// SPDX-License-Identifier: GPL-3.0-or-later
// Core physics icons, 16 x 16 grid, stroke 1.4, square caps, mitred joins, currentColor. Curves are computed.
// name -> { d: path data, w: viewBox width when not 16, solid: filled path data }
const r = (v) => +v.toFixed(2);
const poly = (pts) => 'M' + pts.map(([x, y]) => `${r(x)} ${r(y)}`).join('L');
/** half waves of a sine as cubic Beziers (fit of a quarter wave: control points 0.5123, 1.0023 of pi / 2 = 1.5708) */
export function sine(x0, y0, quarter, amp, quarters, vertical = false) {
	const P = (x, y) => vertical ? `${r(y0 + y)} ${r(x0 + x)}` : `${r(x0 + x)} ${r(y0 - y)}`;
	const u = quarter / 1.5708, S = [0, 1, 0, -1, 0];
	let s = `M${P(0, 0)}`;
	for (let q = 0; q < quarters; q++) {
		const a = S[q % 4] * amp, b = S[q % 4 + 1] * amp, x = q * quarter, rising = q % 2 === 0;
		const c1 = rising ? [x + 0.5123 * u, a + (b - a) * 0.5123] : [x + (1.5708 - 1.0023) * u, a];
		const c2 = rising ? [x + 1.0023 * u, b] : [x + (1.5708 - 0.5123) * u, b + (a - b) * 0.5123];
		s += `C${P(...c1)} ${P(...c2)} ${P(x + quarter, b)}`;
	}
	return s;
}
/** fundamental slab mode: cos in the core (half width a), exponential tails with matched slope, field at the wall 0.35 */
function mode(cx, a, base, h, half) {
	const k = Math.acos(0.35) / a, g = k * Math.tan(k * a), p = [];
	for (let x = -half; x <= half + 1e-9; x += 0.5) p.push([cx + x, base - h * (Math.abs(x) <= a ? Math.cos(k * x) : 0.35 * Math.exp(-g * (Math.abs(x) - a)))]);
	return poly(p);
}
/** Bessel J0 from the axis to its first zero: axial E field of the TM010 cavity mode */
function j0(x0, len, base, h) {
	const J = (x) => { let s = 0, t = 1; for (let k = 0; k < 20; k++) { s += t; t *= -(x * x / 4) / ((k + 1) ** 2); } return s; };
	const p = []; for (let i = 0; i <= 14; i++) p.push([x0 + len * i / 14, base - h * J(2.40483 * i / 14)]);
	return poly(p);
}
const c30 = Math.cos(Math.PI / 6);
export const CORE = {
	heat: { d: 'M1.5 14H14.5' + [4, 8, 12].map((x) => sine(2, x, 2.25, 1.3, 4, true)).join('') },
	elastic: { d: 'M1 2.6H12.2M10.2 0.8L12.2 2.6L10.2 4.4M5.2 6.9H15L10.8 14.2H1Z' },
	currents: { d: 'M0.8 8H3L4.25 4L6.75 12L9.25 4L11.75 12L13 8H15.2' },
	electrostatics: { d: 'M0.8 8H5.5M5.5 2V14M10.5 2V14M10.5 8H15.2' },
	magnetostatics: { d: 'M2.5 14V7A5.5 5.5 0 0 1 13.5 7V14H10V7A2 2 0 0 0 6 7V14ZM2.5 10.8H6M10 10.8H13.5' },
	acoustics: { d: [3.8, 7, 10.2].map((q) => { const c = q * Math.SQRT1_2; return `M${r(2.6 + c)} ${r(8 - c)}A${q} ${q} 0 0 1 ${r(2.6 + c)} ${r(8 + c)}`; }).join(''), solid: 'M4.1 8A1.5 1.5 0 1 1 1.1 8A1.5 1.5 0 1 1 4.1 8Z' },
	'em-modes': { d: 'M4 1.5V14.5M12 1.5V14.5' + mode(8, 4, 13.2, 10.4, 7.2) },
	'emw-2d': { d: sine(1, 5.8, 2.3333, 3.8, 6) + 'M1 13.2H14M11.8 11L14 13.2L11.8 15.4' },
	emw: { d: 'M1.7 2.5H14.3V13.5H1.7Z' + sine(1.7, 8, 3.15, 3.3, 4) },
	'emw-axisym': { d: 'M2.5 1V5M2.5 7.4V8.6M2.5 11V15M4.6 2.7H14V13.3H4.6' + j0(4.6, 9.4, 13.3, 7.6) },
	physics: { d: 'M2.5 2.5H13.5V13.5H2.5ZM2.5 13.5L13.5 2.5' },
	'couple-to': { w: 10, d: 'M0.8 8H8.6M5.6 5L8.6 8L5.6 11' },
	'couple-both': { w: 12, d: 'M1.4 8H10.6M4.4 5L1.4 8L4.4 11M7.6 5L10.6 8L7.6 11' },
	'dim-2d': { d: 'M2 1.5V14H14.5M5.2 4H12V10.8H5.2Z' },
	'dim-axisym': { d: 'M8 1V4.2M8 6.4V7.6M8 9.8V15M5.2 5.3A6 2.8 0 1 0 10.8 5.3M13.6 4.3L10.4 5.2L12 8' },
	'dim-3d': { d: `M8 1.5L${r(8 + 6.5 * c30)} 4.75V11.25L8 14.5L${r(8 - 6.5 * c30)} 11.25V4.75ZM${r(8 - 6.5 * c30)} 4.75L8 8L${r(8 + 6.5 * c30)} 4.75M8 8V14.5` },
};
export const svg = (i, size = 16, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${i.w ?? 16} 16" width="${size * (i.w ?? 16) / 16}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="square" stroke-miterlimit="10"${extra}><path d="${i.d}"/>${i.solid ? `<path d="${i.solid}" fill="currentColor" stroke="none"/>` : ''}</svg>`;
