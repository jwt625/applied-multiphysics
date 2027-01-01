// SPDX-License-Identifier: GPL-3.0-or-later
// Why the sparse row product failed on the software adapter: rows of the identity, sizes 61 to 68, on a given adapter.
// node rows-check.mjs <new empty profile folder> [--software]. Prints the wrong entries of y = x for the kernel of gpu-fem.mjs.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const server = createServer((q, r) => { if (q.url === '/') { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<title>rows</title>'); } else { r.writeHead(200, { 'content-type': 'text/javascript' }); r.end(readFileSync(new URL('./gpu-fem.mjs', import.meta.url))); } });
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const ctx = await chromium.launchPersistentContext(process.argv[2], { executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', ...(process.argv.includes('--software') ? ['--use-webgpu-adapter=swiftshader'] : ['--use-angle=metal'])] });
try {
  const p = await ctx.newPage(); await p.goto(`http://127.0.0.1:${server.address().port}/`);
  console.log(JSON.stringify(await p.evaluate(async () => {
    const { Gpu, Rows } = await import('/gpu-fem.mjs'), ad = await navigator.gpu.requestAdapter(), G = new Gpu(await ad.requestDevice()), out = { adapter: [ad.info.vendor, ad.info.architecture, ad.info.isFallbackAdapter] };
    for (let n = 61; n <= 68; n++) {
      const A = { n, rowptr: Int32Array.from({ length: n + 1 }, (_, i) => i), colidx: Int32Array.from({ length: n }, (_, i) => i), val: new Float64Array(n).fill(1) };
      const X = G.buf(Float32Array.from({ length: n }, (_, i) => i + 1)), Y = G.buf(4 * n); G.submit([new Rows(G, A).op(X, Y)]); const y = await G.read(Y, 4 * n), bad = [];
      for (let i = 0; i < n; i++) if (y[i] !== i + 1) bad.push([i, y[i]]); out[`n=${n}`] = bad;
    }
    G.check('rows'); return out;
  })));
} finally { await ctx.close(); server.close(); }
