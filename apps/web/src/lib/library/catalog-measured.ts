// SPDX-License-Identifier: GPL-3.0-or-later
// Example library entries of the models checked against measured data from published papers (DevLog-082).
// Adding a model: one line here with its category and tags, then `pnpm measured` (reads title, physics, dimension,
// couplings and cases from the sims file into measured-facts.ts, builds, and makes the missing previews).
// Pass state, counts, date and citation come from eval/measured/*.json (catalog.ts withMeasured).

import type { CatalogEntry, Category } from './catalog';
import { MEASURED_MODELS } from './measured-facts';

/** `title`: a shorter card title than the one of the sims file; `time`: a long solve. Helpers (helpers.ts) have a line too */
const M: Record<string, { category: Category; tags: string[]; title?: string; time?: string }> = {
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
	'steel-bar-rectangular': { category: 'structural', title: 'Free rectangular steel bar, bending and twisting', tags: ['eigenfrequency', 'flexural', 'torsional', 'Young modulus', 'shear modulus'], time: 'one Compute takes about 6 s; all values of the table together took over a minute on the command line' },
	'steel-bar-lengthwise': { category: 'structural', title: 'Free round steel bar, lengthwise resonances', tags: ['eigenfrequency', 'longitudinal', 'Young modulus'] },
	'pzt5a-disc-resonances': { category: 'multiphysics', tags: ['piezoelectric', 'PZT', 'transducer', 'eigenfrequency'] },
	'pzt5a-rod-resonances': { category: 'multiphysics', tags: ['piezoelectric', 'PZT', 'transducer', 'eigenfrequency'] },
	'single-layer-solenoid': { category: 'em-static', tags: ['inductance', 'coil', 'standard inductor'] },
	'lvdt-voice-coil': { category: 'em-static', tags: ['LVDT', 'position sensor', 'mutual inductance', 'linearity'] },
	'heated-plate-thermal-stress': { category: 'multiphysics', tags: ['thermal stress', 'aluminium', 'strain gauge', 'free edges'] },
	'bonded-beams-opening-shear': { category: 'structural', tags: ['adhesive joint', 'crack', 'stiffness', 'epoxy'] },
	'microactuator-legs-in-gas': { category: 'heat', title: 'Microactuator legs in gas, heat loss', tags: ['MEMS', 'gas conduction', 'polysilicon', 'Raman thermometry'] },
	'silicon-slotline': { category: 'rf', title: 'Slot line on silicon, effective permittivity', tags: ['slot line', 'effective permittivity', 'silicon', 'microwave'] },
	'ln-strip-backward-phase-matching': { category: 'optics', title: 'LiNbO3 strip, backward phase matching', tags: ['lithium niobate', 'TFLN', 'phase matching', 'nonlinear optics', 'mode solver'] },
	'si-ring-tight-bend': { category: 'optics', title: 'Si ring with a very tight bend', tags: ['microring', 'free spectral range', 'bend mode', 'silicon photonics', 'PML'] },
	'al-si-plasmonic-slot': { category: 'optics', title: 'Si fin between metal walls, plasmonic guide', tags: ['plasmonics', 'propagation loss', 'aluminium', 'copper', 'mode solver'] },
	'octagon-spiral-rings': { category: 'em-static', title: 'Spiral coil, low-frequency inductance', tags: ['inductance', 'spiral inductor', 'coil'] },
	'rutile-cpw-quarter-wave': { category: 'rf', title: 'Superconducting quarter-wave line on rutile', tags: ['coplanar waveguide', 'resonator', 'superconducting', 'anisotropic', 'microwave'] },
	'sic-microdisk-breathing': { category: 'structural', title: 'SiC microdisk, breathing vibration', tags: ['silicon carbide', 'optomechanics', 'microdisk', 'eigenfrequency'] },
	'sic-microdisk-optical-modes': { category: 'optics', title: 'SiC microdisk, optical resonances', tags: ['silicon carbide', 'optomechanics', 'microdisk', 'free spectral range', '1550 nm'] },
	'aln-on-soi-surface-waves': { category: 'multiphysics', title: 'AlN on SOI, surface acoustic waves', tags: ['piezoelectric', 'aluminium nitride', 'surface acoustic wave', 'eigenfrequency', 'SOI'] },
	'folded-channel-acoustic-cell': { category: 'acoustics', title: 'Folded-channel acoustic cell, refractive index', tags: ['metamaterial', 'negative index', 'S-parameters', 'duct'] },
	'dielectric-disk-cavity': { category: 'rf', title: 'Si disk in a metal cavity', tags: ['dielectric resonator', 'cavity', 'permittivity', 'microwave'] },
	'silicone-layer-well-shrinkage': { category: 'multiphysics', title: 'Silicone layer over a metal well, cooling dip', tags: ['PDMS', 'thermal expansion', 'Poisson ratio', 'nearly incompressible'] },
	'silicone-well-shrinkage': { category: 'multiphysics', title: 'Silicone in a metal well, first reading without the layer', tags: ['PDMS', 'thermal expansion', 'Poisson ratio', 'nearly incompressible'] },
	'chip-hot-spots-jet-cooled': { category: 'heat', title: 'Chip with 16 hot spots, jet cooled', tags: ['hot spot', 'jet cooling', 'silicon', 'electronics cooling'] },
	'chip-heater-maps-full-face-cooling': { category: 'heat', title: 'Chip with heater maps, jet cooled', tags: ['hot spot', 'jet cooling', 'silicon', 'electronics cooling'] },
	'laser-coupon-on-substrate': { category: 'heat', title: 'InP laser printed on a substrate, thermal impedance', tags: ['laser', 'thermal impedance', 'transfer printing', 'BCB', 'silicon photonics'] },
	'molded-silicon-strip-heating': { category: 'packaging', title: 'Molding compound on silicon, bending on heating', tags: ['warpage', 'CTE mismatch', 'molding compound', 'thermal expansion'] },
	'copper-via-array-surface-stress': { category: 'packaging', title: 'Cu via array, stress below the surface', tags: ['TSV', 'thermal stress', 'Raman', '3D integration'] },
	'undercut-ring-modulator-disk-vibration': { category: 'structural', title: 'Undercut modulator disk, first vibration', tags: ['microring', 'eigenfrequency', 'silicon photonics', 'undercut'] },
	'folded-spiral-heater-switch': { category: 'multiphysics', title: 'Folded heater over a spiral of Si wires', tags: ['thermo-optic', 'switching power', 'silicon photonics', '1550 nm'] },
	'folded-spiral-heater-step': { category: 'heat', title: 'Folded heater, switched on at time zero', tags: ['transient', 'rise time', 'silicon photonics'] },
	'straight-heater-step': { category: 'heat', title: 'Straight heater, switched on at time zero', tags: ['transient', 'rise time', 'silicon photonics'] },
	'silicon-spiral-heater-switch': { category: 'multiphysics', title: 'Three Si guides under one heater', tags: ['thermo-optic', 'switching power', 'silicon photonics', '1550 nm'] },
	'thick-silicon-rib-heater': { category: 'multiphysics', title: 'Heater over a rib in 500 nm Si', tags: ['thermo-optic', 'phase shifter', 'switching power', 'silicon photonics'] },
	'aln-block-heater': { category: 'multiphysics', title: 'Heater with AlN block and air trenches', tags: ['thermo-optic', 'aluminium nitride', 'switching power', 'silicon photonics'] },
	'polymer-heater-sinusoidal': { category: 'heat', title: 'Heater on a polymer film, sinusoidal power', tags: ['polymer', 'transient', 'frequency response', 'thermal diffusivity'] },
	'germanium-heater-length': { category: 'multiphysics', title: 'Ge guide with a side heater, heater length', tags: ['germanium', 'thermo-optic', 'mid-infrared', 'phase shifter'], time: 'one Compute takes about 10 s; all values of the table together took about 1.5 minutes on the command line' },
	'graphene-heater-ring': { category: 'heat', title: 'Si ring with a graphene heater', tags: ['graphene', 'thermo-optic', 'microring', 'silicon photonics'] },
	'graphene-heater-ring-step': { category: 'heat', title: 'Si ring with a graphene heater, switched on', tags: ['graphene', 'transient', 'rise time', 'microring'] },
	'graphene-heater-ring-mode': { category: 'optics', title: 'Si rib at 1350 nm, index vs temperature', tags: ['thermo-optic', 'mode solver', 'silicon photonics'] },
	'sic-ring-heater': { category: 'heat', title: 'SiC ring with a heater', tags: ['silicon carbide', 'thermo-optic', 'microring'] },
	'sic-ring-heater-step': { category: 'heat', title: 'SiC ring with a heater, switched on', tags: ['silicon carbide', 'transient', 'time constant', 'microring'] },
	'sic-ring-heater-mode': { category: 'optics', title: 'SiC rib at 1550 nm, index vs temperature', tags: ['silicon carbide', 'thermo-optic', 'mode solver', '1550 nm'] },
	'inp-multimode-coupler-overlap': { category: 'optics', title: 'InP multimode coupler, loss', tags: ['InP', 'MMI coupler', 'insertion loss', 'mode solver'] },
	'tfln-etched-grating-guide': { category: 'optics', title: 'LiNbO3 side-wall Bragg grating', tags: ['lithium niobate', 'TFLN', 'Bragg grating', 'stop band', 'mode solver'] },
	'visible-ln-mzm-oxide-gap': { category: 'multiphysics', title: 'LiNbO3 modulator for visible light', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'TFLN', 'visible'], time: 'one Compute takes about 5 s; all values of the table together took almost 3 minutes on the command line' },
	'visible-ln-mzm-oxide-gap-unclamped': { category: 'multiphysics', title: 'LiNbO3 modulator for visible light, unclamped constants', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'TFLN', 'visible'], time: 'one Compute takes about 5 s; all values of the table together took almost 3 minutes on the command line' },
	'nitride-loaded-ln-mzm': { category: 'multiphysics', title: 'SiN-loaded LiNbO3 modulator and its line', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'silicon nitride', 'modulator'] },
	'nitride-loaded-ln-mzm-unclamped': { category: 'multiphysics', title: 'SiN-loaded LiNbO3 modulator, unclamped constants', tags: ['electro-optic', 'half-wave voltage', 'lithium niobate', 'silicon nitride', 'modulator'] },
	'aluminium-plate-in-plane-modes': { category: 'structural', title: 'Free aluminium plate, in-plane resonances', tags: ['eigenfrequency', 'plane stress', 'aluminium', 'fitted constants'] },
	'layered-cantilever-bending': { category: 'structural', title: 'Layered Si cantilever, bending resonances', tags: ['MEMS', 'cantilever', 'eigenfrequency', 'aluminium nitride'] },
};

/** In the order above; a model without a line here is not in the catalog (test/measured.test.ts names it). */
export const CATALOG_MEASURED: CatalogEntry[] = Object.entries(M).flatMap(([id, m]) => {
	const f = MEASURED_MODELS.find((x) => x.id === id);
	return f ? [{ ...f, ...m, evalClass: ['b' as const], ref: { status: 'not-run' as const }, measured: null }] : [];
});
