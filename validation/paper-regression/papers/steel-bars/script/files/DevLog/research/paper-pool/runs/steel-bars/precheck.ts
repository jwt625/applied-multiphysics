// Remaining mesh error of the first results, estimated before the key files were opened. Fits f(h) = f0 + c h^p to the
// three finest levels. Writes precheck.json. Run from the repo root: node DevLog/research/paper-pool/runs/steel-bars/precheck.ts
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./', import.meta.url), R = JSON.parse(readFileSync(new URL('first-result.json', here), 'utf8')).cases, out: any = {};
for (const [id, c] of Object.entries<any>(R)) {
  if (!c.convergence) continue;
  const T = c.convergence.slice(-3), round = id.startsWith('bend') && c.dir === 'any' && T[0].level <= 1, h = T.map((t: any) => (round ? t.level : 1 / t.level));
  const one = (f: number[]) => {
    if (f.some((v) => !(v > 0))) return null;
    const rat = (f[0]! - f[1]!) / (f[1]! - f[2]!);
    let a = 0.5, b = 12; const g = (p: number) => (h[0] ** p - h[1] ** p) / (h[1] ** p - h[2] ** p) - rat;
    if (!(g(a) * g(b) < 0)) return { p: null, f0: f[2], error_pct: 100 * Math.abs(f[1]! / f[2]! - 1) };
    for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (g(a) * g(m) <= 0) b = m; else a = m; }
    const f0 = f[2]! - ((f[1]! - f[2]!) * h[2] ** a) / (h[1] ** a - h[2] ** a);
    return { p: a, f0, error_pct: 100 * (f[2]! / f0 - 1) };
  };
  out[id] = Array.isArray(c.f_Hz) ? c.f_Hz.map((_: number, i: number) => one(T.map((t: any) => t.f[i]))) : one(T.map((t: any) => t.f));
  const l = [out[id]].flat().filter(Boolean);
  console.log(id.padEnd(16), 'order', l.map((q: any) => q.p?.toFixed(1)).join(' '), '| finest-mesh error %', l.map((q: any) => q.error_pct.toFixed(4)).join(' '));
}
writeFileSync(new URL('precheck.json', here), JSON.stringify(out, null, 1) + '\n');
