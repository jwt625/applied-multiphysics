"""Collects results/*.jsonl into RESULTS.json and tables. Run: uv run --no-project python summary.py"""
import json, pathlib
here = pathlib.Path(__file__).parent
load = lambda s: {r["id"]: r for r in map(json.loads, (here / "results" / f"{s}.jsonl").read_text().splitlines())} if (here / "results" / f"{s}.jsonl").exists() else {}
fine2 = load("fine2")
main, levels, thick, start, sliders, vary = map(load, ["main", "levels", "thickness", "start", "sliders", "vary"])
CASES = ["printed-full", "printed-cutout", "ideal-full", "ideal-cutout"]
def q(o):
    """targets of one solve: heat in pW, differences in mK, points in mK"""
    T = o["T"]
    return [o["P"] * 1e12, (T["gpad"] - T["tes"]) * 1e3, (T["absorber"] - T["tes"]) * 1e3] + [None if p is None else p * 1e3 for p in o["points"]]
names = ["heat pW", "pad-TES mK", "abs-TES mK"] + [f"p{i+1} mK" for i in range(6)]
fmt = lambda v: " | ".join("-" if x is None else f"{x:.3f}" for x in v)
out = {"targets": {}, "spread": {}}
print("case |", " | ".join(names))
for c in CASES:
    if c not in main: continue
    m = q(main[c]["main"]); print(c, "|", fmt(m)); print("  face held at 92 mK |", fmt(q(main[c]["fixed"])))
    o = main[c]["main"]; p = o["paths"]
    tes_in = p["ep tes"] + (p["joint"] if p["joint"] is not None else p["ep gpad"] + p["ep att_l"] + p["ep att_r"])
    print(f"  TES mean {o['T']['tes']*1e3:.6f} mK; in {o['P']*1e12:.4f}, bath {(p['bath long_l']+p['bath long_r'])*1e12:.4f}, sum of paths {tes_in*1e12:.4f} pW; iterations {o['notes']}; {o['seconds']:.0f} s, {o['mb']} MB")
    base = levels.get(f"{c} medium"); sp = {}
    if base:
        b = q(base)
        for k, r in [("coarse mesh", levels.get(f"{c} coarse")), ("fine mesh", levels.get(f"{c} fine") or fine2.get(f"{c} fine2")), ("layers 5 um", thick.get(f"{c} D 5")), ("layers 20 um", thick.get(f"{c} D 20"))]:
            if r: d = [None if x is None else x - y for x, y in zip(q(r), b)]; sp[k] = d; print(f"  {k} minus medium |", " | ".join("-" if x is None else f"{x:+.4f}" for x in d))
        s = start.get(f"{c} started from the bath temperature"); co = levels.get(f"{c} coarse")
        if s and co: d = [None if x is None else x - y for x, y in zip(q(s), q(co))]; sp["other start of the iteration, coarse mesh"] = d; print("  other start |", " | ".join("-" if x is None else f"{x:+.1e}" for x in d))
    out["targets"][c] = dict(zip(names, m)); out["spread"][c] = {k: dict(zip(names, v)) for k, v in sp.items()}
print("\nvariations, change against the coarse base run")
for c in CASES:
    b = vary.get(f"{c} | base")
    if not b: continue
    print(c, "base |", fmt(q(b)))
    for k, r in vary.items():
        if k.startswith(c + " |") and not k.endswith("| base"): print("  ", k.split(" | ")[1], "|", " | ".join("-" if x is None else f"{x - y:+.2f}" for x, y in zip(q(r), q(b))))
print("\nslider ends")
for k, r in sliders.items(): print(" ", k, "|", fmt(q(r)), "|", r["notes"], f"{r['seconds']:.0f} s")
out["variations"] = {k: dict(zip(names, q(r))) for k, r in vary.items()}
(here / "RESULTS.json").write_text(json.dumps(out, indent=1) + "\n")
