// SPDX-License-Identifier: GPL-3.0-or-later
// Real-time kernels of @amp/rt (L6, DevLog-005) as Play panels. Parameter spans, presets and grids follow the L6 demo
// (packages/rt/demo/app.js); they are UI choices or benchmark settings documented there, not new physical values.
import type { RealtimeKernelExt } from '@amp/rt';

export const RT_KERNELS = ['lbm-d2q9', 'fdtd-tmz', 'gray-scott'] as const;
export type RtKernelId = (typeof RT_KERNELS)[number];

export interface RtParam { id: string; label: string; unit: string; min: number; max: number; step: number; value: number; tip: string; reinit?: boolean }
export interface RtDef {
	title: string;
	/** name of the numerical method */
	method: string;
	style: 'lbm' | 'fdtd' | 'none';
	view: string;
	autoRange: boolean;
	params: RtParam[];
	tools: Array<[string, string, string]>;
	presets: Array<[string, Record<string, number>, string]>;
	/** what is modelled, its edges in plain words, and what it is compared with */
	about: string;
	conditions: Array<{ id: string; where: string; text: string }>;
	source: string;
	caveat: string;
	make(device: GPUDevice, P: Record<string, number>, rt: typeof import('@amp/rt')): Promise<RealtimeKernelExt>;
	live(k: RealtimeKernelExt, P: Record<string, number>): void;
	paintTool(tool: string): string;
	phys(k: RealtimeKernelExt, i: number, j: number): [number, number, string];
}

export const RT_DEFS: Record<RtKernelId, RtDef> = {
	'lbm-d2q9': {
		title: 'Flow past a cylinder',
		method: 'lattice Boltzmann, D2Q9',
		style: 'lbm',
		view: 'vorticity',
		autoRange: false,
		params: [
			{ id: 'nD', label: 'Diameter D', unit: 'cells', min: 10, max: 80, step: 10, value: 40, reinit: true, tip: 'Cylinder diameter in cells. Channel 22 D x 4.1 D (DFG 2D-2: 2.2 m x 0.41 m, D = 0.1 m)' },
			{ id: 'Re', label: 'Reynolds Re', unit: '1', min: 10, max: 1000, step: 1, value: 100, tip: 'Reynolds number U_mean D / nu (sets the lattice viscosity; tau -> 0.5 at high Re is unstable)' },
			{ id: 'uMax', label: 'Speed u_max', unit: 'lattice', min: 0.02, max: 0.15, step: 0.005, value: 0.1, tip: 'Peak inlet velocity in lattice units; Mach = u_max sqrt(3)' },
			{ id: 'spf', label: 'Steps a frame', unit: '1', min: 1, max: 200, step: 1, value: 40, tip: 'Time steps per displayed frame' }
		],
		tools: [['obstacle', 'obstacle', 'Draw a solid obstacle (bounce-back)'], ['erase', 'erase', 'Remove obstacles']],
		presets: [
			['DFG 2D-2', { nD: 40, Re: 100, uMax: 0.1 }, 'Schafer-Turek benchmark 2D-2, Re 100 (St 0.295-0.305)'],
			['Re 20 steady', { nD: 40, Re: 20, uMax: 0.1 }, 'DFG 2D-1 Reynolds number: steady wake'],
			['Re 250', { nD: 40, Re: 250, uMax: 0.08 }, 'Stronger shedding']
		],
		about: 'Water-like flow through a flat channel past a round post. At a low Reynolds number the wake stands still; at a higher one it sheds eddies in turn from both sides. Walls can be drawn into the flow.',
		conditions: [{ id: 'in', where: 'Left end', text: 'flow enters with a parabolic profile: zero at the walls, u_max in the middle' }, { id: 'out', where: 'Right end', text: 'open, at constant pressure' }, { id: 'walls', where: 'Top and bottom', text: 'walls, the fluid sticks to them' }, { id: 'post', where: 'Post and drawn walls', text: 'solid, the fluid sticks to them' }],
		source: 'Schafer and Turek, benchmark of a cylinder in a channel, case 2D-2 (Reynolds number 100): shedding frequency as Strouhal number 0.295 to 0.305',
		caveat: 'Realtime fidelity. The shedding frequency (Strouhal number) is within the limit of its reference test; drag and lift are not validated (staircase cylinder, c_D,max +5.9 %, c_L,max +12 % vs FEATFLOW at D 60).',
		async make(device, P, rt) {
			const { grid, params } = rt.dfgGrid(P.nD!);
			const k = new rt.LbmD2Q9();
			await k.init(device, { ...params, Re: P.Re!, uMax: P.uMax!, probeX: -1, probeY: -1 }, grid);
			return k as unknown as RealtimeKernelExt;
		},
		live(k, P) { k.setParams({ Re: P.Re!, uMax: P.uMax! }); },
		paintTool: (t) => (t === 'erase' ? 'erase' : 'obstacle'),
		phys: (k, i, j) => [i * k.grid.dx, (j - 0.5) * k.grid.dx, 'm']
	},
	'fdtd-tmz': {
		title: '2D waves',
		method: 'finite differences in time (FDTD), TMz',
		style: 'fdtd',
		view: 'ez',
		autoRange: true,
		params: [
			{ id: 'freq', label: 'Frequency f', unit: 'GHz', min: 1, max: 40, step: 0.1, value: 10, tip: 'Source frequency (CW); lambda0 = c0 / f' },
			{ id: 'pml', label: 'Absorber', unit: 'cells', min: 0, max: 30, step: 1, value: 12, reinit: true, tip: 'CPML thickness (PEC-backed); 0 = PEC box' },
			{ id: 'spf', label: 'Steps a frame', unit: '1', min: 1, max: 40, step: 1, value: 4, tip: 'Time steps per displayed frame (S = c0 dt / dx = 0.5)' }
		],
		tools: [['pec', 'metal', 'Perfect electric conductor'], ['dielectric', 'dielectric', 'Lossless dielectric, eps_r 4'], ['erase', 'erase', 'Back to vacuum']],
		presets: [['point source', { scene: 0 }, 'Point source in free space']],
		about: 'Radio waves in a flat vacuum, sent out by a point source that runs at one frequency. Colour is the electric field, which points out of the picture. Metal and dielectric can be drawn into their way.',
		conditions: [{ id: 'rim', where: 'All four edges', text: 'an absorbing layer takes up the waves as if the space went on; with a thickness of 0 the edges are metal and reflect them' }, { id: 'src', where: 'Source', text: 'a point that radiates evenly in all directions' }, { id: 'pec', where: 'Drawn metal', text: 'perfect conductor, reflects the wave' }],
		source: 'closed dispersion relation of the numerical scheme; the picture itself has no reference',
		caveat: 'Realtime fidelity. Dispersion, reflection of the absorbing layer at normal incidence and the closed cavity are within the limits of their tests; reflection at oblique incidence is not tested.',
		async make(device, P, rt) {
			const grid = { nx: 640, ny: 400, dx: 1e-3 };
			const k = new rt.FdtdTMz();
			await k.init(device, { freq: P.freq! * 1e9, srcType: 0, pml: P.pml!, srcX: 200, srcY: grid.ny / 2 }, grid);
			return k as unknown as RealtimeKernelExt;
		},
		live(k, P) { k.setParams({ freq: P.freq! * 1e9, srcType: 0 }); },
		paintTool: (t) => t,
		phys: (k, i, j) => [i * k.grid.dx, j * k.grid.dx, 'm']
	},
	'gray-scott': {
		title: 'Reaction-diffusion',
		method: 'Gray-Scott model',
		style: 'none',
		view: 'v',
		autoRange: false,
		params: [
			{ id: 'f', label: 'Feed rate f', unit: '1', min: 0.005, max: 0.1, step: 0.0005, value: 0.03, tip: 'Feed rate (The Well model units)' },
			{ id: 'k', label: 'Removal k', unit: '1', min: 0.03, max: 0.075, step: 0.0005, value: 0.062, tip: 'Kill rate (The Well model units)' },
			{ id: 'spf', label: 'Steps a frame', unit: '1', min: 1, max: 200, step: 1, value: 40, tip: 'Time steps (dt = 1) per displayed frame' }
		],
		tools: [['seed', 'seed', 'u = 0.5, v = 0.25'], ['erase', 'erase', 'u = 1, v = 0']],
		presets: [],
		about: 'Two substances spread at different speeds and react; one feeds on the other. The feed rate f and the removal rate k decide whether spots, stripes or mazes grow from a few seeds.',
		conditions: [{ id: 'rim', where: 'All four edges', text: 'joined to the opposite edge: what leaves on one side enters on the other' }],
		source: 'the kind of pattern in the data set The Well; no comparison point by point',
		caveat: 'Realtime fidelity, model units (The Well domain). The GPU against CPU and pattern type tests are within their limits; no pointwise match to The Well frames (explicit Euler vs ETDRK4).',
		async make(device, P, rt) {
			const k = new rt.GrayScott();
			await k.init(device, { f: P.f!, k: P.k!, ic: 0, blobs: 480, sigma: 0.04, seed: 7 }, { nx: 512, ny: 512, dx: 1 / 64 });
			return k as unknown as RealtimeKernelExt;
		},
		live(k, P) { k.setParams({ f: P.f!, k: P.k! }); },
		paintTool: (t) => t,
		phys: (k, i, j) => [i * k.grid.dx, j * k.grid.dx, 'model units']
	}
};
