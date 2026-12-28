// SPDX-License-Identifier: GPL-3.0-or-later
// The models of the banner on the examples page (DevLog-090), in the order they are shown. A picture is a saved plot of the
// model file and what runs on it, nothing else: its link opens exactly that (DevLog-095). To swap one: change its entry here
// and run `node scripts/banner-media.ts --only <id>`, which opens the same link, solves, and writes the pictures with the
// numbers of that run to static/previews/banner/ and banner.json. Texts about the model itself (title, physics, reference,
// result) come from the catalog and its file, never from here.
import { encodeView } from '../gfx/view-link.ts';

export interface BannerMedia {
	key: string;
	/** on the button that selects it */
	label: string;
	/** what is shown and what is exaggerated: tooltip and text for screen readers */
	text: string;
	/** saved plot of the model that the picture shows: field, study, step, visible parts, shape, camera and colours stand there */
	plot: string;
	/** what runs, as named in the workbench (gfx/Graphics.svelte `kinds`): `harmonic` one period, `turn` the camera swings, `sweep:<param>` the solved points; none: a still */
	anim?: string;
	/** where the period starts, degrees; also the still */
	start?: number;
	/** name of the quantity on the colour scale of the picture; its unit and ends are those of the workbench */
	scale?: string;
	/** name before the value of a solved point */
	mark?: string;
	/** quality of the loop (libx264); larger: smaller file */
	crf?: number;
}
/** The view of a picture: the link of the landing page opens it, and scripts/banner-media.ts draws the picture from the same one. */
export const pictureView = (x: Pick<BannerMedia, 'plot' | 'anim' | 'start'>): string => encodeView({ mode: 'results', plot: x.plot, ...(x.anim ? { anim: x.anim } : {}), ...(x.start ? { phase: (x.start * Math.PI) / 180 } : {}) });
export interface BannerValue { /** scalar of the solution, the mode nearest to a frequency in GHz, or a column of a table of the model (as a part of another column) */ of: string | { near: number } | { table: string; col: string; per?: string }; /** parameter set for it, as a sweep of the model does */ set?: { param: string; value: number }; study: string; label: string; unit: string; /** size only: the sign is a convention */ abs?: boolean }
export interface BannerModel { id: string; /** its size and solve time are stated */ study: string; media: readonly BannerMedia[]; values: readonly BannerValue[] }

export const BANNER_MODELS: readonly BannerModel[] = [
	{
		id: 'ln-block-two-strips',
		study: 'shorted',
		media: [
			{ key: 'mode', label: 'Motion', plot: 'u_short', anim: 'harmonic',
				text: 'Coupled mode near 2.155 GHz with the strips shorted, one period. Colour: how far each point is from its rest position at that moment. The size of a mode is arbitrary; the movement is drawn large.' },
			{ key: 'potential', label: 'Potential', plot: 'V_short', anim: 'harmonic', scale: 'Potential',
				text: 'Electric potential of the same mode over one period, on the block cut open at half its length. The strips are at zero. Red and blue: opposite signs; the size of a mode is arbitrary, the scale is relative to the largest value.' },
		],
		values: [
			{ of: { near: 2.155 }, study: 'shorted', label: 'Coupled mode, strips shorted', unit: 'GHz' },
			{ of: { near: 2.412 }, study: 'open', label: 'Coupled mode, strips open', unit: 'GHz' },
		],
	},
	{
		id: 'hot-arm-actuator',
		study: 'std1',
		media: [
			{ key: 'temperature', label: 'Temperature', plot: 'T_map', anim: 'turn', scale: 'Temperature',
				text: 'Steady temperature at 15 V on the bent shape. The movement is drawn 35 times larger. The view turns, the field does not change.' },
			{ key: 'current', label: 'Current', plot: 'J_map', scale: 'Current density',
				text: 'Current density at 15 V on the bent shape: the thin arm carries the same current through a smaller cross-section. The movement is drawn 35 times larger.' },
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
		study: 'eig',
		media: [
			{ key: 'light', label: 'Light', plot: 'p_opt', anim: 'harmonic',
				text: 'Radial electric field of the optical mode at 224 THz over one period: ten waves around the disk, a quarter cut out, the air around it not drawn. Solved in the cross-section and turned about the axis. Red and blue: opposite signs; the size of a mode is arbitrary.' },
			{ key: 'breathing', label: 'Motion', plot: 'p_breathing', anim: 'harmonic',
				text: 'Mechanical breathing mode of the same disk at 1.375 GHz over one period, a quarter cut out. Colour: how far each point is from its rest position at that moment. Solved in the cross-section and turned about the axis. The size of a mode is arbitrary; the movement is drawn large.' },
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
	zoom: number;
}
/** shown in this order, each for one swing */
export const BACK_MESHES: readonly BackMesh[] = [
	{ id: 'die-warpage-3d', az: -50, el: 35, swing: 25, zoom: 1.35 },
	{ id: 'cylinder-cavity', az: -50, el: 32, swing: 25, zoom: 1.7 },
	{ id: 'waveguide-heater-3d', az: -50, el: 30, swing: 15, zoom: 1.35 },
	{ id: 'nafems-le10', az: -50, el: 35, swing: 25, zoom: 1.6 },
	{ id: 'clustered-hole-resonator', az: -50, el: 25, swing: 25, zoom: 1.7 },
	{ id: 'tsv-stress-3d', az: -50, el: 35, swing: 25, zoom: 1.7 },
];
