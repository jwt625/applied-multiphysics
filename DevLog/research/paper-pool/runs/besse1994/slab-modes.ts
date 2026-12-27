// SPDX-License-Identifier: GPL-3.0-or-later
// Independent reference without finite elements: all guided modes of a symmetric slab from the dispersion equation, with
// closed-form fields, and the same expansion and propagation. Used only for the known answers. Lengths in um.
// Run: node slab-modes.ts   (prints the exact values typed in setup.yaml; geometry of the test is not one of the targets)
import { pathToFileURL } from 'node:url';

export interface M { n: number; f: (x: number) => number }
export function slabModes(nIn: number, nSide: number, W: number, lam: number): M[] {
  const k0 = 2 * Math.PI / lam, a = W / 2, V = k0 * a * Math.sqrt(nIn ** 2 - nSide ** 2), out: M[] = [];
  for (let m = 0; m * Math.PI / 2 < V; m++) {
    // u = kx a in (m pi/2, (m+1) pi/2):  u - m pi/2 = atan(sqrt(V^2 - u^2)/u)
    let lo = m * Math.PI / 2, hi = Math.min(V, (m + 1) * Math.PI / 2);
    for (let i = 0; i < 100; i++) { const u = (lo + hi) / 2; if (u - m * Math.PI / 2 < Math.atan2(Math.sqrt(Math.max(0, V * V - u * u)), u)) lo = u; else hi = u; }
    const u = (lo + hi) / 2, g = Math.sqrt(V * V - u * u), N = 1 / Math.sqrt(a * (1 + 1 / g)), odd = m % 2 === 1;
    const c = odd ? Math.sin : Math.cos, edge = c(u);
    out.push({ n: Math.sqrt(nIn ** 2 - (u / a / k0) ** 2), f: (x) => N * (Math.abs(x) <= a ? c(u * x / a) : (odd ? Math.sign(x) : 1) * edge * Math.exp(-g * (Math.abs(x) / a - 1))) });
  }
  return out;
}
/** Simpson overlap, pieces between the kinks of both fields. */
function overlap(f: (x: number) => number, g: (x: number) => number, breaks: number[]): number {
  const b = [-60, ...breaks, 60].sort((p, q) => p - q);
  let s = 0;
  for (let i = 0; i + 1 < b.length; i++) {
    const n = 2 * Math.ceil((b[i + 1]! - b[i]!) / 0.02), h = (b[i + 1]! - b[i]!) / n;
    for (let j = 0; j <= n; j++) s += (h / 3) * (j === 0 || j === n ? 1 : j % 2 ? 4 : 2) * f(b[i]! + j * h) * g(b[i]! + j * h);
  }
  return s;
}
export function outputs(nIn: number, nSide: number, W: number, w: number, at: number, lam: number, L: number): { same: number; other: number; lens: number[] } {
  const A = slabModes(nIn, nSide, w, lam)[0]!.f, modes = slabModes(nIn, nSide, W, lam), k0 = 2 * Math.PI / lam;
  const o = (s: number): number[] => modes.map((m) => overlap(m.f, (x) => A(x - s), [-W / 2, W / 2, s - w / 2, s + w / 2]));
  const cin = o(-at), p = (c: number[]): number => { let re = 0, im = 0; modes.forEach((m, i) => { re += cin[i]! * c[i]! * Math.cos(k0 * m.n * L); im += cin[i]! * c[i]! * Math.sin(k0 * m.n * L); }); return re * re + im * im; };
  return { same: p(cin), other: p(o(at)), lens: modes.map((m) => m.n) };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = outputs(3.3, 3.27, 12, 3, 2, 1.5, 250);
  console.log('12 um guide, 1.5 um, L 250 um: total', t.same + t.other, 'same', t.same, 'other', t.other, 'modes', t.lens.length);
  console.log('index of mode 0 and 5:', t.lens[0], t.lens[5]);
  const z = outputs(3.3, 3.27, 12, 3, 2, 1.5, 0);
  console.log('L = 0: light in the guided modes seen at the input position', z.same);
  // hard walls far below cutoff: side index 1, L = 0 must return almost all light
  console.log('deep walls, L = 0:', outputs(3.3, 1, 12, 3, 2, 1.5, 0).same);
}
