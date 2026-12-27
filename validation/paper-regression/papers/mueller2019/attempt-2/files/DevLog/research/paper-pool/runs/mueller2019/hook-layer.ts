// SPDX-License-Identifier: GPL-3.0-or-later
// Finds expansion and Poisson ratio of the silicone from the dips at two depths, then predicts the other depths.
// Second attempt: silicone layer over well and metal. Dip = surface height between the wells (r = 2.5 mm, half the 5 mm pitch of
// Fig. 2 p.781) minus its lowest point. The surface height is linear in both expansions, so two unit solves per depth and Poisson ratio are enough. Between
// Poisson ratios the profile is interpolated by a polynomial through Chebyshev points in 1 - 2 nu.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { REPO_ROOT } from '../../../../../packages/eval/src/node-io.ts';
import { callPrepare } from '../../../../../packages/eval/src/registry.ts';
import { buildModel, loadEngine, type Hook } from '../../../../../packages/eval/src/repro/model.ts';
import { sample } from '../../../../../packages/post/src/sample.ts';

const { parse } = createRequire(join(REPO_ROOT, 'packages/eval/package.json'))('yaml');
type Params = Record<string, number | string>;
type Unit = [number[], number[]];   // surface height change per kelvin and unit expansion, at N + 1 radii, then at the two reference radii: silicone, aluminium
const SIM = 'sims/silicone-layer-well-shrinkage.yaml', NU: [number, number] = [0.45, 0.4999], NODES = 7, REF = { mid: 2.5e-3, far: 6e-3 }, RMAX = 3e-3, N = 150, UNIT = 1e-4, DT = 10;
const blind = parse(readFileSync(join(REPO_ROOT, 'DevLog/research/paper-pool/runs/blind/mueller2019-pdms-cavity-shrinkage.yaml'), 'utf8'));
const cal = blind.calibration_input as { cure_degC: number[]; [silicone: string]: unknown };
const X = NU.map((v) => 1 - 2 * v) as [number, number];
const nodes = Array.from({ length: NODES }, (_, i) => (X[0] + X[1]) / 2 + ((X[0] - X[1]) / 2) * Math.cos((Math.PI * (2 * i + 1)) / (2 * NODES)));
let engine: Awaited<ReturnType<typeof loadEngine>> | null = null, level = 0;

async function prepared(params: Params, h: number) {
  engine ??= await loadEngine();
  const { spec, study, physicsId } = buildModel(engine, { dir: REPO_ROOT, model: SIM, params }, null, { ids: [], params, change: null });
  return callPrepare(engine.registry.prepare!, { case: undefined as never, spec, physicsId, studyId: study, level: 0, hFactor: h, dtFactor: 1, signal: new AbortController().signal });
}
async function unit(depth: number, nu: number, params: Params): Promise<Unit> {
  const out: number[][] = [], top = Number(params.t_layer ?? 5e-4);
  for (const [s, a] of [[UNIT, 0], [0, UNIT]] as const) {
    const ctx = await prepared({ ...params, depth, nu_s: nu, alpha_s: s, alpha_al: a, T_cure: 300 + DT, T_room: 300 }, level);
    const sol = await engine!.registry.runStudy!(ctx);
    const z = sample(sol, 'u', [...Array.from({ length: N + 1 }, (_, i) => (RMAX * i) / N), REF.mid, REF.far].map((r) => [r, top]), { mesh: ctx.mesh, component: 1 });
    out.push(Array.from(z, (v) => v / (-DT * UNIT)));
  }
  return out as Unit;
}
const cache = new Map<number, Promise<Unit[]>>();
async function at(depth: number, nu: number, params: Params): Promise<Unit> {
  if (!cache.has(depth)) cache.set(depth, (async () => { const u: Unit[] = []; for (const x of nodes) u.push(await unit(depth, (1 - x) / 2, params)); return u; })());
  const u = await cache.get(depth)!, x = 1 - 2 * nu;
  const w = nodes.map((a, i) => nodes.reduce((q, b, j) => (i === j ? q : (q * (x - b)) / (a - b)), 1));
  return [0, 1].map((k) => u[0]![k]!.map((_, i) => w.reduce((q, wi, j) => q + wi * u[j]![k]![i]!, 0))) as Unit;
}
let far = false;   // reference far from the well instead of midway between wells
/** Lowest point of the surface below the reference point, in um, after cooling by dT. */
function dip(u: Unit, alpha: number, alphaAl: number, dT: number): number {
  const h = u[0].map((v, i) => -dT * (v * alpha + u[1][i]! * alphaAl) * 1e6);
  return h[N + (far ? 2 : 1)]! - Math.min(...h.slice(0, N + 1));
}
function root(f: (x: number) => number, a: number, b: number): number {
  const fa = f(a);
  for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (fa * f(m) <= 0) b = m; else a = m; }
  return (a + b) / 2;
}
/** Fixed before the first solve: match both dips. If no Poisson ratio in NU does, take the closer end of NU, and the
 *  expansion with the least sum of squared relative errors of the two dips. */
async function calibrate(m: number[], alAl: number, dT: number, params: Params): Promise<{ nu: number; alpha: number }> {
  const alphaOf = (u: Unit): number => root((x) => dip(u, x, alAl, dT) - m[0]!, 0, 5e-3);
  const err = async (nu: number): Promise<number> => dip(await at(1.5, nu, params), alphaOf(await at(0.5, nu, params)), alAl, dT) - m[1]!;
  let [a, b] = NU;
  const fa = await err(a), fb = await err(b);
  if (fa * fb > 0) {
    const nu = Math.abs(fa) < Math.abs(fb) ? a : b, u = [await at(0.5, nu, params), await at(1.5, nu, params)];
    const cost = (x: number): number => u.reduce((q, v, i) => q + (dip(v, x, alAl, dT) / m[i]! - 1) ** 2, 0);
    let lo = 0, hi = 5e-3;
    for (let i = 0; i < 100; i++) { const p = lo + (hi - lo) / 3, q = hi - (hi - lo) / 3; if (cost(p) < cost(q)) hi = q; else lo = p; }
    return { nu, alpha: (lo + hi) / 2 };
  }
  for (let i = 0; i < 40; i++) { const q = (a + b) / 2; if (fa * (await err(q)) <= 0) b = q; else a = q; }
  return { nu: (a + b) / 2, alpha: alphaOf(await at(0.5, (a + b) / 2, params)) };
}

const pairs = new Map<string, ReturnType<typeof calibrate>>();
export const extract: Hook['extract'] = async (_sol, c) => {
  const params = c.params as Params;
  far = c.change === 'reference surface 6 mm from the axis';
  if (!level) {   // the command does not pass the mesh level: recognise it by the node count
    for (const h of [1, 0.5, 0.25]) if ((await prepared(params, h)).mesh.nodes.length === c.mesh.nodes.length) level = h;
    if (!level) throw new Error('mesh level not recognised');
  }
  if (c.id === 'interp') {   // largest difference between interpolated and solved height, in percent of the largest height
    const a = await at(1.5, 0.4965, params), b = await unit(1.5, 0.4965, params);
    return (100 * Math.max(...a[0].map((v, i) => Math.abs(v - b[0][i]!)))) / Math.max(...b[0].map(Math.abs));
  }
  const alAl = Number(params.alpha_al ?? 2.303e-5), dTof = (cure: number): number => cure + 273.15 - Number(params.T_room ?? 298.15);
  const shift = [/0\.5 mm ([+-][\d.]+)/, /1\.5 mm ([+-][\d.]+)/].map((r) => Number(r.exec(c.change ?? '')?.[1] ?? 0));
  const [kind, mat, cure, depth] = c.id.split('_') as [string, string, string, string?], dT = dTof(Number(cure));
  const m = (cal[mat] as number[][])[cal.cure_degC.indexOf(Number(cure))]!.map((v, i) => v + shift[i]!);
  if (!pairs.has(`${mat} ${cure}`)) pairs.set(`${mat} ${cure}`, calibrate(m, alAl, dT, params));
  const p = await pairs.get(`${mat} ${cure}`)!;
  if (kind === 'nu') return p.nu;
  if (kind === 'alpha') return p.alpha * 1e6;
  return dip(await at(Number(depth!.replace('p', '.')), p.nu, params), p.alpha, alAl, dT);
};
