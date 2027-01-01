# Tables of the follow-up (not blind) from results/*.jsonl; solves nothing. Writes TABLE.json. Usage: uv run --no-project python table.py
import json
from pathlib import Path

here = Path(__file__).parent


def load(name):
    f = here / f"results/{name}.jsonl"
    return {r["id"]: r for r in map(json.loads, f.read_text().splitlines())} if f.exists() else {}


def row(rest, a, c, layer=None):
    i = a["MS"].index(2)
    return {
        "chip_pW": c["peak_pW"], "absorber_pW": a["peak_pW"], "ratio": c["peak_pW"] / a["peak_pW"],
        "slow": c["at_2ms_pW"] / a["at_2ms_pW"], "chip_over_own_slow": c["peak_pW"] / c["at_2ms_pW"],
        "chip_2ms_pW": c["at_2ms_pW"], "absorber_2ms_pW": a["at_2ms_pW"],
        "decay_ms": a["t_1e_ms"], "rise_ms": a["t_peak_ms"], "chip_peak_us": 1e3 * c["t_peak_ms"],
        "returned_absorber": a["returned"], "returned_chip": c["returned"],
        "gold_chip_0.2ms": c["U_gold"][1], "gold_ratio_2ms": c["U_gold"][i] / a["U_gold"][i],
        "G_W_K": rest["G"], "source_mK": 1e3 * rest["T_src"], "P_pW": rest["P_pW"], "sensor_mK": rest["sensor_mK"], "square_mK": rest["square_mK"],
        "absorber_mK": rest["absorber_mK"], "silicon_mK": rest["silicon_mK"],
        "closure": [a["closure"], c["closure"]], "counted": a["counted"], "nodes": a["nodes"],
    }


out, A, B, T, F = {"a": {}, "b": {}, "fine": {}}, load("a"), load("b"), load("b-trials"), load("fine")
for name, src in (("a", A), ("fine", F)):
    for k in src:
        if k.endswith("| rest"):
            j = k[:-7]
            if f"{j} | chip" in src and f"{j} | absorber" in src:
                out[name][j] = row(src[k], src[f"{j} | absorber"], src[f"{j} | chip"])
for k, L in B.items():
    if k.endswith("| layer"):
        j = k[:-8]
        if L["G"] is None:
            out["b"][j] = {kk: v for kk, v in L.items() if kk not in ("id", "at")}
        elif f"{j} | chip" in B:
            t = next(t[:-7] for t in T if t.startswith(f"{j} | G ") and t.endswith("| rest") and abs(T[t]["G"] / L["G"] - 1) < 1e-4)
            out["b"][j] = row(T[f"{t} | rest"], T[f"{t} | absorber"], B[f"{j} | chip"])
(here / "TABLE.json").write_text(json.dumps(out, indent=1) + "\n")
order = lambda j: (" also" in j, 1e9 if j.startswith("ideal") else float(j.split()[0]))
for fam, rows in out.items():
    print(f"\n{fam}: joint | chip pW | absorber pW | ratio | slow | chip/own slow | decay ms | rise ms | returned a, c | gold share 0.2 ms, ratio 2 ms | G W/K | P pW | sensor square absorber silicon mK | closure")
    for j in sorted(rows, key=order):
        r = rows[j]
        if "ratio" not in r:
            print(f"{j:14s} cannot be reached: {r}")
            continue
        print(f"{j:14s} {r['chip_pW']:8.1f} {r['absorber_pW']:7.2f} {r['ratio']:8.2f} {r['slow']:7.3f} {r['chip_over_own_slow']:7.1f} {r['decay_ms'] or float('nan'):6.2f} {r['rise_ms']:6.2f} {r['returned_absorber']:6.3f} {r['returned_chip']:6.3f} {r['gold_chip_0.2ms']:6.3f} {r['gold_ratio_2ms']:6.3f} {r['G_W_K']:.3e} {r['P_pW']:7.0f} {r['sensor_mK']:6.2f} {r['square_mK']:6.2f} {r['absorber_mK']:6.2f} {r['silicon_mK']:6.2f} {r['closure'][0]:+.4f} {r['closure'][1]:+.4f}")
