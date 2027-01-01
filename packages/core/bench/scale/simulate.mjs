// SPDX-License-Identifier: GPL-3.0-or-later
// Time of the factor on p threads from the measured time of every front (files of whole.mjs --save), DevLog-100, job 0C,
// question 3. (a) separate branches of the elimination tree at the same time, the rest on one thread; (b) the fronts above
// the branches are also split into fixed tiles which all threads take in turn. The split of each front is fixed by its size and
// the children are added in a fixed order, so the numbers do not depend on p.
//   node packages/core/bench/scale/simulate.mjs FILE... [--kind b64] [--barrier 20] [--sums 1,2,3.6,5.5,6.3] [--slow 0.2]
import { readFileSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const P = [1, 2, 4, 8, 12], kind = arg('kind', 'b64'), barrierUs = arg('barrier', '20').split(',').map(Number), NB = 128;
/** work done by p threads together in units of one fast core, when each has its own work (threads.mjs) */
const sums = arg('sums', '1,2,4,8,9.5').split(',').map(Number), slow = Number(arg('slow', 0.35));
for (const file of process.argv.slice(2).filter((f) => f.endsWith('.json'))) {
  const D = JSON.parse(readFileSync(file, 'utf8')), T = D.times[kind], ns = T.front.length, m = (s) => D.Sp[s + 1] - D.Sp[s], nc = (s) => D.superStart[s + 1] - D.superStart[s], mu2 = (s) => (m(s) - nc(s)) ** 2;
  const own = Float64Array.from({ length: ns }, (_, s) => T.front[s] + T.join[s]), sub = own.slice(), need = new Float64Array(ns), kids = Array.from({ length: ns }, () => []);
  for (let s = 0; s < ns; s++) { const q = D.superParent[s]; if (q >= 0) { kids[q].push(s); sub[q] += sub[s]; } let top = 0, most = 0; for (const c of kids[s]) { most = Math.max(most, top + need[c]); top += mu2(c); } need[s] = Math.max(most, top, mu2(s)); }
  const total = own.reduce((a, b) => a + b, 0), roots = []; for (let s = 0; s < ns; s++) if (D.superParent[s] < 0) roots.push(s);
  const maxFront = Math.max(...Array.from({ length: ns }, (_, s) => m(s))), front2 = new Float64Array(ns); for (let s = 0; s < ns; s++) { front2[s] = Math.max(front2[s], m(s) ** 2); const q = D.superParent[s]; if (q >= 0) front2[q] = Math.max(front2[q], front2[s]); }
  let stack1 = 0, r = 0; for (const s of roots) { stack1 = Math.max(stack1, r + need[s]); r += mu2(s); }
  const serial = stack1 + maxFront ** 2, bytes = (kind.includes('32') ? 4 : 8) * (D.complex ? 2 : 1);
  for (const bar of barrierUs) for (const [pi, p] of P.entries()) {
    const speed = (t) => (t < 8 ? sums[Math.min(3, Math.ceil(Math.log2(p)))] / Math.min(8, p) : slow), joint = sums[pi];
    /** one front on p threads: the corner of each panel on one, all else in tiles; 3 barriers per panel */
    const split = (s) => { const steps = Math.ceil(nc(s) / NB); let one = 0; for (let k = 0; k < nc(s); k += NB) one += Math.min(NB, nc(s) - k) ** 3 / 3; one *= (D.complex ? 4 : 1) / 8e6; one = Math.min(one, T.front[s] / 2); return p === 1 ? own[s] : Math.min(own[s], one + (own[s] - one) / joint + (3 * steps + 2) * bar / 1000); };
    const plan = (team) => {
      // the heaviest branch is opened until the whole gets slower
      let cut = roots.slice(), top = [], best = null, since = 0;
      const evaluate = () => {
        const load = new Float64Array(p), peak = new Float64Array(p); let held = 0;
        for (const s of [...cut].sort((a, b) => sub[b] - sub[a])) { let at = 0, e = Infinity; for (let t = 0; t < p; t++) { const x = load[t] + sub[s] / speed(t); if (x < e) { e = x; at = t; } } load[at] = e; peak[at] = Math.max(peak[at], need[s] + front2[s]); held += mu2(s); }
        const a = Math.max(...load), b = top.reduce((t, s) => t + (team ? split(s) : own[s]), 0), topFront = top.reduce((t, s) => Math.max(t, m(s) ** 2), 0);
        const mem = Math.max(peak.reduce((x, y) => x + y, 0) + held, held + topFront + top.reduce((t, s) => Math.max(t, mu2(s)), 0)); return { ms: a + b, branches: cut.length, topMs: b, mem, topFronts: top.length };
      };
      for (let k = 0; k < 3000 && since < 200; k++) { if (p === 1) { best = { ms: total, branches: 1, topMs: 0, mem: serial, topFronts: 0 }; break; } if (k % (k < 300 ? 1 : 10) === 0) { const e = evaluate(); if (!best || e.ms < best.ms) { best = e; since = 0; } else since++; } let i = 0; for (let j = 1; j < cut.length; j++) if (sub[cut[j]] > sub[cut[i]]) i = j; const s = cut[i]; if (!kids[s].length && cut.length > 1) break; cut.splice(i, 1, ...kids[s]); top.push(s); }
      return best;
    };
    const a = plan(false), b = plan(true), show = (x) => ({ ms: +x.ms.toFixed(0), times: +(total / x.ms).toFixed(2), efficiency: +(total / x.ms / p).toFixed(2), branches: x.branches, topShare: +(x.topMs / x.ms).toFixed(2), workGB: +((x.mem * bytes) / 1e9).toFixed(2) });
    console.log(JSON.stringify({ name: D.name, kind, barrierUs: bar, threads: p, branchesOnly: show(a), withFronts: show(b) }));
  }
}
