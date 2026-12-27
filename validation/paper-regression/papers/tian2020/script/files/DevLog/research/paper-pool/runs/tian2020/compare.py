"""Compares the saved spectra with the key values (written after the key was opened). uv run --no-project python <this file>"""
import json, pathlib
H = pathlib.Path(__file__).parent
first, wh = json.loads((H / "first-result.json").read_text()), json.loads((H / "results-withheld.json").read_text())
MAX = [1.35, 1.85, 2.35, 2.85, 3.35, 3.8, 4.2, 4.58]
runs = {"main": first["main"], "paper_table_velocities": first["paper_table_velocities"], "withheld_main_constants (not independent)": wh["main_constants"], "withheld_paper_table (not independent)": wh["paper_table_velocities"]}
def chord(a, b):  # deviation at 3.0145 GHz below the straight line from 1.2 to 4.9 GHz: independent of the chosen mean spacing
    return -(a + (b - a) * (3.0145 - 1.2) / (4.9 - 1.2))
out = {}
for name, r in runs.items():
    for kind in ("engine", "formula"):
        m = r[kind]; d = m["deviation_MHz"]; pp = [o["max_MHz"] - o["min_MHz"] for o in m["oscillations"] if o["to_GHz"] < 3.5]
        near = [min(m["maxima_GHz"], key=lambda x: abs(x - t)) for t in MAX]
        e = [round(n - t, 3) for n, t in zip(near, MAX)]; p = m["range"]["max_MHz"] - m["range"]["min_MHz"]
        out[f"{name} | {kind}"] = {
            "mean_MHz": [17.515, m["mean_MHz"], "context"],
            "maxima_GHz": {"measured": MAX, "simulated": near, "error": e, "within_0.07": sum(abs(x) <= 0.07 for x in e), "pass": all(abs(x) <= 0.07 for x in e)},
            "peak_to_peak_MHz": {"measured": 0.7, "simulated": p, "error": p - 0.7, "pass": abs(p - 0.7) <= 0.15, "all_oscillations_below_3.5": pp, "min_max": m["range"]},
            "deviation_MHz": {k: {"measured": t, "simulated": d[k], "error": d[k] - t, "pass": abs(d[k] - t) <= 2} for k, t in (("1.2", -5.5), ("4.9", -9.5))},
            "post_hoc_chord_MHz": {"measured": chord(-5.5, -9.5), "simulated": chord(d["1.2"], d["4.9"])}}
(H / "comparison.json").write_text(json.dumps(out, indent=1) + "\n")
for k, v in out.items(): print(k, json.dumps(v))
