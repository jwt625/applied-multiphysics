"""Independent check of the silicon index, dn/dT and thermal rows (2026-12-26).
Run from the repo root: uv run --no-project --with numpy --with scipy --with pyyaml python DevLog/research/materials-atlas/audit_silicon_index.py [folder with rii-*.yml]"""
import csv
import math
import sys
import numpy as np
import yaml
from scipy.interpolate import CubicSpline

R = list(csv.DictReader(open("materials/observations/silicon.csv")))
f5 = {r["property"]: float(r["value"]) for r in R if r["set_id"] == "frey-2006-sellmeier"}
def frey(L, T):
    p = lambda n: sum(f5[f"n_sellmeier_{n}_T{i}"] * T**i for i in range(5))
    return math.sqrt(1 + sum(p(f"S{i}") * L * L / (L * L - p(f"lambda{i}") ** 2) for i in (1, 2, 3)))
def dT(L, T, h=.5):
    return (frey(L, T + h) - frey(L, T - h)) / (2 * h)
def cur(p):
    x = list(csv.reader(open(f"materials/observations/curves/silicon--{p}.csv")))[1:]
    return np.array(x, float)

print("== Frey fit (Table 5) against Tables 2 and 4")
for L, n in cur("n--001"):
    print(f"{L} um 295 K: table {n:.5f} fit {frey(L,295):.5f} diff {frey(L,295)-n:+.1e}")
# Table 2 at 200, 250, 295 K, typed from the page image
T2 = {1.1: (3.52703, 3.53555, 3.54394), 1.2: (3.50610, 3.51437, 3.52253), 1.3: (3.49011, 3.49818, 3.50616), 1.4: (3.47759, 3.48551, 3.49335), 1.5: (3.46760, 3.47540, 3.48314)}
t4 = {T: dict(cur(o)) for T, o in ((295, "dndT--001"), (250, "dndT--002"), (200, "dndT--003"))}
for L, (a, b, c) in T2.items():
    if L == 1.4:
        continue
    print(f"{L} um dn/dT 295 K: Table 4 {t4[295][L]:.3g}, fit {dT(L,295):.4g} ({100*(dT(L,295)/t4[295][L]-1):+.1f}%); 250 K: {t4[250][L]:.3g}, fit {dT(L,250):.4g}; "
          f"mean slope 250-295 K: Table 2 {(c-b)/45:.4g}, Table 4 average {(t4[250][L]+t4[295][L])/2:.4g}, fit {(frey(L,295)-frey(L,250))/45:.4g}")
print("derived rows:", [(L, round(frey(L, 295), 5), f"{dT(L,295):.4g}") for L in (1.31, 1.55)])

print("== default index (Li 1980, taken as air values, converted to vacuum) against others")
Y = yaml.safe_load(open("materials/silicon.yaml"))["properties"]["n"]
tab = CubicSpline(Y["table"]["xs"], Y["table"]["ys"])
def nair(L):  # Ciddor 1996, standard air
    s = 1 / L**2
    return 1 + 1e-8 * (5792105 / (238.0185 - s) + 167917 / (57.362 - s))
A = Y["alternatives"][1]["fit"]["coeffs"]
def li(L, T=293):
    e = sum(c * T**i for i, c in enumerate(A["eps"])); a = sum(c * T**i for i, c in enumerate(A["A"]))
    return math.sqrt(e + a / L**2)
sv = Y["alternatives"][0]["fit"]["coeffs"]
salz = lambda L: math.sqrt(1 + sum(b * L * L / (L * L - c * c) for b, c in zip(sv["B"], sv["C"]))) if sv["C"][0] < 1 else None
print("max |eq22 - table| :", max(abs(li(x) - y) for x, y in zip(Y["table"]["xs"], Y["table"]["ys"])))
ex = {"schinke": dict(map(tuple, cur("n--004"))), "green2008": dict(map(tuple, cur("n--005"))), "green1995": dict(map(tuple, cur("n--006")))}
if len(sys.argv) > 1:
    for k, fn in (("schinke", "rii-schinke"), ("green2008", "rii-green2008"), ("green1995", "rii-green1995")):
        d = yaml.safe_load(open(f"{sys.argv[1]}/{fn}.yml"))["DATA"][0]["data"].split("\n")
        full = {float(p[0]): (float(p[1]), float(p[2]) if len(p) > 2 else 0.) for p in (l.split() for l in d) if len(p) > 1}
        o = {"schinke": ("n--004", "kappa--001"), "green2008": ("n--005", "kappa--002"), "green1995": ("n--006", None)}[k]
        bad = [(x, y, full.get(round(x, 4))) for x, y in cur(o[0]) if abs(full[round(x, 4)][0] - y) > 1e-9]
        badk = [(x, y) for x, y in cur(o[1]) if abs(full[round(x, 4)][1] - y) > 1e-12] if o[1] else []
        print(k, "rows differing from the database file:", bad, badk)
        ex[k] = {a: v[0] for a, v in full.items()}
print("lambda | Li air, Li vacuum | Frey 293 K | Schinke, Green 2008, Green 1995 moved to 293 K with the Frey slope | default(vacuum) minus each, 1e-4; last: as printed (air)-Frey")
for L in (1.20, 1.25, 1.30, 1.31, 1.40, 1.55):
    la = float(tab(L)); lv = la * nair(L); fr = frey(L, 293); s = dT(L, 293)
    o = [ex["schinke"].get(L), ex["green2008"].get(L), ex["green1995"].get(L)]
    o = [None if v is None else v - s * d for v, d in zip(o, (2, 7, 7))]
    print(f"{L:.2f} | {la:.4f} {lv:.4f} | {fr:.4f} | {[None if v is None else round(v,4) for v in o]} | " + " ".join("  n/a" if v is None else f"{(lv-v)*1e4:+.0f}" for v in [fr] + o) + f" | {(la-fr)*1e4:+.0f}")

print("== group index near 1.27 um")
for L in (1.25, 1.27, 1.30, 1.55):
    h = .005
    vac = lambda x: li(x) * nair(x)
    dl, df = (vac(L + h) - vac(L - h)) / (2 * h), (frey(L + h, 293) - frey(L - h, 293)) / (2 * h)
    dn, dd = frey(L, 293) - vac(L), df - dl
    # RESULT.md: constant index +0.01 gives +0.23 %; leaving out dispersion -4.8 % (1270) or -3.3 % (1550)
    ng = {1.55: 4.298}.get(L, 4.181); s0 = .23e-2 * ng / .01
    print(f"{L} um: dn={dn:+.4f}; dn/dlambda Li {dl:.4f} Frey {df:.4f} 1/um; bulk n_g Li {vac(L)-L*dl:.4f} Frey {frey(L,293)-L*df:.4f}; wire: index part {s0*dn:+.4f}, dispersion part {-s0*L*dd:+.4f}, total {s0*(dn-L*dd):+.4f} = {100*s0*(dn-L*dd)/ng:+.2f}%")

print("== thermal")
ok = lambda T: 3.725e-6 * (1 - math.exp(-5.88e-3 * (T - 124))) + 5.548e-10 * T
print("Okada-Tokumaru 293.15, 300, 400, 600, 800 K:", [f"{ok(T)*1e6:.3f}" for T in (293.15, 300, 400, 600, 800)], "Swenson 2.555 2.618 3.251 3.844 4.159")
print("cp:", 20.066 / .0280855, 20.007 / .0280855, 20.050 / .0280855)
