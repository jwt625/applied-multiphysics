// SPDX-License-Identifier: GPL-3.0-or-later
// Device models of the DEVSIM and closed-form comparisons (validation/semi/references.json); example devices.
import { readFileSync } from 'node:fs';
import { strip, type Any } from './semi-common.ts';

export const REF: Any = JSON.parse(readFileSync(new URL('../../../validation/semi/references.json', import.meta.url), 'utf8'));
const um = (value: number | number[]) => ({ value, unit: 'um' });
const cm3 = (value: number) => ({ value, unit: '1/cm^3' });
const life = (t: number) => [{ kind: 'srh', tau_n: { value: t, unit: 's' }, tau_p: { value: t, unit: 's' } }];
const law = { ni: cm3(1e10), mobility: { kind: 'low-field', donor: 'phosphorus' } };

/** Abrupt junction 1e17 / 5e17, 1 um each side. */
export const junction = (V: number): Any => strip({ parts: [[1, 0, 1e17], [1, 5e17, 0]], h: 0.04, height: 0.02, V, ref: 'materials/silicon', settings: { ...law, recombination: life(1e-5) },
  refine: [{ select: ['bnd:r0.right'], h: um(0.002) }] });
/** p-i-n diode, 0.5 / 1 / 0.5 um, 1e19 ends. */
export const pin = (V: number): Any => strip({ parts: [[0.5, 0, 1e19], [1, 0, 1e15], [0.5, 1e19, 0]], h: 0.02, height: 0.01, V, ref: 'materials/silicon', settings: { ...law, recombination: life(1e-9) },
  refine: [{ select: ['bnd:r0.right', 'bnd:r1.right'], h: um(0.001) }] });

/** Diode of the small-signal reference: p 5e17 0.2 um, n 2e16 0.5 um, constants of DEVSIM's silicon example. */
export const acDiode = (V: number): Any => strip({ parts: [[0.2, 0, 5e17], [0.5, 2e16, 0]], h: 0.02, height: 0.01, V, override: { eps_r: 11.1 },
  settings: { ni: cm3(1e10), mobility: { kind: 'constant', mu_n: '0.04 m^2/(V*s)', mu_p: '0.02 m^2/(V*s)' }, recombination: life(1e-8), constants: { q: '1.6e-19 C', kB: '1.3806503e-23 J/K', eps0: '8.85e-12 F/m' } },
  refine: [{ select: ['bnd:r0.right'], h: um(0.002) }] });

/** Long diode under strong reverse bias: p 1e17 1 um, n 1e15 15 um, constants as above. */
export const longDiode = (V: number, L = 15): Any => {
  const { ni, mobility, constants } = acDiode(V).physics[0].settings;
  return strip({ parts: [[1, 0, 1e17], [L, 1e15, 0]], h: 0.2, height: 0.04, V, override: { eps_r: 11.1 }, settings: { ni, mobility, constants, recombination: life(1e-6) }, refine: [{ select: ['bnd:r0.right'], h: um(0.02) }] });
};

const rect = (id: string, x: [number, number], y: [number, number]) => ({ id, type: 'rect', settings: { center: um([(x[0] + x[1]) / 2, (y[0] + y[1]) / 2]), size: um([x[1] - x[0], y[1] - y[0]]) } });
/** Silicon rib 0.5 x 0.22 um on a 0.09 um slab with a lateral junction, without or with the oxide around it. */
export function rib(V: number, oxide: boolean, h = 0.05, hj = 0.005): Any {
  const xs = [-2.5, -1.25, -0.25, 0, 0.25, 1.25, 2.5], N = [[0, 1e20], [0, 5e17], [0, 5e17], [5e17, 0], [5e17, 0], [1e20, 0]] as const;
  const features: Any[] = [], doping: Any[] = [], si: string[] = [];
  N.forEach(([d, a], k) => {
    const top = k === 2 || k === 3 ? 0.22 : 0.09, id = `s${k}`;
    features.push(rect(id, [xs[k]!, xs[k + 1]!], [0, top])); si.push(`dom:${id}`);
    doping.push({ select: [`dom:${id}`], type: d ? 'donor' : 'acceptor', N: cm3(d || a) });
  });
  if (oxide) features.push(rect('all', [-2.5, 2.5], [-2, 2.22]), { id: 'ox', type: 'difference', settings: { base: 'all', tools: si.map((s) => s.slice(4)), keepTools: true } });
  return {
    schema: 'amp-spec/0', id: 'rib', title: 'rib', geometry: { dim: 2, features },
    materials: [{ id: 'si', ref: 'materials/silicon', T: '300 K', override: { eps_r: 11.7 }, select: si }, ...(oxide ? [{ id: 'sio2', override: { eps_r: 3.9 }, select: ['dom:ox'] }] : [])],
    physics: [{ id: 'sd', type: 'semiconductor', select: [...si, ...(oxide ? ['dom:ox'] : [])], settings: { ...law, doping, recombination: life(1e-6) }, bcs: [
      { id: 'a', type: 'contact', select: ['bnd:s0.left'], settings: { V: { value: V, unit: 'V' } } }, { id: 'c', type: 'contact', select: ['bnd:s5.right'], settings: { V: '0 V' } }] }],
    mesh: { size: { hmax: um(oxide ? 4 * h : h), grading: 0.3 }, refine: [{ select: si, h: um(h / 2) }, { select: ['bnd:s2.right'], h: um(hj) }, { select: ['dom:s2', 'dom:s3'], h: um(3 * hj) }] },
    studies: [{ id: 'st', type: 'stationary', physics: ['sd'] }],
  };
}
/** Metal - oxide - p silicon capacitor; V = potential of the gate against the bulk. */
export function mos(V: number): Any {
  const r = REF.mos, d = 0.5, H = 0.01, tox = r.tox_m * 1e6;
  return {
    schema: 'amp-spec/0', id: 'mos', title: 'mos', geometry: { dim: 2, features: [rect('si', [0, d], [0, H]), rect('ox', [-tox, 0], [0, H])] },
    materials: [{ id: 'silicon', T: '300 K', override: { eps_r: r.eps_si }, select: ['dom:si'] }, { id: 'oxide', override: { eps_r: r.eps_ox }, select: ['dom:ox'] }],
    physics: [{ id: 'sd', type: 'semiconductor', select: ['dom:si', 'dom:ox'], settings: { ni: { value: r.ni_m3, unit: '1/m^3' }, doping: [{ select: ['dom:si'], type: 'acceptor', N: { value: r.NA_m3, unit: '1/m^3' } }], mobility: { kind: 'constant', mu_n: '0.1 m^2/(V*s)', mu_p: '0.05 m^2/(V*s)' } }, bcs: [
      { id: 'b', type: 'contact', select: ['bnd:si.right'], settings: { V: '0 V' } }, { id: 'g', type: 'gate', select: ['bnd:ox.left'], settings: { V: { value: V, unit: 'V' }, workFunctionShift: { value: -r.bulk_potential_V, unit: 'V' } } }] }],
    mesh: { size: { hmax: um(0.02), grading: 0.3 }, refine: [{ select: ['bnd:si.left'], h: um(0.0005) }] },
    studies: [{ id: 'st', type: 'stationary', physics: ['sd'] }],
  };
}
