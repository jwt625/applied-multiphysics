// Runs every device of devices.mjs with the cross-section engine of the read-only sibling repository, on copies held in memory.
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/reviews/ln-modulator-voltage/run.mjs [id filter]
// Three constant sets, plus "as configured" where the sibling has a config. No input is chosen from a measured voltage.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { DEVICES } from './devices.mjs';
const SIB = new URL('../../../../../../eo-modulator-atlas/', import.meta.url);
const YAML = createRequire(new URL('engine/package.json', SIB))('yaml');
const { runCrossSection } = await import(new URL('engine/src/run.mjs', SIB));
const HERE = new URL('./', import.meta.url);
const set = (r33, r13, r22, r51, perp, par) => ({ r_pm_per_v: { r13, r22, r33, r51 }, eps_r: { perp, par } });
export const SETS = { free1550: set(28.4, 8.3, 5.1, 29, 85.2, 28.7), clamped1550: set(28.0, 7.4, 2.7, 16.4, 44.3, 27.9), clamped633: set(30.8, 8.6, 3.4, 28, 44.3, 27.9) };
const load = (id) => YAML.parse(readFileSync(new URL(`sims/${id}/config.yaml`, SIB), 'utf8'));
const FILL = { silicon_dioxide: { library: 'silicon_dioxide' }, silicon: { library: 'silicon' }, silicon_nitride: { n: 1.996, eps_r: 7.5 }, bcb: { n: 1.54, eps_r: 2.56 } };

/** Sibling config of one device with a constant set; `edit` changes the copy (used by tests.mjs). */
export function config(dev, setName) {
  let c;
  if (dev.build) {
    c = load('renaud2023'); const { clad, ...p } = dev.build;
    for (const [k, v] of Object.entries(p)) c.params[k].value = v;
    if (clad) c.params.cladding_um.value = clad; else { delete c.template.cladding; delete c.template.materials.cladding; }
  } else c = load(dev.cfg);
  c.targets = []; delete c.studies; delete c.study; c.chain = ['electrostatics', 'optical_mode', 'eo_overlap'];
  for (const [k, v] of Object.entries(dev.params ?? {})) c.params[k].value = v;
  if (dev.wl) c.optics.wavelength_nm = dev.wl;
  if (setName !== 'configured') {
    const crystal = c.materials.lithium_niobate.crystal;
    c.materials.lithium_niobate = { library: 'lithium_niobate_congruent', crystal, ...SETS[setName] };
  }
  for (const [k, m] of Object.entries(c.materials)) if (FILL[k] && !m.library && m.eps_r === undefined) c.materials[k] = m.n !== undefined ? { ...m, eps_r: FILL[k].eps_r } : FILL[k];
  dev.custom?.(c);
  if (dev.absent) c.optics.metal_in_window = 'absent';
  if (dev.section) c.geometry.optical_window ??= c.alt_geometries[dev.section].optical_window;
  if (!c.template && !c.optics.eo) {
    const w = c.geometry.optical_window, s = c.geometry.electrodes.find((e) => e.name === 'signal').rect.x_um, x0 = s[0] + s[1];
    c.optics.eo = { arm_drive: dev.single ? 'single_arm' : 'two_arm_field_resolved', terminal_drive: 'single_ended', arm_windows: { A: { x_um: w.x_um, y_um: w.y_um } } };
    if (!dev.single) c.optics.eo.arm_windows.B = { x_um: [x0 - w.x_um[1], x0 - w.x_um[0]], y_um: w.y_um };
  }
  return c;
}
export function solve(dev, setName, edit) {
  const c = config(dev, setName); edit?.(c);
  const text = YAML.stringify(c), stages = ['electrostatics', 'optical_mode', 'eo_overlap'];
  const one = (section) => { const r = runCrossSection(text, { stages, optical: true, section, meshScale: 1, params: {}, solver: null }); return { vpil: r.metrics.vpi_l_dc_vcm, neff: r.metrics.n_eff, balance: r.eo?.balance ?? null }; };
  const main = one(dev.section ?? 'geometry'), out = { neff: main.neff, full: main.vpil, wl: c.optics.wavelength_nm === '=wavelength_nm' ? c.params.wavelength_nm.value : c.optics.wavelength_nm };
  let vpil = main.vpil;
  if (dev.alt) {
    const l = c.line.loading, f = dev.seg ?? l.loaded_length_um / l.period_um;
    let alt = null; try { alt = one(dev.alt).vpil; } catch (e) { out.altError = String(e.message).slice(0, 160); }
    out.seg = f; out.wide = alt; vpil = alt ? 1 / (f / main.vpil + (1 - f) / alt) : main.vpil / f;
  }
  out.vpil = dev.single && !dev.perArm ? vpil / 2 : vpil;
  return out;
}
if (process.argv[1]?.endsWith('run.mjs')) {
  const filter = process.argv[2];
  const file = new URL('results-sibling-engine.json', HERE);
  const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  for (const dev of DEVICES) {
    if (dev.same || (filter && !dev.id.includes(filter)) || (all[dev.id] && !filter)) continue;
    const row = {};
    for (const s of [...(dev.build || dev.own ? [] : ['configured']), ...Object.keys(SETS)]) {
      try { row[s] = solve(dev, s); } catch (e) { row[s] = { error: String(e.message).slice(0, 200) }; }
    }
    all[dev.id] = row; writeFileSync(file, JSON.stringify(all, null, 1) + '\n');
    console.log(dev.id, dev.meas, Object.entries(row).map(([k, v]) => `${k} ${v.error ?? `${v.vpil.toFixed(3)} (${((v.vpil / dev.meas - 1) * 100).toFixed(1)} %)`}`).join(' | '), row.free1550?.altError ?? '');
  }
}
