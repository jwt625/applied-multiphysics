# Values for the comparison with the paper, taken from the frozen RESULTS.json and from the stored runs. Written after the
# freeze; solves nothing. Writes COMPARISON.json, which the evaluation case reads (targets: run, then "name unit").
# Usage: uv run python compare.py
import json
from pathlib import Path

here = Path(__file__).parent
main = json.loads((here / "RESULTS.json").read_text())["runs"]["main"]
runs = {}
for f in ("main", "checks", "vary", "range"):
    for line in (here / f"results/{f}.jsonl").read_text().splitlines():
        d = json.loads(line)
        if "dP_pW" in d:
            runs[d["id"]] = d


def at(d, ms):
    t, p = d["t_ms"], d["dP_pW"]
    i = next(i for i in range(len(t) - 1) if t[i] <= ms <= t[i + 1])
    return p[i] + (p[i + 1] - p[i]) * (ms - t[i]) / (t[i + 1] - t[i])


def area(d):  # fJ
    t, p = d["t_ms"], d["dP_pW"]
    return sum((t[i + 1] - t[i]) * (p[i] + p[i + 1]) / 2 for i in range(len(t) - 1))


slow = {}
for k, chip in runs.items():
    a = runs.get(k.replace("chip", "absorber"))
    if "chip" in k and a:
        slow[k.replace(" chip", "").strip(" |")] = {
            "ratio of peaks": chip["peak_pW"] / a["peak_pW"],
            "slow part, chip over absorber at 2 ms": at(chip, 2) / at(a, 2),
            "peak of the chip hit over its slow part at 1 ms": chip["peak_pW"] / at(chip, 1),
        }
published = {"ratio 1": [0.043, 0.012, 0.35], "absorber peak pW": [130, 3, None]}
targets = {"printed": {"ratio 1": main["n5_ratio"], "absorber peak pW": main["n10_absorber_pW"]}}
out = {
    "note": "computed values of the frozen main run; published: value, reading error, relative limit (none: report only)",
    "targets": targets,
    "published": published,
    "relative_error": {k: targets["printed"][k] / v[0] - 1 for k, v in published.items()},
    "after_comparison": {
        "slow": slow,
        "heat from the feedback layer in 20 ms, fJ": {k: area(runs[k]) for k in ("printed absorber", "printed chip")},
    },
}
(here / "COMPARISON.json").write_text(json.dumps(out, indent=1) + "\n")
for k, v in published.items():
    print(f"{k}: published {v[0]}, ours {targets['printed'][k]:.4g}, factor {targets['printed'][k] / v[0]:.4g}, error {100 * out['relative_error'][k]:.4g} %")
for k, v in slow.items():
    print(f"{k:28s}", *(f"{x:9.3f}" for x in v.values()))
print(out["after_comparison"]["heat from the feedback layer in 20 ms, fJ"])
