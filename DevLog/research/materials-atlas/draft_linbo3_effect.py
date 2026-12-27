"""Checks behind DRAFT-linbo3-effect.md. Run from the repository root:
  nice -n 10 uv run --no-project --with numpy python DevLog/research/materials-atlas/draft_linbo3_effect.py r51
  nice -n 10 uv run --no-project --with numpy python DevLog/research/materials-atlas/draft_linbo3_effect.py sims <scratch folder>
`sims` copies packages, sims, eval and materials into <scratch>/present and <scratch>/draft (new folders), puts the draft in
the second copy only, and runs every simulation and evaluation case that uses the material. Nothing in the repository changes."""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

REPO = Path(__file__).resolve().parents[3]
SIMS = ['tfln-rib-air', 'tfln-rib-oxide', 'tfln-mzm-pushpull', 'tfln-mzm-eo', 'ln-fbar-2d']
CASES = ['WO-82', 'WO-83', 'WO-86', 'CP-43']
VOIGT = [(0, 0), (1, 1), (2, 2), (1, 2), (0, 2), (0, 1)]


def stiffness(C11, C12, C13, C14, C33, C44):
    return np.array([[C11, C12, C13, C14, 0, 0], [C12, C11, C13, -C14, 0, 0], [C13, C13, C33, 0, 0, 0],
                     [C14, -C14, 0, C44, 0, 0], [0, 0, 0, 0, C44, C14], [0, 0, 0, 0, C14, (C11 - C12) / 2]], float)


def piezo(x15, x22, x31, x33, two):
    """e (two = 1) or d (two = 2, engineering shear strain) as 3 x 6."""
    return np.array([[0, 0, 0, 0, x15, -two * x22], [-x22, x22, 0, x15, 0, 0], [x31, x31, x33, 0, 0, 0]], float)


def photoelastic(p11, p12, p13, p14, p31, p33, p41, p44):
    return np.array([[p11, p12, p13, p14, 0, 0], [p12, p11, p13, -p14, 0, 0], [p31, p31, p33, 0, 0, 0],
                     [p41, -p41, 0, p44, 0, 0], [0, 0, 0, 0, p44, p41], [0, 0, 0, 0, p14, (p11 - p12) / 2]], float)


def difference(p, d):
    """Unclamped minus clamped r (pm/V), full contraction over tensor indices (no reduced formulas)."""
    P, D = photoelastic(*p), piezo(*d, 2)
    pt, dt = np.zeros((3,) * 4), np.zeros((3,) * 3)
    for I, (i, j) in enumerate(VOIGT):
        for a, b in {(i, j), (j, i)}:
            for K, (k, l) in enumerate(VOIGT):
                for m, n in {(k, l), (l, k)}:
                    pt[a, b, m, n] = P[I, K]
            for q in range(3):
                dt[q, a, b] = D[q, I] / (1 if i == j else 2)
    r = np.einsum('ijkl,mkl->ijm', pt, dt)
    return {'r13': r[0, 0, 2], 'r22': r[1, 1, 1], 'r33': r[2, 2, 2], 'r51': r[0, 2, 0]}


def r51():
    # p11 p12 p13 p14 p31 p33 p41 p44; IRE 1949 axes (rows p_pe--052..066 even, 036..043, 044..051)
    A = np.array([-.021, .060, .172, -.052, .141, .118, -.109, .121])
    sA = np.array([.018, .019, .029, .007, .017, .020, .017, .019])
    P = {'Andrushchak': A, 'Avakyants': [-.026, .090, .133, -.075, .179, .071, -.151, .146],
         'Coquin': [-.02, .08, .13, -.08, .17, .07, -.15, .12]}
    ogi = piezo(3.65, 2.39, .31, 1.72, 1) @ np.linalg.inv(stiffness(199.5, 55.27, 67.67, 8.7, 235.2, 59.48)) * 1e3
    # d15 d22 d31 d33 in pC/N
    DD = {'Andrushchak': (66.6, 20.1, -.57, 6.9), 'Smith-Welsh': (69.2, 20.8, -.85, 6.0),
          'Takizawa': (77.1, 21.2, -.74, 10.5), 'Ogi e*s': (ogi[0, 4], ogi[1, 1], ogi[2, 0], ogi[2, 2])}
    print('1. d from Ogi e and C (pC/N) with C14 as tabulated, and with its sign reversed; measured d15 66.6 to 77.1, d22 20.1 to 21.2')
    for s in (1, -1):
        d = piezo(3.65, 2.39, .31, 1.72, 1) @ np.linalg.inv(stiffness(199.5, 55.27, 67.67, s * 8.7, 235.2, 59.48)) * 1e3
        print(f'   C14 {s * 8.7:5.1f}: d15 {d[0, 4]:.1f} d22 {d[1, 1]:.1f}')
    print('2. unclamped minus clamped (pm/V) and clamped r51 from unclamped 31.1, 32, 33.2')
    lo = []
    for pn, p in P.items():
        for dn, d in DD.items():
            q = difference(p, d)
            c = [x - q['r51'] for x in (31.1, 32.0, 33.2)]
            lo += c
            print(f'   p {pn:12s} d {dn:12s}', {k: round(float(v), 2) for k, v in q.items()}, 'clamped r51', [round(float(x), 1) for x in c])
    print(f'   clamped r51 over all combinations: {min(lo):.1f} to {max(lo):.1f}')
    print('3. sign test, Andrushchak p and d: measured r22 difference 2.6 (one sample, Abarkan) and 3.4 (Weis and Gaylord)')
    for s14, s41 in ((1, 1), (-1, -1), (-1, 1), (1, -1)):
        q = difference(A * [1, 1, 1, s14, 1, 1, s41, 1], DD['Andrushchak'])
        print(f"   p14 {-.052 * s14:+.3f} p41 {-.109 * s41:+.3f}: r22 difference {q['r22']:+.2f}, clamped r51 from 31.1: {31.1 - q['r51']:.1f}")
    rng = np.random.default_rng(0)
    m = [31.1 + 1.8 * rng.standard_normal() - difference(A + sA * rng.standard_normal(8), DD['Andrushchak'])['r51'] for _ in range(4000)]
    print(f'4. Andrushchak, stated uncertainties of p and r propagated (seed 0, 4000 draws, d exact): clamped r51 {np.mean(m):.1f} +- {np.std(m):.1f}')
    print(f'5. r51 unclamped needed for a clamped value of 28: {28 + min(difference(p, d)["r51"] for p in P.values() for d in DD.values()):.1f} or more; measured 31.1 to 33.2')
    print(f'6. rotation term, upper bound (ne^-2 - no^-2)/2 * d15 = {(2.2034**-2 - 2.2865**-2) / 2 * 77.1:.2f} pm/V, not included')


RUNNER = r'''
import { readFileSync } from 'node:fs';
import { parseYaml } from '@amp/spec';
import { prepareRun, runStudy } from '../src/index.ts';
const [id, shift] = process.argv.slice(2);
const spec = parseYaml(readFileSync(new URL(`../../../sims/${id}.yaml`, import.meta.url), 'utf8')).data as any;
if (shift) spec.params.f_shift.value = Number(shift);
const t0 = performance.now();
const sol = await runStudy(await prepareRun(spec, {}));
const scalars = Object.fromEntries(Object.entries(sol.scalars).map(([k, v]: any) => [k, v.value]));
console.log(JSON.stringify({ id, dof: sol.stats.dof, seconds: (performance.now() - t0) / 1000, scalars }));
'''


def te1(C11, rho=4628.0, t=500e-9):
    return float(np.sqrt(C11 * 1e9 / rho) / (2 * t))


def sims(scratch):
    trees = {}
    for name in ('present', 'draft'):
        tree = trees[name] = scratch / name
        tree.mkdir(parents=True)
        for d in ('packages', 'sims', 'eval', 'apps/web/src/lib'):
            shutil.copytree(REPO / d, tree / d, symlinks=True)
        (tree / 'materials').mkdir()
        for f in (REPO / 'materials').glob('*.yaml'):
            shutil.copy(f, tree / 'materials')
        (tree / 'node_modules').symlink_to(REPO / 'node_modules')
        shutil.copy(REPO / 'package.json', tree)
        shutil.copy(REPO / 'apps/web/package.json', tree / 'apps/web')
        (tree / 'apps/web/node_modules').symlink_to(REPO / 'apps/web/node_modules')
        (tree / 'packages/physics/scripts/effect-run.ts').write_text(RUNNER)
    shutil.copy(REPO / 'DevLog/research/materials-atlas/drafts/linbo3-congruent.yaml', trees['draft'] / 'materials/linbo3-congruent.yaml')
    node = ['/usr/bin/time', '-l', 'nice', '-n', '10', 'node', '--max-old-space-size=1536']
    out = {}

    def call(name, key, args):
        p = subprocess.run(node + args, cwd=trees[name], capture_output=True, text=True, timeout=600)
        rss = [int(l.split()[0]) / 2**30 for l in p.stderr.splitlines() if 'maximum resident' in l]
        print(f'{key} {name}: exit {p.returncode}, peak {rss[0] if rss else float("nan"):.2f} GB', flush=True)
        if not p.stdout.strip():
            print(p.stderr[-800:])
        return p.stdout

    for s in SIMS:
        runs = [('present', 'present', []), ('draft', 'draft', [])]
        if s == 'ln-fbar-2d':
            runs += [('draft, search moved', 'draft', [str(te1(199.5))]), ('present, search at 6.689 GHz', 'present', ['6.689e9'])]
        for label, name, extra in runs:
            out[f'{s} | {label}'] = json.loads(call(name, s, ['packages/physics/scripts/effect-run.ts', s, *extra]).splitlines()[-1])
    for c in CASES:
        for name in trees:
            r = json.loads(call(name, c, ['packages/eval/src/cli.ts', '--case', c, '--json', '--no-log', '--fields', 'ts', '--max-mem', '1536']))
            out[f'{c} | {name}'] = {'exit': r['exit'], 'status': r['results'][0]['status'],
                                   'targets': [[t['target'], t.get('value'), t['status']] for t in r['results'][0]['targets']]}
    (scratch / 'effect.json').write_text(json.dumps(out, indent=1))
    print('written effect.json')


if __name__ == '__main__':
    r51() if sys.argv[1] == 'r51' else sims(Path(sys.argv[2]))
