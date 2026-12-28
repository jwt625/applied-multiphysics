// SPDX-License-Identifier: GPL-3.0-or-later
// One model shown large in each section of the examples page (DevLog-090). The section is the category of the model in the
// catalog; the multiphysics section has the banner instead. To replace one: change its entry here and run
// `node scripts/banner-media.ts --only <id>`. Texts and numbers come from the catalog, the model file and that run.
import type { BannerModel } from './banner-models.ts';

export const HERO_MODELS: readonly BannerModel[] = [
	{
		id: 'interposer-thermal-3d',
		study: 'std1',
		media: [
			{ key: 'active', label: 'Under the dies', plot: 'T_under', anim: 'turn', crf: 31, scale: 'Temperature',
				text: 'Steady temperature of the interposer, the bumps and the thin active layer of each die, where the heat is made. The silicon above them is not drawn. The view turns, the field does not change.' },
			{ key: 'whole', label: 'Whole package', plot: 'T_3d', scale: 'Temperature',
				text: 'Steady temperature of the whole package: three dies on the interposer, their tops held at the temperature of the cold plate.' },
		],
		values: [
			{ of: { table: 'tbl_std1', col: 'Tj_logic' }, study: 'std1', label: 'Mean temperature, logic die', unit: 'K' },
			{ of: { table: 'tbl_std1', col: 'Tj_mem_l' }, study: 'std1', label: 'Mean temperature, memory die', unit: 'K' },
			{ of: 'Q_total', study: 'std1', label: 'Heat of the three dies', unit: 'W' },
			{ of: { table: 'tbl_std1', col: 'Rjc_logic' }, study: 'std1', label: 'Junction to case, logic die', unit: 'K/W' },
		],
	},
	{
		id: 'egg-in-changing-water',
		study: 'periodic',
		media: [
			{ key: 'fast', label: '1 mHz', plot: 'swing_fast', anim: 'harmonic', scale: 'Change of temperature',
				text: 'Temperature swing at 1 mHz, one period of about 17 minutes in 3 seconds, a quarter cut out: the swing stays near the surface. Difference from the mean of 40 degrees C. Solved in the cross-section and turned about the axis.' },
			{ key: 'slow', label: '0.1 mHz', plot: 'swing_slow', anim: 'harmonic', start: 50, scale: 'Change of temperature',
				text: 'Temperature swing at 0.1 mHz, one period of about 2.8 hours in 3 seconds, a quarter cut out: the swing reaches the centre. Difference from the mean of 40 degrees C. Solved in the cross-section and turned about the axis.' },
		],
		values: [
			{ of: { table: 'tbl', col: 'centre_amplitude_1mHz' }, study: 'periodic', label: 'Swing at the centre, 1 mHz', unit: 'K' },
			{ of: { table: 'tbl', col: 'yolk_edge_amplitude_1mHz' }, study: 'periodic', label: 'Swing at the edge of the yolk, 1 mHz', unit: 'K' },
			{ of: { table: 'tbl', col: 'centre_lag_1mHz' }, study: 'periodic', label: 'Lag at the centre, 1 mHz', unit: 'periods' },
		],
	},
	{
		id: 'beam-with-blocks-bands',
		study: 'one',
		media: [
			{ key: 'bend', label: 'Wave 2', plot: 'row_2', anim: 'harmonic',
				text: 'Second wave of the beam at 2.94 kHz over one period, eight cells in a row from the solution of one. Colour: how far each point is from its rest position at that moment. The size of a wave is arbitrary; the movement is drawn large.' },
			{ key: 'twist', label: 'Wave 4', plot: 'row_4', anim: 'harmonic',
				text: 'Fourth wave of the beam at 7.1 kHz over one period, eight cells in a row from the solution of one. Colour: how far each point is from its rest position at that moment. The size of a wave is arbitrary; the movement is drawn large.' },
		],
		values: [
			{ of: 'f_1', study: 'one', label: 'Wave 2', unit: 'kHz' },
			{ of: 'f_3', study: 'one', label: 'Wave 4', unit: 'kHz' },
			{ of: { table: 'tbl_gap', col: 'top_6' }, study: 'path', label: 'Gap without waves from', unit: 'kHz' },
			{ of: { table: 'tbl_gap', col: 'low_7' }, study: 'path', label: 'Gap without waves to', unit: 'kHz' },
		],
	},
	{
		id: 'coil-current-crowding',
		study: 'std',
		media: [
			{ key: 'current', label: 'Current', plot: 'current_coil', anim: 'harmonic', scale: 'Current density',
				text: 'Current density in the ten turns at 100 kHz over one period, a quarter cut out, the air not drawn. The current crowds at the inner side of the coil. Solved in the cross-section and turned about the axis.' },
		],
		values: [
			{ of: 'R_coil', study: 'std', label: 'Resistance at 100 kHz', unit: 'mohm' },
			{ of: 'Rdc_coil', study: 'std', label: 'Resistance, direct current', unit: 'mohm' },
			{ of: 'L_coil', study: 'std', label: 'Inductance at 100 kHz', unit: 'uH' },
		],
	},
	{
		id: 'silicon-rib-junction-capacitance',
		study: 's',
		media: [
			{ key: 'field', label: 'Electric field', plot: 'E_field', anim: 'sweep:Vr', mark: 'Reverse bias', scale: 'Electric field',
				text: 'Size of the electric field in the silicon at the five solved bias points, 0 to 3 V reverse and back. The bright band is the junction: the carriers leave it, and it widens and brightens with the voltage.' },
		],
		values: [
			{ of: 'C_cathode', set: { param: 'Vr', value: 0 }, study: 's', label: 'Capacitance at 0 V', unit: 'nF/m' },
			{ of: 'C_cathode', set: { param: 'Vr', value: 3 }, study: 's', label: 'Capacitance at 3 V reverse', unit: 'nF/m' },
			{ of: 'E_max', set: { param: 'Vr', value: 3 }, study: 's', label: 'Highest field at 3 V', unit: 'kV/cm' },
		],
	},
	{
		id: 'dielectric-disk-cavity',
		study: 'order0',
		media: [
			{ key: 'axial', label: 'Same all around', plot: 'E_axial', anim: 'harmonic', scale: 'Axial field',
				text: 'Axial electric field of the lowest mode that is the same all around the axis, 6.63 GHz, over one period, a quarter cut out. Solved in the cross-section and turned about the axis. Red and blue: opposite signs; the size of a mode is arbitrary, the scale is relative to the largest value.' },
			{ key: 'lowest', label: 'Lowest mode', plot: 'E_lowest', scale: 'Electric field',
				text: 'Size of the electric field of the lowest mode, 6.78 GHz, with one wave around the axis, a quarter cut out. Solved in the cross-section and turned about the axis. The size of a mode is arbitrary, the scale is relative to the largest value.' },
		],
		values: [
			{ of: 'f_0', study: 'order1', label: 'Lowest mode', unit: 'GHz' },
			{ of: 'f_1', study: 'order1', label: 'Second mode', unit: 'GHz' },
			{ of: 'f_0', study: 'order0', label: 'Lowest mode, same all around the axis', unit: 'GHz' },
		],
	},
	{
		id: 'silicon-splitter-both-ways',
		study: 'from_one',
		media: [
			{ key: 'split', label: 'Splitting', plot: 'field_fwd', anim: 'harmonic',
				text: 'Magnetic field of light fed into the single guide, over one period of the wave: it leaves through both guides. Red and blue: opposite signs.' },
			{ key: 'back', label: 'Backwards, out of phase', plot: 'field_odd', anim: 'harmonic',
				text: 'Magnetic field of light fed backwards into both guides, out of phase, over one period of the wave: most of the power is radiated. Red and blue: opposite signs.' },
		],
		values: [
			{ of: { table: 'tbl_fwd', col: 'p2_fwd', per: 'fed_fwd' }, study: 'from_one', label: 'Splitting: into the upper guide', unit: '%' },
			{ of: { table: 'tbl_fwd', col: 'p3_fwd', per: 'fed_fwd' }, study: 'from_one', label: 'Splitting: into the lower guide', unit: '%' },
			{ of: { table: 'tbl_even', col: 'p1_even', per: 'fed_even' }, study: 'in_phase', label: 'Backwards, in phase: into the single guide', unit: '%' },
			{ of: { table: 'tbl_odd', col: 'rad_odd', per: 'fed_odd' }, study: 'out_of_phase', label: 'Backwards, out of phase: radiated', unit: '%' },
		],
	},
	{
		id: 'cylinder-array-channel-pocket',
		study: 's',
		media: [
			{ key: 'pressure', label: 'Pressure', plot: 'p_wave', anim: 'harmonic',
				text: 'Sound pressure from a line source in front of the cylinders over one period at 866 Hz. Red and blue: above and below the mean pressure. The black discs are the cylinders.' },
			{ key: 'size', label: 'Amplitude', plot: 'p_field',
				text: 'Amplitude of the sound pressure at 866 Hz.' },
		],
		values: [
			{ of: 'freq', study: 's', label: 'Frequency', unit: 'Hz' },
			{ of: { table: 'ev_s', col: 'p_end_s' }, study: 's', label: 'Amplitude at the end of the channel', unit: 'Pa' },
		],
	},
];
