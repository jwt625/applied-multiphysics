// SPDX-License-Identifier: GPL-3.0-or-later
// What more threads bring on this processor (DevLog-100, job 0C, question 3): each of p workers factors its own front, and
// the cost of a barrier over p workers in shared memory, spinning and sleeping. Run in a timing slot.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
if (!isMainThread) {
  const { DenseFront } = await import('./dense.mjs'), { ctl, me, p, job } = workerData, C = new Int32Array(ctl);
  const spin = () => { const g = Atomics.load(C, 1); if (Atomics.add(C, 0, 1) === p - 1) { Atomics.store(C, 0, 0); Atomics.add(C, 1, 1); } else while (Atomics.load(C, 1) === g); };
  const sleep = () => { const g = Atomics.load(C, 1); if (Atomics.add(C, 0, 1) === p - 1) { Atomics.store(C, 0, 0); Atomics.add(C, 1, 1); Atomics.notify(C, 1); } else while (Atomics.load(C, 1) === g) Atomics.wait(C, 1, g); };
  if (job.kind === 'front') {
    const { m, nc, bits, cplx, fma } = job, K = new DenseFront(m, { bits, cplx, fma }), ld = K.pad(m); let go = () => { for (let b = 0; b < m; b++) { K.F.fill(0.01, b * ld + b, (b + 1) * ld); K.F[b * ld + b] = m; if (cplx) K.FI.fill(0.01, b * ld + b, (b + 1) * ld); } const t = performance.now(); K.front(m, nc, 1e-9, { perturbed: 0, negative: 0 }); return performance.now() - t; };
    if (job.today) { const { realFrontKernel } = await import('../../src/la/wasm/front-real.mjs'), R = realFrontKernel(m), D = new Float64Array(m), st = { nNeg: 0, nPert: 0 }; go = () => { for (let b = 0; b < m; b++) { R.H.fill(0.01, b * m + b, (b + 1) * m); R.H[b * m + b] = m; } const t = performance.now(); R.front(m, nc, 1, D, 0, 1e-9, st); return performance.now() - t; }; }
    go(); go(); sleep(); const t0 = performance.now(); let n = 0, ms = 0; while (performance.now() - t0 < job.ms) { ms += go(); n++; }
    parentPort.postMessage({ me, n, ms });
  } else {
    const f = job.kind === 'spin' ? spin : sleep, n = job.n; for (let i = 0; i < 200; i++) f(); const t = performance.now(); for (let i = 0; i < n; i++) f(); parentPort.postMessage({ me, us: ((performance.now() - t) / n) * 1000 });
  }
} else {
  const run = (p, job) => new Promise((done) => { const ctl = new SharedArrayBuffer(64), out = []; for (let me = 0; me < p; me++) new Worker(fileURLToPath(import.meta.url), { workerData: { ctl, me, p, job } }).on('message', (r) => { out.push(r); if (out.length === p) done(out); }); });
  for (const p of [2, 4, 8, 12]) { const a = await run(p, { kind: 'spin', n: p > 8 ? 2000 : 20000 }), b = await run(p, { kind: 'sleep', n: 2000 }); console.log(JSON.stringify({ threads: p, spinUs: +a[0].us.toFixed(2), sleepUs: +b[0].us.toFixed(2) })); }
  for (const [m, nc] of [[300, 150], [1500, 700]]) for (const [bits, cplx, fma, today] of [[64, false, false, true], [64, false, false], [64, false, true], [32, false, true], [64, true, false]]) {
    let flops = 0; for (let c = 0; c < nc; c++) flops += (m - c) ** 2; flops *= cplx ? 4 : 1; let base = 0;
    for (const p of [1, 2, 4, 8, 12]) { const r = await run(p, { kind: 'front', m, nc, bits, cplx, fma, today, ms: 400 }), each = r.map((x) => (x.n * flops) / x.ms / 1e6).sort((a, b) => b - a), sum = each.reduce((a, b) => a + b, 0); if (p === 1) base = sum; console.log(JSON.stringify({ m, nc, kernel: today ? 'today' : 'blocked', bits, cplx, fma, threads: p, GFlops: +sum.toFixed(1), times: +(sum / base).toFixed(2), fastest: +each[0].toFixed(1), slowest: +each.at(-1).toFixed(1) })); }
  }
}
