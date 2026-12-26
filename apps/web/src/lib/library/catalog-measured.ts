// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries of the models checked against measured data from published papers (DevLog-082). Only what
// describes the model is typed here: pass state, counts, date and citation come from eval/measured/*.json
// (catalog.ts withMeasured). `measured: null` = no result record yet, shown as such.

import type { CatalogEntry } from './catalog';

type Typed = Omit<CatalogEntry, 'ref' | 'measured' | 'evalClass'>;
const TO = [{ type: 'thermo-optic', from: 'heat', to: 'em-modes' }];

const M: Typed[] = [
	{ id: 'tin-heater-si-strip', title: 'Titanium nitride heater above a Si strip waveguide', category: 'multiphysics', physics: ['heat', 'em-modes'], dimension: '2D',
		evalCases: ['MEAS-003'], couplings: TO, tags: ['thermo-optic', 'phase shifter', 'switching power', 'silicon photonics', '1550 nm'] },
	{ id: 'doped-si-heater-rib', title: 'Doped-Si heaters beside a Si rib waveguide', category: 'multiphysics', physics: ['heat', 'em-modes'], dimension: '2D',
		evalCases: ['MEAS-003'], couplings: TO, tags: ['thermo-optic', 'phase shifter', 'switching power', 'silicon photonics', '1550 nm'] },
	{ id: 'cu-tsv-rc', title: 'Cu through-silicon via, resistance and liner capacitance', category: 'packaging', physics: ['currents', 'electrostatics'], dimension: 'axisym',
		evalCases: ['MEAS-002'], tags: ['TSV', 'resistance', 'capacitance', '3D integration'] },
	{ id: 'glass-panel-buildup-step', title: 'Glass panel with build-up films, warpage', category: 'packaging', physics: ['heat', 'elastic'], dimension: '3D',
		evalCases: ['MEAS-007'], couplings: [{ type: 'thermal-expansion', from: 'heat', to: 'elastic' }], tags: ['glass core', 'warpage', 'CTE mismatch', 'dielectric film'] },
	{ id: 'sin-ring-thermal-noise', title: 'SiN ring, thermal frequency noise', category: 'heat', physics: ['heat'], dimension: '2D',
		evalCases: ['MEAS-005'], tags: ['silicon nitride', 'microresonator', 'thermorefractive noise', 'transient'] },
	{ id: 'si-wire-on-pillar', title: 'Si wire on an oxide pillar, breathing vibration', category: 'structural', physics: ['elastic', 'electrostatics'], dimension: '2D',
		evalCases: ['MEAS-004'], tags: ['Brillouin', 'silicon photonics', 'eigenfrequency', 'anisotropic'] },
	{ id: 'aln-stack-overtones', title: 'AlN on oxide and Si, acoustic overtones', category: 'structural', physics: ['elastic', 'electrostatics'], dimension: '2D',
		evalCases: ['MEAS-008'], couplings: [{ type: 'piezoelectric', from: 'elastic', to: 'electrostatics' }], tags: ['piezoelectric', 'aluminium nitride', 'HBAR', 'eigenfrequency', 'thin film'] },
	{ id: 'si-strip-ng-dispersion', title: 'Si strip waveguide, group index vs wavelength', category: 'optics', physics: ['em-modes'], dimension: '2D',
		evalCases: ['MEAS-001'], tags: ['group index', 'dispersion', 'mode solver', 'SOI'] },
	{ id: 'ln-rib-substrate-leakage', title: 'LiNbO3 rib, leakage into the substrate', category: 'optics', physics: ['em-modes'], dimension: '2D',
		evalCases: ['MEAS-006'], tags: ['lithium niobate', 'TFLN', 'leakage loss', 'PML', '1550 nm'] },
	{ id: 'tfln-mzm-7um-gap', title: 'Thin-film LiNbO3 modulator, 7 um gap', category: 'multiphysics', physics: ['electrostatics', 'em-modes'], dimension: '2D',
		evalCases: ['MEAS-009'], couplings: [{ type: 'electro-optic', from: 'electrostatics', to: 'em-modes' }], tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'TFLN', 'modulator', '1550 nm'] },
	{ id: 'ln-on-sapphire-mzm-4um', title: 'LiNbO3 on sapphire modulator, 4 um light', category: 'multiphysics', physics: ['electrostatics', 'em-modes'], dimension: '2D',
		evalCases: ['MEAS-010'], couplings: [{ type: 'electro-optic', from: 'electrostatics', to: 'em-modes' }], tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'sapphire', 'modulator', 'mid-infrared'] },
	{ id: 'sc-cpw-resonator-line', title: 'Superconducting coplanar resonator', category: 'rf', physics: ['electrostatics'], dimension: '2D',
		evalCases: ['MEAS-016'], tags: ['coplanar waveguide', 'resonator', 'superconducting', 'effective permittivity', 'microwave'] },
	{ id: 'steel-shell-resonator', title: 'Steel spherical shell, pressure and vibration', category: 'structural', physics: ['elastic'], dimension: 'axisym',
		evalCases: ['MEAS-011'], tags: ['acoustic thermometry', 'pressure vessel', 'eigenfrequency', 'compliance'] },
	{ id: 'argon-sphere-resonances', title: 'Argon in a sphere, radial acoustic resonances', category: 'acoustics', physics: ['acoustics'], dimension: 'axisym',
		evalCases: ['MEAS-012'], tags: ['acoustic thermometry', 'gas constant', 'cavity', 'eigenfrequency'] },
	{ id: 'steel-bar-round', title: 'Free round steel bar, first bending resonance', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: ['MEAS-013'], tags: ['eigenfrequency', 'flexural', 'Young modulus', 'free-free beam'] },
	{ id: 'steel-bar-rectangular', title: 'Free rectangular steel bar, bending and twisting', category: 'structural', physics: ['elastic'], dimension: '3D',
		evalCases: ['MEAS-013', 'MEAS-015'], tags: ['eigenfrequency', 'flexural', 'torsional', 'Young modulus', 'shear modulus'] },
	{ id: 'steel-bar-lengthwise', title: 'Free round steel bar, lengthwise resonances', category: 'structural', physics: ['elastic'], dimension: 'axisym',
		evalCases: ['MEAS-014'], tags: ['eigenfrequency', 'longitudinal', 'Young modulus'] },
];

export const CATALOG_MEASURED: CatalogEntry[] = M.map((e) => ({ ...e, evalClass: ['b'], ref: { status: 'not-run' }, measured: null }));
