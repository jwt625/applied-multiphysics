// SPDX-License-Identifier: GPL-3.0-or-later
// The full icon set: the core icons plus boundary conditions, studies, geometry, results, example types and states.
import { CORE, sine, svg as draw } from './core-icons.mjs';
const r = (v) => +v.toFixed(2);
const poly = (pts) => 'M' + pts.map(([x, y]) => `${r(x)} ${r(y)}`).join('L');
const plot = (f, x0, x1, n = 14) => poly(Array.from({ length: n + 1 }, (_, i) => { const x = x0 + (x1 - x0) * i / n; return [x, f(x)]; }));
/** arrow from a to b with a mitred open head */
function arrow(x0, y0, x1, y1, s = 2.6) {
	const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, c = Math.SQRT1_2 * s;
	const p = (k) => `${r(x1 - c * ux - k * c * uy)} ${r(y1 - c * uy + k * c * ux)}`;
	return `M${r(x0)} ${r(y0)}L${r(x1)} ${r(y1)}M${p(1)}L${r(x1)} ${r(y1)}L${p(-1)}`;
}
const dash = (x0, y0, x1, y1, on = 1.4, off = 2.8) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round((L + off) / (on + off))), g = (L - n * on) / (n - 1); let s = ''; for (let i = 0; i < n; i++) { const a = i * (on + g) / L, b = (i * (on + g) + on) / L; s += `M${r(x0 + (x1 - x0) * a)} ${r(y0 + (y1 - y0) * a)}L${r(x0 + (x1 - x0) * b)} ${r(y0 + (y1 - y0) * b)}`; } return s; };
const circle = (x, y, q) => `M${r(x + q)} ${y}A${q} ${q} 0 1 1 ${r(x - q)} ${y}A${q} ${q} 0 1 1 ${r(x + q)} ${y}Z`;
const rect = (x, y, w, h) => `M${x} ${y}H${r(x + w)}V${r(y + h)}H${x}Z`;
const AX = 'M2 1.5V14H14.5';
const PAGE = 'M3 1.5H10L13 4.5V14.5H3Z';
const pick = (...k) => Object.fromEntries(k.map((n) => [n, CORE[n]]));
export const GROUPS = {
	'Physics': pick('heat', 'elastic', 'currents', 'electrostatics', 'magnetostatics', 'acoustics', 'em-modes', 'emw-2d', 'emw', 'emw-axisym', 'physics'),
	'Coupling and dimension': pick('couple-to', 'couple-both', 'dim-2d', 'dim-axisym', 'dim-3d'),
	'Boundaries and sources': {
		fixed: { d: 'M6 1.5V14.5M6 2.6L2.4 6.2M6 6.8L2.4 10.4M6 11L2.4 14.6M6 8H14.5' },
		roller: { d: 'M8 1.6L12.6 7.6H3.4Z' + circle(5.2, 10.4, 1.4) + circle(10.8, 10.4, 1.4) + 'M1.5 14H14.5' },
		displacement: { d: dash(3, 1.5, 3, 14.5) + 'M13.5 1.5V14.5' + arrow(4.6, 8, 11.2, 8, 3.4) },
		free: { d: 'M1.5 4H14.5' + [[2, 8], [6.4, 8], [10.8, 8], [2, 12.4], [6.4, 12.4], [10.8, 12.4]].map(([x, y]) => `M${x} ${y + 1.6}L${x + 3.2} ${y - 1.6}`).join('') },
		'boundary-load': { d: 'M1.5 14H14.5' + arrow(2.4, 1.8, 10, 11, 4.4) },
		pressure: { d: 'M1.5 14H14.5M1.5 2H14.5' + [3.4, 12.6].map((x) => arrow(x, 2, x, 11, 2.8)).join('') + arrow(8, 2, 8, 11, 2.8) },
		temperature: { d: 'M6 9.4V3.4A2 2 0 0 1 10 3.4V9.4A3.1 3.1 0 1 1 6 9.4Z', solid: 'M7.3 6H8.7V12.6H7.3Z' },
		'heat-flux': { d: 'M13.8 1.5V14.5' + [3.4, 12.6].map((y) => sine(1.4, y, 2.2, 1.2, 4)).join('') + arrow(1.4, 8, 11, 8, 3.6) },
		'heat-source': { d: rect(1.7, 1.7, 12.6, 12.6) + [5.9, 10.1].map((x) => sine(4.8, x, 1.6, 1.1, 4, true)).join('') },
		convection: { d: 'M2.2 1.5V14.5' + arrow(5.4, 12.6, 5.4, 2, 2.6) + 'M9.2 14.2C9.2 11 13.8 11 13.8 7.6S9.2 4.6 9.2 1.8' },
		'surface-radiation': { d: 'M2.2 1.5V14.5' + arrow(5.4, 5.6, 13.6, 2.4, 3) + arrow(5.4, 10.4, 13.6, 13.6, 3) },
		'no-flux': { d: 'M13.8 1.5V14.5' + arrow(1.4, 8, 10.6, 8, 3.4) + 'M4 12.4L8 3.6' },
		ground: { d: 'M8 1.5V7.6M2 7.6H14M4.4 10.8H11.6M6.9 14H9.1' },
		potential: { d: circle(8, 8, 6.2) + 'M8 5.2V10.8M5.2 8H10.8' },
		terminal: { d: 'M1 8H8.4' + circle(11.4, 8, 3) },
		'coil-current': { d: circle(4, 8, 3.1) + circle(12, 8, 3.1) + 'M10.8 6.8L13.2 9.2M13.2 6.8L10.8 9.2', solid: 'M5.1 8A1.1 1.1 0 1 1 2.9 8A1.1 1.1 0 1 1 5.1 8Z' },
		pec: { d: [3, 8, 13].map((x) => arrow(x, 10.6, x, 1.6, 2.4)).join(''), solid: 'M0.8 11H15.2V14.8H0.8Z' },
		pml: { d: 'M6.8 1.2V14.8M14.6 1.2V14.8' + plot((x) => 8 - 4.6 * Math.exp(-Math.max(0, x - 6.8) * 0.42) * Math.sin((x - 0.8) * 1.57), 0.8, 14, 40) },
		port: { d: 'M8 1.2V4.6M8 11.4V14.8M5.6 4.6H10.4M5.6 11.4H10.4' + arrow(1.2, 8, 14, 8, 3.8) },
		'plane-wave': { d: 'M2 1.8V14.2M5.2 1.8V14.2M8.4 1.8V14.2' + arrow(8.4, 8, 14.6, 8, 3.6) },
		periodic: { d: 'M2 1.5V14.5M14 1.5V14.5' + arrow(8, 5.2, 11.6, 5.2, 2.6) + arrow(8, 10.8, 4.4, 10.8, 2.6) + 'M4.4 5.2H8M11.6 10.8H8' },
		impedance: { d: 'M0.8 8H3.4M12.6 8H15.2' + rect(3.4, 5, 9.2, 6) },
		'sound-hard': { d: 'M13.8 1.5V14.5M2 2.4L12 8' + arrow(12, 8, 2.4, 13.4, 3.8) },
	},
	'Studies': {
		stationary: { d: AX + 'M5 7H14' },
		time: { d: AX + plot((x) => 11.4 - 8.6 * (1 - Math.exp(-(x - 5) / 2.4)), 5, 14) },
		eigen: { d: 'M1.6 4V12M14.4 4V12' + sine(1.6, 8, 6.4, 5.4, 2) + sine(1.6, 8, 6.4, -5.4, 2) },
		frequency: { d: AX + plot((x) => 11.4 - 9.4 / (1 + ((x - 9.4) / 0.9) ** 2), 4.8, 14, 23) },
		parametric: { d: AX + 'M5 11L13.8 9.6M5 11L13.8 5.8M5 11L12.4 2.2' },
		bands: { d: 'M2 1.5V14.5M14 1.5V14.5' + plot((x) => 13.8 - 4 * Math.sin((x - 2) / 12 * Math.PI / 2), 2, 14, 10) + plot((x) => 2.2 + 3.4 * Math.sin((x - 2) / 12 * Math.PI / 2), 2, 14, 10) },
	},
	'Geometry': {
		rect: { d: rect(1.7, 4, 12.6, 8) },
		circle: { d: circle(8, 8, 6) },
		ellipse: { d: 'M14.8 8A6.8 3.9 0 1 1 1.2 8A6.8 3.9 0 1 1 14.8 8Z' },
		polygon: { d: 'M2 13.5L3.4 3.5L9 6.6L13.8 2.6L13.2 13.5Z' },
		polyline: { d: 'M2.4 12.6L6 4.4L9.8 10.4L13.6 3.4', solid: [[2.4, 12.6], [6, 4.4], [9.8, 10.4], [13.6, 3.4]].map(([x, y]) => rect(r(x - 1.4), r(y - 1.4), 2.8, 2.8)).join('') },
		box: { d: 'M1.7 5.4H10.4V14.3H1.7ZM1.7 5.4L5.4 1.7H14.3V10.6L10.4 14.3M10.4 5.4L14.3 1.7' },
		cylinder: { d: 'M13 3.8A5 2.2 0 1 1 3 3.8A5 2.2 0 1 1 13 3.8ZM3 3.8V12.2A5 2.2 0 0 0 13 12.2V3.8' },
		extrude: { d: 'M1.4 14L5.6 9.4H14.6L10.4 14Z' + arrow(8, 11.4, 8, 1.6, 4) },
		union: { d: 'M1.7 1.7H10.3V5.7H14.3V14.3H5.7V10.3H1.7Z' },
		difference: { d: 'M1.7 1.7H10.3V5.7H5.7V10.3H1.7Z' + dash(5.7, 14.3, 14.3, 14.3) + dash(14.3, 5.7, 14.3, 14.3), solid: 'M1.7 1.7H10.3V5.7H5.7V10.3H1.7Z' },
		intersection: { d: rect(1.7, 1.7, 8.6, 8.6) + rect(5.7, 5.7, 8.6, 8.6), solid: rect(5.7, 5.7, 4.6, 4.6) },
		fragment: { d: rect(1.7, 1.7, 12.6, 12.6) + 'M1.7 6.6H14.3M7.4 6.6V14.3' },
	},
	'Material, mesh, parameters': {
		material: { d: rect(1.7, 1.7, 12.6, 12.6) + 'M1.7 8L8 1.7M1.7 14.3L14.3 1.7M8 14.3L14.3 8' },
		mesh: { d: 'M1.4 14L8 1.6L14.6 14ZM4.7 7.8H11.3L8 14Z' },
		refine: { d: rect(1.7, 1.7, 12.6, 12.6) + 'M1.7 8H14.3M8 1.7V14.3M8 11.15H14.3M11.15 8V14.3' },
		params: { d: 'M1.5 4H14.5M1.5 12H14.5', solid: rect(3.4, 1.4, 3.2, 5.2) + rect(9.4, 9.4, 3.2, 5.2) },
	},
	'Results': {
		solution: { d: 'M1.4 14L8 1.6L14.6 14Z', solid: 'M4.7 7.8H11.3L14.6 14H1.4Z' },
		cutline: { d: rect(1.7, 3.6, 12.6, 8.8) + dash(4, 15, 12, 1, 2.2, 1.9) },
		cutpoint: { d: 'M8 1.2V4.6M8 11.4V14.8M1.2 8H4.6M11.4 8H14.8', solid: rect(6.4, 6.4, 3.2, 3.2) },
		evaluate: { d: 'M3 5.4H13M3 10.6H13' },
		integral: { d: 'M11.8 3.8C11.6 1.4 8.8 1.2 8.5 4L7.5 12C7.2 14.8 4.4 14.6 4.2 12.2' },
		average: { d: 'M1.5 8H14.5' + sine(1.6, 8, 3.2, 5, 4) },
		max: { d: 'M1.5 14C5 14 5.4 6.4 8 6.4S11 14 14.5 14', solid: 'M8 4.6L5.2 0.8H10.8Z' },
		min: { d: 'M1.5 2C5 2 5.4 9.6 8 9.6S11 2 14.5 2', solid: 'M8 11.4L5.2 15.2H10.8Z' },
		surface: { d: rect(1.7, 1.7, 12.6, 12.6), solid: 'M1.7 14.3V7.4C6 7.4 8.6 10 8.6 14.3ZM14.3 1.7V6C11.6 6 10 4.4 10 1.7Z' },
		contour: { d: 'M14.6 8A6.6 5.8 0 1 1 1.4 8A6.6 5.8 0 1 1 14.6 8ZM12 8.8A3.2 2.4 0 1 1 5.6 8.8A3.2 2.4 0 1 1 12 8.8Z' },
		linegraph: { d: AX + 'M5 11L7.6 6.4L10 8.8L14 2.6' },
		deformation: { d: dash(1.7, 1.7, 10.3, 1.7) + dash(1.7, 1.7, 1.7, 13.4) + 'M5.6 5L14.4 3.4L12.8 14.3L4.6 12.6Z' },
		volume: { d: CORE['dim-3d'].d, solid: 'M8 8L13.63 4.75V11.25L8 14.5Z' },
		slice: { d: 'M8 1.5L13.63 4.75V11.25L8 14.5L2.37 11.25V4.75Z', solid: 'M5.18 6.37L10.82 3.13V9.63L5.18 12.87Z' },
		table: { d: rect(1.7, 2.6, 12.6, 10.8) + 'M1.7 6.2H14.3M1.7 9.8H14.3M6.4 2.6V13.4' },
	},
	'Example types': {
		measured: { d: 'M1.5 13A6.5 7 0 0 1 14.5 13ZM8 13L11 7.6' },
		benchmark: { d: 'M3 1.5V14.5M3 2.4H13.6L10.8 5.8L13.6 9.2H3' },
		textbook: { d: 'M8 4C6 2.6 3.8 2.4 1.5 2.8V12.8C3.8 12.4 6 12.6 8 14C10 12.6 12.2 12.4 14.5 12.8V2.8C12.2 2.4 10 2.6 8 4ZM8 4V14' },
		analytic: { d: 'M1.2 9H3L5.2 14L8 2.2H14.8M9.4 6.8L13.8 12.2M13.8 6.8L9.4 12.2' },
		'paper-sim': { d: PAGE + 'M5.6 11.4L7.2 7.8L8.8 9.8L10.4 6.4' },
		solver: { d: rect(1.6, 1.7, 9, 7) + 'M5.4 8.7V14.3H14.4V7.3H10.6' },
		'no-reference': { d: PAGE + 'M6 9H10' },
	},
	'Result states': {
		passed: { d: 'M2.4 8.4L6.4 12.4L13.8 4' },
		missed: { d: 'M3.4 3.4L12.6 12.6M12.6 3.4L3.4 12.6' },
		'not-graded': { d: 'M2 6.4C4.6 3.8 6 5 8 6.2S11.4 8.4 14 5.8M2 11.4C4.6 8.8 6 10 8 11.2S11.4 13.4 14 10.8' },
		pending: { d: 'M3 1.8H13M3 14.2H13M4.4 1.8V4.6L11.6 11.4V14.2M11.6 1.8V4.6L4.4 11.4V14.2' },
		'run-error': { d: 'M8 1.6L15 14H1ZM8 6.4V9', solid: rect(7.2, 11, 1.6, 1.6) },
		'not-compared': { d: 'M4 8H12' },
	},
	'Model groups': {
		multiphysics: { d: circle(5.7, 8, 4.4) + circle(10.3, 8, 4.4) },
		packaging: { d: rect(3.4, 2.4, 9.2, 4.4) + 'M1.2 13.6H14.8', solid: [3.4, 7, 10.6].map((x) => rect(x, 8.6, 2, 3.2)).join('') },
		rf: { d: circle(8, 8, 6.4), solid: 'M10.5 8A2.5 2.5 0 1 1 5.5 8A2.5 2.5 0 1 1 10.5 8Z' },
		// refraction from air into n = 1.5 at 38.9 degrees (Snell)
		optical: { d: `M1.2 8H14.8M3 1.8L8 8L${r(8 + 6.4 * 0.4184)} ${r(8 + 6.4 * Math.sqrt(1 - 0.4184 ** 2))}` + dash(8, 1.6, 8, 5.6, 1.2, 1.4) },
		semiconductor: { d: 'M1.4 3.6H5.4L10.6 7H14.6M1.4 9.4H5.4L10.6 12.8H14.6' },
		process: { d: 'M1.5 14H14.5M1.5 10.2H14.5M1.5 6.4H4.6V2.6H11.4V6.4H14.5' },
	},
	'Actions': {
		run: { d: 'M4 2.4L13.4 8L4 13.6Z', solid: 'M4 2.4L13.4 8L4 13.6Z' },
		undo: { d: 'M5.4 2L2 5.4L5.4 8.8M2 5.4H9.8A4 4 0 0 1 9.8 13.4H5' },
		redo: { d: 'M10.6 2L14 5.4L10.6 8.8M14 5.4H6.2A4 4 0 0 0 6.2 13.4H11' },
		fit: { d: 'M1.8 5V1.8H5M11 1.8H14.2V5M14.2 11V14.2H11M5 14.2H1.8V11' },
		'panel-left': { d: rect(1.7, 2.6, 12.6, 10.8), solid: rect(1.7, 2.6, 4.4, 10.8) },
		'panel-bottom': { d: rect(1.7, 2.6, 12.6, 10.8), solid: rect(1.7, 9, 12.6, 4.4) },
	},
};
export const ICONS = Object.assign({}, ...Object.values(GROUPS));
export const svg = draw;
