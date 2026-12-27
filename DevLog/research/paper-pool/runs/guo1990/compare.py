"""Compares the saved first result with the key (written after the key was opened). uv run --no-project python <this file>"""
import csv
import json
import math
import pathlib

H = pathlib.Path(__file__).parent
first = json.loads((H / "first-result.json").read_text())
CONV = {r["case"]: r for r in json.loads((H / "results-convergence.json").read_text())["rows"]}
TOL = 4.0
DISC = dict(zip(range(1, 12), [50.2, 129.9, 204.8, 276.7, 344.6, 407.4, 463.7, 512.8, 555.5, 592.8, 623.2]))
ROD = {1: 134.0, 3: 405.0, 4: 478.6, 5: 547.1, 6: 590.4}


def grade(measured, simulated):
    e = 100 * (simulated / measured - 1)
    return {"measured_kHz": measured, "simulated_kHz": simulated, "error_percent": round(e, 2), "pass": abs(e) <= TOL}


out = {"tolerance_percent": TOL}
disc = [m["f_kHz"] for m in first["disc"]["excited"]]
rod = [m["f_kHz"] for m in first["rod"]["excited"]]
fine_d, fine_r = CONV["disc 72 x 6 x 3"], CONV["rod 10 x 10 x 20"]
thin, bar = first["disc"]["formula_thin_disc_kHz"], first["rod"]["formula_bar_kHz"]
out["disc"] = {n: grade(f, disc[n - 1]) for n, f in DISC.items()}
out["disc_finest_mesh"] = {n: grade(f, fine_d["excited_kHz"][n - 1]) for n, f in DISC.items()}
out["disc_thin_disc_formula"] = {n: grade(f, thin[n - 1]) for n, f in DISC.items()}
out["disc_thickness_mode"] = grade(951.1, first["disc"]["thickness_mode"]["largest_keff_kHz"])
out["disc_thickness_mode_finest_mesh"] = grade(951.1, fine_d["thickness_mode_kHz"])
out["disc_thickness_plate_formula"] = grade(951.1, first["disc"]["formula_plate_short_kHz"])
out["rod_by_mode_number"] = {n: grade(f, rod[n - 1]) for n, f in ROD.items()}
out["rod_finest_mesh"] = {n: grade(f, fine_r["excited_kHz"][n - 1]) for n, f in ROD.items()}
out["rod_strict_order_no_gap"] = {i + 1: grade(f, rod[i]) for i, f in enumerate(ROD.values())}
out["rod_bar_formula_by_overtone_number"] = {n: grade(f, bar[n - 1]) for n, f in ROD.items() if n <= len(bar)}

# after the key: minima of |Z| from the sum over the computed modes, quality factor 75 (check of the rod's modes 2 and 7)
rows = [r for r in csv.DictReader((H / "modes-rod.csv").open()) if r["parity"] == "extensional"]
modes = [(float(r["f_kHz"]), float(r["kappa"])) for r in rows]


def z(f):
    y = 1 + sum(k / (1 - (f / f0) ** 2 + 1j * f / f0 / 75) for f0, k in modes)
    return 1 / (f * abs(y))


fs = [50 + 0.1 * i for i in range(6001)]
v = [z(f) for f in fs]
out["rod_after_key_impedance_minima_kHz"] = [round(fs[i], 1) for i in range(1, len(fs) - 1) if v[i] < v[i - 1] and v[i] <= v[i + 1]]
out["rod_after_key_dip_depth_dB"] = []
mn = [i for i in range(1, len(fs) - 1) if v[i] < v[i - 1] and v[i] <= v[i + 1]]
for a, i in enumerate(mn):
    end = mn[a + 1] if a + 1 < len(mn) else len(fs)
    out["rod_after_key_dip_depth_dB"].append(round(20 * math.log10(max(v[i:end]) / v[i]), 2))
(H / "comparison.json").write_text(json.dumps(out, indent=1) + "\n")
for k, x in out.items():
    if isinstance(x, dict) and "pass" not in x:
        print(k)
        for n, g in x.items():
            print("  ", n, g)
    else:
        print(k, x)
