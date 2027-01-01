// SPDX-License-Identifier: GPL-3.0-or-later
// The one map of the icon set: names (svg/<name>.svg, drawn with Icon.svelte) and what they stand for, with the plain
// words of the interface. To add an icon: put the file in svg/, its name in ICONS, and its use in the map below.
// test/icons.test.ts fails when a name has no file, or a physics, dimension, study or coupling of a listed model no entry.

export const ICONS = [
	'heat', 'elastic', 'currents', 'electrostatics', 'magnetostatics', 'acoustics', 'em-modes', 'emw-2d', 'emw', 'emw-axisym', 'moisture', 'circuit', 'physics',
	'couple-to', 'couple-both', 'dim-2d', 'dim-axisym', 'dim-3d',
	// filter lists: categories, example types, results
	'multiphysics', 'packaging', 'rf', 'measured', 'benchmark', 'textbook', 'analytic', 'paper-sim', 'solver', 'no-reference',
	'passed', 'missed', 'not-graded', 'pending', 'run-error', 'not-compared',
	'fluids',
	// property groups of the Materials pages (atlas/labels.ts)
	'optical', 'semiconductor', 'process',
	// hide buttons of the panels (ui/HideButton.svelte)
	'panel-left', 'panel-bottom',
	// settings of the whole app (guide/HelpTools.svelte)
	'settings',
	// buttons (ui/Tool.svelte)
	'fit', 'camera', 'wireframe', 'sel-body', 'sel-face', 'sel-edge', 'sel-point', 'select', 'pick', 'show', 'hide', 'only', 'cut-mesh', 'grid', 'field-lines', 'section', 'isosurface', 'copies', 'mirror', 'save-plot',
	'colour', 'animate', 'pause', 'more', 'axes', 'cancel', 'undo', 'redo', 'link', 'agent', 'duplicate', 'disable', 'up', 'down', 'delete', 'rename', 'add', 'close', 'expand', 'collapse', 'download', 'split', 'chevron', 'previous', 'next', 'yaml', 'open-file',
	// states: tick and cross are 'passed' and 'missed'
	'running', 'attention',
	// model tree (treeIcons below)
	'rect', 'circle', 'ellipse', 'polyline', 'polygon', 'box', 'cylinder', 'extrude', 'union', 'difference', 'intersection', 'fragment',
	'fixed', 'roller', 'displacement', 'free', 'boundary-load', 'pressure', 'temperature', 'heat-flux', 'heat-source', 'convection', 'surface-radiation', 'no-flux',
	'ground', 'potential', 'terminal', 'coil-current', 'pec', 'pml', 'port', 'plane-wave', 'periodic', 'impedance', 'sound-hard', 'stationary',
	'time', 'eigen', 'frequency', 'parametric', 'bands', 'run', 'solution', 'cutline', 'cutpoint', 'slice', 'evaluate', 'integral',
	'average', 'max', 'min', 'linegraph', 'surface', 'volume', 'contour', 'deformation', 'params', 'material', 'mesh', 'table',
] as const;
export type IconName = (typeof ICONS)[number];

export interface PhysicsInfo { icon: IconName; short: string; full: string }
/** Physics type of the model file -> icon, short label (cards), full name */
export const PHYSICS: Readonly<Record<string, PhysicsInfo>> = {
	heat: { icon: 'heat', short: 'Heat', full: 'Heat transfer' },
	elastic: { icon: 'elastic', short: 'Solid', full: 'Solid mechanics' },
	currents: { icon: 'currents', short: 'Currents', full: 'Electric currents' },
	electrostatics: { icon: 'electrostatics', short: 'Electrostatics', full: 'Electrostatics' },
	semiconductor: { icon: 'semiconductor', short: 'Semiconductor', full: 'Semiconductor, drift and diffusion' },
	magnetostatics: { icon: 'magnetostatics', short: 'Magnetics', full: 'Magnetostatics' },
	acoustics: { icon: 'acoustics', short: 'Acoustics', full: 'Pressure acoustics' },
	'em-modes': { icon: 'em-modes', short: 'EM modes', full: 'Waveguide modes' },
	'emw-2d': { icon: 'emw-2d', short: 'Driven EM', full: 'Electromagnetic waves, 2D' },
	emw: { icon: 'emw', short: 'EM waves 3D', full: 'Electromagnetic waves, 3D' },
	'emw-axisym': { icon: 'emw-axisym', short: 'EM cavity r, z', full: 'Electromagnetic eigenmodes, axisymmetric' },
	moisture: { icon: 'moisture', short: 'Moisture', full: 'Moisture diffusion' },
	circuit: { icon: 'circuit', short: 'Circuit', full: 'Electric circuit' },
	equation: { icon: 'physics', short: 'Equation', full: 'Free equation' },
	hyperelastic: { icon: 'elastic', short: 'Rubber', full: 'Rubber, large deformation' },
};
/** A physics without an own icon gets the general one and its id as the name. */
export const physicsInfo = (type: string): PhysicsInfo => (Object.hasOwn(PHYSICS, type) ? PHYSICS[type]! : { icon: 'physics', short: 'Physics', full: type });

/** `both`: solved as one system, arrow both ways */
export const COUPLINGS: Readonly<Record<string, { label: string; both?: boolean }>> = {
	'joule-heating': { label: 'Joule heating' },
	'thermal-expansion': { label: 'Thermal expansion' },
	'moisture-swelling': { label: 'Swelling by moisture' },
	'thermo-optic': { label: 'Thermo-optic effect' },
	'electro-optic': { label: 'Electro-optic effect' },
	optomechanical: { label: 'Optomechanical coupling' },
	piezoelectric: { label: 'Piezoelectric effect', both: true },
	'acoustic-structure': { label: 'Acoustic-structure interaction', both: true },
};

export const DIMENSIONS: Readonly<Record<'2D' | 'axisym' | '3D', { icon: IconName; full: string }>> = {
	'2D': { icon: 'dim-2d', full: '2D cross-section' },
	axisym: { icon: 'dim-axisym', full: 'Axisymmetric' },
	'3D': { icon: 'dim-3d', full: '3D solid' },
};

/** Icon of each option of the example filters (library/filters.ts): category, dimension, example type, result */
export const FILTER_ICONS: Readonly<Record<'physics' | 'dim' | 'type', Readonly<Record<string, IconName>>>> = {
	physics: { multiphysics: 'multiphysics', packaging: 'packaging', heat: 'heat', structural: 'elastic', 'em-static': 'electrostatics', semiconductor: 'semiconductor', rf: 'rf', optics: 'em-modes', acoustics: 'acoustics', 'fluids-rt': 'fluids' },
	dim: { '2d': 'dim-2d', axisym: 'dim-axisym', '3d': 'dim-3d' },
	type: { measured: 'measured', benchmark: 'benchmark', textbook: 'textbook', analytic: 'analytic', 'paper-sim': 'paper-sim', solver: 'solver', none: 'no-reference' },
};

/** Icon of a section of the library, before its name in the tree (svg/) and large before its title (sections/, same name) */
export const sectionIcon = (section: string): IconName => { const m = FILTER_ICONS.physics; return Object.hasOwn(m, section) ? m[section]! : 'physics'; };

/** Study type of the model file -> plain words */
export const STUDIES: Readonly<Record<string, string>> = {
	stationary: 'Steady state', time: 'Transient', eigen: 'Eigenmodes', mode: 'Mode analysis', frequency: 'Frequency response', parametric: 'Parametric sweep', bands: 'Band structure',
};

/** what an entry of the tree is, in words: one name for each physics, coupling and kind of study in the whole app */
export const plainType = (kind: string, type: string): string => (kind === 'phys' || kind === 'step' ? type.split(' + ').map((t) => physicsInfo(t).full).join(' + ') : kind === 'study' ? (Object.hasOwn(STUDIES, type) ? STUDIES[type]! : type) : kind === 'coupling' && Object.hasOwn(COUPLINGS, type) ? COUPLINGS[type]!.label : type);

export interface PhysicsStep extends PhysicsInfo { type: string; /** how the previous physics of the row feeds this one; null = not coupled to it */ link: { icon: 'couple-to' | 'couple-both'; label: string } | null }
/** Physics of a model in coupling order (sources first), each with its link to the one before; uncoupled ones follow. */
export function physicsSteps(physics: readonly string[], couplings: ReadonlyArray<{ type: string; from: string; to: string }> = []): PhysicsStep[] {
	const out: string[] = [];
	const add = (p: string) => { if (!out.includes(p)) out.push(p); };
	const fed = new Set(couplings.map((c) => c.to));
	for (const c of couplings) if (!fed.has(c.from)) add(c.from);
	for (let i = 0; i < out.length; i++) for (const c of couplings) if (c.from === out[i]) add(c.to);
	for (const c of couplings) { add(c.from); add(c.to); }
	physics.forEach(add);
	return out.map((type, i) => {
		const between = couplings.filter((c) => (c.from === out[i - 1] && c.to === type) || (c.from === type && c.to === out[i - 1]));
		const both = between.some((c) => COUPLINGS[c.type]?.both) || (between.some((c) => c.from === type) && between.some((c) => c.to === type));
		return { type, ...physicsInfo(type), link: between.length ? { icon: both ? 'couple-both' : 'couple-to', label: [...new Set(between.map((c) => COUPLINGS[c.type]?.label ?? c.type))].join(', ') } : null };
	});
}

type TreeIcons = readonly IconName[];
/** Icons of the headings of the model tree (node kind, or section of a results folder) */
export const TREE_HEADS: Readonly<Record<string, IconName>> = { params: 'params', geometry: 'polygon', materials: 'material', physics: 'multiphysics', couplings: 'couple-to', mesh: 'mesh', studies: 'run', results: 'surface', datasets: 'solution', evaluations: 'evaluate', tables: 'table', plots: 'surface' };
/** Type in the model file -> icons of its row in the model tree; a type not listed here gets the one of TREE_OTHER */
export const TREE_TYPES = {
	feature: { rect: ['rect'], circle: ['circle'], ellipse: ['ellipse'], arc: ['polyline'], polygon: ['polygon'], pixels: ['mesh'], polyline: ['polyline'], box: ['box'], cylinder: ['cylinder'], extrude: ['extrude'], revolve: ['cylinder'], union: ['union'], difference: ['difference'], intersection: ['intersection'], fragment: ['fragment'], array: ['copies'] },
	bc: { tension: ['deformation'], 'circuit-node': ['cutpoint'], 'circuit-line': ['cutline'], fixed: ['fixed'], roller: ['roller'], displacement: ['displacement'], free: ['free'], 'boundary-load': ['boundary-load'], 'force-calculation': ['boundary-load'], magnet: ['magnetostatics'], pressure: ['pressure'], temperature: ['temperature'], 'heat-flux': ['heat-flux'], 'heat-source': ['heat-source'], convection: ['convection'], 'surface-radiation': ['surface-radiation'], insulation: ['no-flux'], 'heat-exchange': ['convection'], flow: ['convection'], inlet: ['port'], 'zero-charge': ['no-flux'], 'magnetic-insulation': ['no-flux'], ground: ['ground'], potential: ['potential'], terminal: ['terminal'], contact: ['terminal'], gate: ['potential'], 'coil-current': ['coil-current'], pec: ['pec'], pml: ['pml'], 'damped-density': ['pml'], port: ['port'], 'plane-wave': ['plane-wave'], periodic: ['periodic'], impedance: ['impedance'], 'sound-hard': ['sound-hard'], saturation: ['moisture'], sealed: ['no-flux'], 'surface-transfer': ['convection'], 'line-current': ['coil-current'], zero: ['ground'] },
	coupling: { 'thermal-expansion': ['heat', 'couple-to', 'elastic'], 'moisture-swelling': ['moisture', 'couple-to', 'elastic'], 'thermo-optic': ['heat', 'couple-to', 'em-modes'], 'joule-heating': ['currents', 'couple-to', 'heat'], 'electro-optic': ['electrostatics', 'couple-to', 'em-modes'], optomechanical: ['elastic', 'couple-to', 'emw-axisym'], piezoelectric: ['elastic', 'couple-both', 'electrostatics'], 'acoustic-structure': ['elastic', 'couple-both', 'acoustics'] },
	study: { stationary: ['stationary'], time: ['time'], eigen: ['eigen'], mode: ['em-modes'], frequency: ['frequency'], parametric: ['parametric'], bands: ['bands'] },
	dataset: { solution: ['solution'], cutline: ['cutline'], edge: ['cutline'], cutpoint: ['cutpoint'], cutplane: ['slice'], revolve: ['dim-axisym'], array: ['copies'], mirror: ['mirror'] },
	evaluation: { point: ['cutpoint'], global: ['evaluate'], integral: ['integral'], average: ['average'], max: ['max'], min: ['min'], group: ['evaluate'] },
	plot: { plot1d: ['linegraph'], plot2d: ['surface'], plot3d: ['volume'], linegraph: ['linegraph'], tablegraph: ['linegraph'], farfield: ['volume'], spacings: ['linegraph'], pointgraph: ['linegraph'], global: ['linegraph'], surface: ['surface'], contour: ['contour'], isosurface: ['contour'], slice: ['slice'], volume: ['volume'], deformation: ['deformation'], line: ['cutline'], point: ['cutpoint'], maxmin: ['max'], mesh: ['mesh'] },
} satisfies Record<string, Readonly<Record<string, TreeIcons>>>;
export const TREE_OTHER: Readonly<Record<keyof typeof TREE_TYPES, IconName>> = { feature: 'polygon', bc: 'physics', coupling: 'couple-to', study: 'run', dataset: 'solution', evaluation: 'evaluate', plot: 'surface' };
const SECTION_TYPES: Readonly<Record<string, keyof typeof TREE_TYPES>> = { datasets: 'dataset', evaluations: 'evaluation', plots: 'plot' };
/** Icons before the name of a model tree row (state/tree.ts); a coupling shows both physics. None: material, mesh and note rows. */
export function treeIcons(n: { kind: string; sub?: string; section?: string }): TreeIcons {
	const head = n.kind === 'rfolder' ? n.section ?? '' : n.kind;
	if (Object.hasOwn(TREE_HEADS, head)) return [TREE_HEADS[head]!];
	if (n.kind === 'phys') return [physicsInfo(n.sub ?? '').icon];
	if (n.kind === 'step') return (n.sub ?? '').split(' + ').map((t) => physicsInfo(t).icon);
	if (n.kind === 'result' && n.section === 'tables') return ['table'];
	const group = n.kind === 'result' ? SECTION_TYPES[n.section ?? ''] : Object.hasOwn(TREE_TYPES, n.kind) ? (n.kind as keyof typeof TREE_TYPES) : undefined;
	if (!group) return [];
	const types: Readonly<Record<string, TreeIcons>> = TREE_TYPES[group];
	return Object.hasOwn(types, n.sub ?? '') ? types[n.sub!]! : [TREE_OTHER[group]];
}
