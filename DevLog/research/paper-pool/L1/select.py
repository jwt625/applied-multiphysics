"""Candidate list and seeded draw for block L1. Read only on the sibling repo.
Run from the repo root: uv run --no-project python -I DevLog/research/paper-pool/L1/select.py [--list]"""
import json, random, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
POOL = HERE.parent
REFS = POOL.parents[3] / "photonics-atlas" / "references"
SEED = 20261226
I = re.I
LASER = re.compile(r"\blas(?:er|ers|ing)\b|vcsel|\bsoas?\b|semiconductor optical amplifier|optical amplifier|waveguide amplifier", I)
DET = re.compile(r"photo-?detect|photo-?diode|photo-?receiver|avalanche|\bapds?\b|\bdetectors?\b|\bspads?\b", I)
NOT = re.compile(r"review|tutorial|roadmap|progress|perspective|overview|theor|simulat|design|numerical|model|analysis of|history|prospects|recent advances", I)
PROP = re.compile(r"threshold|current[- –]voltage|\bI[-–]V\b|thermal (?:resistance|impedance)|bandwidth|dark[- ]current|responsivity|absorption|breakdown|capacitance|series resistance|saturation (?:output )?power|small[- ]signal gain|output power|slope efficienc|wall[- ]?plug|characteristic temperature", I)
EXP = re.compile(r"measur|demonstrat|experiment|fabricat|exhibit|achiev|obtain|report", I)
STR = re.compile(r"layer|quantum[- ](?:well|dot)|\bmesa|junction|p-?i-?n\b|cavity|ridge|waveguide|diameter|width|thick|membrane|aperture", I)

pool_doi, pool_ay = set(), set()
for f in POOL.glob("*/*.yaml"):
    if f.parent == HERE:
        continue
    m = re.search(r"\bdoi:\s*[\"']?(10\.[^\s,\"'}]+)", f.read_text(), I)
    if m:
        pool_doi.add(m[1].lower())
    pool_ay.add(re.match(r"[a-z]+\d{4}", f.stem)[0] if re.match(r"[a-z]+\d{4}", f.stem) else f.stem)
rights = (POOL / "RIGHTS.md").read_text()
pool_doi |= {d.lower().rstrip(".") for d in re.findall(r"doi\.org/(10\.[^\s|)]+)", rights)}
pool_ay |= set(re.findall(r"/([a-z]+\d{4})", rights))

n = dict(folders=0, readable=0, laser=0, detector=0, dropped_type=0, dropped_abstract=0, dropped_pool=0)
cand = {"laser": [], "detector": []}
for d in sorted(p for p in REFS.iterdir() if (p / "source.json").exists()):
    n["folders"] += 1
    if not ((d / "text.md").exists() and (d / "source.pdf").exists()):
        continue
    s = json.loads((d / "source.json").read_text())
    if s.get("low_text") or s.get("garbled_text_layer"):
        continue
    n["readable"] += 1
    t = s.get("title") or ""
    a, b = LASER.search(t), DET.search(t)
    if not (a or b):
        continue
    g = "laser" if a and (not b or a.start() < b.start()) else "detector"
    n[g] += 1
    year = int(str(s.get("year") or 0)[:4] or 0) or int(re.search(r"\d{4}", d.name)[0])
    if NOT.search(t) or not 4 <= (s.get("pages") or 0) <= 25 or year < 1980:
        n["dropped_type"] += 1
        continue
    txt = (d / "text.md").read_text(errors="replace").split("<!-- page 1 -->")[-1]
    ab = re.split(r"\n\s*(?:I|1)?\.?\s*INTRODUCTION|References and links", txt, maxsplit=1, flags=I)[0][:3000]
    if not (PROP.search(ab) and EXP.search(ab) and STR.search(ab)):
        n["dropped_abstract"] += 1
        continue
    if (s.get("doi") or "").lower() in pool_doi or re.match(r"[a-z]+\d{4}", d.name + "") and re.match(r"[a-z]+\d{4}", d.name)[0] in pool_ay:
        n["dropped_pool"] += 1
        continue
    cand[g].append((d.name, s.get("doi") or "", t))
print(n, {k: len(v) for k, v in cand.items()})
if "--list" in sys.argv:
    for g, v in cand.items():
        for c in v:
            print(g, *c, sep="\t")
rng = random.Random(SEED)
for g in ("laser", "detector"):
    for c in rng.sample(cand[g], 3):
        print("DRAW", g, *c, sep="\t")
