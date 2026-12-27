"""Independent checks for AUDIT-underfill-fp4526.md (2026-12-26).

Reads the vector drawings of the thesis PDF (yang2007) and compares them with the table curves.
Run from the repo root:
  uv run --with pymupdf --with numpy python -I DevLog/research/materials-atlas/audit_underfill_fp4526.py <thesis.pdf> materials/observations/curves
"""
import csv
import math
import sys
from pathlib import Path

import numpy as np
import pymupdf

R = 8.314
doc = pymupdf.open(sys.argv[1])
curves = Path(sys.argv[2])


def table(name):
    with open(curves / f"underfill-fp4526--{name}.csv") as f:
        rows = list(csv.reader(f))
    return np.array([[float(v) for v in r] for r in rows[1:]])


def lin(p0, v0, p1, v1):
    return lambda p: v0 + (p - p0) * (v1 - v0) / (p1 - p0)


def circles(page, box):
    out = []
    for q in doc[page - 1].get_drawings():
        r = q["rect"]
        kinds = "".join(i[0] for i in q["items"])
        if q["type"] == "fs" and kinds == "cccc" and box[0] <= r.x0 and r.x1 <= box[2] and box[1] <= r.y0 and r.y1 <= box[3]:
            out.append(((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2))
    return np.array(out)


def stroke(page, pred):
    for q in doc[page - 1].get_drawings():
        if q["type"] == "s" and pred(q["rect"], q):
            pts = []
            for it in q["items"]:
                if it[0] == "l":
                    pts += [(it[1].x, it[1].y), (it[2].x, it[2].y)]
                elif it[0] == "c":
                    pts += [(it[1].x, it[1].y), (it[4].x, it[4].y)]
            yield np.array(pts)


def g_storage(w, tau, g, gg, gr):
    x = (np.atleast_1d(w)[:, None] * tau) ** 2
    return gr + (gg - gr) * (g * x / (1 + x)).sum(1)


def best_shift(lw, lg, tau, g, gg, gr):
    ks = np.arange(-4, 4.001, 0.01)
    rms = [np.sqrt(np.mean((np.log10(g_storage(10**lw, tau * 10**k, g, gg, gr)) - lg) ** 2)) for k in ks]
    i = int(np.argmin(rms))
    return ks[i], rms[i], rms[int(np.argmin(abs(ks)))]


tau = np.array([1e-8] + [10.0**k for k in range(-6, 7)])
g = np.array([0.220, 0.213, 0.0575, 0.0561, 0.0596, 0.0687, 0.126, 0.157, 0.0331, 0.00310, 0.00087, 0.00309, 0.00252, 0.00032])
GG, GR = 1081.6, 83.8
print("sum g_n", g.sum())

# --- Fig 7.4 (pdf page 141)
fx = lin(177.96, -6, 451.86, 6)
fy = lin(399.90, 4, 562.08, 1)
c = circles(141, (170, 395, 460, 565))
c = c[~((c[:, 0] > 326) & (c[:, 1] > 495))]
lw, lg = fx(c[:, 0]), fy(c[:, 1])
line = max(stroke(141, lambda r, q: r.y0 > 440 and r.y1 < 530 and r.width > 250 and len(q["items"]) > 100), key=len)
ll_w, ll_g = fx(line[:, 0]), fy(line[:, 1])
print("\nFig 7.4: circles", len(c), "line points", len(line))
for name, a, b in (("circles", lw, lg), ("author model line", ll_w, ll_g)):
    k, r, r0 = best_shift(a, b, tau, g, GG, GR)
    print(f"  {name}: best log10 factor on tau {k:+.2f}, rms(log10 G) {r:.3f}; as printed rms {r0:.3f}")
    k2, r2, _ = best_shift(a + math.log10(2 * math.pi), b, tau, g, GG, GR)
    print(f"    if the axis were in Hz: factor {k2:+.2f}, rms {r2:.3f}")
print("  natural-log axis (omega = e^x): factor %+.2f, rms %.3f, printed %.3f" % best_shift(ll_w / math.log(10), ll_g, tau, g, GG, GR))
print("  reversed axis: factor %+.2f, rms %.3f, printed %.3f" % best_shift(-ll_w, ll_g, tau, g, GG, GR))
print("  readings, author line / printed tau / tau x100, MPa")
order = np.argsort(ll_w)
for x in (-5, -4, -3, -2, -1, 0, 2, 4, 5.9):
    a = 10 ** np.interp(x, ll_w[order], ll_g[order])
    print(f"   log w {x:+.1f}: {a:7.0f} {g_storage(10.0**x, tau, g, GG, GR)[0]:7.0f} {g_storage(10.0**x, tau * 100, g, GG, GR)[0]:7.0f}")

t = table("G_storage--001")
d = [np.min(np.hypot(lw - math.log10(a), (lg - math.log10(b / 1e6)) * 3)) for a, b in t]
print("  table curve 001: rows", len(t), "max distance to a circle (decades, G x3)", round(max(d), 3))
print("  circles by decade:", len(lw), "min/max log w", lw.min().round(2), lw.max().round(2))
print("  circles without a table row:", [(round(x, 2), round(10**y)) for x, y in zip(lw, lg)
      if min(np.hypot(np.log10(t[:, 0]) - x, (np.log10(t[:, 1] / 1e6) - y) * 3)) > 0.05])

# --- Fig 7.5 (pdf page 142)
c = circles(142, (196, 101, 437, 235))
c = c[~((c[:, 0] < 246) & (c[:, 1] > 175))]
T, la = lin(195.72, 0, 436.56, 200)(c[:, 0]) + 273.15, lin(101.34, 8, 235.26, -10)(c[:, 1])
o = np.argsort(T)
T, la = T[o], la[o]
wlf07 = lambda T: -10.6 * (T - 406.4) / (44.4 + T - 406.4)
arr07 = lambda T: 102.9e3 / (2.303 * R) * (1 / T - 1 / 427.7)
wlf03 = lambda T: -36.8 * (T - 403.15) / (576.5 + T - 403.15)
tb = table("log10_aT--001")
print("\nFig 7.5: T_K  read  table | 2007 Arrhenius, 2007 WLF, 2003 WLF")
for a, b in zip(T, la):
    j = int(np.argmin(abs(tb[:, 0] - a)))
    w = wlf07(a) if a > 370 else float("nan")
    print(f"  {a:6.1f} {b:6.2f}  {tb[j, 0]:.1f} {tb[j, 1]:.2f} | {arr07(a):6.2f} {w:6.2f} {wlf03(a):6.2f}")
print("  T where measured log aT = -2:", round(float(np.interp(2, -la, T)) - 273.15, 1), "C; Tgf printed 144.8 C; log aT there", round(float(np.interp(417.95, T, la)), 2))
print("  2003 and 2007 WLF invariants C1*C2, Tref-C2:", 36.8 * 576.5, 403.15 - 576.5, "|", 10.6 * 44.4, 406.4 - 44.4)

# --- control: filler series resin F65, Tables 3.4 and 3.5, Fig 3.10 (pdf page 63), reference 120 C
t65 = np.array([1e-6, 1e-5, 3.16e-5, 1e-4, 3.16e-4, 1e-3, 3.16e-3, 1e-2, 3.16e-2, 1e-1, 3.16e-1, 1, 3.16, 10, 31.6, 100, 316, 1e3, 3.16e3, 1e4])
g65 = np.array([.103, 0, .00446, .0209, .214, 0, .118, .0468, .111, .098, .118, .0906, .0459, .0199, .00586, .00301, .00129, 0, .000148, 0])
fx = lin(199.14, -10, 418.44, 10)
fy = lin(518.10, 4, 641.46, 1)
pts = np.array([((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2) for r in (q["rect"] for q in doc[62].get_drawings())
                if r.y0 > 540 and r.y1 < 628 and 2 < r.width < 4.5 and r.height < 4.5])
x, y = fx(pts[:, 0]), fy(pts[:, 1])
m = (y > math.log10(50)) & (y < math.log10(700))
k, r, r0 = best_shift(x[m], y[m], t65, g65, 2212, 32.1)
print(f"\ncontrol F65 (DSC Tg 118 C, master curve at 120 C), {m.sum()} symbols between 50 and 700 MPa: best log10 factor {k:+.2f}, rms {r:.3f}, as printed {r0:.3f}")
fx = lin(210.6, -12, 389.75, 8)
fy = lin(309.42, 4, 421.74, -1)
p = np.vstack(list(stroke(63 + 1, lambda r, q: len(q["items"]) in (62, 200))))
x, y = fx(p[:, 0]), fy(p[:, 1])
gt = lambda t, k: 32.1 + (2212 - 32.1) * (g65 * np.exp(-np.atleast_1d(t)[:, None] / (t65 * 10**k))).sum(1)
ks = np.arange(-4, 4, 0.02)
print("control F65, relaxation curve of Fig 3.12 (120 C): best log10 factor", round(ks[int(np.argmin([np.mean((np.log10(gt(10**x, k)) - y) ** 2) for k in ks]))], 2))
x = np.arange(395, 410, 0.01)
print("2007 WLF and Arrhenius branches cross at", round(float(x[np.argmin(abs(wlf07(x) - arr07(x)))]), 1), "K")

# --- Fig 7.3 (pdf page 141): curves at 1 and 0.1 Hz
fx = lin(203.58, -1, 414.66, 2)
fy = lin(123.36, 4, 274.14, 1)
print("\nFig 7.3, G' in MPa per drawn curve, at 0.1 / 1 / 10 / 31.6 Hz")
for p in stroke(141, lambda r, q: r.y1 < 230 and r.y0 > 170 and r.width > 170 and q["items"][0][0] == "l" and len(q["items"]) >= 6):
    p = p[np.argsort(p[:, 0])]
    print("  ", [round(10 ** float(np.interp(x, fx(p[:, 0]), fy(p[:, 1])))) for x in (-1, 0, 1, 1.5)])
print("   40 C bars:", sorted((round(10 ** float(fx((q['rect'].x0 + q['rect'].x1) / 2)), 2), round(10 ** float(fy((q['rect'].y0 + q['rect'].y1) / 2))))
      for q in doc[140].get_drawings() if q["type"] == "fs" and 0.5 < q["rect"].height < 1.0 and 200 < q["rect"].x0 < 385 and q["rect"].y1 < 230))
print("   table 1 Hz ", [(a, b / 1e6) for a, b in table("G_storage--002")])
print("   table 0.1 Hz", [(a, b / 1e6) for a, b in table("G_storage--003")])

# --- Fig 7.2 (pdf page 140)
c = circles(140, (185, 95, 392, 218))
c = c[~((c[:, 0] < 268) & (c[:, 1] < 135))]
a, Tg = lin(189.06, 0, 387.06, 1)(c[:, 0]), lin(213.72, 0, 99.72, 160)(c[:, 1]) + 273.15
print("\nFig 7.2 read:", sorted((round(x, 3), round(y, 1)) for x, y in zip(a, Tg)), "\n  table:", table("Tg--005").tolist())
dib = lambda a: 25.2 + (144.8 - 25.2) * 0.3 * a / (1 - 0.7 * a)
aa = np.linspace(0, 1, 100001)
print("  DiBenedetto conversion for Tg = 133 C:", round(float(np.interp(133, dib(aa), aa)), 3), "; for 130 C:", round(float(np.interp(130, dib(aa), aa)), 3))

# --- modulus
print("\nE from G = 1081.6 MPa: nu 0.30", round(2 * 1081.6 * 1.3), " nu 0.40", round(2 * 1081.6 * 1.4), " limit nu 0.5", round(3 * 1081.6), "MPa")
print("G from E = 8500 MPa: nu 0.30", round(8500 / 2.6), " nu 0.40", round(8500 / 2.8), " nu 0.5", round(8500 / 3), "MPa")
rf, rm = 2.20, 1.16
phi = lambda w: (w / rf) / (w / rf + (1 - w) / rm)
print("filler volume fraction at 63 wt% with thesis densities 2.20 and 1.16:", round(phi(.63), 3), "; F65:", round(phi(.65), 3), "F50:", round(phi(.5), 3))
print("thesis filler series glassy G: F50 1325, F65 2212 MPa; interpolated at 63 wt%:", round(float(np.interp(phi(.63), [phi(.5), phi(.65)], [1325, 2212]))))
gs, ks = 50 + 4 * 199 + 187 + 14, 3 * 65 + 54 + 1000
print("2003 coefficients: sum G", gs, "sum K", ks, "-> E", round(9 * ks * gs / (3 * ks + gs)), "MPa, nu", round((3 * ks - 2 * gs) / (2 * (3 * ks + gs)), 3))
for num in (0.35, 0.40, 0.45):
    f = 1 + phi(.63) / (1 - phi(.63)) * 15 * (1 - num) / (2 * (4 - 5 * num))
    print(f"rigid spheres, Hashin-Shtrikman, matrix nu {num}: G = 1081.6 needs a matrix G of {1081.6 / f:.0f} MPa; the thesis's unfilled resin (833) would give {833 * f:.0f}")

# --- cure: activation energy unit, and where the shrinkage curve starts
k130 = 4.4e6 * math.exp(-67110 / (R * 403.15))
print("\nk(130 C) with 67.11 kJ/mol", round(k130, 5), "1/s; with 67.11 J/mol", f"{4.4e6 * math.exp(-67.11 / (R * 403.15)):.3g}", "1/s")
print("gel time of the sheet, 9 min at 121 C, moved to 130 C with this energy:", round(9 * math.exp(67110 / R * (1 / 403.15 - 1 / 394.15)), 1), "min; shrinkage curve starts at about 5 min")
s = table("cure_shrinkage--001")
best = []
for a0 in np.arange(0.02, 0.95, 0.01):
    a, tt, al = a0, 300.0, {}
    for i in range(3301):
        al[int(tt)] = a
        a = min(1.0, a + k130 * a**0.785 * (1 - a) ** 1.067)
        tt += 1
    m = np.array([(al[int(x)] - a0) / (1 - a0) for x in s[:, 0]])
    best.append((float(np.sqrt(np.mean((m + s[:, 1] / 0.0080) ** 2))), round(float(a0), 2)))
print("conversion at 5 min that best maps the shrinkage curve on conversion:", min(best)[1], "rms", round(min(best)[0], 3), "; rms at 0.62 (thesis gel point of its own resins):", round(dict((b, a) for a, b in best)[0.62], 3))
gl = float(np.interp(phi(.63), [phi(.5), phi(.65)], [0.010, 0.0073]))
print("thesis series linear shrinkage per unit conversion at 63 wt%:", round(gl, 4), "; after gel only (x0.38), linear", round(gl * .38, 4), "volumetric", round(3 * gl * .38, 4))

# --- Fig 7.9b (pdf page 148): strains in the package model
fx = lin(359.16, 0, 503.82, 60)
fy = lin(384.96, 0.05, 463.14, -0.02)
for p in stroke(148, lambda r, q: r.x0 > 350 and r.width > 140 and len(q["items"]) == 17):
    v = float(fy(p[np.argmax(p[:, 0]), 1]))
    if v < 0:
        print("Fig 7.9b strain at 60 min:", round(v, 4))
