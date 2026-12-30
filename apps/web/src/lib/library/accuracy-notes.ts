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

/** Rebuilt models that cannot be compared: the other calculation left no usable result. */
export const NOT_COMPARABLE: ReadonlySet<string> = new Set(['ln-strips-end-electrodes']);

/** Why a model has no accuracy. */
export const UNGRADED: Readonly<Record<string, string>> = {
	'folding-table-load': 'The comparison with another solver is not finished',
	'stretched-film-ring-in-tube': 'The comparison with another solver is not finished',
	'bent-tapered-steel-strip': 'The comparison with another solver is not finished',
	'ln-strips-end-electrodes': 'No usable result of the other calculation is available, so there is nothing to compare with',
	'wave-machine-arms': 'Only the equations were compared with another solver, on its mesh and with the points it holds, which the app cannot hold in a cell that repeats',
	'ln-fbar-2d': 'The plate has many modes close together around the value of the formula, so agreement with it would prove nothing',
	'membrane-air': 'No published value and no formula for the membrane with its weight and the air together',
	'package-moisture-warpage': 'Example dimensions: no published value and no formula for this package',
	'car-radar-echo': 'Own shape, not rebuilt from an earlier calculation: no other solver, no published value and no formula for this truck',
	'silicon-diode': 'Example dimensions and doping: no published value and no formula for this diode',
	'fan-probe-guide-to-chip-line': 'The comparison with another solver is not finished',
	'silicon-coated-glass-rod': 'The comparison with another solver is not finished',
	'ln-ridges-across-gap': 'The comparison with another solver is not finished',
	'two-wired-ln-blocks': 'The comparison with another solver is not finished',
	'transducer-into-silicon-plate': 'The comparison with another solver is not finished',
	'light-behind-black-strip': 'The comparison with another solver is not finished',
	'line-current-index-by-angle': 'The comparison with another solver is not finished',
	'sound-source-in-graded-air': 'The comparison with another solver is not finished',
	'ln-line-beside-shield': 'The comparison with another solver is not finished',
	'ln-transducer-cell-on-silicon': 'The comparison with another solver is not finished',
	'ln-ridge-on-sapphire-sound': 'The comparison with another solver is not finished',
	'rubber-letters-in-glass': 'The comparison with another solver is not finished',
	'complex-potential-levels': 'The comparison with another solver is not finished',
	'ln-film-on-silicon-100ghz': 'The comparison with another solver is not finished',
	'chirped-finger-transducer': 'The comparison with another solver is not finished',
	'ln-to-silicon-sound-guide': 'The comparison with another solver is not finished',
	'silicon-guide-vibration-shield': 'The comparison with another solver is not finished',
	'metal-comb-on-ln-ridge': 'The comparison with another solver is not finished',
	'silicon-strip-on-metal-comb': 'The comparison with another solver is not finished',
	'strip-transducer-under-water': 'The comparison with another solver is not finished',
};
