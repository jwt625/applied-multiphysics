"""Checks behind DRAFT-sio2-effect.md. Run from the repository root:
  nice -n 10 uv run --no-project python DevLog/research/materials-atlas/draft_sio2_effect.py run <new scratch folder> [case ids]
  uv run --no-project python DevLog/research/materials-atlas/draft_sio2_effect.py compare <scratch folder>
`run` copies packages, sims, eval and materials into <scratch>/present, /draft, /bulk_slope and /literals. The draft is in the last three;
`bulk_slope` keeps the draft but lets three simulations read the bulk index slope by its name (malitson_bulk);
`literals` also replaces the oxide numbers typed into the simulations (index at 1.55 um, conductivity). One process at a time.
Nothing in the repository changes."""
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
DRAFTS = REPO / 'DevLog/research/materials-atlas/drafts'
IDS = ['sio2-thermal-oxide', 'fused-silica']
CASES = ['WO-82', 'WO-83', 'WO-86', 'CP-43', 'WO-89', 'PK-09', 'PK-10', 'MEAS-001', 'MEAS-002', 'MEAS-004']
TYPED = ['WO-84', 'PK-11']  # numbers typed into the simulation; only `literals` can change them
SLOPE = {'WO-82': ('tfln-rib-air', 'dispersion: {dndlambda:', 'dispersion: {library: {SiO2: {alternative: malitson_bulk}}, dndlambda:'),
         'WO-83': ('tfln-rib-oxide', 'dispersion: true', 'dispersion: {library: {SiO2: {alternative: malitson_bulk}}}'),
         'CP-43': ('tfln-mzm-eo', 'dispersion: {library: {Air:', 'dispersion: {library: {SiO2: {alternative: malitson_bulk}, Air:')}
OPTICAL = {'WO-82', 'WO-83', 'WO-86', 'CP-43', 'WO-89', 'WO-84', 'PK-11', 'MEAS-001'}
N_OLD = 1.4444232909003691  # library value at 1.55 um before the draft


def tree(scratch, name):
    t = scratch / name
    if t.exists():
        return t
    t.mkdir(parents=True)
    for d in ('packages', 'sims', 'eval'):
        shutil.copytree(REPO / d, t / d, symlinks=True)
    (t / 'materials').mkdir()
    for f in (REPO / 'materials').glob('*.yaml'):
        shutil.copy(f, t / 'materials')
    (t / 'apps/web').mkdir(parents=True)
    shutil.copytree(REPO / 'apps/web/src', t / 'apps/web/src', symlinks=True)
    (t / 'apps/web/node_modules').symlink_to(REPO / 'apps/web/node_modules')
    (t / 'node_modules').symlink_to(REPO / 'node_modules')
    shutil.copy(REPO / 'package.json', t)
    if name != 'present':
        for i in IDS:
            shutil.copy(DRAFTS / f'{i}.yaml', t / 'materials' / f'{i}.yaml')
    if name == 'literals':
        for s in ('si-dc-supermodes', 'waveguide-heater-to'):
            p = t / 'sims' / f'{s}.yaml'
            a = p.read_text()
            b = a.replace(f'n: {N_OLD}', f'n: {N_OLD * 1.004}').replace('k: {value: 1.38,', 'k: {value: 1.36,')
            assert a != b, s
            p.write_text(b)
    if name == 'bulk_slope':
        for s, old, new in SLOPE.values():
            p = t / 'sims' / f'{s}.yaml'
            a = p.read_text()
            assert a.count(old) == 1, s
            p.write_text(a.replace(old, new))
    return t


def run(scratch, ids):
    for c in ids or CASES + TYPED:
        for name in (['present', 'literals'] if c in TYPED else ['present', 'draft'] + ['bulk_slope'] * (c in SLOPE)):
            t, t0 = tree(scratch, name), time.time()
            cmd = ['/usr/bin/time', '-l', 'nice', '-n', '10', 'node', '--no-warnings', '--max-old-space-size=1536', 'packages/eval/src/cli.ts',
                   '--root', str(t), '--case', c, '--json', '--no-log', '--fields', 'ts', '--max-mem', '1536', '--timeout-cap', '300']
            p = subprocess.run(cmd, cwd=t, capture_output=True, text=True, check=False)
            rss = [int(x.split()[0]) / 2**30 for x in p.stderr.splitlines() if 'maximum resident' in x]
            (scratch / f'{c}.{name}.json').write_text(p.stdout or json.dumps({'failed': p.stderr[-2000:]}))
            print(f'{c} {name}: exit {p.returncode}, {time.time() - t0:.0f} s, peak {rss[0] if rss else float("nan"):.2f} GB', flush=True)


def compare(scratch):
    print('| Case | Target | Present | Draft | Change, % | Above limit | Verdict |\n|---|---|---|---|---|---|---|')
    for c, v in [(c, 'literals' if c in TYPED else 'draft') for c in CASES + TYPED] + [(c, 'bulk_slope') for c in SLOPE]:
        a, b = [scratch / f'{c}.{n}.json' for n in ('present', v)]
        if not (a.exists() and b.exists()):
            continue
        a, b = [json.loads(x.read_text())['results'][0] for x in (a, b)]
        lim = 0.1 if c in OPTICAL else 1.0
        if not a['targets'] or a['status'] in ('error', 'timeout') or b['status'] in ('error', 'timeout'):
            print(f'| {c} {v} | (case) | {a["status"]} | {b["status"]} | N/A | N/A | {a.get("reason")} -> {b.get("reason")} |')
        old = {t['target']: t for t in a['targets']}
        for t in b['targets']:
            x, y = old[t['target']].get('value'), t.get('value')
            ok = isinstance(x, (int, float)) and isinstance(y, (int, float)) and x
            d = 100 * (y / x - 1) if ok else float('nan')
            print(f'| {c} {v} | {t["target"]} | {x} | {y} | {d:.3f} | {"yes" if abs(d) > lim else "no"} | {old[t["target"]]["status"]} -> {t["status"]} |')


if __name__ == '__main__':
    d = Path(sys.argv[2]).resolve()
    run(d, sys.argv[3:]) if sys.argv[1] == 'run' else compare(d)
