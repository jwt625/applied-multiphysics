// Measured half-wave voltages of thin-film lithium niobate modulators. VpiL_meas = printed Vpi x electrode length of one arm
// (push-pull, signal-to-ground voltage) unless `note` says otherwise. Sources: ../eo-modulator-atlas/data/devices.csv and ../../P5/*.yaml.
// q: A = continuous electrodes and all main dimensions printed; B = segmented electrodes or a main dimension assumed;
//    C = known mismatch between the modelled section and the device. seg = share of the length with the narrow gap.
// Chen 2023a: 3.2 um oxide strip on the rib, chosen cover above; rib top 1.4 um (inferred in the pool record), 60 degree walls assumed.
export const chenCover = (eps, n) => (c) => {
  const h = 0.2 / Math.tan(Math.PI / 3), P = 25, R = (name, material, x, y) => ({ name, material, rect: { x_um: x, y_um: y } });
  const rib = (x) => [[x - 0.7 - h, 0.4], [x + 0.7 + h, 0.4], [x + 0.7, 0.6], [x - 0.7, 0.6]], X = [-150, 125];
  c.materials.cover = { n, eps_r: eps };
  c.geometry.domain = { x_um: X, y_um: [-250, 120] };
  c.geometry.regions = [R('ambient', 'cover', X, [-250, 120]), R('substrate', 'silicon', X, [-250, -4.7]), R('box', 'silicon_dioxide', X, [-4.7, 0]), R('ln_slab', 'lithium_niobate', X, [0, 0.4]),
    R('strip_r', 'silicon_dioxide', [-1.6, 1.6], [0.4, 1.4]), R('strip_l', 'silicon_dioxide', [-P - 1.6, -P + 1.6], [0.4, 1.4]),
    { name: 'ln_rib_r', material: 'lithium_niobate', polygon_um: rib(0) }, { name: 'ln_rib_l', material: 'lithium_niobate', polygon_um: rib(-P) }];
  const E = (name, role, x) => ({ name, role, weight: role === 'signal' ? 1 : 0, rect: { x_um: x, y_um: [0.4, 1.0] }, material: 'gold' });
  c.geometry.electrodes = [E('signal', 'signal', [-22.5, -2.5]), E('ground_r', 'ground', [2.5, 102.5]), E('ground_l', 'ground', [-127.5, -27.5])];
  c.geometry.optical_window = { x_um: [-2.4, 2.4], y_um: [-1.5, 1.8] };
  c.optics.eo.arm_windows = { A: { x_um: [-2.4, 2.4], y_um: [-1.5, 1.8] }, B: { x_um: [-27.4, -22.6], y_um: [-1.5, 1.8] } }; c.optics.wavelength_nm = 1550;
};
const d = (id, cfg, meas, f, o) => ({ id, cfg, meas, f, ...o });
export const DEVICES = [
  d('arabjuneghani2022 gap 5', 'arabjuneghani2022', 2.20, 1e5, { q: 'A', gap: 5, clad: 'oxide', el: 'on 0.2 um oxide', params: { gap_um: 5, d_um: 0.6, wc_um: 12 } }),
  d('arabjuneghani2022 gap 10', 'arabjuneghani2022', 3.30, 1e5, { q: 'A', gap: 10, clad: 'oxide', el: 'on 0.2 um oxide' }),
  d('li2026aa', 'li2026aa', 2.61, 1e5, { q: 'A', gap: 6, clad: 'oxide', el: 'slab' }),
  d('mao2022', 'mao2022', 1.92, 1e4, { q: 'A', gap: 6, clad: 'oxide', el: 'slab', note: 'amorphous silicon strip on unetched film' }),
  d('murai2025', 'murai2025', 2.67, 1e5, { q: 'A', gap: 5, clad: 'air', el: 'slab' }),
  d('pan2021', 'pan2021', 3.67, 1e5, { q: 'A', gap: 6.5, clad: 'air', el: 'slab' }),
  d('qi2024', 'qi2024', 2.53, 5e3, { q: 'A', gap: 7, clad: 'air', el: 'slab', note: 'oxide rib on unetched film; push-pull inferred' }),
  d('renaud2023 gap 2.5', 'renaud2023', 0.47, 1e6, { q: 'A', gap: 2.5, clad: 'oxide', el: 'slab', params: { gap_um: 2.5 } }),
  d('renaud2023 gap 3', 'renaud2023', 0.55, 1e6, { q: 'A', gap: 3, clad: 'oxide', el: 'slab' }),
  d('renaud2023 gap 4', 'renaud2023', 0.79, 1e6, { q: 'A', gap: 4, clad: 'oxide', el: 'slab', params: { gap_um: 4 } }),
  d('renaud2023 gap 5', 'renaud2023', 0.93, 1e6, { q: 'A', gap: 5, clad: 'oxide', el: 'slab', params: { gap_um: 5 } }),
  d('renaud2023 532 nm', 'renaud2023', 0.42, 1e6, { q: 'A', gap: 3, clad: 'oxide', el: 'slab', params: { wavelength_nm: 532 } }),
  d('renaud2023 638 nm', 'renaud2023', 0.45, 1e6, { q: 'A', gap: 3, clad: 'oxide', el: 'slab', params: { wavelength_nm: 638 } }),
  d('renaud2023 838 nm', 'renaud2023', 0.85, 1e6, { q: 'A', gap: 3, clad: 'oxide', el: 'slab', params: { wavelength_nm: 838 } }),
  d('renaud2023 938 nm', 'renaud2023', 0.80, 1e6, { q: 'A', gap: 3, clad: 'oxide', el: 'slab', params: { wavelength_nm: 938 } }),
  d('wang2022a', 'wang2022a', 2.62, 1e3, { q: 'A', gap: 5, clad: 'oxide', el: 'slab' }),
  d('xue2023 630 nm', 'xue2023', 0.48, null, { q: 'A', gap: 2.6, clad: 'air', el: 'slab' }),
  d('xue2023 520 nm', 'xue2023', 0.248, null, { q: 'A', gap: 2.6, clad: 'air', el: 'slab', wl: 520 }),
  d('xue2023 450 nm', 'xue2023', 0.168, null, { q: 'A', gap: 2.6, clad: 'air', el: 'slab', wl: 450 }),
  d('yang2022', 'yang2022', 2.37, 5e6, { q: 'A', gap: 7, clad: 'oxide', el: 'slab' }),
  d('zhang2022 (DC)', 'zhang2022', 2.30, 0, { q: 'A', gap: 5, clad: 'oxide', el: 'slab', note: 'copper; push-pull inferred' }),
  d('zhang2022 (1 GHz)', 'zhang2022', 2.67, 1e9, { q: 'A', gap: 5, clad: 'oxide', el: 'slab', note: 'same device as above' }),
  d('li2022b', 'li2022b', 1.09, 1e5, { q: 'A', gap: 5.5, clad: 'oxide', el: 'on 0.3 um oxide' }),
  d('he2019 3 mm', 'he2019', 2.22, 1e5, { q: 'A', gap: 6.5, clad: 'air', el: 'slab' }),
  d('he2019 5 mm', 'he2019', 2.55, 1e5, { q: 'A', gap: 6.5, clad: 'air', el: 'slab' }),
  d('nelan2022', 'nelan2022', 3.28, 1.5e5, { q: 'A', gap: 4, clad: 'air', el: 'on 0.45 um oxide', note: 'SiN strip on unetched film' }),
  d('boynton2020', 'boynton2020', 6.67, 5e4, { q: 'C', gap: 4, clad: 'oxide', el: 'see config', note: 'bond voids reported by the authors; transition tapers inside the length' }),
  d('vanackere2023', 'vanackere2023', 2.96, null, { q: 'B', gap: 6, clad: 'air', el: 'film', single: true, note: 'one arm solved; push-pull taken as half' }),
  d('churaev2023', 'churaev2023', 8.8, null, { q: 'B', gap: 6, clad: 'air', el: 'film', single: true, perArm: true, note: 'single-arm value measured and simulated; not halved' }),
  d('xu2022', 'xu2022', 2.35, null, { q: 'B', gap: 3, clad: 'air', el: 'on 0.7 um oxide', seg: 1, note: 'segment duty not known: 1 used' }),
  d('chen2022', 'chen2022', 2.22, 1e5, { q: 'B', gap: 1.8, clad: 'oxide', el: 'on 0.9 um oxide', absent: true, alt: 'unloaded' }),
  d('wang2022', 'wang2022', 2.13, 1e5, { q: 'B', gap: 2.28, clad: 'oxide', el: 'on 0.65 um oxide', absent: true, alt: 'unloaded' }),
  d('liu2021', 'liu2021', 1.70, 1e5, { q: 'B', gap: 3, clad: '0.1 um oxide', el: 'on 0.1 um oxide', alt: 'unloaded', note: 'rib width assumed' }),
  d('liu2025b', 'liu2025b', 2.92, 5e5, { q: 'B', gap: 3, clad: 'oxide', el: 'on oxide', alt: 'unloaded', note: 'rib width assumed' }),
  d('kharel2021 (1 MHz)', 'kharel2021', 2.70, 1e6, { q: 'B', gap: 5, clad: 'oxide', el: 'slab', alt: 'unloaded', note: 'rib width assumed; 2.60 V cm at 1 GHz' }),
  d('valdez2023 CN', 'valdez2023', 3.12, 1e3, { q: 'B', gap: 8, clad: 'oxide', el: 'film', section: 'protrusion', alt: 'geometry', seg: 0.8 }),
  d('valdez2022', 'valdez2022', 3.10, 1e6, { q: 'B', gap: 9, clad: 'air', el: 'film', section: 'protrusion', alt: 'geometry', seg: 0.8, note: 'flat within 3.0 to 3.15 V cm from 0.1 to 10 MHz' }),
  d('valdez2023a', 'valdez2023a', 0.80, 1e5, { q: 'B', gap: 4, clad: 'air', el: 'film', alt: 'recessed' }),
  d('xue2026', 'xue2026', 1.25, null, { q: 'C', gap: 5, clad: '0.1 um oxide', el: 'slab', alt: 'unloaded', note: 'roles of the printed symbols not confirmed' }),
  d('zhang2024', 'zhang2024', 2.43, 1e3, { q: 'B', gap: 5.5, clad: 'oxide', el: 'slab', alt: 'unloaded', note: 'roles of the printed symbols not confirmed' }),
  // not in the sibling: built here on its rib template
  d('xu2020 7.5 mm', 'xu2020*', 2.325, 1e5, { q: 'A', gap: 7, clad: 'air', el: 'slab', build: { film_um: 0.6, etch_um: 0.3, rib_top_um: 4, sidewall_deg: 64, box_um: 4.7, gap_um: 7, signal_w_um: 19.5, ground_w_um: 80, metal_um: 0.9, wavelength_nm: 1550 } }),
  d('xu2020 13 mm', 'xu2020*', 2.47, 1e5, { q: 'A', gap: 7, clad: 'air', el: 'slab', same: 'xu2020 7.5 mm' }),
  d('wang2018', 'wang2018*', 1.80, 0, { q: 'A', gap: 3.5, clad: 'oxide', el: 'slab', note: 'Vpi printed as 9 V', build: { film_um: 0.7, etch_um: 0.4, rib_top_um: 0.9, sidewall_deg: 60, box_um: 2, gap_um: 3.5, signal_w_um: 20, ground_w_um: 100, metal_um: 0.4, wavelength_nm: 1550, clad: 1 } }),
  d('chen2023a air', 'murai2025', 2.22, 1e6, { q: 'B', gap: 5, clad: 'air', el: 'slab', note: 'built here; rib width inferred, walls assumed', custom: chenCover(1, 1), own: true }),
];
