// SPDX-License-Identifier: GPL-3.0-or-later
// Written after the key was opened: first.csv and simple.csv against the key's measured values -> compare.csv. No simulation.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
const u = (f) => new URL(f, import.meta.url);
const rows = (f) => { const [h, ...r] = readFileSync(u(f), 'utf8').trim().split('\n').map((l) => l.split(',')); return r.map((x) => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const key = parseYaml(readFileSync(u('../blind/huang2019-thermorefractive-noise.key.yaml'), 'utf8')).data;
const F = rows('first.csv'), S = rows('simple.csv'), R = { '1 THz': 23e-6, '88 GHz': 267.5e-6, '99 GHz': 237.5e-6 };
/** Paper Eq. (2) with the lateral half width in the time constant (reading made after the key; half width = sqrt(2) x rms width). */
const after = (ring, f) => { const k = 30, C = 3290 * 800, w = 2 * Math.PI * f, a = Math.SQRT2 * 0.41036e-6, b = Math.SQRT2 * 0.22274e-6, t = (Math.PI / 4) ** (1 / 3) * C / k * a * a;
  return 299792458 / 1.55e-6 * 2.45e-5 / 1.996 * Math.sqrt(1.380649e-23 * 300 ** 2 / Math.sqrt(Math.PI ** 3 * k * C * w) / (R[ring] * Math.sqrt(a * a - b * b)) / (1 + (w * t) ** 0.75) ** 2); };
const out = ['ring,frequency_Hz,measured,limit_percent,' + ['simulated', 'record_conversion', 'formula_before_key', 'gauss_in_nitride', 'gauss_in_oxide', 'formula_after_key'].map((n) => `${n},${n}_error_percent`).join(',')];
for (const t of key.targets) { const ring = t.quantity.match(/(\d+ [GT]Hz)/)[1];
  for (const [f, m] of t.points) {
    const g = (c) => +F.find((x) => x.ring === ring && +x.frequency_Hz === +f && x.conversion.startsWith(c)).noise_Hz_per_sqrtHz, s = S.find((x) => x.ring === ring && +x.frequency_Hz === +f);
    const vals = [g('each'), g('record'), +s.ring_formula_from_memory, +s.gauss_in_nitride, +s.gauss_in_oxide, after(ring, +f)];
    out.push([ring, +f, m, parseInt(t.suggested_tolerance) || t.suggested_tolerance, ...vals.flatMap((v) => [v.toPrecision(4), (100 * (v / m - 1)).toFixed(1)])].join(','));
  } }
writeFileSync(u('compare.csv'), out.join('\n') + '\n'); console.log(out.join('\n'));
