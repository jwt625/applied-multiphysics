"""devices.csv and stats.json from results-sibling-engine.json. From this folder:
node -e "import('./devices.mjs').then(m=>console.log(JSON.stringify(m.DEVICES)))" | uv run --offline --project ../../../../../../validation python analyze.py"""
import csv, json, sys
from pathlib import Path
import numpy as np
H = Path(__file__).parent; SIB = H.parents[5] / "eo-modulator-atlas"
dev = json.load(sys.stdin); res = json.loads((H / "results-sibling-engine.json").read_text())
db = {}
for r in csv.DictReader(open(SIB / "data/devices.csv")): db.setdefault(r["paper_id"], r)
FE = {"he2019": (600, 180), "xu2020": (600, 300), "wang2018": (700, 400), "chen2023a": (600, 200)}
OURS = {"pan2021": 4.221, "arabjuneghani2022 gap 10": 4.023, "xu2020 7.5 mm": 2.903, "xu2020 13 mm": 2.903}
A, B = 28.14, 1.106                                   # r33 = A + B / lambda^2 through 30.9 (633 nm) and 28.6 (1550 nm), Takizawa figures; judgement
sell = lambda l: np.sqrt(1 + 2.9804 * l * l / (l * l - .02047) + .5981 * l * l / (l * l - .0666) + 8.9543 * l * l / (l * l - 416.08))
rows = []
for d in dev:
    r = res[d.get("same", d["id"])]; p = d["id"].split()[0]; f = r["free1550"]; c = r.get("configured", {}); l = f["wl"] / 1000
    ghz = (d["f"] or 0) >= 1e8; s = r["clamped1550" if ghz else "free1550"]["vpil"]; r33 = 28.0 if ghz else 28.4
    film, etch = FE.get(p) or (db[p]["eo_film_thickness_nm"], db[p]["etch_depth_nm"] or 0)
    lim = l * 1e-6 * d["gap"] * 1e-6 / (2 * sell(l) ** 3 * r33 * 1e-12) * 100 * (2 if d.get("perArm") else 1)
    rows.append(dict(device=d["id"], paper=p, quality=d["q"], cut="x", film_nm=film, etch_nm=etch, gap_um=d["gap"], electrodes=d["el"], cover=d["clad"], wavelength_nm=f["wl"], drive_Hz="N/A" if d["f"] is None else d["f"],
        definition="one arm" if d.get("perArm") else "push-pull, signal to ground, one arm length", measured_Vcm=d["meas"], sim_by="this repo and sibling" if d["id"] in OURS else "sibling engine", sim_this_repo_Vcm=OURS.get(d["id"], ""),
        sim_as_configured_Vcm=round(c["vpil"], 3) if "vpil" in c else "", sim_clamped_r33_30p8_Vcm=round(r["clamped633"]["vpil"], 3), basis_set="clamped 28.0, 44.3/27.9" if ghz else "free 28.4, 85.2/28.7",
        factor_30p8_to_basis=round(s / r["clamped633"]["vpil"], 3), sim_basis_Vcm=round(s, 3), excess_basis_pct=round(100 * (s / d["meas"] - 1), 1), excess_r33_30p8_pct=round(100 * (r["clamped633"]["vpil"] / d["meas"] - 1), 1),
        excess_r33_of_wavelength_pct=round(100 * (s * 28.6 / (A + B / l**2) / d["meas"] - 1), 1), overlap_needed=round(lim / d["meas"], 2), overlap_simulated=round(lim / s, 2), note=d.get("note", "")))
with open(H / "devices.csv", "w", newline="") as fh: w = csv.DictWriter(fh, rows[0].keys()); w.writeheader(); w.writerows(rows)
rng = np.random.default_rng(1)
def per_paper(rs, k): return {p: float(np.median([r[k] for r in rs if r["paper"] == p])) for p in dict.fromkeys(r["paper"] for r in rs)}
def summary(rs, k):
    v = np.array(list(per_paper(rs, k).values())); b = [np.median(rng.choice(v, len(v))) for _ in range(20000)]
    return dict(papers=len(v), rows=len(rs), min=round(v.min(), 1), max=round(v.max(), 1), median=round(float(np.median(v)), 1), quartiles=[round(float(q), 1) for q in np.percentile(v, [25, 75])], median_95pct=[round(float(q), 1) for q in np.percentile(b, [2.5, 97.5])], sd=round(float(v.std(ddof=1)), 1), positive=int((v > 0).sum()))
use = [r for r in rows if r["quality"] != "C" and r["device"] != "zhang2022 (1 GHz)"]; a = [r for r in use if r["quality"] == "A"]; tel = [r for r in a if r["wavelength_nm"] > 1200]
out = {n: {k: summary(rs, k) for k in ("excess_basis_pct", "excess_r33_30p8_pct", "excess_r33_of_wavelength_pct")} for n, rs in (("A and B", use), ("A", a), ("A, infrared", tel))}
rank = lambda x: np.argsort(np.argsort(x)) if len(set(x)) == len(x) else np.array([np.mean(np.flatnonzero(np.sort(x) == q)) for q in x])
def spear(rs, key):
    pp = {}
    for r in rs:
        if r[key] not in ("N/A", ""): pp.setdefault(r["paper"], []).append((float(r[key]), r["excess_basis_pct"]))
    m = np.array([np.median(v, axis=0) for v in pp.values()]); c = lambda x, y: np.corrcoef(rank(x), rank(y))[0, 1]; rho = c(m[:, 0], m[:, 1])
    return dict(papers=len(m), rho=round(float(rho), 2), p=round(float(np.mean([abs(c(m[:, 0], rng.permutation(m[:, 1]))) >= abs(rho) - 1e-12 for _ in range(5000)])), 2))
out["rank correlation of excess (A, one point per paper)"] = {k: spear(a, k) for k in ("gap_um", "drive_Hz", "wavelength_nm", "film_nm", "overlap_simulated")}
for k, g in (("cover", lambda r: "air" if r["cover"] == "air" else "oxide"), ("electrodes", lambda r: "on oxide" if "oxide" in r["electrodes"] else "on film")):
    out[f"by {k} (A)"] = {n: summary([r for r in a if g(r) == n], "excess_basis_pct") for n in sorted({g(r) for r in a})}
(H / "stats.json").write_text(json.dumps(out, indent=1) + "\n"); print(json.dumps(out, indent=None)); print({p: v for p, v in per_paper(use, "excess_basis_pct").items()})
