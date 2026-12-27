// SPDX-License-Identifier: GPL-3.0-or-later
// Engine transient heat solver on cases with exact solutions, run through the same path as the pilot (spec text ->
// parseYaml -> prepareRun -> runStudy). From the repo root:
//   nice -n 10 node --max-old-space-size=1536 DevLog/research/paper-pool/runs/jacques2019-check/exact.mjs
// Writes engine-exact.json (probe histories) that exact.py compares.
import { writeFileSync } from 'node:fs';
import { parseYaml } from '../../../../../packages/spec/src/index.ts';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { evalPoint, evalAverage } from '../../../../../packages/post/src/index.ts';

const OX = 'k: {value: 1.38, unit: W/(m*K)}, rho: {value: 2203, unit: kg/m^3}, cp: {value: 709, unit: J/(kg*K)}';
const HEAVY = 'k: {value: 28, unit: W/(m*K)}, rho: {value: 5240, unit: kg/m^3}, cp: {value: 1800, unit: J/(kg*K)}';
const slab = ({ mats, src, T0 = '300 K', dt, stop, method = 'bdf2', right = '{id: r, type: insulation, select: ["bnd:b.right"]}', h = 0.05 }) => `
schema: amp-spec/0
id: slab
title: slab
params:
  P: {value: 10, unit: mW}
  Lz: {value: 320, unit: um}
  ws: {value: 1, unit: um}
  ts: {value: 0.2, unit: um}
geometry:
  dim: 2
  features:
    - {id: a, type: rect, settings: {size: ["2 um", "0.2 um"], center: ["1 um", "0.1 um"]}}
    - {id: b, type: rect, settings: {size: ["1 um", "0.2 um"], center: ["2.5 um", "0.1 um"]}}
materials:
  - {id: A, override: {${mats[0]}}, select: ["dom:a"]}
  - {id: B, override: {${mats[1]}}, select: ["dom:b"]}
physics:
  - id: ht
    type: heat
    select: ["dom:a", "dom:b"]
    settings: {T0: "${T0}"}
    bcs:
      - {id: l, type: temperature, select: ["bnd:a.left"], settings: {T: "300 K"}}
      - ${right}
      - {id: tb, type: insulation, select: ["bnd:a.top", "bnd:a.bottom", "bnd:b.top", "bnd:b.bottom"]}
${src.map((d, i) => `      - {id: s${i}, type: heat-source, select: ["dom:${d}"], settings: {Q: "P/(Lz*ws*ts)"}}`).join('\n')}
mesh:
  size: {hmax: "${h} um", grading: 0.3}
studies:
  - {id: step, type: time, physics: [ht], settings: {start: "0 s", stop: "${stop} us", dt: "${dt} us", method: ${method}}}
`;
const strip = (h) => `
schema: amp-spec/0
id: strip
title: strip on oxide on heat sink
params:
  P: {value: 10, unit: mW}
  Lz: {value: 320, unit: um}
  ws: {value: 5, unit: um}
  ts: {value: 0.2, unit: um}
geometry:
  dim: 2
  features:
    - {id: ox, type: rect, settings: {size: ["40 um", "2 um"], center: ["0 um", "1 um"]}}
    - {id: s, type: rect, settings: {size: ["5 um", "0.2 um"], center: ["0 um", "2.1 um"]}}
materials:
  - {id: A, override: {${OX}}, select: ["dom:ox"]}
  - {id: B, override: {${HEAVY}}, select: ["dom:s"]}
physics:
  - id: ht
    type: heat
    select: ["dom:ox", "dom:s"]
    settings: {T0: "300 K"}
    bcs:
      - {id: l, type: temperature, select: ["bnd:ox.bottom"], settings: {T: "300 K"}}
      - {id: s0, type: heat-source, select: ["dom:s"], settings: {Q: "P/(Lz*ws*ts)"}}
mesh:
  size: {hmax: "${h} um", grading: 0.2}
  refine:
    - {select: ["dom:s"], h: "${h / 5} um"}
studies:
  - {id: step, type: time, physics: [ht], settings: {start: "0 s", stop: "20 us", dt: "0.02 us", method: bdf2}}
`;
const cases = {
  uniform: { mats: [OX, OX], src: ['a', 'b'], dt: 0.02, stop: 20 },
  uniform_coarse_dt: { mats: [OX, OX], src: ['a', 'b'], dt: 0.08, stop: 20 },
  uniform_bdf1: { mats: [OX, OX], src: ['a', 'b'], dt: 0.02, stop: 20, method: 'bdf1' },
  uniform_cn: { mats: [OX, OX], src: ['a', 'b'], dt: 0.02, stop: 20, method: 'crank-nicolson' },
  // same material written in other units
  uniform_units: { mats: [OX, 'k: {value: 0.0138, unit: W/(cm*K)}, rho: {value: 2.203, unit: g/cm^3}, cp: {value: 0.709, unit: J/(g*K)}'], src: ['a', 'b'], dt: 0.02, stop: 20 },
  layers_heavy_far: { mats: [OX, HEAVY], src: ['b'], dt: 0.05, stop: 60 },
  layers_heavy_near: { mats: [HEAVY, OX], src: ['b'], dt: 0.005, stop: 8 },
  decay_from_320K: { mats: [OX, OX], src: [], T0: '320 K', dt: 0.02, stop: 20 },
};
const out = {};
async function go(name, text, pts, extra) {
  const p = parseYaml(text);
  if (!p.data) throw new Error(JSON.stringify(p));
  const ctx = await prepareRun(p.data, { physicsId: 'ht', studyId: 'step' });
  const sol = await runStudy(ctx);
  const t = Array.from(sol.steps.values);
  out[name] = { t, dof: sol.stats.dof, Q_total: sol.scalars.Q_total?.value ?? null,
    T: t.map((_, k) => [...evalPoint(sol, 'ht.T', pts, { mesh: ctx.mesh, step: k }).values].map((v) => v - 300)) };
  if (extra) out[name].mean = t.map((_, k) => evalAverage(sol, 'ht.T', { kind: 'domain', ids: extra }, { mesh: ctx.mesh, step: k }).value - 300);
  console.log(name, sol.stats.dof, out[name].T.at(-1), out[name].Q_total);
}
for (const [n, c] of Object.entries(cases)) await go(n, slab(c), [[1e-6, 1e-7], [2.9e-6, 1e-7]]);
for (const h of [0.5, 0.25]) await go(`strip_h${h}`, strip(h), [[0, 1e-6], [4e-6, 1e-6]], ['dom:s']);
writeFileSync(new URL('engine-exact.json', import.meta.url), JSON.stringify(out));
