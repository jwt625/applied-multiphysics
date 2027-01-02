// SPDX-License-Identifier: GPL-3.0-or-later
// Plain words and units of the result names in RESULT_NAMES (registrations.ts), for lists that offer them. The names stay
// in RESULT_NAMES; a test fails when one of them has no words here (apps/web/test/expression-names.test.ts).
//   text  a few words; <i>, <k>, ... stand for the parts of the name. Modes, bands, orders of a list, wavevectors and steps
//         count from 0 in names and from 1 in the text, as in the lists of the workbench (COUNTED).
//   unit  SI unit, left out where it depends on the model (W in 3D, W/m in 2D). A solution states its own units, and they win.
//   vector  the field has components and is read by component (u.x)

export interface ResultWord { text: string; unit?: string; vector?: boolean }
type Words = Record<string, ResultWord>;

const w = (text: string, unit?: string): ResultWord => ({ text, ...(unit !== undefined ? { unit } : {}) });
const v = (text: string, unit: string): ResultWord => ({ text, unit, vector: true });
const PART: Record<string, string> = { re: 'real part', im: 'imaginary part', abs: 'amplitude', phase: 'phase' };
/** A complex quantity stored as parts: <name>_re, <name>_im, ... */
const parts = (name: string, text: string, unit?: string, which = ['re', 'im', 'abs', 'phase']): Words =>
  Object.fromEntries(which.map((p) => [`${name}_${p}`, w(`${text}, ${PART[p]}`, p === 'phase' ? 'rad' : unit)]));
const vparts = (name: string, text: string, unit: string): Words => ({ [`${name}_re`]: v(`${text}, real part`, unit), [`${name}_im`]: v(`${text}, imaginary part`, unit) });

const STRESS: Words = {
  sxx: w('stress along x', 'Pa'), syy: w('stress along y', 'Pa'), szz: w('stress along z', 'Pa'), syz: w('shear stress yz', 'Pa'), sxz: w('shear stress xz', 'Pa'), sxy: w('shear stress xy', 'Pa'),
};
const STRESS_WAVES: Words = Object.assign({}, ...Object.entries(STRESS).map(([n, x]) => parts(n, x.text, 'Pa', ['re', 'im'])));
const MOTION: Words = { u: v('displacement', 'm'), ...vparts('u', 'displacement', 'm'), normu: w('size of the displacement', 'm'), u_max: w('largest displacement', 'm') };
const WAVEVECTOR: Words = Object.assign({}, ...['x', 'y', 'z'].map((a) => ({ [`k${a}`]: w(`wavevector along ${a}`, '1/m'), [`k${a}_<k>`]: w(`wavevector along ${a}, point <k+1> of the path`, '1/m') })));
const MODES: Words = {
  'f_<k>': w('frequency of mode <k+1>', 'Hz'), 'fIm_<k>': w('decay of mode <k+1>: imaginary part of its frequency', 'Hz'), 'Q_<k>': w('quality factor of mode <k+1>', '1'),
  'layer_<k>': w('share of the kinetic energy of mode <k+1> in absorbing regions', '1'), 'solid_<k>': w('share of the energy of mode <k+1> in the solid', '1'),
};
const BANDS: Words = {
  'f_<b>_<k>': w('frequency of band <b+1> at point <k+1> of the path', 'Hz'), 'fmax_<b>': w('highest frequency of band <b+1>', 'Hz'), 'fmin_<b>': w('lowest frequency of band <b+1>', 'Hz'),
  'follow_<b>_<k>': w('frequency at point <k+1> of the path, of the motion that is band <b+1> at the start', 'Hz'),
};
const POWER: Words = { P_in: w('power from the sources'), P_loss: w('power lost in the materials') };
const FREQ: Words = { freq: w('frequency', 'Hz') };
/** S parameters between ports, and between modes of ports. */
const sparam = (text: string, name: string, dB: string): Words => ({ ...parts(name, text, '1'), [`${name}_dB`]: w(`${text}, in dB`, dB) });
const ports = (dB: string): Words => ({
  ...sparam('S<i><j>: wave out of port <i> for a wave into port <j>', 'S<i><j>', dB), ...sparam('S<i><j>: mode <p+1> out of port <i> for mode <q+1> into port <j>', 'S<i><j>_<p><q>', dB),
  'beta_<i>_<k>': w('propagation constant of mode <k+1> at port <i>', '1/m'), 'neff_<i>_<k>': w('effective index of mode <k+1> at port <i>', '1'),
});
const FORCE = (at: string): Words => Object.assign({}, ...['x', 'y', 'z'].map((a) => ({ [`F_<id>_${a}`]: w(`force on <id> along ${a}${at}`), [`F_<id>_${a}_<terminal>`]: w(`force on <id> along ${a}, 1 V on <terminal>`) })));
const PRESSURE: Words = { p: w('sound pressure', 'Pa'), ...parts('p', 'sound pressure', 'Pa', ['re', 'im', 'abs']), ...parts('p_sc', 'sound pressure of the scattered wave', 'Pa', ['re', 'im', 'abs']) };
const POTENTIAL: Words = { V: w('electric potential', 'V'), ...parts('V', 'electric potential', 'V', ['re', 'im', 'abs']) };
const PERMITTIVITY: Words = { eps_r: w('relative permittivity', '1'), eps_r_im: w('relative permittivity, imaginary part (loss)', '1') };
const WAVE2D: Words = {
  P_in: w('power that comes in', 'W/m'), 'P_out_<i>': w('power out of port <i>', 'W/m'), P_rest: w('power that leaves through no port: loss and open sides', 'W/m'), 'P_src_<i>': w('power of source <i>', 'W/m'),
  sigma2d_back: w('scattering width, backward', 'm'), sigma2d_fwd: w('scattering width, forward', 'm'), sigma2d_total: w('scattering width, mean over all directions', 'm'), direction: w('direction of the plane wave', 'deg'),
};

/** Words per physics or coupling type; the keys are the entries of RESULT_NAMES. */
export const RESULT_WORDS: Record<string, Words> = {
  heat: {
    T: w('temperature', 'K'), T_mean: w('mean temperature, about which it swings', 'K'), ...parts('T', 'temperature swing', 'K', ['re', 'im', 'abs']),
    T_max: w('highest temperature', 'K'), T_min: w('lowest temperature', 'K'), T_mean_max: w('highest mean temperature', 'K'), T_mean_min: w('lowest mean temperature', 'K'), T_abs_max: w('largest amplitude of the temperature swing', 'K'),
    Q_total: w('heat made in the bodies'), Q_boundary: w('heat that enters through given heat fluxes'),
    P_source: w('power into the body from heat sources'), P_flux: w('power into the body from heat fluxes'), P_convection: w('power into the body by convection'), P_radiation: w('power into the body by radiation'),
    P_exchange: w('power into the body by exchange with the surroundings'), P_flow: w('power into the body with the flow'), P_fixed: w('power into the body at fixed temperatures'), 'P_fixed_<b>': w('power into the body at <b>'),
    P_stored: w('power stored in the body'), P_error: w('power balance: share that does not close', '1'), E_in: w('energy into the body over the run'), E_stored: w('energy stored over the run'), E_error: w('energy balance: share that does not close', '1'),
    'start_<r>': w('temperature <r> at the start', 'K'), 'final_<r>': w('temperature <r> at the end', 'K'), 'rise_<r>': w('time of <r> from 10 % to 90 % of the change', 's'), 'time_<r>_<k>': w('time of <r> to <k>, in % of the change or a listed temperature', 's'),
    ...FREQ, cellsPerDepth: w('mesh cells per depth of the heat wave', '1'),
  },
  moisture: { w: w('moisture, share of saturation', '1'), C: w('moisture concentration', 'kg/m^3'), mass: w('mass of the moisture'), mass_full: w('mass of the moisture at saturation'), w_max: w('highest moisture, share of saturation', '1'), w_min: w('lowest moisture, share of saturation', '1') },
  elastic: {
    ...MOTION, normU: w('size of the displacement', 'm'), ...STRESS, ...STRESS_WAVES, srr: w('radial stress', 'Pa'), sphi: w('hoop stress', 'Pa'), srz: w('shear stress rz', 'Pa'),
    mises: w('von Mises stress', 'Pa'), s1: w('first principal stress', 'Pa'), s2: w('second principal stress', 'Pa'), s3: w('third principal stress', 'Pa'), mises_max: w('highest von Mises stress', 'Pa'),
    ...FREQ, ...POWER, 'P_<layer>': w('power into <layer>'), ...MODES, ...BANDS, ...WAVEVECTOR,
    'R<x|y|z>_<condition>': w('force of support <condition> on the solid along <x|y|z>'), 'R<x|y|z>_total': w('force of all supports along <x|y|z>'), 'load_<x|y|z>': w('applied load along <x|y|z>'),
    'modes_<id>': w('number of travelling waves at port <id>', '1'), 'beta_<id>_<n>': w('propagation constant of wave <n> at port <id>', '1/m'), 'P_<id>_<n>': w('power that leaves in wave <n> at port <id>'), P_ports: w('power that leaves at all ports'),
    ...parts('S_<id>_<n>', 'wave <n> out of port <id>, over the wave that comes in', '1'),
  },
  electrostatics: {
    ...POTENTIAL, V_applied: w('electric potential of the given voltages', 'V'), 'C_<i>_<j>': w('capacitance between <i> and <j> (Maxwell matrix)'), C_per_m: w('capacitance per metre', 'F/m'), L_per_m: w('inductance per metre', 'H/m'), Z0: w('characteristic impedance', 'Ohm'),
    ...FORCE(', at the given voltages'),
  },
  magnetostatics: {
    A_phi: w('magnetic vector potential around the axis', 'Wb/m'), A_z: w('magnetic vector potential along z', 'Wb/m'), Br: w('magnetic flux density along r', 'T'), Bz: w('magnetic flux density along z', 'T'), Bx: w('magnetic flux density along x', 'T'), By: w('magnetic flux density along y', 'T'),
    normB: w('size of the magnetic flux density', 'T'), J: w('current density', 'A/m^2'), normJ: w('size of the current density', 'A/m^2'), Q: w('heat from the current', 'W/m^3'),
    ...parts('A_phi', 'magnetic vector potential around the axis', 'Wb/m', ['re', 'im']), ...parts('A_z', 'magnetic vector potential along z', 'Wb/m', ['re', 'im']),
    ...Object.assign({}, ...['r', 'z', 'x', 'y'].map((a) => parts(`B${a}`, `magnetic flux density along ${a}`, 'T', ['re', 'im']))), ...parts('J', 'current density', 'A/m^2', ['re', 'im']),
    W_m: w('magnetic energy'), 'L_<i>_<j>': w('inductance between <i> and <j>'), 'R_<i>_<j>': w('resistance between <i> and <j>'), 'L_<coil>': w('inductance of <coil>'), 'R_<coil>': w('resistance of <coil>'), 'Rdc_<coil>': w('resistance of <coil> at direct current'),
    ...Object.fromEntries(['x', 'y', 'z'].map((a) => [`F_<id>_${a}`, w(`force on <id> along ${a}`)])), P_loss: w('heat in the conductors'), cellsPerDepth: w('mesh cells per skin depth', '1'),
    ...parts('I_<return>', 'current in return conductor <return>', 'A', ['re', 'im']), R: w('resistance'), L: w('inductance'), Rdc: w('resistance at direct current'), L_kin: w('inductance, part of the motion of the superconducting electrons'), L_film: w('inductance, part of the superconducting films'),
    R_per_m: w('resistance per metre', 'ohm/m'), L_per_m: w('inductance per metre', 'H/m'), Rdc_per_m: w('resistance per metre at direct current', 'ohm/m'), Lkin_per_m: w('inductance per metre, part of the motion of the superconducting electrons', 'H/m'), Lfilm_per_m: w('inductance per metre, part of the superconducting films', 'H/m'), ...FREQ,
  },
  'em-modes': {
    ...Object.assign({}, ...['x', 'y', 'z'].map((a) => ({ [`E${a}`]: w(`electric field along ${a}`, 'V/m'), [`H${a}`]: w(`magnetic field along ${a}`, 'A/m'), [`E${a}Im`]: w(`electric field along ${a}, ${a === 'z' ? 'real part with the other sign' : 'imaginary part'}`, 'V/m'), [`H${a}Im`]: w(`magnetic field along ${a}, ${a === 'z' ? 'real part with the other sign' : 'imaginary part'}`, 'A/m'), [`eps_${a}${a}`]: w(`relative permittivity along ${a}`, '1') }))),
    normE: w('size of the electric field', 'V/m'), ...PERMITTIVITY,
    'neff_<k>': w('effective index of mode <k+1>', '1'), neff: w('effective index of mode 1', '1'), 'teFraction_<k>': w('share of mode <k+1> with the field along x (TE)', '1'), 'ng_<k>': w('group index of mode <k+1>', '1'), 'powerW_<k>': w('power of mode <k+1> as normalised', 'W'),
    'lossDbPerM_<k>': w('loss of mode <k+1>', 'dB/m'), 'kappaEff_<k>': w('effective index of mode <k+1>, imaginary part', '1'), 'Lprop_<k>': w('length over which the power of mode <k+1> falls to 1/e', 'm'), 'bendLossDbPer90_<k>': w('loss of mode <k+1> in a 90 degree bend', 'dB'),
    'pmlFraction_<k>': w('share of mode <k+1> in the absorbing layer', '1'), 'lossErrorDbPerM_<k>': w('uncertainty of the loss of mode <k+1> from the absorbing layer', 'dB/m'), 'neffWallError_<k>': w('influence of the outer walls on the effective index of mode <k+1>', '1'),
    'neff0_<k>': w('effective index of mode <k+1> without heating', '1'), 'dneff_<k>': w('change of the effective index of mode <k+1> with the heating', '1'), dneff: w('change of the effective index of mode 1 with the heating', '1'), 'dneffPert_<k>': w('the same change of mode <k+1>, first-order estimate', '1'),
    'dphidz_<k>': w('phase shift per length of mode <k+1>', 'rad/m'), dphidz: w('phase shift per length of mode 1', 'rad/m'), 'Ppi_<k>': w('heater power for a phase shift of pi, mode <k+1>', 'W'), Ppi: w('heater power for a phase shift of pi, mode 1', 'W'),
    'dneffdV_<k>': w('change of the effective index per volt, mode <k+1>', '1/V'), dneffdV: w('change of the effective index per volt, mode 1', '1/V'), 'dneffdVdirect_<k>': w('the same of mode <k+1>, from two solves', '1/V'), 'dneffdVB_<k>': w('change of the effective index per volt in the second arm, mode <k+1>', '1/V'),
    'VpiL_<k>': w('voltage times length for a phase shift of pi between the arms, mode <k+1>', 'V*m'), VpiL: w('voltage times length for a phase shift of pi between the arms, mode 1', 'V*m'), 'VpiLsingle_<k>': w('voltage times length for a phase shift of pi in one arm, mode <k+1>', 'V*m'),
  },
  emw: {
    E: v('electric field, edge values of the solver', 'V/m'), E_nodal: v('electric field', 'V/m'), ...vparts('E', 'electric field', 'V/m'), normE: w('size of the electric field', 'V/m'), ...vparts('H', 'magnetic field', 'A/m'), normH: w('size of the magnetic field', 'A/m'),
    ...vparts('E_sc', 'electric field of the scattered wave', 'V/m'), normE_sc: w('size of the electric field of the scattered wave', 'V/m'), ...vparts('H_sc', 'magnetic field of the scattered wave', 'A/m'), normH_sc: w('size of the magnetic field of the scattered wave', 'A/m'),
    We: w('electric energy density, mean over time', 'J/m^3'), Wm: w('magnetic energy density, mean over time', 'J/m^3'), ...PERMITTIVITY,
    ...MODES, ...BANDS, ...WAVEVECTOR, m: w('half turn: 0 = the field repeats, 1 = it changes sign', '1'), ...FREQ, ...ports('dB'),
    'alpha_<i>_<k>': w('attenuation of mode <k+1> at port <i>', '1/m'), 'Z0_<i>': w('reference impedance of port <i>', 'ohm'), ...parts('Zline_<i>_<k>', 'impedance of the line at port <i>, mode <k+1>', 'ohm', ['re', 'im']), ...parts('Zin_<i>', 'input impedance at port <i>', 'ohm', ['re', 'im']),
    P_in: w('power into the ports', 'W'), P_ports: w('power out of the ports', 'W'), P_accepted: w('power into the ports less what comes back', 'W'), 'P_rest_<i>': w('power through port <i> outside its reported modes', 'W'), P_loss: w('power lost in the materials', 'W'), P_wall: w('power lost in the walls', 'W'), P_open: w('power through the open sides', 'W'),
    P_balance: w('power balance: share that does not close', '1'), P_rad: w('radiated power', 'W'),
    D_max: w('highest directivity', '1'), D_max_dBi: w('highest directivity, in dBi', 'dB'), G_max: w('highest gain', '1'), G_max_dBi: w('highest gain, in dBi', 'dB'), Gr_max: w('highest realized gain', '1'), Gr_max_dBi: w('highest realized gain, in dBi', 'dB'),
    theta_max: w('direction of the strongest radiation: angle from z', 'rad'), phi_max: w('direction of the strongest radiation: angle about z', 'rad'), rcs_back: w('radar cross-section, backward', 'm^2'), rcs_fwd: w('radar cross-section, forward', 'm^2'),
    sigma_sca: w('scattering cross-section', 'm^2'), sigma_abs: w('absorption cross-section', 'm^2'), sigma_ext: w('extinction cross-section', 'm^2'),
  },
  'emw-axisym': { E_rphiz: v('electric field: along r, around the axis, along z', 'V/m'), eps_r: PERMITTIVITY.eps_r!, 'f_<k>': MODES['f_<k>']!, 'Q_<k>': MODES['Q_<k>']!, 'm_<k>': w('number of periods of mode <k+1> around the axis', '1'), m: w('number of periods around the axis', '1'), 'ezFraction_<k>': w('share of mode <k+1> with the field along z', '1') },
  acoustics: { ...PRESSURE, ...vparts('v', 'velocity of the sound', 'm/s'), normV: w('size of the velocity of the sound', 'm/s'), 'f_<k>': MODES['f_<k>']!, ...FREQ, ...ports('1'), ...WAVE2D },
  'emw-2d': {
    ...Object.assign({}, ...['Ez', 'Hz'].flatMap((n) => { const t = n === 'Ez' ? 'electric field along z' : 'magnetic field along z', u = n === 'Ez' ? 'V/m' : 'A/m'; return [parts(n, t, u, ['re', 'im', 'abs']), parts(`${n}_sc`, `${t}, scattered wave`, u, ['re', 'im', 'abs'])]; })),
    ...vparts('H', 'magnetic field', 'A/m'), normH: w('size of the magnetic field', 'A/m'), ...vparts('E', 'electric field', 'V/m'), normE: w('size of the electric field', 'V/m'), ...PERMITTIVITY,
    ...FREQ, ...ports('1'), ...WAVE2D, 'P_line_<i>': w('power of line current <i>', 'W/m'),
    R: w('reflected share of the power', '1'), T: w('transmitted share of the power', '1'), A: w('absorbed share of the power', '1'), 'R_<m>': w('reflected share in diffraction order <m>', '1'), 'T_<m>': w('transmitted share in diffraction order <m>', '1'),
    ...parts('r', 'reflected amplitude, order 0', '1', ['re', 'im']), ...parts('t', 'transmitted amplitude, order 0', '1', ['re', 'im']), ...WAVEVECTOR,
    'f_<b>': w('frequency of mode <b+1>', 'Hz'), 'fIm_<b>': w('decay of mode <b+1>: imaginary part of its frequency', 'Hz'), 'Q_<b>': w('quality factor of mode <b+1>', '1'), 'linewidth_<b>': w('line width of mode <b+1>', 'Hz'), 'QSpread_<b>': w('spread of the quality factor of mode <b+1> with the absorbing layer', '1'),
    'pmlFraction_<b>': w('share of mode <b+1> in the absorbing layer', '1'), 'fDispersive_<b>': w('frequency of mode <b+1> with the dispersion of the materials', 'Hz'), 'QDispersive_<b>': w('quality factor of mode <b+1> with the dispersion of the materials', '1'), ...BANDS,
  },
  semiconductor: {
    psi: w('electrostatic potential', 'V'), n: w('density of electrons', '1/m^3'), p: w('density of holes', '1/m^3'), phi_n: w('quasi-Fermi potential of the electrons', 'V'), phi_p: w('quasi-Fermi potential of the holes', 'V'), N_net: w('net doping, donors less acceptors', '1/m^3'), rho: w('charge density', 'C/m^3'), E: v('electric field', 'V/m'),
    'V_<contact>': w('voltage at <contact>', 'V'), 'psi_<contact>': w('electrostatic potential at <contact>', 'V'), 'I_<contact>': w('current into <contact>'), 'Q_<contact>': w('charge that moves to <contact> for the small voltage step of the capacitance'), 'C_<contact>': w('capacitance at <contact>'),
    E_max: w('highest electric field', 'V/m'), n_i: w('intrinsic density', '1/m^3'), V_t: w('thermal voltage', 'V'),
  },
  circuit: {
    ...parts('V', 'voltage', 'V', ['re', 'im', 'abs']), ...FREQ, ...parts('V_<node>', 'voltage at node <node>', 'V'), ...parts('I_<element>', 'current into <element>', 'A'), 'P_<element>': w('mean power of <element>', 'W'), P_in: w('power from the sources', 'W'), P_loss: w('power lost in the elements', 'W'),
  },
  equation: { ...parts('u', 'solution', '1', ['re', 'im', 'abs']), 'E_re_<k>': w('eigenvalue <k+1>, real part', '1/m^2'), 'E_im_<k>': w('eigenvalue <k+1>, imaginary part', '1/m^2') },
  hyperelastic: {
    u: MOTION.u!, normu: MOTION.normu!, sxx: STRESS.sxx!, syy: STRESS.syy!, szz: STRESS.szz!, sxy: STRESS.sxy!, mises: w('von Mises stress', 'Pa'), pressure: w('pressure inside the rubber', 'Pa'), contact_pressure: w('contact pressure', 'Pa'), contact_friction: w('friction stress at the contact', 'Pa'),
    'F<x|y>_<contact>': w('force at contact <contact> along <x|y>'), 'width_<contact>': w('width of contact <contact>', 'm'), 'pmax_<contact>': w('highest pressure at contact <contact>', 'Pa'), 'R<x|y>_<support>': w('force of support <support> along <x|y>'), u_max: MOTION.u_max!, mises_max: w('highest von Mises stress', 'Pa'),
  },
  piezoelectric: {
    ...MOTION, ...POTENTIAL, ...parts('p', 'sound pressure', 'Pa', ['re', 'im', 'abs']), ...STRESS_WAVES, ...MODES, ...WAVEVECTOR, ...POWER, 'P_<layer>': w('power into <layer>'), ...FREQ,
    'V_<t>': w('voltage of electrode <t>', 'V'), 'Q_<t>': w('charge of electrode <t>'), 'V_<t>_<k>': w('voltage of electrode <t> in mode <k+1>', 'V'), 'share_L_<t>_<k>': w('share of the energy of mode <k+1> in the coil at <t>', '1'),
    ...parts('V_<t>', 'voltage of electrode <t>', 'V'), ...parts('Q_<t>', 'charge of electrode <t>'), ...parts('I_<t>', 'current into electrode <t>'),
    ...parts('Y_<t>', 'admittance at electrode <t>'), ...parts('Y_<i>_<j>', 'admittance: current into <i> per volt at <j>'), ...parts('Yin_<t>', 'admittance at electrode <t> with the elements connected to it'),
    ...Object.fromEntries(['re', 'im'].map((p) => [`V_<t>_${p}_<k>`, w(`voltage of electrode <t> in mode <k+1>, ${PART[p]}`, 'V')])),
  },
  'acoustic-structure': { ...MOTION, ...PRESSURE, ...STRESS_WAVES, ...MODES, ...WAVEVECTOR, ...POWER, 'P_<condition>': w('power into <condition>'), ...FREQ },
  optomechanical: {
    u: MOTION.u!, E_rphiz: v('electric field', 'V/m'),
    'g0_<i>_<j>': w('coupling rate g0 / 2 pi of optical mode <i+1> and mechanical mode <j+1>', 'Hz'), 'g0MB_<i>_<j>': w('the same, part of the moving boundary', 'Hz'), 'g0PE_<i>_<j>': w('the same, photoelastic part', 'Hz'),
    'gOM_<i>_<j>': w('frequency shift per displacement, optical mode <i+1>, mechanical mode <j+1>', 'Hz/m'), 'gOMMB_<i>_<j>': w('the same, part of the moving boundary', 'Hz/m'), 'gOMPE_<i>_<j>': w('the same, photoelastic part', 'Hz/m'),
    'f_<j>': w('frequency of mode <j+1>', 'Hz'), 'meff_<j>': w('effective mass of mechanical mode <j+1>', 'kg'), 'xzpf_<j>': w('zero-point motion of mechanical mode <j+1>', 'm'),
  },
  currents: {
    V: w('electric potential', 'V'), E: v('electric field', 'V/m'), J: v('current density', 'A/m^2'), Q: w('Joule heat', 'W/m^3'),
    'I_<t>': w('current into terminal <t>'), 'V_<t>': w('voltage of terminal <t>', 'V'), 'R_<t>': w('resistance at terminal <t>, the others at 0 V'), 'G_<i>_<j>': w('conductance: current into <i> per volt at <j>'),
    P: w('power of the current'), Ez: w('electric field along z', 'V/m'), I: w('current', 'A'), R: w('resistance'), R_per_length: w('resistance per metre', 'Ohm/m'),
  },
};

// ---------------------------------------------------------------- words of one name in hand
interface Template { re: RegExp; slots: string[]; literal: number; key: string; counted: Set<string> }
const templates = new Map<string, Template[]>();
function templatesOf(type: string): Template[] {
  let t = templates.get(type);
  if (!t) {
    t = Object.entries(RESULT_WORDS[type] ?? {}).filter(([key]) => key.includes('<')).map(([key, x]) => {
      const counted = new Set([...x.text.matchAll(/<(\w+)\+1>/g)].map((m) => m[1]!)), slots: string[] = [];
      // two slots side by side (S<i><j>) hold one digit each
      const re = key.replace(/<([^>]+)>(?=(<)?)/g, (m, slot: string, next: string | undefined, at: number) => {
        slots.push(slot);
        return slot.includes('|') ? `(${slot})` : next || key[at - 1] === '>' ? '(\\d)' : counted.has(slot) ? '(\\d+)' : '(.+)';
      });
      return { re: new RegExp(`^${re}$`), slots, literal: key.replace(/<[^>]+>/g, '').length, key, counted };
    });
    templates.set(type, t);
  }
  return t;
}
/** All ways to read `name` as the template: an id may hold '_', so C_a_b_c is a|b_c or a_b|c. */
function readings(t: Template, name: string): string[][] {
  const m = t.re.exec(name);
  if (!m) return [];
  const first = m.slice(1), open = t.slots.map((s, i) => (s.includes('|') || /^\d+$/.test(first[i]!) ? -1 : i)).filter((i) => i >= 0);
  const out = [first];
  if (open.length === 2 && open[1] === open[0]! + 1) {
    const [a, b] = open as [number, number], both = `${first[a]}_${first[b]}`;
    for (let i = both.indexOf('_'); i > 0; i = both.indexOf('_', i + 1)) { const r = [...first]; r[a] = both.slice(0, i); r[b] = both.slice(i + 1); out.push(r); }
  }
  return out;
}

/**
 * Words of a result name as it stands in a solution: `f_2` of a solid is "frequency of mode 3". `types` are the physics type and
 * then the coupling types of the model; `ids` the names used in the model (boundaries, terminals, conditions), which
 * decide between readings of a name. `_<n>` at the end of any name is its step. Null when nothing fits.
 */
export function resultWord(types: readonly string[], name: string, ids: ReadonlySet<string> = new Set()): ResultWord | null {
  let best: { word: ResultWord; score: number } | null = null;
  const step = /^(.+)_(\d+)$/.exec(name);
  const tries: Array<[string, string]> = step ? [[name, ''], [step[1]!, `, step ${Number(step[2]) + 1}`]] : [[name, '']];
  types.forEach((type, rank) => {
    for (const [n, tail] of tries) {
      const take = (word: ResultWord, text: string, known: boolean, literal: number): void => {
        const score = (known ? 1000 : 0) + literal * 10 - (tail ? 5 : 0) - rank;
        if (!best || score > best.score) best = { word: { ...word, text: text + tail }, score };
      };
      const own = Object.hasOwn(RESULT_WORDS[type] ?? {}, n) ? RESULT_WORDS[type]![n] : undefined;
      if (own) take(own, own.text, true, n.length);
      for (const t of templatesOf(type)) for (const r of readings(t, n)) {
        const word = RESULT_WORDS[type]![t.key]!;
        const text = t.slots.reduce((s, slot, i) => s.replaceAll(`<${slot}+1>`, String(Number(r[i]) + 1)).replaceAll(`<${slot}>`, slot === 'm' ? r[i]!.replace(/^p(?=\d)/, '+').replace(/^m(?=\d)/, '-') : r[i]!), word.text);
        take(word, text, r.every((x, i) => /^\d+$/.test(x) || t.slots[i]!.includes('|') || ids.has(x)), t.literal + 0.1 * t.counted.size);
      }
    }
  });
  return (best as { word: ResultWord } | null)?.word ?? null;
}

/**
 * Names that a study is sure to give, for the list before Compute. Only what every solved model of that type, study
 * and dimension had in a sample of the library (2026-12-31, DevLog/lanes/2026-12-31-expression-list.md); what depends on the settings is left out.
 * dims: '2', '3', '2ax' (r, z). without: a coupling type that changes the names. scalars are the single values.
 */
const SURE: Array<{ type: string; study: string; dims: string[]; fields: string; scalars?: string; without?: string }> = [
  { type: 'heat', study: 'stationary', dims: ['2', '2ax', '3'], fields: 'T', scalars: 'T_max T_min' },
  { type: 'heat', study: 'mode', dims: ['2'], fields: 'T', scalars: 'T_max T_min' },
  { type: 'heat', study: 'time', dims: ['2', '2ax'], fields: 'T', scalars: 'T_max T_min' },
  { type: 'heat', study: 'frequency', dims: ['2ax'], fields: 'T_mean T_re T_im T_abs' },
  { type: 'moisture', study: 'stationary', dims: ['2'], fields: 'w C', scalars: 'mass mass_full w_max w_min' },
  { type: 'elastic', study: 'stationary', dims: ['2', '2ax', '3'], fields: 'u', scalars: 'u_max' },
  { type: 'elastic', study: 'stationary', dims: ['2'], fields: 'sxx syy sxy szz mises s1 s2', scalars: 'mises_max', without: 'piezoelectric' },
  { type: 'elastic', study: 'stationary', dims: ['3'], fields: 'sxx syy szz syz sxz sxy mises s1 s2 s3', scalars: 'mises_max', without: 'piezoelectric' },
  { type: 'elastic', study: 'stationary', dims: ['2ax'], fields: 'srr szz sphi srz mises s1 s2 s3', scalars: 'mises_max', without: 'piezoelectric' },
  { type: 'elastic', study: 'bands', dims: ['3'], fields: 'u_re u_im' },
  { type: 'electrostatics', study: 'stationary', dims: ['2', '2ax', '3'], fields: 'V' },
  { type: 'electrostatics', study: 'mode', dims: ['2'], fields: 'V' },
  { type: 'electrostatics', study: 'frequency', dims: ['2', '3'], fields: 'V_re V_im V_abs' },
  { type: 'magnetostatics', study: 'stationary', dims: ['2ax'], fields: 'A_phi Br Bz normB', scalars: 'W_m' },
  { type: 'magnetostatics', study: 'frequency', dims: ['2ax'], fields: 'A_phi_re Br_re Bz_re A_phi_im Br_im Bz_im normB J_re J_im normJ Q', scalars: 'P_loss W_m' },
  { type: 'em-modes', study: 'mode', dims: ['2'], fields: 'Ex Ey Ez Hx Hy Hz normE', scalars: 'neff_0 teFraction_0 ng_0 powerW_0' },
  { type: 'emw', study: 'frequency', dims: ['3'], fields: 'E_re E_im normE H_re H_im normH We Wm' },
  { type: 'emw', study: 'eigen', dims: ['3'], fields: 'normH We Wm', scalars: 'f_0' },
  { type: 'emw-axisym', study: 'eigen', dims: ['2ax'], fields: 'E_rphiz', scalars: 'f_0 m_0 ezFraction_0' },
  { type: 'acoustics', study: 'eigen', dims: ['2', '2ax', '3'], fields: 'p' },
  { type: 'acoustics', study: 'frequency', dims: ['2', '3'], fields: 'p_re p_im p_abs' },
  { type: 'semiconductor', study: 'stationary', dims: ['2'], fields: 'psi n p phi_n phi_p N_net rho E' },
  { type: 'equation', study: 'eigen', dims: ['2'], fields: 'u_re u_im u_abs', scalars: 'E_re_0 E_im_0' },
  { type: 'circuit', study: 'frequency', dims: ['2'], fields: '', scalars: 'P_in P_loss' },
  { type: 'currents', study: 'stationary', dims: ['2', '2ax', '3'], fields: 'V E J Q', scalars: 'P' },
];
export function sureResults(type: string, study: string, dims: string, couplings: readonly string[] = []): { fields: string[]; scalars: string[] } {
  const on = SURE.filter((r) => r.type === type && r.study === study && r.dims.includes(dims) && !(r.without && couplings.includes(r.without)));
  const all = (k: 'fields' | 'scalars'): string[] => [...new Set(on.flatMap((r) => (r[k] ?? '').split(' ').filter(Boolean)))];
  return { fields: all('fields'), scalars: all('scalars') };
}
