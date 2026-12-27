// Stress along the edge of the middle hole, its largest value and place, the axial force through a cross-section and the apparent
// modulus. On a free edge the stress across it is zero, so the stress along it is sxx + syy.
import { sample } from '../../../../../packages/post/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

const IN = 0.0254, INSET = 1e-6;   // the points lie 1 um inside the metal
let kept: { mesh: unknown; edge: Array<{ at: number; s: number }>; P: number; P2: number; gross: number; net: number } | null = null;
export const extract: Hook['extract'] = (sol, c) => {
  const q = (n: string): number => Number(c.params[n]), [a, hs, b, tp, s, L] = ['a', 'hs', 'b', 'tp', 's', 'Lh'].map(q) as [number, number, number, number, number, number];
  const read = (f: string, p: number[][], component = 0): number[] => Array.from(sample(sol, f, p, { mesh: c.mesh, component }));
  if (kept?.mesh !== c.mesh) {
    // force through the half section at height y: plate thickness times the scaled stress, midpoints in every strip
    const force = (y: number): number => {
      const x = [0, b - 3 * IN, b - 1.75 * IN, b - 1.25 * IN, b, b + 0.5 * IN, b + IN]; let F = 0;
      for (let i = 0; i < 6; i++) { const n = i ? 40 : 400, d = (x[i + 1]! - x[i]!) / n; for (const v of read('syy', Array.from({ length: n }, (_, k) => [x[i]! + (k + 0.5) * d, y]))) F += v * d * tp; }
      return -2 * F;                                        // whole section, compression positive
    };
    const pts: number[][] = [], at: number[] = [], r = a + INSET;
    for (let i = 0; i <= 300; i++) if (hs > 0) { pts.push([r, Math.max((hs * i) / 300, 0)]); at.push((hs * i) / 300 - hs); }
    for (let i = hs > 0 ? 1 : 0; i <= 600; i++) { const f = (Math.PI / 2) * (i / 600); pts.push([r * Math.cos(f), hs + r * Math.sin(f)]); at.push(a * f); }
    pts.at(-1)![0] = 0;
    const sx = read('sxx', pts), sy = read('syy', pts);
    const gross = 2 * b * tp + q('n_ang') * q('A_ang');
    kept = { mesh: c.mesh, edge: at.map((x, i) => ({ at: x, s: sx[i]! + sy[i]! })), P: force(0.9 * L), P2: force(s / 2), gross, net: gross - 2 * a * tp };
  }
  const { edge, P, P2, gross, net } = kept!, id = c.id.replace(/_.*/, '');
  const top = edge.reduce((m, x) => (Math.abs(x.s) > Math.abs(m.s) ? x : m));
  if (id === 'peak') return top.s / (P / gross);
  if (id === 'place') return top.at / IN;
  if (id === 'C') return edge[0]!.s / (P / net);
  if (id === 'A') return edge.at(-1)!.s / (P / net);
  if (id === 'balance') return P2 / P;
  const y = id === 'Espacing' ? s / 2 : L, u = -read('u', [[b + 0.75 * IN, y - (id === 'Espacing' ? 0 : INSET)]], 1)[0]!;
  return P / gross / (u / y) / 6.894757293168361e6;         // ksi
};
