// SPDX-License-Identifier: GPL-3.0-or-later
// The models of the banner on the examples page (DevLog-090), in the order they are shown. To swap one: change its entry
// here and run `node scripts/banner-media.ts --only <id>`, which draws the pictures in the workbench view and writes them with
// the numbers of that run to static/previews/banner/ and banner.json. Texts about the model itself (title, physics, reference,
// result) come from the catalog and its file, never from here.

export interface Shot {
	/** field to draw, by plot items ... */
	expr?: string; unit?: string; map?: 'viridis' | 'balance';
	/** ... or, for a revolved cross-section, by field, step and component of the quick view */
	revolve?: { field: string; step: number; comp?: number; /** part of a complex field */ part?: 'inst'; /** only these bodies */ body?: string | readonly string[]; /** a real mode: drawn over a period as a wave */ mode?: boolean };
	/** ... or by the quick view of a link (gfx/view-link.ts), with the camera at `pose` (eye and looked-at point, m) */
	quick?: string; pose?: readonly [number, number, number, number, number, number];
	/** study solved for it, its solution dataset, and the mode nearest to this frequency (GHz) */
	study: string; data: string; near?: number;
	/** as in the views of the model format: direction to the camera, size against the fitted view, looked-at point */
	camera: { from: readonly [number, number, number]; zoom: number; at?: readonly number[] };
	/** ends of the colour scale; without it from the values */
	span?: readonly [number, number];
	/** shape: largest movement as a part of the diagonal of the model box, or a true factor */
	bend?: { part: number } | { factor: number };
	/** elements that are drawn (condition of the model format) */
	where?: string;
	/** bodies that are drawn; without it all */
	show?: readonly string[];
	/** phase of the first picture of a wave, degrees */
	start?: number;
	/** `period`: one period of a real mode; `phase`: one period of a wave (complex field), by the phase of the view; `drive`: the
	 *  voltage goes from zero to its full value and back; `points`: the solved points of a sweep one after the other and back;
	 *  `turn`: a steady field, the camera swings around it; none: a still */
	motion?: 'period' | 'phase' | 'drive' | 'points' | 'turn';
	points?: { param: string; values: readonly number[]; unit: string; /** of the value shown on the picture */ label: string };
	/** the size of a mode, which has no absolute value: its scale goes from 0 to 1 */
	relative?: boolean;
	/** quality of the loop (libx264); larger: smaller file */
	crf?: number;
	/** name of the quantity on the colour scale; a mode has no absolute size: its scale goes from -1 to 1 */
	scale?: string;
	/** unit on the scale where the drawn expression is a plain number */
	scaleUnit?: string;
	/** factor from the unit of the view to `scaleUnit` */
	scaleBy?: number;
}
export interface BannerMedia {
	key: string;
	/** on the button that selects it */
	label: string;
	/** what is shown and what is exaggerated: tooltip and text for screen readers */
	text: string;
	/** view of the workbench the card opens (gfx/view-link.ts) */
	view: string;
	shot: Shot;
}
export interface BannerValue { /** scalar of the solution, the mode nearest to a frequency in GHz, or a column of a table of the model (as a part of another column) */ of: string | { near: number } | { table: string; col: string; per?: string }; /** parameter set for it, as a sweep of the model does */ set?: { param: string; value: number }; study: string; label: string; unit: string; /** size only: the sign is a convention */ abs?: boolean }
export interface BannerModel { id: string; media: readonly BannerMedia[]; values: readonly BannerValue[] }

const LN_U = 'sqrt(solid.u.x^2 + solid.u.y^2 + solid.u.z^2)';
const J = 'sqrt(ec.J.x^2 + ec.J.y^2 + ec.J.z^2)';

export const BANNER_MODELS: readonly BannerModel[] = [
	{
		id: 'ln-block-two-strips',
		media: [
			{ key: 'mode', label: 'Motion', view: 'm:results~g:u_short', text: 'Coupled mode near 2.155 GHz with the strips shorted, one period. Colour: how far each point moves. The size of a mode is arbitrary; the movement is drawn large.',
				shot: { study: 'shorted', data: 'sol_short', near: 2.155, expr: LN_U, unit: 'm', bend: { part: 0.028 }, motion: 'period', camera: { from: [-0.9, -0.92, 1], zoom: 3.3, at: [0.5, 0.5, 0.48] } } },
			{ key: 'potential', label: 'Potential', view: 'm:results~f:es.V~s:5', text: 'Electric potential of the same mode over one period, on the block cut open at half its length. The strips are at zero. Red and blue: opposite signs; the size of a mode is arbitrary, the scale is relative to the largest value.',
				shot: { study: 'shorted', data: 'sol_short', near: 2.155, expr: 'es.V', unit: 'V', motion: 'period', scale: 'Potential', where: 'fy > 0.5', show: ['dom:ln', 'dom:strip_l', 'dom:strip_r'], camera: { from: [-0.45, -1, 0.55], zoom: 5, at: [0.5, 0.58, 0.45] } } },
		],
		values: [
			{ of: { near: 2.155 }, study: 'shorted', label: 'Coupled mode, strips shorted', unit: 'GHz' },
			{ of: { near: 2.412 }, study: 'open', label: 'Coupled mode, strips open', unit: 'GHz' },
		],
	},
	{
		id: 'hot-arm-actuator',
		media: [
			{ key: 'temperature', label: 'Temperature', view: 'm:results~g:T_map', text: 'Temperature on the bent shape while the voltage goes from 0 to 15 V and back, each picture a steady state. The movement is drawn 35 times larger.',
				shot: { study: 'std1', data: 'sol_std1', expr: 'ht.T', unit: 'K', bend: { factor: 35 }, motion: 'drive', scale: 'Temperature', camera: { from: [-0.5, -0.8, 1.1], zoom: 1.32, at: [0.51, 0.5, 0.5] } } },
			{ key: 'current', label: 'Current', view: 'm:results~f:ec.J', text: 'Current density at 15 V on the bent shape: the thin arm carries the same current through a smaller cross-section. The movement is drawn 35 times larger.',
				shot: { study: 'std1', data: 'sol_std1', expr: J, unit: 'A/mm^2', bend: { factor: 35 }, scale: 'Current density', camera: { from: [-0.5, -0.8, 1.1], zoom: 1.32, at: [0.51, 0.5, 0.5] } } },
		],
		values: [
			{ of: 'solid.u_max', study: 'std1', label: 'Largest movement', unit: 'um' },
			{ of: 'ht.T_max', study: 'std1', label: 'Highest temperature', unit: 'K' },
			{ of: 'ec.P', study: 'std1', label: 'Electric power', unit: 'W' },
			{ of: 'solid.mises_max', study: 'std1', label: 'Highest stress (von Mises)', unit: 'MPa' },
		],
	},
	{
		id: 'gaas-microdisk-om',
		media: [
			{ key: 'light', label: 'Light', view: 'm:results~f:opt.E_rphiz~s:0~c:0', text: 'Radial electric field of the optical mode at 224 THz over one period: ten waves around the disk, a quarter cut out, the air around it not drawn. Solved in the cross-section and turned about the axis. Red and blue: opposite signs; the size of a mode is arbitrary.',
				shot: { study: 'eig', data: 'sol_eig', revolve: { field: 'opt.E_rphiz', step: 0, comp: 0, body: 'disk' }, motion: 'period', camera: { from: [0.62, -0.55, 0.62], zoom: 1.5 } } },
			{ key: 'breathing', label: 'Motion', view: 'm:results~f:mech.u~s:6', text: 'Mechanical breathing mode of the same disk at 1.375 GHz over one period, a quarter cut out. Colour: how far each point moves. Solved in the cross-section and turned about the axis. The size of a mode is arbitrary; the movement is drawn large.',
				shot: { study: 'eig', data: 'sol_eig', revolve: { field: 'mech.u', step: 6, body: 'disk' }, bend: { part: 0.043 }, motion: 'period', camera: { from: [0.62, -0.55, 0.62], zoom: 1.5 } } },
		],
		values: [
			{ of: 'opt.f_0', study: 'eig', label: 'Optical mode', unit: 'THz' },
			{ of: 'mech.f_2', study: 'eig', label: 'Breathing mode', unit: 'GHz' },
			{ of: 'mech.g0_0_2', study: 'eig', label: 'Coupling rate g0/2π', unit: 'kHz', abs: true },
		],
	},
];

/** A mesh behind the banner: of a solved 3D model that is shown nowhere else on the page in
 *  large (test/banner.test.ts). Lines of the mesh the solver used, with
 *  those behind the body hidden, drawn by the workbench view while the camera swings around the vertical axis. */
export interface BackMesh {
	id: string;
	/** direction to the camera, degrees: around the vertical axis and above the horizontal; swing to both sides */
	az: number; el: number; swing: number;
	zoom: number; at?: readonly [number, number, number];
	/** quality of the encoder, for a dense mesh */
	crf?: number;
}
/** shown in this order, each for one swing */
export const BACK_MESHES: readonly BackMesh[] = [
	{ id: 'die-warpage-3d', az: -50, el: 35, swing: 25, zoom: 1.35 },
	{ id: 'cylinder-cavity', az: -50, el: 32, swing: 25, zoom: 1.7 },
	{ id: 'waveguide-heater-3d', az: -50, el: 30, swing: 15, zoom: 1.35, crf: 40 },
	{ id: 'nafems-le10', az: -50, el: 35, swing: 25, zoom: 1.6 },
	{ id: 'clustered-hole-resonator', az: -50, el: 25, swing: 25, zoom: 1.7 },
	{ id: 'tsv-stress-3d', az: -50, el: 35, swing: 25, zoom: 1.7 },
];
