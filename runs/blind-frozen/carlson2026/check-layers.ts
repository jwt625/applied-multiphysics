// Stand-in layers against the exact formulas, on a small column: electron-phonon layer alone, linear joint alone, both in series.
import { buildModel, loadEngine } from '../../../packages/eval/src/repro/model.ts';
import { callPrepare } from '../../../packages/eval/src/registry.ts';
import { REPO_ROOT } from '../../../packages/eval/src/node-io.ts';
const e = await loadEngine(), A = 1e-8, Sd = 2e9 * 5e-7, h = 5.3;
const solve = async (T1: number, T2: number, D: number, nz: number, kind: 'ep' | 'joint' | 'series'): Promise<number> => {
  const ep = kind !== 'joint', jo = kind !== 'ep';
  const model = { schema: 'amp-spec/0', id: 'layer-check', title: 'Layer check', description: 'Column with stand-in layers.', params: { D: { value: D, unit: 'um' } },
    geometry: { dim: 3, features: [{ id: 'sq', type: 'rect', settings: { size: ['0.1 mm', '0.1 mm'], center: ['0 mm', '0 mm'] } }, { id: 'col', type: 'extrude', settings: { layers: [...(ep ? [{ id: 'ep', thickness: 'D', sketch: ['sq'], nz }] : []), ...(jo ? [{ id: 'joint', thickness: 'D', sketch: ['sq'], nz }] : [])] } }] },
    materials: [{ id: 'any', override: { k: { value: 1, unit: 'W/(m*K)' } }, select: ['dom:col'] }],
    physics: [{ id: 'ht', type: 'heat', select: ['dom:col'], settings: { balance: true, conductivity: [...(ep ? [{ select: ['dom:col.ep'], k: '5*2e9[W/(m^3*K^5)]*500[nm]*D*T^4' }] : []), ...(jo ? [{ select: ['dom:col.joint'], k: '5.3[W/(m^2*K)]*D' }] : [])] },
      bcs: [{ id: 'cold', type: 'temperature', select: ['bnd:col.bottom'], settings: { T: { value: T2, unit: 'K' } } }, { id: 'hot', type: 'temperature', select: ['bnd:col.top'], settings: { T: { value: T1, unit: 'K' } } }] }],
    studies: [{ id: 's', type: 'stationary', physics: ['ht'] }], mesh: { size: { hmax: '0.05 mm' } } };
  const { spec, study, physicsId } = buildModel(e, { dir: REPO_ROOT, model, version: 1 } as never, null, { ids: [], params: {}, change: null, level: 1 });
  const c = await callPrepare(e.registry.prepare!, { case: undefined as never, spec, physicsId, studyId: study, level: 0, hFactor: 1, dtFactor: 1, signal: new AbortController().signal } as never) as any;
  const s = await e.registry.runStudy!(c) as any; return (s.scalars.P_fixed_hot ?? s.scalars['ht.P_fixed_hot']).value / A;
};
const exact = (T1: number, T2: number, k: string): number => {
  if (k === 'ep') return Sd * (T1 ** 5 - T2 ** 5);
  if (k === 'joint') return h * (T1 - T2);
  let a = T2, b = T1; for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (Sd * (m ** 5 - T2 ** 5) > h * (T1 - m)) b = m; else a = m; } return h * (T1 - a);
};
for (const [T1, T2] of [[0.092, 0.05], [0.092, 0.02], [0.03, 0.02]] as const) for (const kind of ['ep', 'joint', 'series'] as const) for (const [D, nz] of [[5, 1], [10, 1], [20, 1], [10, 2]] as const) {
  const q = await solve(T1, T2, D, nz, kind), x = exact(T1, T2, kind);
  console.log(`${kind}\tT1 ${T1} K\tT2 ${T2} K\tD ${D} um\tnz ${nz}\tq ${q.toPrecision(8)}\texact ${x.toPrecision(8)} W/m2\trel ${(q / x - 1).toExponential(1)}`);
}
