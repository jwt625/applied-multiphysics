// Spec builder, solver call and mode labels for the free steel bars. Bar axis z; the mesh is one eighth of the bar
// (x, y, z >= 0) for boxes and for round bars in 3D, and the upper half section for the axisymmetric model.
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { defaultRule, shapeTable, physGrad, physPoint, gatherX } from '../../../../../packages/physics/src/common/lagrange.ts';

export type Shape = { kind: 'box'; a: number; b: number; L: number } | { kind: 'round' | 'axi'; D: number; L: number } | { kind: 'sphere'; D: number };
/** parity about the planes x = 0, y = 0, z = 0: S = mirror symmetric (normal displacement 0), A = antisymmetric (both tangential displacements 0) */
export type Parity = string;
export type Mode = { f: number; [k: string]: number };
const m = (v: number) => ({ value: v, unit: 'm' });
let peak = 0;
export const peakRss = () => (peak = Math.max(peak, process.memoryUsage().rss, 1024 * process.resourceUsage().maxRSS), peak / 2 ** 20);

function plane(id: string, sel: string, axis: 0 | 1 | 2, par: string) {
  if (par === 'S') return { id, type: 'roller', select: [sel] };
  const names = ['ux', 'uy', 'uz'].filter((_, i) => i !== axis);
  return { id, type: 'displacement', select: [sel], settings: Object.fromEntries(names.map((n) => [n, m(0)])) };
}

export function buildSpec(s: Shape, par: Parity, h: number, mat: { E: number; nu: number; rho: number }, nModes: number, shift?: number) {
  let geometry: any, dom: string, bcs: any[], mesh: any = { size: { hmax: m(h) } }, model = '3d';
  if (s.kind === 'box') {
    geometry = { dim: 3, features: [{ id: 'bar', type: 'box', settings: { size: [m(s.a / 2), m(s.b / 2), m(s.L / 2)], center: [m(s.a / 4), m(s.b / 4), m(s.L / 4)] } }] };
    dom = 'dom:bar';
    bcs = [plane('px', 'bnd:bar.xmin', 0, par[0]!), plane('py', 'bnd:bar.ymin', 1, par[1]!), plane('pz', 'bnd:bar.zmin', 2, par[2]!), { id: 'free', type: 'free', select: ['bnd:bar.xmax', 'bnd:bar.ymax', 'bnd:bar.zmax'] }];
  } else if (s.kind === 'round') {
    const R = s.D / 2;
    geometry = { dim: 3, features: [
      { id: 'disc', type: 'circle', settings: { center: [m(0), m(0)], radius: m(R) } },
      { id: 'quad', type: 'rect', settings: { size: [m(2 * R), m(2 * R)], center: [m(R), m(R)] } },
      { id: 'sec', type: 'intersection', settings: { inputs: ['disc', 'quad'] } },
      { id: 'bar', type: 'extrude', settings: { layers: [{ id: 'l', thickness: m(s.L / 2), sketch: ['sec'], nz: Math.max(1, Math.ceil(s.L / 2 / h - 1e-9)) }] } }] };
    dom = 'dom:bar';
    bcs = [plane('px', 'bnd:quad.left', 0, par[0]!), plane('py', 'bnd:quad.bottom', 1, par[1]!), plane('pz', 'bnd:bar.bottom', 2, par[2]!), { id: 'free', type: 'free', select: ['bnd:disc.edge', 'bnd:bar.top'] }];
  } else if (s.kind === 'axi') {
    const R = s.D / 2; model = 'axisym';
    geometry = { dim: 2, axisym: true, features: [{ id: 'bar', type: 'rect', settings: { size: [m(R), m(s.L / 2)], center: [m(R / 2), m(s.L / 4)] } }] };
    dom = 'dom:bar';
    bcs = [par[2] === 'S' ? { id: 'pz', type: 'roller', select: ['bnd:bar.bottom'] } : { id: 'pz', type: 'displacement', select: ['bnd:bar.bottom'], settings: { ux: m(0) } }, { id: 'free', type: 'free', select: ['bnd:bar.right', 'bnd:bar.top'] }];
  } else {
    const R = s.D / 2; model = 'axisym';
    geometry = { dim: 2, axisym: true, features: [
      { id: 'disc', type: 'circle', settings: { center: [m(0), m(0)], radius: m(R) } },
      { id: 'quad', type: 'rect', settings: { size: [m(2 * R), m(2 * R)], center: [m(R), m(R)] } },
      { id: 'bar', type: 'intersection', settings: { inputs: ['disc', 'quad'] } }] };
    dom = 'dom:bar';
    bcs = [{ id: 'pz', type: 'roller', select: ['bnd:quad.bottom'] }, { id: 'free', type: 'free', select: ['bnd:disc.edge'] }];
  }
  return {
    schema: 'amp-spec/0', id: 'steel-bar', title: 'Free steel bar, elastic eigenmodes', geometry,
    materials: [{ id: 'steel', override: { E: { value: mat.E, unit: 'Pa' }, nu: mat.nu, rho: { value: mat.rho, unit: 'kg/m^3' } }, select: [dom] }],
    physics: [{ id: 'solid', type: 'elastic', select: [dom], settings: { model }, bcs }], mesh,
    studies: [{ id: 'eig', type: 'eigen', physics: ['solid'], settings: { nModes, ...(shift ? { shift: { value: shift, unit: 'Hz' } } : {}) } }],
  };
}

export async function solve(s: Shape, par: Parity, h: number, mat: { E: number; nu: number; rho: number }, nModes: number, hFactor = 1, shift?: number) {
  const t0 = performance.now();
  const pr = await prepareRun({ spec: buildSpec(s, par, h, mat, nModes, shift) as any, physicsId: 'solid', studyId: 'eig', hFactor });
  const p = pr.materials.steel as any;
  for (const k of ['E', 'nu', 'rho'] as const) if (Math.abs(p[k] / mat[k] - 1) > 1e-12) throw new Error(`${k} seen by the solver: ${p[k]}`);
  const sol = await runStudy(pr) as any;
  const mesh = pr.mesh, dim = mesh.dim, X = mesh.nodes, nn = X.length / dim;
  const us = sol.fields.filter((f: any) => f.name === 'u').map((f: any) => f.data as Float64Array);
  const f = Array.from(sol.steps.values as Float64Array);
  const modes: Mode[] = f.map((fi, i) => ({ f: fi, ...(dim === 3 ? label3d(mesh, us[i]!, mat.rho, s) : labelAxi(X, nn, us[i]!)) }));
  peakRss();
  return { modes, dof: sol.stats.dof as number, residual: Math.max(0, ...f.map((v, i) => (v > 0 ? sol.detail.eigResidual[i] as number : 0))), check: sol.detail?.stats?.check?.status as string | undefined, notes: [...pr.notes, ...(sol.notes ?? [])] as string[], ms: Math.round(performance.now() - t0) };
}

/** Sign changes along z of profile p (values below 2 % of the maximum are skipped). */
const crossings = (p: number[]) => { const mx = Math.max(...p.map(Math.abs)); let last = 0, c = 0; for (const v of p) { if (Math.abs(v) < 0.02 * mx) continue; const g = Math.sign(v); if (last && g !== last) c++; last = g; } return c; };

/**
 * Integrals over the one-eighth mesh, all as shares of int |u|^2 (0 to 1). twist: best rigid rotation of each thin slice
 * about z; tx, ty, tz: rigid translation of each slice along x, y, z. For a square section diag = overlap of u with its
 * mirror image in the plane x = y (-1 for torsion, +1 for in-plane shear of the section). half = sign changes over the full bar.
 */
function label3d(mesh: any, u: Float64Array, rho: number, s: Shape): Omit<Mode, 'f'> {
  const rule = defaultRule(mesh.cells.type, 4), tab = shapeTable(mesh.cells.type, rule), k = tab.nn, nc = mesh.cells.domain.length;
  const L2 = (s as any).L / 2, nb = 48, acc = Array.from({ length: nb }, () => new Float64Array(6));
  const Xe = new Float64Array(3 * k), G = new Float64Array(3 * k), pt = new Float64Array(3);
  let tot = 0;
  for (let e = 0; e < nc; e++) {
    gatherX(mesh.nodes, 3, mesh.cells.conn, e, k, Xe);
    for (let q = 0; q < rule.n; q++) {
      const w = physGrad(tab, q, Xe, 3, G) * rule.wts[q]!;
      physPoint(tab, q, Xe, 3, pt);
      let ux = 0, uy = 0, uz = 0;
      for (let j = 0; j < k; j++) { const v = mesh.cells.conn[k * e + j]!, N = tab.N[q * k + j]!; ux += N * u[3 * v]!; uy += N * u[3 * v + 1]!; uz += N * u[3 * v + 2]!; }
      tot += w * (ux * ux + uy * uy + uz * uz);
      const a = acc[Math.min(nb - 1, Math.floor((nb * pt[2]!) / L2))]!;
      a[0]! += w; a[1]! += w * ux; a[2]! += w * uy; a[3]! += w * uz; a[4]! += w * (pt[0]! * uy - pt[1]! * ux); a[5]! += w * (pt[0]! ** 2 + pt[1]! ** 2);
    }
  }
  const sh = (i: number, j: number) => acc.reduce((t, a) => t + (a[0]! ? a[i]! ** 2 / a[j]! : 0), 0) / tot;
  const prof = (i: number, j: number) => acc.filter((a) => a[0]! > 0).map((a) => a[i]! / a[j]!);
  const out: any = { tx: sh(1, 0), ty: sh(2, 0), tz: sh(3, 0), twist: sh(4, 5) };
  const best = (['tx', 'ty', 'tz', 'twist'] as const).reduce((p, q) => (out[q] > out[p] ? q : p));
  out.cross = crossings({ tx: prof(1, 0), ty: prof(2, 0), tz: prof(3, 0), twist: prof(4, 5) }[best]);
  if (s.kind === 'box' && s.a === s.b) {
    const X = mesh.nodes, nn = X.length / 3, key = (x: number, y: number, z: number) => `${Math.round((x / s.a) * 1e7)},${Math.round((y / s.a) * 1e7)},${Math.round((z / s.L) * 1e7)}`;
    const at = new Map<string, number>(); for (let v = 0; v < nn; v++) at.set(key(X[3 * v], X[3 * v + 1], X[3 * v + 2]), v);
    let n0 = 0, n1 = 0;
    for (let v = 0; v < nn; v++) { const w = at.get(key(X[3 * v + 1], X[3 * v], X[3 * v + 2]))!; n0 += u[3 * v]! ** 2 + u[3 * v + 1]! ** 2 + u[3 * v + 2]! ** 2; n1 += u[3 * v]! * u[3 * w + 1]! + u[3 * v + 1]! * u[3 * w]! + u[3 * v + 2]! * u[3 * w + 2]!; }
    out.diag = n1 / n0;
  }
  return out;
}

/** Axisymmetric: sign changes of u_z along the axis r = 0 on the upper half, and max |u_r| on the side / max |u_z| on the axis. */
function labelAxi(X: Float64Array, nn: number, u: Float64Array): Omit<Mode, 'f'> {
  let rm = 0; for (let v = 0; v < nn; v++) rm = Math.max(rm, X[2 * v]!);
  const ax: Array<[number, number]> = []; let ur = 0;
  for (let v = 0; v < nn; v++) { if (X[2 * v]! < 1e-9 * rm) ax.push([X[2 * v + 1]!, u[2 * v + 1]!]); if (X[2 * v]! > rm * (1 - 1e-9)) ur = Math.max(ur, Math.abs(u[2 * v]!)); }
  ax.sort((p, q) => p[0] - q[0]);
  return { cross: crossings(ax.map((p) => p[1])), ur_over_uz: ur / Math.max(...ax.map((p) => Math.abs(p[1]))) };
}
