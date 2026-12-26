// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries of the models checked against measured data from published papers (DevLog-082).
// Adding a model: one line here with its category and tags, then `pnpm measured` (reads title, physics, dimension,
// couplings and cases from the sims file into measured-facts.ts, builds, and makes the missing previews).
// Pass state, counts, date and citation come from eval/measured/*.json (catalog.ts withMeasured).

import type { CatalogEntry, Category } from './catalog';
import { MEASURED_MODELS } from './measured-facts';

/** `title`: a shorter card title than the one of the sims file */
const M: Record<string, { category: Category; tags: string[]; title?: string }> = {
	'tin-heater-si-strip': { category: 'multiphysics', title: 'Titanium nitride heater above a Si strip waveguide', tags: ['thermo-optic', 'phase shifter', 'switching power', 'silicon photonics', '1550 nm'] },
	'doped-si-heater-rib': { category: 'multiphysics', title: 'Doped-Si heaters beside a Si rib waveguide', tags: ['thermo-optic', 'phase shifter', 'switching power', 'silicon photonics', '1550 nm'] },
	'cu-tsv-rc': { category: 'packaging', title: 'Cu through-silicon via, resistance and liner capacitance', tags: ['TSV', 'resistance', 'capacitance', '3D integration'] },
	'glass-panel-buildup-step': { category: 'packaging', title: 'Glass panel with build-up films, warpage', tags: ['glass core', 'warpage', 'CTE mismatch', 'dielectric film'] },
	'sin-ring-thermal-noise': { category: 'heat', title: 'SiN ring, thermal frequency noise', tags: ['silicon nitride', 'microresonator', 'thermorefractive noise', 'transient'] },
	'si-wire-on-pillar': { category: 'structural', title: 'Si wire on an oxide pillar, breathing vibration', tags: ['Brillouin', 'silicon photonics', 'eigenfrequency', 'anisotropic'] },
	'aln-stack-overtones': { category: 'structural', title: 'AlN on oxide and Si, acoustic overtones', tags: ['piezoelectric', 'aluminium nitride', 'HBAR', 'eigenfrequency', 'thin film'] },
	'si-strip-ng-dispersion': { category: 'optics', title: 'Si strip waveguide, group index vs wavelength', tags: ['group index', 'dispersion', 'mode solver', 'SOI'] },
	'ln-rib-substrate-leakage': { category: 'optics', title: 'LiNbO3 rib, leakage into the substrate', tags: ['lithium niobate', 'TFLN', 'leakage loss', 'PML', '1550 nm'] },
	'tfln-mzm-7um-gap': { category: 'multiphysics', title: 'Thin-film LiNbO3 modulator, 7 um gap', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'TFLN', 'modulator', '1550 nm'] },
	'ln-on-sapphire-mzm-4um': { category: 'multiphysics', title: 'LiNbO3 on sapphire modulator, 4 um light', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'sapphire', 'modulator', 'mid-infrared'] },
	'sc-cpw-resonator-line': { category: 'rf', title: 'Superconducting coplanar resonator', tags: ['coplanar waveguide', 'resonator', 'superconducting', 'effective permittivity', 'microwave'] },
	'steel-shell-resonator': { category: 'structural', title: 'Steel spherical shell, pressure and vibration', tags: ['acoustic thermometry', 'pressure vessel', 'eigenfrequency', 'compliance'] },
	'argon-sphere-resonances': { category: 'acoustics', title: 'Argon in a sphere, radial acoustic resonances', tags: ['acoustic thermometry', 'gas constant', 'cavity', 'eigenfrequency'] },
	'steel-bar-round': { category: 'structural', title: 'Free round steel bar, first bending resonance', tags: ['eigenfrequency', 'flexural', 'Young modulus', 'free-free beam'] },
	'steel-bar-rectangular': { category: 'structural', title: 'Free rectangular steel bar, bending and twisting', tags: ['eigenfrequency', 'flexural', 'torsional', 'Young modulus', 'shear modulus'] },
	'steel-bar-lengthwise': { category: 'structural', title: 'Free round steel bar, lengthwise resonances', tags: ['eigenfrequency', 'longitudinal', 'Young modulus'] },
	'pzt5a-disc-resonances': { category: 'multiphysics', tags: ['piezoelectric', 'PZT', 'transducer', 'eigenfrequency'] },
	'pzt5a-rod-resonances': { category: 'multiphysics', tags: ['piezoelectric', 'PZT', 'transducer', 'eigenfrequency'] },
	'single-layer-solenoid': { category: 'em-static', tags: ['inductance', 'coil', 'standard inductor'] },
	'lvdt-voice-coil': { category: 'em-static', tags: ['LVDT', 'position sensor', 'mutual inductance', 'linearity'] },
	'heated-plate-thermal-stress': { category: 'multiphysics', tags: ['thermal stress', 'aluminium', 'strain gauge', 'free edges'] },
	'bonded-beams-opening-shear': { category: 'structural', tags: ['adhesive joint', 'crack', 'stiffness', 'epoxy'] },
};

/** In the order above; a model without a line here is not in the catalog (test/measured.test.ts names it). */
export const CATALOG_MEASURED: CatalogEntry[] = Object.entries(M).flatMap(([id, m]) => {
	const f = MEASURED_MODELS.find((x) => x.id === id);
	return f ? [{ ...f, ...m, evalClass: ['b' as const], ref: { status: 'not-run' as const }, measured: null }] : [];
});
