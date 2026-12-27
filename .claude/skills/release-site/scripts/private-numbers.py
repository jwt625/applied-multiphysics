# SPDX-License-Identifier: GPL-3.0-or-later
"""Do files that will be published hold numbers of the private material tables?
Compares values, not names. Prints file, line and property only, never a number.

Usage: uv run --no-project python .claude/skills/release-site/scripts/private-numbers.py <repo> [--root DIR] [--list files.txt] [path ...]
  <repo>   holds materials-private/ (git-ignored, on this machine only) and materials/ (observations)
  --root   folder that relative paths belong to (default: <repo>)
  --list   file with one relative path per line
  path     file or folder (a built site: its data/materials folder)
Exit code: 0 nothing found, 1 something found, 2 nothing could be compared.

A number counts as private when, after a change of unit and rounded to the digits it is written with, it equals a private
value, a limit of its uncertainty, a stored curve point the difference of two points or the change between two named temperatures, the property is named in the same line
or in the entry around it, and no public row of the same property gives the same number
(in a file named after the private material: no public row of that material). Ids of private rows count too.
Not found: numbers written as words, sums or means of private values, a private number that a public row also has, one digit.
A hit can be chance (two digits agree easily): look at the line in the private table before you call it a leak."""
import argparse, csv, json, math, re, sys
from pathlib import Path

# property -> (words that name it, factors from the unit as written to the unit of the tables)
SCALE = {
    'alpha': (r'\balpha\b|\bCTE\b|expansion|ppm/K', (1, 1e-6, 1e-7)),
    'n': (r'\bn\b|refractive|\bindex\b', (1,)),
    'cp': (r'\bcp\b|heat capacity|specific heat', (1, 1e3)),
    'eps_r': (r'\beps(_r|ilon\w*)?\b|permittivity|dielectric constant', (1,)),
    'tan_delta': (r'tan_?delta|\bloss tangent|\btan\b|dissipation', (1, 1e-2, 1e-3, 1e-4, 1e-5, 1e-6)),
    'E_bd': (r'\bE_bd\b|breakdown|dielectric strength|kV/|MV/', (1, 1e5, 1e6, 1e8)),
    'rho': (r'\brho\b|\bdensity\b', (1, 1e3)),
    'k': (r'\bk\b|\bk_|conductivity|W/\(?m', (1, 1e2)),
    'E': (r'\bE\b|Young|elastic modulus|modulus of elasticity', (1, 1e9, 1e6, 1e10, 1e3)),
    'G': (r'\bG\b|shear modulus|rigidity', (1, 1e9, 1e6, 1e10, 1e3)),
    'nu': (r'\bnu\b|Poisson', (1,)),
}
SILICA = re.compile(r'silica|si-?o2|sio#|oxide|quartz|heraeus|suprasil|\bglass\b', re.I)
STRICT = re.compile(r'silica|si-?o2|sio#|heraeus|suprasil', re.I)
NUM = re.compile(r'(?<![\w.])[-+\u2212]?(\d+(?:\.\d+)?|\.\d+)(?:[eE]([-+]?\d+)|\s*(?:x|\*|\u00d7)\s*10\^?\{?([-\u2212+]?\d+)\}?)?(?![\w]*\d)')
KEY = re.compile(r'^(\s*)([A-Za-z_]\w*):')
TEXT = {'.yaml', '.yml', '.csv', '.json', '.md', '.ts', '.js', '.mjs', '.svelte', '.html', '.txt', '.svg', '.css', '.py'}


def nums(text):
    """(value, half a unit of the last digit, significant digits) of every number in a text"""
    for m in NUM.finditer(text or ''):
        mant, exp = m.group(1), int((m.group(2) or m.group(3) or '0').replace('\u2212', '-'))
        v = float(mant) * 10.0 ** exp
        if v:
            yield v, 0.5 * 10.0 ** (exp - len(mant.partition('.')[2])), len(mant.replace('.', '').lstrip('0'))


def rows(folder):
    for f in sorted(folder.glob('*.csv')):
        if not f.name.endswith('.sources.csv'):
            with f.open(newline='') as h:
                yield from csv.DictReader(h)


def values(folder, public, only=None):
    out, ids = {}, set()
    for r in rows(folder):
        if only and not any(r['material_id'].endswith(m) for m in only): continue
        if public and not SILICA.search(f"{r['material_id']} {r['form']} {r['process']}"):
            continue
        p = r['property']
        ids.add(r['obs_id'])
        got = out.setdefault(p, set())
        base = [v for v, _, _ in nums(r['value'])]
        got.update(base)
        for v, _, _ in nums(r['uncertainty']):
            got.add(v)
            if public: continue  # a limit counts as public only when it is written there
            got.update(x for b in base for x in (abs(b - v), b + v))
            if '%' in r['uncertainty']:
                got.update(x for b in base for x in (b * (1 - v / 100), b * (1 + v / 100)))
        for name in {r['curve'], r['obs_id'] + '.csv'} - {'', None}:
            c = folder / 'curves' / Path(name).name
            c = c if c.suffix else c.with_suffix('.csv')
            if c.is_file():
                y, x = [], []
                for line in c.read_text().splitlines()[1:]:
                    try: b, d = map(float, line.split(',')[:2]); x.append(b); y.append(d)
                    except (ValueError, IndexError): pass
                got.update(abs(v) for v in y)
                if not public and c.read_text().startswith('T_K'): CURVES.setdefault(p, []).append([(a - 273.15, b) for a, b in zip(x, y)])
                if y and not public and len(y) < 40: got.update(abs(a - b) for a in y for b in y)
    return {p: {abs(v) for v in s if v} for p, s in out.items()}, ids


def same(v, half, digits, wanted, scales):
    for s in scales:
        for w in wanted:
            if abs(v * s - w) <= half * s * (1 + 1e-9) + 1e-12 * abs(w):
                return True
    return False


CURVES = {}  # property -> private curves over temperature [(degC, value)]


def change(text, prop):
    """does the text give the change of a private curve between two temperatures that it names?"""
    if prop not in CURVES or not re.search(r'chang|differ|varies|rises|falls', text): return False
    ns = list(nums(text))
    for c in CURVES[prop]:
        def at(t):
            for off in (0, -273.15):
                t2 = t + off
                for (a, x), (b, y) in zip(c, c[1:]):
                    if a - 0.2 <= t2 <= b + 0.2: return x + (y - x) * (t2 - a) / (b - a)
        ys = [y for y in (at(v) for v, _, d in ns if d >= 2) if y is not None]
        if any(a != b and abs(abs(a - b) - v) <= h * 1.3 for a in ys for b in ys for v, h, _ in ns if v < 1): return True
    return False


def hit(text, prop, priv, pub):
    if change(text, prop): return True
    for v, half, digits in nums(text):
        if digits < 2 and not (half < 0.01 and re.search(r'chang|differ|varies|\bby\b', text)): continue
        s = SCALE.get(prop, ('', (1,)))[1]
        if same(v, half, digits, priv[prop], s) and not same(v, half, digits, pub.get(prop, ()), s):
            return True
    return False


def scan_json(o, priv, pub, prop=None, at='', silica=False):
    if isinstance(o, dict):
        p = o.get('prop') or o.get('property') or prop
        for k, v in o.items():
            yield from scan_json(v, priv, pub, k if k in priv else p, f'{at}/{k}', silica or bool(SILICA.search(str(o.get('id', '')) + str(o.get('name', '')) + str(o.get('material', '')))))
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from scan_json(v, priv, pub, prop, f'{at}/{i}', silica)
    elif silica and isinstance(o, (int, float, str)) and not isinstance(o, bool):
        t = repr(o) if not isinstance(o, str) else o
        for p in priv:
            if (p == prop or (isinstance(o, str) and re.search(SCALE.get(p, (re.escape(p),))[0], t))) and hit(t, p, priv, pub): yield at, p


def scan_text(path, text, priv, pub):
    named = bool(SILICA.search(path.name))
    stack = []
    head = text.split('\n', 1)[0].split(',') if path.suffix == '.csv' else []
    col = head.index('property') if 'property' in head else -1
    lines = text.splitlines()
    for i, line in enumerate(lines, 1):
        if col >= 0:
            c = next(csv.reader([line]), [])
            p = c[col] if len(c) > col else ''
            if p in priv and (named or STRICT.search(line)) and hit(line, p, priv, pub): yield i, p
            continue
        m = KEY.match(line)
        if m:
            while stack and stack[-1][0] >= len(m.group(1)): stack.pop()
            stack.append((len(m.group(1)), m.group(2)))
        near = named or STRICT.search('\n'.join(lines[max(0, i - 4):i + 2]))
        if not near: continue
        inside = {k for _, k in stack} if path.suffix in ('.yaml', '.yml') else set()
        # long lines (minified code, built pages): only the words around each number
        parts = [line] if len(line) < 1500 else [line[max(0, m.start() - 80):m.end() + 40] for m in NUM.finditer(line) if SILICA.search(line[max(0, m.start() - 300):m.end() + 100])]
        for p in priv:
            word = re.compile(SCALE.get(p, (re.escape(p),))[0])
            if any((p in inside or word.search(t)) and hit(t, p, priv, pub) for t in parts): yield i, p


def main():
    a = argparse.ArgumentParser(); a.add_argument('repo', type=Path); a.add_argument('--root', type=Path); a.add_argument('--list', type=Path); a.add_argument('paths', nargs='*')
    a = a.parse_args(); root = a.root or a.repo
    folder = a.repo / 'materials-private/observations'
    if not folder.is_dir(): print('no private tables here: nothing compared'); return 2
    priv, ids = values(folder, False)
    pub, pub_ids = values(a.repo / 'materials/observations', True)
    mats = {i.split('--', 1)[0] for i in ids}
    own, _ = values(a.repo / 'materials/observations', True, mats)
    ids -= pub_ids
    wanted = [l.strip() for l in a.list.read_text().splitlines() if l.strip()] if a.list else []
    files = []
    for p in [*wanted, *a.paths]:
        q = root / p
        if q.is_dir(): files += [x for x in q.rglob('*') if x.is_file()]
        elif q.is_file(): files.append(q)
        else: print(f'{p}: not found'); return 2
    n = found = 0
    short = {i.split('--', 1)[1] for i in ids if '--' in i}
    for f in sorted(set(files)):
        if f.suffix not in TEXT: continue
        n += 1
        text = f.read_text(errors='replace')
        out = []
        mine = any(m in f.name for m in mats)
        known = own if mine else pub  # a file on the private material itself: only its own public rows excuse a number
        if f.suffix == '.json':
            try: out = [(f'at {w}', p) for w, p in scan_json(json.loads(text), priv, known)]
            except ValueError: pass
        else: out = [(f'{i}', p) for i, p in scan_text(f, text, priv, known)]
        for i, line in enumerate(text.splitlines(), 1):
            if any(x in line for x in ids) or (mine and any(re.search(rf'(?<![\w-]){re.escape(x)}(?!\d)', line) for x in short)): out.append((f'{i}', 'id of a private row'))
        name = f.relative_to(root) if f.is_relative_to(root) else f
        for w, p in out: print(f'{name}:{w} {p}')
        found += len(out)
    print(f'{n} files compared with {sum(map(len, priv.values()))} private numbers of {len(priv)} properties: {found} places to look at')
    return 1 if found else 0 if n and priv else 2


sys.exit(main())
