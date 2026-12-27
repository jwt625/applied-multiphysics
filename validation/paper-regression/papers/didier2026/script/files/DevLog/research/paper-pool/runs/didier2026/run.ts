// Repeats the didier2026 blind run with the repo engine. From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/didier2026/run.ts <stage>
// stages: known | freeze (hash the inputs, once, before the first device run) | base | hand | convergence | sensitivity
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { defaultLibrary } from '../../../../../packages/materials/src/node.ts';

type Any = any;
const HERE = fileURLToPath(new URL('.', import.meta.url));
const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const load = (f: string): Any => parseYaml(readFileSync(HERE + f, 'utf8')).data;
const save = (f: string, d: unknown) => writeFileSync(HERE + f, JSON.stringify(d, null, 1) + '\n');
const once = (f: string) => { if (existsSync(HERE + f)) throw new Error(`${f} exists: it is kept`); };
const lib = defaultLibrary() as Any;
const nLN = (um: number): { perp: number; par: number } => lib.getProperty('linbo3-congruent', 'n', { lambda: um * 1e-6 }).value;
const SAPH = JSON.parse(readFileSync(HERE + 'inputs-sapphire-index.json', 'utf8'));
const f1 = (c: number[], L: number) => { let s = 1 + c[0]!; for (let i = 1; i < c.length; i += 2) s += c[i]! * L * L / (L * L - c[i + 1]! ** 2); return Math.sqrt(s); };
const nSa = (um: number) => ({ perp: f1(SAPH.o, um), par: f1(SAPH.e, um) });

/** Pockels coefficients (pm/V) and relative permittivity, always changed together. */
const LN = (r33: number, r13: number, r22: number, r51: number, perp: number, par: number) => ({ r: { r13, r22, r33, r51 }, eps: { perp, par } });
const SETS: Record<string, ReturnType<typeof LN>> = {
  main: LN(27.6, 8.0, 4.9, 29.0, 85.2, 28.7),
  a_clamped_3390: LN(28.0, 6.5, 3.1, 23, 44.3, 27.9),
  b_library_unclamped: LN(32.2, 10.0, 6.81, 32, 85.2, 28.7),
};
const THICK = { t_film: 1.5, t_slab: 0.58, w_top: 2.5 }, THIN = { t_film: 0.9, t_slab: 0.5, w_top: 4 };
type P = Record<string, number>;
const CASES: Array<{ film: number; g: number; lam: number; p: P }> = [
  ...[10, 10.5, 11, 12].map((g) => ({ film: 1.5, g, lam: 4.0, p: { ...THICK, g, lambda0: 4.0 } })),
  ...[3.95, 4.3, 4.5].map((lam) => ({ film: 1.5, g: 10.5, lam, p: { ...THICK, g: 10.5, lambda0: lam } })),
  ...[13.2, 15.6].map((g) => ({ film: 0.9, g, lam: 4.0, p: { ...THIN, g, lambda0: 4.0 } })),
];
interface Opt { file?: string; set?: ReturnType<typeof LN>; params?: P; level?: number; edit?: (s: Any) => void }

/** Fundamental TE index of the film h on sapphire with air above, away from the rib (E along crystal z: n_e; sapphire n_o). */
function slabTE(h: number, lam: number): number | null {
  const n = nLN(lam).par, s = nSa(lam).perp, k = 2 * Math.PI / lam;
  const F = (N: number) => { const q = Math.sqrt(n * n - N * N); return k * q * h - Math.atan(Math.sqrt(N * N - s * s) / q) - Math.atan(Math.sqrt(N * N - 1) / q); };
  if (F(s + 1e-9) < 0) return null;            // cut off
  let a = s + 1e-9, b = n - 1e-9;
  for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (F(m) > 0) a = m; else b = m; }
  return a;
}
/** Where the energy of mode k is: shares of integral |E|^2 (triangle centroids), and the share next to the walls. */
function place(sol: Any, ctx: Any, k: number, p: P): Any {
  const f = sol.fields.find((x: Any) => /normE$/.test(x.name) && x.step === k), m = sol.mesh ?? ctx.mesh;
  if (!f || !m?.nodes) return null;
  const npc = m.cells.type === 'tri6' ? 6 : 3, um = 1e6, xa = p.ws! / 2 + p.g! / 2;
  let tot = 0, sub = 0, metalX = 0, wall = 0, metal = 0;
  for (let c = 0; c < m.cells.conn.length / npc; c++) {
    const E = f.data[c]; if (!(E > 0)) continue;
    const v = [0, 1, 2].map((i) => m.cells.conn[npc * c + i]), x = v.map((i) => m.nodes[2 * i] * um), y = v.map((i) => m.nodes[2 * i + 1] * um);
    const w = E * E * Math.abs((x[1]! - x[0]!) * (y[2]! - y[0]!) - (x[2]! - x[0]!) * (y[1]! - y[0]!)) / 2;
    const cx = (x[0]! + x[1]! + x[2]!) / 3 - xa, cy = (y[0]! + y[1]! + y[2]!) / 3;
    tot += w; if (cy < 0) sub += w; if (Math.abs(cx) > p.g! / 2) metalX += w;
    if (Math.abs(cx) > p.g! / 2 && cy > p.t_slab! && cy < p.t_slab! + p.t_el!) metal += w;
    if (Math.abs(cx) > p.winW! / 2 - 1 || cy < 1 - p.winB! || cy > p.winT! - 1) wall += w;
  }
  return { sapphire: sub / tot, beyond_electrode_edges: metalX / tot, inside_electrode_volume: metal / tot, last_um_to_walls: wall / tot };
}
async function run(name: string, o: Opt = {}): Promise<Any> {
  const s = load(o.file ?? 'setup.yaml');
  for (const [k, v] of Object.entries(o.params ?? {})) { if (!s.params[k]) throw new Error(`no parameter ${k}`); s.params[k] = { ...s.params[k], value: v }; }
  const lam = s.params.lambda0.value as number, set = o.set ?? SETS.main!;
  const ln = s.materials.find((x: Any) => x.id === 'LN'); ln.override.eps_r.components = set.eps; ln.override.r_eo.components = set.r;
  const sa = s.materials.find((x: Any) => x.id === 'Sapphire'); if (sa) sa.override.n.components = nSa(lam);
  o.edit?.(s);
  const p = Object.fromEntries(Object.entries(s.params).map(([k, v]: Any) => [k, v.value])) as P;
  const t0 = performance.now();
  const ctx: Any = await prepareRun({ spec: s, physicsId: 'ewg', hFactor: 2 ** -(o.level ?? 0) } as Any);
  const sol: Any = await runStudy(ctx);
  const v = (n: string) => sol.scalars[`ewg.${n}`]?.value ?? null;
  const modes = Array.from(sol.steps.values as Float64Array, (neff, k) => ({ k, neff, te: v(`teFraction_${k}`), dA: v(`dneffdV_${k}`), dA_direct: v(`dneffdVdirect_${k}`), dB: v(`dneffdVB_${k}`), VpiL_Vcm: v(`VpiL_${k}`) * 100 }));
  const target = s.studies[0].settings.neffShift as number | undefined;   // known-answer case only: nearest mode
  // Mode rule: highest index among modes with TE fraction above 0.5; it must be above the slab TE index and the sapphire index.
  const te = modes.filter((m) => m.te > 0.5).sort((a, b) => (target ? Math.abs(a.neff - target) - Math.abs(b.neff - target) : b.neff - a.neff))[0];
  if (!te) throw new Error(`${name}: no TE mode: ${JSON.stringify(modes)}`);
  const guide = target ? null : { sapphire_n: nSa(lam), slab_TE0: slabTE(p.t_slab!, lam), ...place(sol, ctx, te.k, p) };
  if (guide && !(te.neff > guide.sapphire_n.perp && te.neff > (guide.slab_TE0 ?? 0))) throw new Error(`${name}: TE mode not guided: ${te.neff} ${JSON.stringify(guide)}`);
  const r = { name, level: o.level ?? 0, ...(o.params ? { params: o.params } : {}), ...te, guide, stats: sol.stats.byPhysics, seconds: (performance.now() - t0) / 1000, modes, notes: [...ctx.notes, ...(sol.notes ?? [])], ln: ctx.materials.LN };
  console.log(`${name} L${r.level}: mode ${te.k} neff ${te.neff.toFixed(6)} te ${te.te.toFixed(4)} dA ${te.dA.toExponential(5)} direct ${te.dA_direct?.toExponential(5)} dB ${te.dB?.toExponential(5)} VpiL ${te.VpiL_Vcm.toFixed(4)} V cm; ${r.seconds.toFixed(1)} s, max rss ${(process.resourceUsage().maxRSS / 1024).toFixed(0)} MB`);
  if (guide) console.log('   ', JSON.stringify(guide));
  return r;
}
const slim = ({ notes: _n, ln: _l, stats, modes: _m, ...x }: Any) => ({ ...x, dof: { es: stats.es?.dof, ewg: stats.ewg?.dof } });
/** least-squares line of VpiL (V cm) against gap (um) at 4.0 um */
const line = (pts: Array<[number, number]>) => { const n = pts.length, mx = pts.reduce((a, q) => a + q[0], 0) / n, my = pts.reduce((a, q) => a + q[1], 0) / n; const b = pts.reduce((a, q) => a + (q[0] - mx) * (q[1] - my), 0) / pts.reduce((a, q) => a + (q[0] - mx) ** 2, 0); return { slope_Vcm_per_um: b, intercept_Vcm: my - b * mx, zero_crossing_gap_um: mx - my / b }; };
const lines = (rows: Any[], get: (r: Any) => number) => Object.fromEntries([1.5, 0.9].map((f) => [`film_${f}`, line(rows.filter((r) => r.film === f && r.lam === 4).map((r) => [r.g, get(r)]))]));
/** Centre field x gap / V of coplanar strips on layered dielectrics, zero thickness, infinite grounds: E ~ 1/sqrt((x^2-a^2)(b^2-x^2)) */
const coplanar = (ws: number, g: number) => { const a = ws / 2, b = a + g, N = 4000; let I = 0; for (let i = 0; i < N; i++) { const t = (i + 0.5) * Math.PI / 2 / N; I += Math.PI / 2 / N / Math.sqrt(a * a + (b * b - a * a) * Math.sin(t) ** 2); } const x = a + g / 2; return g / Math.sqrt((x * x - a * a) * (b * b - x * x)) / I; };

const stage = process.argv[2];
if (stage === 'known') {
  const rows: Any[] = [], ne = nLN(4).par;
  for (const level of [0, 1]) {
    const r = await run('known', { file: 'setup-known.yaml', level });
    const neff = Math.sqrt(ne ** 2 - (4 / 6) ** 2), dA = (ne ** 4) * 27.6e-12 / (2 * neff) / 5e-6, VpiL = 4e-6 / (4 * dA) * 100;
    rows.push({ ...slim(r), closed_form: { n_e: ne, neff, abs_dA: dA, VpiL_Vcm: VpiL, VpiL_with_ne3: 4e-6 * 5e-6 / (2 * ne ** 3 * 27.6e-12) * 100 }, error: { neff: r.neff / neff - 1, dA: Math.abs(r.dA) / dA - 1, dA_direct: Math.abs(r.dA_direct) / dA - 1, arms: r.dB / r.dA + 1, VpiL: r.VpiL_Vcm / VpiL - 1 } });
    console.log(rows.at(-1).closed_form, rows.at(-1).error);
  }
  save('results-known.json', { run_at: new Date().toISOString(), rows });
} else if (stage === 'freeze') {
  once('frozen.json');
  const own = ['setup.yaml', 'setup-known.yaml', 'inputs-sapphire-index.json', 'ASSUMPTIONS.md', 'run.ts'].map((f) => [f, HERE + f]);
  const rep = ['DevLog/research/paper-pool/runs/blind/didier2026-midir-ln-on-sapphire.yaml', 'materials/linbo3-congruent.yaml', 'materials/sapphire.yaml'].map((f) => [f, ROOT + f]);
  save('frozen.json', { frozen_at: new Date().toISOString(), sha256: Object.fromEntries([...own, ...rep].map(([n, q]) => [n, createHash('sha256').update(readFileSync(q!)).digest('hex')])) });
} else if (stage === 'base') {
  once('results-base.json');
  const rows: Any[] = [];
  for (const [k, set] of Object.entries(SETS)) for (const c of CASES) {
    const r = await run(`${k}, film ${c.film}, gap ${c.g}, ${c.lam} um`, { set, params: c.p });
    rows.push({ set: k, film: c.film, g: c.g, lam: c.lam, ...slim(r), modes: r.modes, ...(rows.length ? {} : { ln: r.ln, notes: r.notes }) });
  }
  const fit = Object.fromEntries(Object.keys(SETS).map((k) => [k, lines(rows.filter((r) => r.set === k), (r) => r.VpiL_Vcm)]));
  console.log(JSON.stringify(fit, null, 1));
  save('results-base.json', { run_at: new Date().toISOString(), rows, fit_against_gap: fit });
  writeFileSync(HERE + 'results-base.csv', 'set,film_um,gap_um,wavelength_um,neff,te_fraction,VpiL_V_cm\n' + rows.map((r) => [r.set, r.film, r.g, r.lam, r.neff.toFixed(6), r.te.toFixed(4), r.VpiL_Vcm.toFixed(4)].join(',')).join('\n') + '\n');
} else if (stage === 'hand') {
  const base = JSON.parse(readFileSync(HERE + 'results-base.json', 'utf8')).rows as Any[];
  const rows = base.map((r) => { const r33 = SETS[r.set]!.r.r33, n = nLN(r.lam).par, one = r.lam * 1e-6 * r.g * 1e-6 / (2 * n ** 3 * r33 * 1e-12) * 100, C = coplanar(20, r.g); return { set: r.set, film: r.film, g: r.g, lam: r.lam, n_e: n, VpiL_overlap_1_Vcm: one, coplanar_field_factor: C, VpiL_coplanar_Vcm: one / C, simulated_Vcm: r.VpiL_Vcm, overlap_implied_by_simulation: one / r.VpiL_Vcm }; });
  console.table(rows.filter((r) => r.set === 'main'));
  const m = rows.filter((r) => r.set === 'main');
  const out = { overlap_1: lines(m, (r) => r.VpiL_overlap_1_Vcm), coplanar: lines(m, (r) => r.VpiL_coplanar_Vcm) };
  console.log(JSON.stringify(out));
  save('results-hand.json', { run_at: new Date().toISOString(), formula: 'VpiL = lambda g / (2 n_e^3 r33 F); F = 1, or F = field at the gap centre x g / V of flat coplanar strips (closed form)', rows, fit_against_gap_main: out });
} else if (stage === 'convergence' || stage === 'sensitivity') {
  const out: Any = {};
  for (const [film, p0] of [[1.5, { ...THICK, g: 10.5 }], [0.9, { ...THIN, g: 13.2 }]] as Array<[number, P]>) {
    const rows: Any[] = [];
    const go = async (n: string, o: Opt = {}) => { const r = slim(await run(`film ${film}, ${n}`, { ...o, params: { ...p0, ...(o.params ?? {}) } })); rows.push({ ...r, change: r.VpiL_Vcm / (rows[0]?.VpiL_Vcm ?? r.VpiL_Vcm) - 1 }); return r; };
    const pair = (n: string, a: Any, b: Any, lam = 4) => { const V = lam * 1e-6 / (2 * (Math.abs(a.dA) + Math.abs(b.dA))) * 100; rows.push({ name: n, VpiL_Vcm: V, change: V / rows[0].VpiL_Vcm - 1 }); console.log(n, V, V / rows[0].VpiL_Vcm - 1); };
    const conductor = (s: Any) => { const e = s.physics.find((q: Any) => q.id === 'ewg'); e.select = e.select.filter((d: string) => !/sig|gnd/.test(d)); e.bcs.push({ id: 'metal', type: 'pec', select: ['bnd:sig.right', 'bnd:sig.bottom', 'bnd:sig.top', 'bnd:gnd_r.left', 'bnd:gnd_r.bottom', 'bnd:gnd_r.top'] }); };
    await go('base');
    if (stage === 'convergence') {
      await go('coarse mesh', { level: -1 });
      await go('fine mesh', { level: 1 });
      await go('optical window 16 x 11 um', { params: { winW: 16, winB: 7, winT: 4 } });
      await go('optical window 28 x 21 um', { params: { winW: 28, winB: 14, winT: 7 } });
      await go('static domain half size', { params: { Wd: 500, Hd: 250 } });
      await go('static domain double size', { params: { Wd: 2000, Hd: 1000 } });
      await go('electrodes as ideal conductors in the mode', { edit: conductor });
    } else {
      const g = p0.g!, t = p0.t_film!, d = t - p0.t_slab!;
      for (const x of [10, 60]) await go(`signal width ${x} um`, { params: { ws: x, ...(x === 10 ? { winW: 18 } : {}) } });
      for (const x of [10, 60]) await go(`ground width ${x} um`, { params: { wg: x } });
      for (const x of [g - 0.2, g + 0.2]) await go(`gap ${x.toFixed(1)} um`, { params: { g: x } });
      if (film === 1.5) for (const x of [0.96, 1.0]) await go(`etch depth ${x} um`, { params: { t_slab: t - x } });
      for (const x of [-0.01, 0.01]) await go(`etch depth ${(d + x).toFixed(2)} um`, { params: { t_slab: t - d - x } });
      for (const x of [-0.01, 0.01]) await go(`film ${(t + x).toFixed(2)} um, same etch depth`, { params: { t_film: t + x, t_slab: t + x - d } });
      for (const x of [0.3, 1.0]) { const a = await go(`ribs ${x} um away from the signal`, { params: { off: x } }), b = await go(`ribs ${x} um towards the signal`, { params: { off: -x } }); pair(`both ribs shifted ${x} um the same way (from the two rows above)`, a, b); }
      // r-plane: c axis 57.6 deg from the film normal (from c/a = 2.73). Its in-plane direction is not given: two ends.
      const th = 57.6 * Math.PI / 180, mix = (perp: number, par: number) => par * Math.cos(th) ** 2 + perp * Math.sin(th) ** 2;
      await go('r-plane sapphire, c axis tilted along the guide', { edit: (s) => { s.materials.find((m: Any) => m.id === 'Sapphire').override = { eps_r: { symmetry: 'uniaxial', components: { perp: 9.3, par: mix(9.3, 11.5) } }, n: nSa(4).perp }; } });
      await go('r-plane sapphire, c axis tilted across the guide', { edit: (s) => { const n = nSa(4); s.materials.find((m: Any) => m.id === 'Sapphire').override = { eps_r: { symmetry: 'uniaxial', components: { perp: 9.3, par: 11.5 } }, n: Math.sqrt(n.par ** 2 * Math.sin(th) ** 2 + n.perp ** 2 * Math.cos(th) ** 2) }; s.couplings[0].settings.crystals[1].rotation = '57.6 deg'; } });
      await go('electrodes on the sapphire (film removed under them)', { edit: (s) => {
        const F = s.geometry.features, by = (id: string) => F.find((f: Any) => f.id === id);
        const i = F.findIndex((f: Any) => f.id === 'slab'); F.splice(i, 1);
        for (const id of ['sig', 'gnd_r', 'gnd_l']) by(id).settings.center[1] = 't_el/2';
        const k = F.findIndex((f: Any) => f.id === 'gnd_l');
        F.splice(k + 1, 0, { id: 'slab_a', type: 'rect', settings: { size: ['g', 't_slab'], center: ['ws/2 + g/2', 't_slab/2'] } }, { id: 'slab_b', type: 'rect', settings: { size: ['g', 't_slab'], center: ['-(ws/2 + g/2)', 't_slab/2'] } });
        by('airr').settings = { size: ['Wd', 'Hd'], center: ['0 um', 'Hd/2'] };
        by('air').settings.tools.push('slab_a', 'slab_b');
        by('opt').settings.inputs = ['win', 'winb', 'sub', 'slab_a', 'slab_b', 'rib_a', 'rib_b', 'air', 'sig', 'gnd_r', 'gnd_l'];
        const sw = (a: string[]) => a.flatMap((x) => (x === 'dom:slab' ? ['dom:slab_a', 'dom:slab_b'] : x === 'dom:win&slab' ? ['dom:win&slab_a'] : x === 'dom:winb&slab' ? ['dom:winb&slab_b'] : /^bnd:slab/.test(x) ? [] : [x]));
        for (const m of s.materials) m.select = sw(m.select);
        for (const q of s.physics) { q.select = sw(q.select); for (const b of q.bcs) b.select = sw(b.select); }
        for (const m of s.mesh.refine) m.select = sw(m.select);
      } });
      await go('r33 28.6 pm/V only', { set: LN(28.6, 8.0, 4.9, 29.0, 85.2, 28.7) });
      await go('r13, r22, r51 zero', { set: LN(27.6, 0, 0, 0, 85.2, 28.7) });
    }
    out[`film_${film}`] = rows;
  }
  save(`results-${stage}.json`, { run_at: new Date().toISOString(), ...out });
} else throw new Error('stage: known | freeze | base | hand | convergence | sensitivity');
