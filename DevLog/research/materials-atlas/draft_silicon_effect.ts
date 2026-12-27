// Checks drafts/silicon.yaml and measures its effect; writes only into the given scratch folder (2026-12-26).
//   node DevLog/research/materials-atlas/draft_silicon_effect.ts models
//   node DevLog/research/materials-atlas/draft_silicon_effect.ts cases <scratch> [case ids]
//   node DevLog/research/materials-atlas/draft_silicon_effect.ts compare <scratch>
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const REPO = resolve(import.meta.dirname, '../../..'), HERE = import.meta.dirname;
const M = await import(join(REPO, 'packages/materials/src/node.ts')), { parseMaterialText } = await import(join(REPO, 'packages/materials/src/validate.ts'));
const { createLibrary } = await import(join(REPO, 'packages/materials/src/library.ts'));
const [mode, scratch, ...ids] = process.argv.slice(2);

const base = M.loadMaterialsDir();
const r = parseMaterialText(readFileSync(join(HERE, 'drafts/silicon.yaml'), 'utf8'), 'silicon');
if (r.issues.length) { console.log(r.issues); process.exit(1); }
const now = createLibrary(base.docs), draft = createLibrary([...base.docs.filter((d: { id: string }) => d.id !== 'silicon'), r.doc]);
const pct = (a: number, b: number) => `${(100 * (a / b - 1)).toFixed(2)} %`;

if (mode === 'models') {
  const row = (what: string, got: number, ref: number, from: string) => console.log(`| ${what} | ${got.toPrecision(4)} | ${ref} | ${pct(got, ref)} | ${from} |`);
  const get = (k: string, o = {}) => draft.getModel('silicon', k, o);
  const X = { extrapolate: true };
  console.log('| Quantity | Model | Paper | Difference | Paper value from |\n|---|---|---|---|---|');
  for (const [T, v] of [[275, 1.05e9], [300, 1.00e10], [325, 6.90e10], [350, 3.61e11], [375, 1.54e12]] as const) row(`n_i ${T} K, 1/cm3`, get('intrinsic_density').evaluate({ T }).values.n_i / 1e6, v, 'Sproul-Green Table II');
  for (const [T, v] of [[300, 1.00e10], [350, 3.61e11]] as const) row(`n_i Wasserab ${T} K`, get('intrinsic_density', { alternative: 'wasserab' }).evaluate({ T }).values.n_i / 1e6, v, 'Table II, stated 3 %');
  const mu = (set: string, N: number, alternative?: string) => get('mobility_low_field', { set, ...(alternative ? { alternative } : {}) }).evaluate({ N: N * 1e6, T: 300 }, X).values.mu * 1e4;
  row('mobility P/As ratio 1e19', mu('phosphorus', 1e19) / mu('arsenic', 1e19), 1.06, 'Masetti p.766, 6 %');
  row('mobility P/As ratio 4e21', mu('phosphorus', 4e21) / mu('arsenic', 4e21), 1.32, 'Masetti p.766, 32 %');
  row('mobility B 1e19, cm2/Vs', mu('boron', 1e19), 73.7, 'Masetti Fig. 5, our reading');
  row('mobility B 1e20', mu('boron', 1e20), 49.8, 'Masetti Fig. 5, our reading');
  row('mobility e, C-T 1e17', mu('electron', 1e17, 'caughey_thomas'), 685, 'Caughey-Thomas Fig. 1 point, our reading');
  row('mobility e, C-T 1e18', mu('electron', 1e18, 'caughey_thomas'), 250, 'Caughey-Thomas Fig. 1 point, our reading');
  row('mobility h, C-T 1e17', mu('hole', 1e17, 'caughey_thomas'), 228, 'Caughey-Thomas Fig. 2 point, our reading');
  row('mobility h, C-T 1e18', mu('hole', 1e18, 'caughey_thomas'), 100, 'Caughey-Thomas Fig. 2 point, our reading');
  const v = (carrier: string, mu0: number, F: number, alternative?: string) => get('mobility_field', { carrier, ...(alternative ? { alternative } : {}) }).evaluate({ mu0: mu0 / 1e4, F: F * 100, T: 300 }, X).values.mu * 1e4 * F;
  // Becker prints coefficients only: the two limits, and the other paper of the laboratory as a cross-check
  row('velocity e 1 V/cm / F (Becker)', v('electron', 1440, 1), 1440, 'Becker mu_0 (limit)');
  row('velocity h 1 V/cm / F (Becker)', v('hole', 474, 1), 474, 'Becker mu_0 (limit)');
  row('velocity e 1e9 V/cm (Becker)', v('electron', 1440, 1e9), 1.054e7, 'Becker v_sat (limit)');
  row('velocity h 1e9 V/cm (Becker)', v('hole', 474, 1e9), 9.40e6, 'Becker v_sat (limit)');
  for (const F of [5e3, 2e4]) row(`velocity e ${F} V/cm (Becker)`, v('electron', 1440, F), Number((F / (1 / 1430 + F / 1.05e7)).toPrecision(4)), 'Scharf-Klanner Table 3, same laboratory');
  row('velocity e 4e3 V/cm, C-T', v('electron', 1375, 4e3, 'caughey_thomas'), 4.9e6, 'Caughey-Thomas Fig. 3 point, our reading');
  row('velocity h 4e3 V/cm, C-T', v('hole', 487, 4e3, 'caughey_thomas'), 1.7e6, 'Caughey-Thomas Fig. 3 point, our reading');
  const pd = (l: number, Ne: number, Nh: number, alternative?: string) => get('plasma_dispersion', alternative ? { alternative } : {}).evaluate({ lambda: l * 1e-6, Ne: Ne * 1e6, Nh: Nh * 1e6 }).values;
  row('-dn 1.55 um, holes 1e17', -pd(1.55, 0, 1e17).d_n, 2.70e-4, 'Nedeljkovic Table 2');
  row('d_alpha 1.55 um, holes 1e17, 1/cm', pd(1.55, 0, 1e17).d_alpha / 100, 0.416, 'Nedeljkovic Table 2');
  row('-dn 1.55 um, electrons 3.2e17', -pd(1.55, 3.2e17, 0).d_n, 2.74e-4, 'Nedeljkovic Fig. 5, our reading');
  row('-dn 1.30 um, electrons 3.2e17', -pd(1.3, 3.2e17, 0).d_n, 1.93e-4, 'Nedeljkovic Fig. 5, our reading');
  row('-dn 1.30 um, holes 5e17', -pd(1.3, 0, 5e17).d_n, 8.5e-4, 'Nedeljkovic Fig. 6, our reading');
  row('-dn 1.55 um, both 5e17, Soref-Bennett', -pd(1.55, 5e17, 5e17, 'soref_bennett').d_n, 1.66e-3, 'Reed 2010 p.519');
  for (const [l, n] of [[1.1, 3.54394], [1.3, 3.50616], [1.5, 3.48314], [2, 3.45352]] as const) row(`n Frey ${l} um, 295 K`, draft.getProperty('silicon', 'n', { lambda: l * 1e-6, T: 295 }).value, n, 'Frey Table 2');
  console.log('\n| Property | Present | Draft | Change |\n|---|---|---|---|');
  const both = (p: string, o: object) => { const f = (L: typeof now) => { try { return L.getProperty('silicon', p, o).value as number; } catch (e) { return (e as Error).message.slice(0, 60); } }; const a = f(now), b = f(draft);
    console.log(`| ${p} ${JSON.stringify(o)} | ${a} | ${b} | ${typeof a === 'number' && typeof b === 'number' ? pct(b, a) : 'N/A'} |`); };
  for (const l of [1.25, 1.31, 1.55, 2, 4]) { both('n', { lambda: l * 1e-6, T: 293 }); both('dndT', { lambda: l * 1e-6, T: 293 }); }
  both('n', { lambda: 1.55e-6 }); both('n', { lambda: 1.55e-6, T: 350 });
  for (const T of [250, 298.15, 350, 400, 500, 600]) { both('k', { T }); both('alpha', { T }); }
  for (const p of ['cp', 'eps_r', 'rho', 'E', 'nu']) both(p, { T: 298.15 });
} else if (mode === 'cases') {
  // copy of the engine and data; three materials folders differ only in silicon.yaml, or in the slope source of MEAS-001
  const variants = ids.includes('MEAS-001') ? ['present', 'draft', 'draft_frey_slope'] : ['present', 'draft'];
  for (const v of variants) {
    const root = join(resolve(scratch!), v), sh = join(resolve(scratch!), 'shared');
    if (!existsSync(sh)) { mkdirSync(sh, { recursive: true }); for (const d of ['packages', 'eval', 'sims', 'materials']) cpSync(join(REPO, d), join(sh, d), { recursive: true, verbatimSymlinks: true }); }
    if (!existsSync(root)) {
      mkdirSync(join(root, 'materials'), { recursive: true });
      for (const d of ['packages', 'eval', 'sims']) cpSync(join(sh, d), join(root, d), { recursive: true, verbatimSymlinks: true });
      for (const f of readdirSync(join(sh, 'materials')).filter((x) => x.endsWith('.yaml'))) cpSync(join(sh, 'materials', f), join(root, 'materials', f));
      for (const d of ['node_modules', 'apps', 'package.json']) symlinkSync(join(REPO, d), join(root, d));
    }
    if (v !== 'present') cpSync(join(HERE, 'drafts/silicon.yaml'), join(root, 'materials/silicon.yaml'));
    if (v === 'draft_frey_slope') { const f = join(root, 'eval/cases/b/MEAS-001.yaml'); writeFileSync(f, readFileSync(f, 'utf8').replaceAll('{library: {si: {alternative: li1980_eq22}}}', '{library: {}}')); }
    for (const id of ids) {
      if (v === 'draft_frey_slope' && id !== 'MEAS-001') continue;
      const t0 = Date.now();
      const p = spawnSync('/usr/bin/time', ['-l', 'nice', '-n', '10', process.execPath, '--no-warnings', '--max-old-space-size=1536', join(root, 'packages/eval/src/cli.ts'), '--root', root, '--case', id, '--fields', 'ts', '--timeout-cap', '300', '--no-log', '--json'], { cwd: root, encoding: 'utf8', timeout: 300e3, maxBuffer: 1 << 30 });
      const rss = Number(/(\d+)\s+maximum resident/.exec(p.stderr)?.[1]) / 2 ** 20;
      writeFileSync(join(resolve(scratch!), `${id}.${v}.json`), p.stdout || JSON.stringify({ failed: p.stderr.slice(-2000) }));
      console.log(`${id} ${v}: exit ${p.status}, ${((Date.now() - t0) / 1e3).toFixed(0)} s, peak ${rss.toFixed(0)} MB`);
    }
  }
} else if (mode === 'compare') {
  console.log('| Case | Target | Present | Draft | Change | Verdict |\n|---|---|---|---|---|---|');
  const dir = resolve(scratch!);
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.present.json')).sort()) {
    const id = f.split('.')[0]!, load = (v: string) => { const p = join(dir, `${id}.${v}.json`); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')).results?.[0] : undefined; };
    const a = load('present');
    for (const v of ['draft', 'draft_frey_slope']) { const b = load(v); if (!a || !b) continue;
      for (const t of a.targets) { const u = b.targets.find((x: { target: string }) => x.target === t.target); const x = t.value ?? t.result, y = u?.value ?? u?.result;
        console.log(`| ${id} ${v === 'draft' ? '' : '(slope Frey)'} | ${t.target} | ${x} | ${y} | ${typeof x === 'number' && typeof y === 'number' ? pct(y, x) : 'N/A'} | ${t.status} -> ${u?.status} |`); } }
  }
}
