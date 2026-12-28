// SPDX-License-Identifier: GPL-3.0-or-later
// One model shown large in each section of the examples page (DevLog-090). The section is the category of the model in the
// catalog; the multiphysics section has the banner instead. To replace one: change its entry here and run
// `node scripts/banner-media.ts --only <id>`. Texts and numbers come from the catalog, the model file and that run.
import type { BannerModel } from './banner-models.ts';

export const HERO_MODELS: readonly BannerModel[] = [
	{
		id: 'interposer-thermal-3d',
		media: [
			{ key: 'active', label: 'Under the dies', view: 'm:results~g:T_3d', text: 'Steady temperature of the interposer, the bumps and the thin active layer of each die, where the heat is made. The silicon above them is not drawn. The view turns, the field does not change.',
				shot: { study: 'std1', data: 'sol_std1', expr: 'ht.T', unit: 'K', motion: 'turn', crf: 31, scale: 'Temperature', show: ['dom:pkg.interposer', 'dom:pkg.bumps', 'dom:pkg.active'], camera: { from: [0.45, -0.8, 0.75], zoom: 1.3 } } },
			{ key: 'whole', label: 'Whole package', view: 'm:results~g:T_3d', text: 'Steady temperature of the whole package: three dies on the interposer, their tops held at the temperature of the cold plate.',
				shot: { study: 'std1', data: 'sol_std1', expr: 'ht.T', unit: 'K', scale: 'Temperature', camera: { from: [0.45, -0.8, 0.75], zoom: 1.5 } } },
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
		media: [
			{ key: 'fast', label: '1 mHz', view: 'm:results~f:T~p:inst~s:6', text: 'Temperature swing at 1 mHz, one period of about 17 minutes in 3 seconds, a quarter cut out: the swing stays near the surface. Difference from the mean of 40 degrees C. Solved in the cross-section and turned about the axis.',
				shot: { study: 'periodic', data: 'sol', revolve: { field: 'T', step: 6, part: 'inst' }, motion: 'phase', scale: 'Change of temperature', camera: { from: [0.62, -0.55, 0.3], zoom: 1.25 } } },
			{ key: 'slow', label: '0.1 mHz', view: 'm:results~f:T~p:inst~s:3', text: 'Temperature swing at 0.1 mHz, one period of about 2.8 hours in 3 seconds, a quarter cut out: the swing reaches the centre. Difference from the mean of 40 degrees C. Solved in the cross-section and turned about the axis.',
				shot: { study: 'periodic', data: 'sol', revolve: { field: 'T', step: 3, part: 'inst' }, motion: 'phase', start: 50, scale: 'Change of temperature', camera: { from: [0.62, -0.55, 0.3], zoom: 1.25 } } },
		],
		values: [
			{ of: { table: 'tbl', col: 'centre_amplitude_1mHz' }, study: 'periodic', label: 'Swing at the centre, 1 mHz', unit: 'K' },
			{ of: { table: 'tbl', col: 'yolk_edge_amplitude_1mHz' }, study: 'periodic', label: 'Swing at the edge of the yolk, 1 mHz', unit: 'K' },
			{ of: { table: 'tbl', col: 'centre_lag_1mHz' }, study: 'periodic', label: 'Lag at the centre, 1 mHz', unit: 'periods' },
		],
	},
	{
		id: 'beam-with-blocks-bands',
		media: [
			{ key: 'bend', label: 'Wave 2', view: 'm:results~f:u~s:1~ar:8_floquet', text: 'Second wave of the beam at 2.94 kHz over one period, eight cells in a row from the solution of one. Colour: how far each point is from its rest position at that moment. The size of a wave is arbitrary; the movement is drawn large.',
				shot: { study: 'one', data: 'sol_one', quick: 'f:u~s:1~ar:8_floquet', motion: 'phase', pose: [0.021, -0.114, 0.07, 0.007, 0, 0.002], camera: { from: [0, 0, 1], zoom: 1 } } },
			{ key: 'twist', label: 'Wave 4', view: 'm:results~f:u~s:3~ar:8_floquet', text: 'Fourth wave of the beam at 7.1 kHz over one period, eight cells in a row from the solution of one. Colour: how far each point is from its rest position at that moment. The size of a wave is arbitrary; the movement is drawn large.',
				shot: { study: 'one', data: 'sol_one', quick: 'f:u~s:3~ar:8_floquet', motion: 'phase', pose: [0.021, -0.114, 0.07, 0.007, 0, 0.002], camera: { from: [0, 0, 1], zoom: 1 } } },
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
		media: [
			{ key: 'current', label: 'Current', view: 'm:results~f:J~p:inst', text: 'Current density in the ten turns at 100 kHz over one period, a quarter cut out, the air not drawn. The current crowds at the inner side of the coil. Solved in the cross-section and turned about the axis.',
				shot: { study: 'std', data: 'sol', revolve: { field: 'J', step: 0, part: 'inst', body: ['w11', 'w12', 'w13', 'w14', 'w15', 'w21', 'w22', 'w23', 'w24', 'w25'] }, motion: 'phase', scale: 'Current density', scaleUnit: 'A/mm²', scaleBy: 1e-6, camera: { from: [0.62, -0.55, 0.5], zoom: 1.65 } } },
		],
		values: [
			{ of: 'R_coil', study: 'std', label: 'Resistance at 100 kHz', unit: 'mohm' },
			{ of: 'Rdc_coil', study: 'std', label: 'Resistance, direct current', unit: 'mohm' },
			{ of: 'L_coil', study: 'std', label: 'Inductance at 100 kHz', unit: 'uH' },
		],
	},
	{
		id: 'silicon-rib-junction-capacitance',
		media: [
			{ key: 'field', label: 'Electric field', view: 'm:results~g:electrons', text: 'Size of the electric field in the silicon at the five solved bias points, 0 to 3 V reverse and back. The bright band is the junction: the carriers leave it, and it widens and brightens with the voltage.',
				shot: { study: 's', data: 'sol', expr: 'sqrt(sd.E.x^2 + sd.E.y^2)', unit: 'kV/cm', motion: 'points', points: { param: 'Vr', values: [0, 0.5, 1, 2, 3], unit: 'V', label: 'Reverse bias' }, span: [0, 600], scale: 'Electric field', show: ['dom:ribn', 'dom:ribp', 'dom:sln', 'dom:slp', 'dom:np', 'dom:pp', 'dom:nppt', 'dom:pppt', 'dom:nppf', 'dom:pppf'], camera: { from: [0, 0, 1], zoom: 60, at: [0.5, 0.594] } } },
		],
		values: [
			{ of: 'C_cathode', set: { param: 'Vr', value: 0 }, study: 's', label: 'Capacitance at 0 V', unit: 'nF/m' },
			{ of: 'C_cathode', set: { param: 'Vr', value: 3 }, study: 's', label: 'Capacitance at 3 V reverse', unit: 'nF/m' },
			{ of: 'E_max', set: { param: 'Vr', value: 3 }, study: 's', label: 'Highest field at 3 V', unit: 'kV/cm' },
		],
	},
	{
		id: 'dielectric-disk-cavity',
		media: [
			{ key: 'axial', label: 'Same all around', view: 'm:results~g:E_order0', text: 'Axial electric field of the lowest mode that is the same all around the axis, 6.63 GHz, over one period, a quarter cut out. Solved in the cross-section and turned about the axis. Red and blue: opposite signs; the size of a mode is arbitrary, the scale is relative to the largest value.',
				shot: { study: 'order0', data: 'sol_0', revolve: { field: 'E_rphiz', step: 0, comp: 2, part: 'inst', mode: true }, motion: 'phase', scale: 'Axial field', camera: { from: [0.62, -0.55, 0.5], zoom: 1.5 } } },
			{ key: 'lowest', label: 'Lowest mode', view: 'm:results~g:E_order1', text: 'Size of the electric field of the lowest mode, 6.78 GHz, with one wave around the axis, a quarter cut out. Solved in the cross-section and turned about the axis. The size of a mode is arbitrary, the scale is relative to the largest value.',
				shot: { study: 'order1', data: 'sol_1', revolve: { field: 'E_rphiz', step: 0 }, relative: true, scale: 'Electric field', camera: { from: [0.62, -0.55, 0.5], zoom: 1.5 } } },
		],
		values: [
			{ of: 'f_0', study: 'order1', label: 'Lowest mode', unit: 'GHz' },
			{ of: 'f_1', study: 'order1', label: 'Second mode', unit: 'GHz' },
			{ of: 'f_0', study: 'order0', label: 'Lowest mode, same all around the axis', unit: 'GHz' },
		],
	},
	{
		id: 'silicon-splitter-both-ways',
		media: [
			{ key: 'split', label: 'Splitting', view: 'm:results~g:field_fwd', text: 'Magnetic field of light fed into the single guide, over one period of the wave: it leaves through both guides. Red and blue: opposite signs.',
				shot: { study: 'from_one', data: 'sol_fwd', expr: 'fwd.Hz_re', unit: 'A/m', map: 'balance', motion: 'phase', camera: { from: [0, 0, 1], zoom: 1.4 } } },
			{ key: 'back', label: 'Backwards, out of phase', view: 'm:results~g:field_odd', text: 'Magnetic field of light fed backwards into both guides, out of phase, over one period of the wave: most of the power is radiated. Red and blue: opposite signs.',
				shot: { study: 'out_of_phase', data: 'sol_odd', expr: 'odd.Hz_re', unit: 'A/m', map: 'balance', motion: 'phase', camera: { from: [0, 0, 1], zoom: 1.4 } } },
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
		media: [
			{ key: 'pressure', label: 'Pressure', view: 'm:results~f:p~p:inst', text: 'Sound pressure from a line source in front of the cylinders over one period at 866 Hz. Red and blue: above and below the mean pressure. The black discs are the cylinders.',
				shot: { study: 's', data: 'sol_s', expr: 'ac.p_re', unit: 'Pa', map: 'balance', motion: 'phase', camera: { from: [0, 0, 1], zoom: 1.5 } } },
			{ key: 'size', label: 'Amplitude', view: 'm:results~g:p_field', text: 'Amplitude of the sound pressure at 866 Hz.',
				shot: { study: 's', data: 'sol_s', expr: 'ac.p_abs', unit: 'Pa', camera: { from: [0, 0, 1], zoom: 1.5 } } },
		],
		values: [
			{ of: 'freq', study: 's', label: 'Frequency', unit: 'Hz' },
			{ of: { table: 'ev_s', col: 'p_end_s' }, study: 's', label: 'Amplitude at the end of the channel', unit: 'Pa' },
		],
	},
];
