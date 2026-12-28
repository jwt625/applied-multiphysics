// SPDX-License-Identifier: GPL-3.0-or-later
// What stands beside the accuracy of a model (DevLog-091). Words only, no number of a result: values, references and
// sources come from the evaluation cases and the measured records.

/** The model differs from what the reference describes: one short line, shown with the accuracy. */
export const SETUP: Readonly<Record<string, string>> = {
	'hot-arm-actuator': 'The model keeps every property at its 300 K value and bends linearly; the published one has properties that change with temperature, radiation between the arms and large deflection',
	'sin-strip': 'The paper does not say whether the measured guide was a strip or a rib; the model is a strip',
	'silicone-layer-well-shrinkage': 'Not blind: geometry corrected after the measured values were known',
	'gaas-microdisk-om': 'The photoelastic tensor is averaged over the crystal directions; the paper applies it along the radius',
	'chip-warpage-2d': 'The model is a cross-section without the dies; the published one is 3D with dies. The formula takes all layers as long as the interposer',
	'si-microheater-to': 'Conductivity of bulk titanium; the paper gives no value of the film',
	'silicon-cantilever-vibration': 'The formula holds for a slender beam; the plate is 100 um long and 30 um wide',
	'coil-current-crowding': 'Compared at low frequency, where a formula exists; the model opens at 100 kHz',
	'egg-in-changing-water': 'Compared with a round egg, for which an exact solution exists; the model opens with an oval one',
	'si-rib-waveguide': 'Window 10 um wide; the public benchmark with these values uses 18 um',
	'kirsch-plate': 'The formula holds for an endless plate; the model is 20 hole diameters wide',
	'helmholtz-coil': 'The formula holds for thin rings in free space; the coils are 1 mm wide and the space ends at 1 m',
	'half-wave-dipole': 'Calculated for an open thin-walled tube; the wire of the model has closed flat ends. Near the resonance the reactance is small, so the few ohm that the ends and the cells at the wire edges change are a large part of it. The frequency of the resonance shows the same difference better',
};

/** What the record or the evaluation case says about the cause of a large difference where it names none. */
const OPEN_CAUSE: Readonly<Record<string, string>> = {
	'tfln-mzm-eo': 'Cause of the difference in the half-wave voltage not known: the paper does not state its Pockels coefficients',
	'glass-panel-buildup-step': 'Cause of the difference after the first two layers not known. There is no copper under the first one, so film, glass or measurement is behind it',
	'cu-tsv-rc': 'No cause on record for the lower resistance of the 7 um via',
};
/** What stands beside the accuracy of a model, on the card and above the table. */
export const besideAccuracy = (sim: string): string[] => [SETUP[sim], OPEN_CAUSE[sim]].filter((x) => x !== undefined);

const PRIVATE = 'Compared privately, no published reference';
/** Why a model has no accuracy. */
export const UNGRADED: Readonly<Record<string, string>> = {
	'ln-block-two-strips': PRIVATE,
	'beam-with-blocks-bands': PRIVATE,
	'silicon-splitter-both-ways': PRIVATE,
	'ln-fbar-2d': 'The plate has many modes close together around the value of the formula, so agreement with it would prove nothing',
	'membrane-air': 'No published value and no formula for the membrane with its weight and the air together',
	'package-moisture-warpage': 'Example dimensions: no published value and no formula for this package',
	'slot-antenna-board': 'Example dimensions: no published value and no formula for this antenna',
	'silicon-beam-crystal-cell': 'Example dimensions: no published value and no formula for this beam',
	'wave-billiard-triangle': 'The comparison with another solver is not finished; there is no formula for the single modes, only for their number',
	'silicon-unlike-guides': 'The comparison with another solver is not finished',
	'star-coupler-100ghz': 'Example dimensions: no published value and no formula for this coupler',
	'bow-tie-antenna': 'Example dimensions: no published value and no formula for this antenna',
	'car-radar-echo': 'Own shape: no published value and no formula for this truck',
	'curled-horn-on-board': 'Example dimensions: no published value and no formula for this antenna',
	'coax-to-wr10-launcher': 'Example dimensions: no published value and no formula for this transition',
	'microstrip-pair-to-wr10': 'Example dimensions: no published value and no formula for this transition',
	'ln-plate-in-water': 'Own dimensions: no published value and no formula for a small plate with edges in water',
	'pixel-pattern-filter': 'Example dimensions: no published value and no formula for this filter',
	'smooth-pattern-filter': 'Example dimensions: no published value and no formula for this filter',
	'fibre-vibration-weight': 'Own dimensions: no published value and no formula for this weight, which bends itself',
	'ln-tilt-mirror': 'Own dimensions: no published value and no formula for the folded arms with the plate',
	'ln-folded-bender': 'Own dimensions: no published value and no formula for the folded arms',
	'surface-wave-two-strips': 'No published value and no formula for a surface wave cell with these strips',
	'plate-cell-two-phases': 'No published value and no formula for a plate with these strips',
	'plate-cell-four-phases': 'No published value and no formula for a plate with these strips and four phases',
	'ln-shield-cell-1d': 'No published value and no formula for a row of blocks with these walls',
	'ln-shield-cell-2d': 'No published value and no formula for a grid of blocks with these walls',
	'ln-film-gapped-electrodes': 'No published value; the formula for an endless film gives the cut-off of the vibration, not the resonances of a film with ends',
	'one-way-surface-wave-transducer': 'No published value and no formula for this transducer; that its powers add up is no measure of accuracy',
	'plate-wave-transducer': 'No published value and no formula for this transducer; the wave it sends fits the modes of the bare plate, which come from the same solver',
	'silicon-diode': 'Example dimensions and doping: no published value and no formula for this diode',
	'wave-machine-arms': 'Example dimensions: no published value and no formula for arms on a thin spine',
	'wave-machine-meander': 'Example dimensions: no published value and no formula for these springy arms',
	'wave-ring': 'Example dimensions: no published value and no formula for this ring of arms',
};
