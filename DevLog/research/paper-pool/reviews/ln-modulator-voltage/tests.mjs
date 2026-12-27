// One change at a time on the devices with continuous electrodes, and three trend tests. Set free1550 unless stated.
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/reviews/ln-modulator-voltage/tests.mjs
import { writeFileSync } from 'node:fs';
import { DEVICES, chenCover } from './devices.mjs';
import { solve } from './run.mjs';
const out = { sensitivity: {}, wavelength: [], cover: [] }, save = () => writeFileSync(new URL('results-tests.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
const dev = (id) => DEVICES.find((d) => d.id === id);
const v = (d, set, edit) => { try { return solve(d, set, edit).vpil; } catch (e) { return String(e.message).slice(0, 140); } };
/** deposited oxide (not the buried one) with another static permittivity */
const oxide = (eps) => (c) => {
  if (c.template) { const m = c.template.materials.cladding; if (!m) throw new Error('no deposited oxide'); c.materials.dep = { ...c.materials[m], eps_r: eps }; c.template.materials.cladding = 'dep'; return; }
  let n = 0; for (const r of c.geometry.regions) if (/clad|buffer|cap|flat/.test(r.name) && r.material === 'silicon_dioxide') { r.material = 'dep'; n++; }
  if (!n) throw new Error('no deposited oxide'); c.materials.dep = { ...c.materials.silicon_dioxide, eps_r: eps };
};
/** gap smaller by d (um), guides kept in the middle */
const gap = (d) => (c) => {
  if (c.params?.gap_um) { c.params.gap_um.value -= d; if (c.params.signal_w_um) c.params.signal_w_um.value += d; return; }
  for (const e of c.geometry.electrodes) { const x = e.rect.x_um; if (e.name === 'signal') { x[0] -= d / 2; x[1] += d / 2; } else if (/_r$/.test(e.name)) x[0] -= d / 2; else x[1] += d / 2; }
  for (const w of [c.geometry.optical_window, ...Object.values(c.optics.eo?.arm_windows ?? {})]) if (w) w.x_um = [w.x_um[0] + d / 2, w.x_um[1] - d / 2];
};
/** film conducts much better than the oxides: the static field follows the film (limit of slow drive) */
const film = (c) => { c.materials.lithium_niobate.eps_r = { perp: 1e5, par: 1e5 }; };
const strip = (c) => { c.materials.amorphous_silicon.eps_r = 1e6; };
for (const id of ['arabjuneghani2022 gap 5', 'arabjuneghani2022 gap 10', 'li2026aa', 'mao2022', 'murai2025', 'pan2021', 'qi2024', 'renaud2023 gap 3', 'renaud2023 gap 5', 'wang2022a', 'xue2023 630 nm', 'yang2022', 'zhang2022 (DC)', 'li2022b', 'he2019 3 mm', 'nelan2022', 'xu2020 7.5 mm', 'wang2018']) {
  const d = dev(id), base = v(d, 'free1550'), rel = (x) => (typeof x === 'number' ? x / base - 1 : x);
  const row = { base, oxide_5p5: rel(v(d, 'free1550', oxide(5.5))), gap_minus_0p2: rel(v(d, 'free1550', gap(0.2))), film_conducts: rel(v(d, 'free1550', film)) };
  if (id === 'mao2022') row.strip_conducts = rel(v(d, 'free1550', strip));
  out.sensitivity[id] = row; save(); console.log(id, JSON.stringify(row));
}
// Li 2026: one device, eight wavelengths. Library indices for the oxide too.
const MEAS = { 1310: 2.13, 1450: 2.66, 1485: 2.75, 1550: 2.90, 1590: 3.04, 1653: 3.21, 1970: 4.33, 2000: 4.38 };
for (const [nm, volt] of Object.entries(MEAS)) {
  const s = v(dev('li2026aa'), 'free1550', (c) => { c.optics.wavelength_nm = +nm; c.materials.silicon_dioxide = { library: 'silicon_dioxide' }; });
  out.wavelength.push({ nm: +nm, measured: volt * 0.9, simulated: s, excess: s / (volt * 0.9) - 1 }); save(); console.log(out.wavelength.at(-1));
}
// Chen 2023a: one cross-section with air or glycerol as cover (static permittivity 42 for glycerol: general knowledge, no source checked).
for (const [name, eps, n, meas] of [['air', 1, 1, 2.22], ['glycerol', 42, 1.46, 1.92]]) { const s = v(dev('murai2025'), 'free1550', chenCover(eps, n)); out.cover.push({ name, eps, measured: meas, simulated: s, excess: s / meas - 1 }); save(); console.log(out.cover.at(-1)); }
