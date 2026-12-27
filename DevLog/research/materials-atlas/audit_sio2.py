"""Independent checks for AUDIT-sio2.md.
Run from the repo root: uv run --no-project python DevLog/research/materials-atlas/audit_sio2.py [<folder with refractiveindex.info SiO2 .yml files>]
Reads materials/observations only; writes nothing. Constants typed below were read from the page images of the cited sources.
"""
import csv, math, pathlib, re, sys
from statistics import mean, stdev

OBS = pathlib.Path(__file__).resolve().parents[3] / "materials" / "observations"
FILES = ("sio2-thermal-oxide", "fused-silica", "sio2-pecvd-teos")
rows = {r["obs_id"]: r for f in FILES for r in csv.DictReader(open(OBS / f"{f}.csv", newline=""))}
val = lambda i: float(rows[i]["value"])

print("== rows by read status")
for f in FILES:
    c = {}
    for r in rows.values():
        if r["material_id"] == f:
            c[r["read_status"]] = c.get(r["read_status"], 0) + 1
    print(f, c)

print("== conductivity")
kad = [val(f"sio2-thermal-oxide--k--{i:03d}") for i in range(1, 10)]
print(f"Kading thermal oxide, internal: mean {mean(kad):.3f} sd {stdev(kad):.3f} range {min(kad)}..{max(kad)}")
d, ke, u = 0.47e-6, 1.27, 0.13  # Goodson 1993 Fig. 2, thermal oxide
for rb in (0.21e-7, 0.25e-7, 0.36e-7):  # Goodson Fig. 3 caption, LPCVD oxides
    f = lambda k: 1 / (1 / k - rb / d)
    print(f"Goodson k_eff {ke} with R_B {rb:.2e}: k_int {f(ke):.2f} (range from +-{u}: {f(ke-u):.2f}..{f(ke+u):.2f})")

print("== silicon mean expansion (Okada and Tokumaru 1984 law; checked against Swenson values in materials/silicon.yaml)")
ot = lambda T: 3.725 * (1 - math.exp(-5.88e-3 * (T - 124))) + 5.548e-4 * T  # ppm/K
for T, s in ((300, 2.618), (400, 3.251), (500, 3.610), (600, 3.844)):
    print(f"  {T} K: law {ot(T):.3f}, Swenson {s}")
def avg(a, b, n=2000):
    return sum(ot(a + (b - a) * (i + .5) / n) for i in range(n)) / n
def show(name, slope_ppm, si_used, a, b):
    m = avg(a, b)
    print(f"{name}: mismatch {slope_ppm:.2f}, silicon used {si_used:.2f}, silicon mean {m:.2f} -> film {m - slope_ppm:.2f} ppm/K")
mis = 180e6 / 72.2e9 / 1025 * 1e6
show("Tsou uniaxial", mis, 2.67, 298.15, 1323.15)
show("Tsou biaxial (nu 0.17)", mis * 0.83, 2.67, 298.15, 1323.15)
for n, s, M, a in (("Chen thermal-CVD/first film", .33, 105, 1.57), ("Chen second film", .34, 109, 1.36)):
    show(n, s / M * 1e3, s / M * 1e3 + a, 303.15, 873.15)

print("== fused silica loss tangent, Naftaly")
g = {}
for r in rows.values():
    if r["property"] == "tan_delta" and r["material_id"] == "fused-silica" and r["value"] and ".." not in r["value"]:
        g.setdefault((r["source_id"], r["frequency_Hz"]), []).append(float(r["value"]))
for k, v in sorted(g.items(), key=lambda t: str(t)):
    print(" ", k, f"n={len(v)} mean {mean(v):.3g} range {min(v):.3g}..{max(v):.3g}")

print("== density implied by index, Lorentz-Lorenz scaled from fused silica (n 1.4570 at 0.6328 um, 2200 kg/m3)")
LL = lambda n: (n * n - 1) / (n * n + 2)
for n in (1.4617, 1.4653):
    print(f"  n {n}: {2200 * LL(n) / LL(1.4570):.0f} kg/m3")

def sell(B, C, x):
    return math.sqrt(1 + sum(b * x * x / (x * x - c * c) for b, c in zip(B, C)))
MB, MC = (.6961663, .4079426, .8974794), (.0684043, .1162414, 9.896161)
print("== Malitson/Arosa evaluated rows")
for i in range(1, 7):
    r = rows[f"fused-silica--n--{i:03d}"]; x = float(r["wavelength_um"])
    n = sell(MB, MC, x) if i < 4 else sell((.9310, .1735, 2.1121), (.079, .130, 14.918), x)
    print(f"  {r['obs_id']} {x} stored {r['value']} recomputed {n:.6f}")
print(f"  thermal oxide at 1.55 um with +0.4 %: {sell(MB, MC, 1.55) * 1.004:.4f}")

print("== Elshaari Eq. 4 coefficients against the stored curve")
C4 = (-1.167e-7, 1.727e-8, 1.861e-10, -5.781e-13, 4.221e-16)
pts = [tuple(map(float, l.split(","))) for l in open(OBS / "curves/sio2-pecvd-teos--dndT--003.csv").read().split()[1:]]
print(f"  {len(pts)} points, largest difference {max(abs(y - sum(c * T**k for k, c in enumerate(C4))) for T, y in pts):.1e} 1/K")

if len(sys.argv) > 1:
    print("== refractiveindex.info files: every stored point against the database file")
    D = pathlib.Path(sys.argv[1])
    def load(name):
        t = [f for f in D.iterdir() if f.name.startswith(name)][0].read_text()
        return [tuple(map(float, m.split())) for m in re.findall(r"^ {4,}([\d.eE+-]+ [\d.eE+-]+ [\d.eE+-]+)\s*$", t, re.M)]
    for cid, f, col in (("fused-silica--n--019", "Popova.yml", 1), ("fused-silica--kappa--001", "Popova.yml", 2),
                        ("fused-silica--n--020", "Franta.yml", 1), ("fused-silica--kappa--002", "Franta.yml", 2),
                        ("sio2-pecvd-teos--n--020", "Kischkat.yml", 1), ("sio2-pecvd-teos--kappa--006", "Kischkat.yml", 2),
                        ("sio2-pecvd-teos--n--021", "Franta-300C.yml", 1), ("sio2-pecvd-teos--kappa--007", "Franta-300C.yml", 2)):
        db = load(f)
        p = [tuple(map(float, l.split(","))) for l in open(OBS / f"curves/{cid}.csv").read().split()[1:]]
        dif = []
        for x, y in p:
            q = min(db, key=lambda r: abs(r[0] - x))
            dif.append((abs(q[0] - x) / x, abs(q[col] - y) / max(abs(q[col]), 1e-30)))
        ys = [y for _, y in p]
        print(f"  {cid}: {len(p)} points, file {len(db)}; max rel. diff x {max(a for a, _ in dif):.1e}, y {max(b for _, b in dif):.1e}; y {min(ys):.3g}..{max(ys):.3g}; y<1e-6: {sum(y < 1e-6 for y in ys)}")
    for i, f in [(7, "Lemar"), (8, "Lemar"), (9, "Lemar"), (10, "Gao"), (11, "Franta-300C"), (12, "Franta-300C"), (13, "Franta-300C"),
                 (14, "Franta-25C"), (15, "Franta-25C"), (16, "Franta-25C"), (17, "Kisch"), (18, "Rodriguez-de%"), (19, "Rodriguez-de%")]:
        r = rows[f"sio2-pecvd-teos--n--{i:03d}"]; x = float(r["wavelength_um"])
        q = min(load(f), key=lambda t: abs(t[0] - x))
        print(f"  {r['obs_id']} stored {x} {r['value']}  file {q[0]} {q[1]}")
