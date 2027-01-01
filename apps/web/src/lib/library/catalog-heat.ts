// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries for the heat extensions: conductivity against temperature, flow with inlet, first-order
// reaction, heat driven at a frequency. Shape: CatalogEntry from ./catalog.ts (type-only import); `ref` records run outcomes only.

import type { CatalogEntry } from './catalog';

const RUN = { date: '2026-12-26', via: 'harness', status: 'pass' } as const;

export const CATALOG_HEAT: CatalogEntry[] = [
	{ id: 'tes-chip-steady', title: 'Superconducting thermometer on a silicon chip at 20 mK', category: 'heat', physics: ['heat'], dimension: '3D', evalCases: ['HT-71'], evalClass: ['b'], caseStatus: 'unvalidated',
		ref: { status: 'fail', date: '2026-12-30', via: 'engine', targets: '13/28 gated', note: 'two cases of 14 values each: printed joint 1 within its limit, perfect joint 12; solved with uniform heat on the sensor before the published values were known' },
		tags: ['transition edge sensor', 'TES', 'superconducting', 'cryogenic', 'millikelvin', 'thermometer', 'electron-phonon coupling', 'gold absorber', 'silicon', 'nonlinear', 'conductivity against temperature'] },
	{ id: 'tes-chip-pulses', title: 'Heat pulses in a superconducting thermometer chip', category: 'heat', physics: ['heat'], dimension: '3D', evalCases: ['HT-72'], evalClass: ['b'], caseStatus: 'unvalidated',
		ref: { status: 'fail', date: '2026-12-31', via: 'engine', targets: '0/1 gated (+1 info)', note: 'ratio of two pulse peaks, solved on a finer mesh before the published values were known; the decay time was an input' },
		tags: ['transition edge sensor', 'TES', 'superconducting', 'cryogenic', 'millikelvin', 'thermometer', 'heat pulse', 'chip hit', 'gold absorber', 'silicon', 'nonlinear', 'heat capacity against temperature', 'growing time steps'] },
	{ id: 'tethered-ln-plate-heat', title: 'Heated lithium niobate plate on two tethers', category: 'heat', physics: ['heat'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'rise against two bars side by side (closed form); three to four meshes and three time steps; no evaluation case' },
		tags: ['lithium niobate', 'suspended', 'tethers', 'thermal resistance', 'time constant', 'heat pulse', 'author model inputs'] },
	{ id: 'silicon-hot-strip', title: 'Hot strip in silicon, conductivity against temperature', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'example without a harness case; the engine tests compare both results through the integral of the conductivity over temperature' },
		tags: ['silicon', 'nonlinear', 'conductivity against temperature', 'rise time', 'growing time steps'] },
	{ id: 'egg-in-changing-water', title: 'Egg in water of changing temperature', category: 'heat', physics: ['heat'], dimension: 'axisym', evalCases: [], evalClass: [],
		ref: { status: 'not-run', note: 'example without a harness case; made round, the model gives the exact solution of two concentric spheres' },
		tags: ['egg', 'food', 'periodic heating', 'heat waves', 'thermal depth', 'frequency response'] },
	{ id: 'dispersion-reactor', title: 'Tubular reactor with axial dispersion', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: ['TR-01'], evalClass: ['a'], caseStatus: 'unvalidated',
		ref: { ...RUN, targets: '7/7 gated' },
		analog: 'concentration solved as temperature: flow, dispersion and first-order reaction have the form of heat carried by a flow, conduction and heat exchange per volume',
		tags: ['flow', 'reaction', 'Danckwerts', 'Peclet number', '1D on a strip'] },
	{ id: 'dealii-step7', title: 'Diffusion and reaction, three Gaussians', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: ['TR-61'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { ...RUN, targets: '2/2 gated (+2 info)', note: 'order of the error for linear and quadratic elements' },
		analog: 'diffusion with a first-order reaction solved as heat conduction with heat exchange per volume',
		tags: ['deal.II', 'exact solution', 'mesh convergence', 'reaction'] },
	{ id: 'dealii-step7-linear', title: 'Diffusion and reaction, linear elements', category: 'heat', physics: ['heat'], dimension: '2D', evalCases: ['TR-61'], evalClass: ['c'], caseStatus: 'unvalidated',
		ref: { ...RUN, targets: '2/2 gated (+2 info)', note: 'order of the error for linear and quadratic elements' },
		analog: 'diffusion with a first-order reaction solved as heat conduction with heat exchange per volume',
		tags: ['deal.II', 'exact solution', 'mesh convergence', 'reaction', 'linear elements'] },
	{ id: 'copper-rod-seven-plates', title: 'Hot copper rod with seven cooling plates in still air', category: 'heat', physics: ['heat'], dimension: '3D', evalCases: [], evalClass: [], caseStatus: 'none',
		ref: { status: 'info', date: '2026-12-28', via: 'engine', note: 'three meshes, two shapes of the air; round plates against a calculation in the plane of radius and height; no evaluation case' },
		tags: ['heat sink', 'fins', 'copper', 'aluminium', 'air', 'conductivity against temperature', 'sweep', 'author model inputs'] },
];
