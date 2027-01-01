// SPDX-License-Identifier: GPL-3.0-or-later
// Orderings compared on captured matrices, symbolic work only (DevLog-100, job 0C, question 1).
//   node packages/core/bench/scale/order.mjs FILE... [--coord yes]      one JSON line per matrix and order
import { readMatrix } from './read.mjs';
import { graphDissection, smallStack } from './nd.mjs';
import { analyze } from '../../src/la/sparse.mjs';
import { nd3Order } from '../../src/la/order3d.mjs';
import { updateStackSize } from '../../src/la/ldlt.mjs';
for (const file of process.argv.slice(2).filter((f) => f.endsWith('.bin'))) {
  const M = readMatrix(file), { pat, xyz, meta } = M, name = file.split('/').pop().slice(0, -4);
  const put = (order, s, ms) => console.log(JSON.stringify({ name, sim: meta.sim, h: meta.h, n: pat.n, nnz: pat.nnz, complex: meta.complex, order, orderMs: Math.round(ms), symbolicMs: Math.round(s.timing.symbolic_ms), stored: s.nnzLStored, nnzL: s.nnzL, flops: s.flops, front: s.maxFront, stack: updateStackSize(s), pivots1: s.superStart[s.nsuper] - s.superStart[s.nsuper - 1] }));
  const run = (order, f) => { const t = performance.now(), p = f(), ms = performance.now() - t, s = analyze(pat, { perm: p }); put(order, s, ms); return s; };
  const a = analyze(pat); put('amd', a, a.timing.ordering_ms); put('amd, children sorted', smallStack(pat, a), a.timing.ordering_ms);
  run('graph, parts of 100', () => graphDissection(pat, { leaf: 100 }));
  const g = run('graph, parts of 400', () => graphDissection(pat, { leaf: 400 })); put('graph, parts of 400, children sorted', smallStack(pat, g), 0);
  if (xyz) { const c = [0, 1, 2].map((d) => Float64Array.from({ length: pat.n }, (_, i) => xyz[3 * i + d])); run('coordinates (order3d.mjs)', () => nd3Order(pat, ...c)); }
  if (meta.ownOrder !== 'amd') put('in use', analyze(pat, { perm: M.perm }), 0);
}
