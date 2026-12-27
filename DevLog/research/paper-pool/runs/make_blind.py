"""Write blind copies of pool records; answers go to a separate key file.

  uv run --no-project --with pyyaml python make_blind.py ID...              new copies
  uv run --no-project --with pyyaml python make_blind.py --check STEM...    scan existing pairs, write nothing
  uv run --no-project --with pyyaml python make_blind.py --compare STEM...  does a pair still equal what its record gives? writes nothing
  --allow NUMBER=REASON   accept one number that is an input or a chance match; the reason is stored in the key file

Kept: geometry with its paragraph, calibration inputs, limits, and the input columns of rows. Left out and stored in the key: what the authors
fitted. A target whose rows have more than two columns must say how many leading columns are inputs (`input_columns: N` in the record, or
`rows [a, b, value]` in the definition); without that the copy is not written.
Text that holds an answer is cut from locators, definitions, notes and other free text. If an answer number is still in the
blind copy (as printed, or in another common unit), nothing is written and the exit code is 1. Existing files are never overwritten.
In a limit, the tolerance itself (6 %, +/- 20 K, 0.15 absolute, or a limit that is one number) is not an answer; every other number is checked.
The mean of a list of values counts as an answer, and so do the numbers the authors fitted.
Also caught in text: 18,171 and 18 171; 3.9 x 10^-4; a range or a pair under a window key whose middle is an answer; an answer rounded to two digits if its
own unit follows (not for lengths, temperatures and %); microstrain; period, wavelength, angular frequency and rpm of a frequency if the unit (and for a
wavelength the word wave) stands there; dB as a ratio; a count in words if the target is a number of something.
Not caught, read by eye: ratios, formulas and words that give a result away; a two-digit answer in another unit; an answer of 1; numbers written as a
page or path ("p. 6.797"), in the citation or in a field name; a bare number in an input column; inputs that contradict each other or the paper; a range that is only nearly centred. A person still has to read every copy.
Words in the input columns of rows are checked ("10.5 to 11.5 GHz"). A limit that treats single points apart ("sign only at", "report only at") is
named as a remark, because it tells that these points are unusual; it does not stop anything.
"""
import sys, re, math, pathlib, yaml

HERE = pathlib.Path(__file__).resolve().parent
KEEP = ('id', 'engine', 'paper', 'physics', 'couplings', 'dimension', 'study', 'geometry_paragraph', 'geometry', 'materials', 'convention', 'boundary_conditions', 'loads',
        'calibration_input', 'main_run', 'identification', 'report_only')
TARGET = ('quantity', 'definition', 'unit', 'basis', 'conditions', 'locator')
NUM = re.compile(r'(?<![\w.])[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?![\d])')
# places and names, not data: page, figure and table numbers, dates, DOI, file paths
PLACE = re.compile(r'\b(?:pp?|figs?|tables?|secs?|sections?|eqs?|pages?|chapter|ref)\b\.?\s*[A-Z]?\d+(?:\.\d+)*[a-z]?(?:\s*(?:-|to|,|and)\s*\d+(?:\.\d+)*[a-z]?)*|\d{4}-\d\d-\d\d|10\.\d{4,}/\S+|\S+/\S*\.\w+', re.I)
CONVERT = {  # source unit in the target -> other forms of the same value
    'degC': [lambda v: v + 273.15, lambda v: v * 1.8 + 32], 'K': [lambda v: v - 273.15, lambda v: v * 1.8],
    'F': [lambda v: (v - 32) / 1.8, lambda v: v / 1.8], 'in': [lambda v: v * 25.4], 'mm': [lambda v: v / 25.4], 'um': [lambda v: v / 25.4],
    'ksi': [lambda v: v * 6.894757], 'psi': [lambda v: v * 6.894757e-3], 'MPa': [lambda v: v / 6.894757], 'GPa': [lambda v: v / 6.894757],
    'deg': [lambda v: v * 0.01745329], 'rad': [lambda v: v / 0.01745329], 'Torr': [lambda v: v * 133.322], 'kbar': [lambda v: v / 10],
    'dB': [lambda v: 10 ** (v / 10), lambda v: 10 ** (v / 20), lambda v: 10 ** (-v / 10), lambda v: 10 ** (-v / 20)], 'cm': [lambda v: v / 2.54], 'm': [lambda v: v / 0.0254],
    'dB/um': [lambda v: v / 4.342945], 'dB/cm': [lambda v: v / 4.342945]}
# the tolerance itself: after +/-, in percent, or named absolute
TOLERANCE = re.compile(r'(?:\+/-|\u00b1)\s*[\d.]+(?:[eE][+-]?\d+)?|(?<![\w.])[\d.]+(?:[eE][+-]?\d+)?\s*(?:%|percent\b)|(?<![\w.])[\d.]+(?:[eE][+-]?\d+)?(?:\s+[^\s\d]+)?\s+absolute\b')
HERTZ = {'Hz': 1.0, 'kHz': 1e3, 'MHz': 1e6, 'GHz': 1e9, 'THz': 1e12}
SECOND = {'s': 1.0, 'ms': 1e-3, 'us': 1e-6, 'ns': 1e-9, 'ps': 1e-12}
METRE = {'m': 1.0, 'cm': 1e-2, 'mm': 1e-3, 'um': 1e-6, 'nm': 1e-9}
WAVE_SPEED = (299792458.0, 343.0)  # light in vacuum; sound in air at 20 C
COMMON = {'', '1', 'N/A', '%', 'K', 'C', 'F', 'degC', 'deg', 'degree', *METRE, 'in', 'h', 's'}  # too common beside an input for the two-digit rule
WORDS = 'two three four five six seven eight nine ten eleven twelve'.split()
FLOAT = r'\d+(?:\.\d+)?(?:[eE][+-]?\d+)?'
THOUSANDS = re.compile(r'(?<![\w.,])\d{1,3}(?:([, ])\d{3})(?:\1\d{3})*(?:\.\d+)?(?![\w,])')
POWER = re.compile(r'(?<![\w.])([+-]?\d+(?:\.\d+)?)\s*(?:x|\*|\u00d7|\u00b7)\s*10\s*(?:\^|\*\*)?\s*\(?([+\-\u2212]?\d+)\)?')
RANGE = re.compile(rf'(?<![\w.])([+-]?{FLOAT})(?![eE.\d])\s*[^\s\d,;.()]*\s*(?:to|\.\.|-|\u2013)\s*([+-]?{FLOAT})(?![\w]*\d)')
WITH_UNIT = re.compile(rf'(?<![\w.])([+-]?{FLOAT})\s*([A-Za-z%][A-Za-z/%0-9^]*)')
WINDOW = re.compile(r'(?:window|range|search|between|interval|band)[^.\[\]]*$', re.I)
SCALES = (1e2, 1e3, 1e4, 1e6, 1e9, 1e12)


def is_rows(v, n=None):
    return isinstance(v, list) and bool(v) and all(isinstance(p, list) and len(p) == (n or len(v[0]) if isinstance(v[0], list) else -1) for p in v)


def axes(t, v):
    """Number of leading columns that are evaluation points."""
    if is_rows(v) and 'input_columns' in t:
        n = t['input_columns']
        if not isinstance(n, int) or not 0 <= n < len(v[0]): raise SystemExit(f"{t.get('quantity')}: input_columns must be 0 to {len(v[0]) - 1}")
        return n
    m = re.search(r'rows \[([^\]]*)\]', str(t.get('definition', '')))
    if m and '...' not in m[1] and is_rows(v) and len(m[1].split(',')) == len(v[0]): return len(v[0]) - 1
    return 1 if is_rows(v, 2) else 0


def undeclared(t, v):
    """Rows of three or more columns that do not say which columns are inputs."""
    if isinstance(v, dict): return any(undeclared(t, x) for x in v.values())
    return isinstance(v, list) and any(isinstance(p, list) and len(p) > 2 for p in v) and 'input_columns' not in t and not axes(t, v)


def limit_text(v, ans):
    """A limit without the numbers that are the tolerance itself."""
    s = str(v)
    if len(numbers(s)) == 1 and not re.search(r'\b(?:of|at|from|around|near|above|below|to|than)\b', s): return ''
    pct = any('%' in unit for *_, unit in ans)  # answers in percent: a percentage in the limit may be the answer
    return TOLERANCE.sub(lambda m: m[0] if pct and re.search(r'%|percent', m[0]) else ' ', s)


def points(v, n):
    if n: return [p[0] if n == 1 else p[:n] for p in v]
    if isinstance(v, dict): return {k: points(x, 1 if is_rows(x, 2) else 0) for k, x in v.items()}
    return 'withheld'


def numbers(v):
    """(value, significant digits, text) of every number in v."""
    if isinstance(v, bool) or v is None: return []
    if isinstance(v, (list, tuple)): return [x for i in v for x in numbers(i)]
    if isinstance(v, dict): return [x for i in v.values() for x in numbers(i)]
    out = []
    for s in NUM.findall(PLACE.sub(' ', str(v)) if isinstance(v, str) else repr(v)):
        out.append((float(s), len(re.sub(r'[eE].*|[+\-.]', '', s).lstrip('0')) or 1, s))
    return out


def own_unit(s):
    """Unit of the value itself: the last entry of a row header, without its leading words."""
    last = str(s).strip('[] ').split(',')[-1].split()
    return last[-1] if last else ''


def units(s):
    s = re.sub(r'\u00b0\s*C\b|\bdeg C\b', 'degC', str(s)).replace('\u00b0F', 'F').replace('\u00b0', 'deg')
    if own_unit(s) == 'C': s += ' degC'
    return [f'own:{own_unit(s)}'] + [u for u in CONVERT if re.search(rf'(?<![\w/]){re.escape(u)}(?![\w/])', str(s))] + ['%'] * ('%' in str(s))


def answers(targets):
    out = []
    for t in targets or []:
        for f in ('value', 'points'):
            v = t.get(f)
            n = axes(t, v)
            unit = units(t.get('unit', '')) + ['count'] * bool(re.search(r'\bnumber of\b|\bcount\b', str(t.get('quantity', '')), re.I))
            for x, d, s in numbers([p[n:] for p in v] if n else v):
                if x not in (0, 1, -1): out.append((x, d, s, unit))
            if f == 'value' and isinstance(v, list) and len(v) > 1 and not n and all(isinstance(p, (int, float)) for p in v):
                m = sum(v) / len(v)
                out.append((m, 4, f'mean {m:.4g}', unit))
    return out


def same(token, digits, x):
    a, b = abs(token), abs(x)
    if a == 0 or b == 0: return False
    # equal, or the answer rounded to the three or more digits that are printed
    return abs(a - b) <= 1e-6 * b or (digits >= 3 and abs(a - b) <= 0.501 * 10 ** (math.floor(math.log10(a)) - digits + 1))


def hit(tok, ans):
    v, d, _ = tok
    for x, xd, s, unit in ans:
        if same(v, d, x): return f'{s} as printed'
        if xd < 3: continue  # one or two digits match by chance in other units
        for k in SCALES:
            if same(v, d, x * k) or same(v, d, x / k): return f'{s} scaled by a power of ten'
        for u in unit:
            if any(same(v, min(d, 6), f(x)) for f in CONVERT.get(u, ()) if d >= 3): return f'{s} converted from {u}'
    return None


def middle(a, b, ans):
    """A range whose middle is an answer, to a fortieth of its width."""
    mid, half = (a + b) / 2, abs(b - a) / 2
    if not half or half > 0.6 * abs(mid): return None
    for x, xd, s, _ in ans:
        if xd >= 2 and any(abs(abs(mid) - abs(x) * k) <= 0.05 * half + 1e-9 * abs(mid) for k in (1, 1e3, 1e-3)): return f'range centred on {s}'
    return None


def written(text, ans):
    """(token, reason) for answers in a written form that numbers() does not see."""
    if not isinstance(text, str): return []
    t, out = PLACE.sub(' ', text), []
    dig = lambda s: len(re.sub(r'[eE].*|[+\-.]', '', s).lstrip('0')) or 1
    for m in THOUSANDS.finditer(t):
        s = re.sub(r'[, ]', '', m[0])
        out.append((m[0], hit((float(s), max(3, dig(s if '.' in s else s.rstrip('0'))), s), ans)))
    for m in POWER.finditer(t):
        out.append((m[0], hit((float(m[1]) * 10.0 ** int(m[2].replace('\u2212', '-')), dig(m[1]), m[0]), ans)))
    for m in RANGE.finditer(t):
        out.append((m[0], middle(float(m[1]), float(m[2]), ans)))
    for m in WITH_UNIT.finditer(t): out.append((m[0], in_unit(float(m[1]), dig(m[1]), m[2], text, ans)))
    for x, _, s, unit in ans:
        if 'count' in unit and x == int(x) and 2 <= x <= 12:
            out += [(w[0], f'{s} in words') for w in re.finditer(rf'\b{WORDS[int(x) - 2]}\b', t, re.I)]
    return [(a, h) for a, h in out if h]


def in_unit(v, d, u, text, ans):
    for x, xd, s, unit in ans:
        own = next((k[4:] for k in unit if k.startswith('own:')), '')
        if d == 2 and xd > 2 and u == own and own not in COMMON and abs(abs(v) - abs(x)) <= 0.501 * 10 ** (math.floor(math.log10(abs(v))) - 1): return f'{s} rounded'
        if u in ('microstrain', 'ue') and same(v * 1e-6, max(d, 2), x): return f'{s} in microstrain'
        if d < 3 or xd < 3 or own not in HERTZ: continue
        f = abs(x) * HERTZ[own]
        if u == 'rpm' and same(v, d, 60 * f): return f'{s} as turns per minute'
        if u.startswith('rad') and any(same(v, d, 2 * math.pi * f / k) for k in (1, *SCALES)): return f'{s} as angular frequency'
        if u in SECOND and same(v * SECOND[u], d, 1 / f): return f'{s} as period'
        if u in METRE and re.search('wave', text, re.I) and any(same(v * METRE[u], d, c / f) for c in WAVE_SPEED): return f'{s} as wavelength'
    return None


def leaks(v, ans, allow):
    """(token, reason) for every answer in one text or number."""
    out = [(n[2], h) for n in numbers(v) if n[2].lstrip('+-') not in allow and (h := hit(n, ans))]
    return out + [(a, h) for a, h in written(v, ans) if a not in allow and not any(a.startswith(n) or h.split()[0] == g.split()[0] for n, g in out)]


def bad(text, ans, allow):
    return bool(leaks(text, ans, allow))


def redact(v, ans, allow, log, path=''):
    """Cut the bracket, or else the clause, or else the whole text that holds an answer."""
    if isinstance(v, dict): return {k: redact(x, ans, allow, log, f'{path}.{k}') for k, x in v.items()}
    if isinstance(v, list): return [redact(x, ans, allow, log, f'{path}[{i}]') for i, x in enumerate(v)]
    if not isinstance(v, str) or not bad(v, ans, allow): return v
    out = re.sub(r'\s*\(([^()]*)\)', lambda m: '' if bad(m[1], ans, allow) else m[0], v)
    parts = re.split(r'(;\s+|\.\s+(?=[A-Z])|:\s+)', out)
    out = ''.join(p for i, p in enumerate(parts) if i % 2 or not bad(p, ans, allow)).strip(' ;:.')
    log.append({'field': path.strip('.'), 'original': v})
    return out if re.search(r'\w', out) else 'withheld'


def scan(b, ans, allow, path=''):
    if re.search(r'^\.?targets\[\d+\]\.limit$', path): b = limit_text(b, ans)
    if isinstance(b, dict): return [h for k, x in b.items() if (path, k) != ('', 'paper') and k not in ('id', 'prepared') for h in scan(x, ans, allow, f'{path}.{k}')]
    if isinstance(b, list):
        pair = len(b) == 2 and all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in b) and WINDOW.search(path)
        h = middle(*map(float, b), ans) if pair and f'{b[0]} to {b[1]}' not in allow else None
        return ([f'{path.strip(".")}: {b[0]} to {b[1]} ({h})'] if h else []) + [h for i, x in enumerate(b) for h in scan(x, ans, allow, f'{path}[{i}]')]
    return [f'{path.strip(".")}: {a} ({h})' for a, h in leaks(b, ans, allow)]


def cells(rows, ans, allow, path):
    """Answers in the words of input columns; bare numbers there are coordinates."""
    flat = lambda v: [x for i in v for x in flat(i)] if isinstance(v, list) else [x for i in v.values() for x in flat(i)] if isinstance(v, dict) else [v]
    return [f'{path}: {a} ({h})' for x in flat(rows) if isinstance(x, str) for a, h in leaks(x, ans, allow)]


def remarks(b):
    """Limits that treat single points apart."""
    return [f"targets[{i}].limit: '{t['limit']}' singles out points" for i, t in enumerate(b.get('targets') or [])
            if re.search(r'(?:sign|report) only (?:at|for)\b|\d[^;,]*\b(?:sign|report) only', str(t.get('limit', '')))]


def fitted(v):
    """Numbers the authors fitted, two or more digits: they carry the result."""
    return [(x, n, f'fitted {s}', [u for u in units(v) if u != '%']) for x, n, s in numbers(v) if n >= 2 and x not in (0, 1, -1)]


def build(d, allow=()):
    for t in d.get('targets') or []:
        if undeclared(t, t.get('points') or t.get('value')): raise SystemExit(f"{d.get('id')}: {t.get('quantity')}: rows of more than two columns need input_columns")
    ans, log = answers(d.get('targets')) + fitted(d.get('fitted_by_authors')), []
    b = {k: d[k] for k in KEEP if k in d}
    b['missing'] = [{k: m[k] for k in ('input', 'assumption', 'range') if k in m} if isinstance(m, dict) else m for m in d.get('missing') or []]
    b['targets'] = []
    for t in d.get('targets') or []:
        c = {k: t[k] for k in TARGET if k in t}
        v = t['points'] if t.get('points') else t.get('value')
        c['compute_at'] = points(v, axes(t, v))
        c['limit'] = t.get('suggested_tolerance', t.get('limit', 'none in the record'))
        b['targets'].append(c)
    paper = b.pop('paper', None)
    # numeric inputs are not cut: a match there stops the run in scan()
    keep = [(c.pop('compute_at'), c.pop('limit')) for c in b['targets']]
    b = redact(b, ans, allow, log)
    if paper is not None: b = {'id': b.pop('id', None), 'paper': paper, **b}
    key = {'id': d.get('id'), 'targets': d.get('targets'), 'withheld_from_blind_copy': log}
    if d.get('fitted_by_authors'): key['fitted_by_authors'] = d['fitted_by_authors']
    # limits are kept word for word; coordinates come from the record's own columns, so only the limit is scanned
    for c, (_, limit) in zip(b['targets'], keep): c['limit'] = limit
    hits = scan(b, ans, allow) + [h for i, (where, _) in enumerate(keep) for h in cells(where, ans, allow, f'targets[{i}].compute_at')]
    for c, (where, limit) in zip(b['targets'], keep): c.pop('limit'); c.update(compute_at=where, limit=limit)
    if allow: key['numbers_allowed_in_blind_copy'] = dict(allow)
    return b, key, hits


def make(name, root=HERE, allow=()):
    f = list(root.parent.glob(f'*/{name}*.yaml'))
    if len(f) != 1: raise SystemExit(f'{name}: {len(f)} files')
    d, stem, out = yaml.safe_load(f[0].read_text()), f[0].stem, root / 'blind'
    for p in (out / f'{stem}.yaml', out / f'{stem}.key.yaml'):
        if p.exists(): raise SystemExit(f'{p.name}: exists and may hold second-reader edits; not overwritten')
    b, key, hits = build(d, allow)
    if hits: raise SystemExit(f'{stem}: answers left in the blind copy, nothing written\n  ' + '\n  '.join(hits))
    dump = lambda x: yaml.safe_dump(x, sort_keys=False, allow_unicode=True, width=160)
    (out / f'{stem}.yaml').write_text(dump(b))
    (out / f'{stem}.key.yaml').write_text(dump(key))
    return stem, [k for k in d if k not in b], [x['field'] for x in key['withheld_from_blind_copy']]


def check(stem, root=HERE, allow=()):
    b, k = (yaml.safe_load((root / 'blind' / f'{stem}{e}').read_text()) for e in ('.yaml', '.key.yaml'))
    # coordinates that are the key's own input columns are no answers, as in build(); anything else under compute_at is scanned
    ans = answers(k.get('targets')) + fitted(k.get('fitted_by_authors'))
    allow = {**(k.get('numbers_allowed_in_blind_copy') or {}), **dict(allow)}
    hits = []
    for i, (c, x) in enumerate(zip(b.get('targets') or [], k.get('targets') or [])):
        v = x['points'] if x.get('points') else x.get('value')
        if isinstance(v, list) and axes(x, v) and c.get('compute_at') == points(v, axes(x, v)):
            hits += cells(c['compute_at'], ans, allow, f'targets[{i}].compute_at')
            c['compute_at'] = None
    return scan(b, ans, allow) + hits


def compare(stem, root=HERE):
    """Fields in which a pair differs from a fresh copy of its record; notes for the runner are left out."""
    f = list(root.parent.glob(f'*/{stem}.yaml'))
    if len(f) != 1: raise SystemExit(f'{stem}: {len(f)} records')
    b, k = (yaml.safe_load((root / 'blind' / f'{stem}{e}').read_text()) for e in ('.yaml', '.key.yaml'))
    new, key, _ = build(yaml.safe_load(f[0].read_text()), k.get('numbers_allowed_in_blind_copy') or {})

    def walk(a, c, path):
        if type(a) is type(c) and isinstance(a, dict): return [h for x in {**a, **c} for h in (walk(a[x], c[x], f'{path}.{x}') if x in a and x in c else [f'{path}.{x}'])]
        if type(a) is type(c) and isinstance(a, list) and len(a) == len(c): return [h for i, (x, y) in enumerate(zip(a, c)) for h in walk(x, y, f'{path}[{i}]')]
        return [] if a == c else [path]
    own = {x: y for x, y in b.items() if x not in ('runner_rules', 'prepared')}
    return walk(new, own, 'blind') + walk(key['targets'], k.get('targets'), 'key.targets')


if __name__ == '__main__':
    args, allow, only, comp = sys.argv[1:], {}, False, '--compare' in sys.argv
    if comp: args.remove('--compare')
    while '--allow' in args:
        i = args.index('--allow')
        n, _, why = args[i + 1].partition('=')
        if not why: raise SystemExit('--allow needs NUMBER=REASON')
        allow[n] = why
        del args[i:i + 2]
    if '--check' in args: args.remove('--check'); only = True
    fail = False
    for a in args:
        if comp:
            try: h = compare(a)
            except SystemExit as e: h = [f'no fresh copy possible: {e}']
            fail |= bool(h)
            print(a, 'equal' if not h else 'differs from its record:\n  ' + '\n  '.join(h))
        elif only:
            h = check(a, allow=allow); fail |= bool(h)
            print(a, 'ok' if not h else 'answers found:\n  ' + '\n  '.join(h))
            for x in remarks(yaml.safe_load((HERE / 'blind' / f'{a}.yaml').read_text())): print('  remark:', x)
        else:
            stem, dropped, cut = make(a, allow=allow)
            print(stem, 'dropped:', dropped, 'cut:', cut)
    sys.exit(1 if fail else 0)
