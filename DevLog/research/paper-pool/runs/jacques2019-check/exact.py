# SPDX-License-Identifier: GPL-3.0-or-later
"""Compare engine-exact.json with exact series (slabs) and with fv.py (strip). Writes exact.csv.

Slab: x = 0 fixed, x = 3 um insulated; layer A is 0..2 um, layer B 2..3 um; source 10 mW / (320 um x 1 um x 0.2 um) in the named layers.
Eigenfunctions: sin(b x / sqrt(aA)) in A, cos(b (L - x) / sqrt(aB)) in B, matched at x = 2 um. T = sum c_n phi_n (1 - exp(-b_n^2 t)).
"""
import csv, json, pathlib
import numpy as np
from scipy.optimize import brentq
from fv import Heat2D, axis, cross

here = pathlib.Path(__file__).parent
E = json.loads((here / "engine-exact.json").read_text())
OX, HV = (1.38, 2203 * 709.0), (28.0, 5240 * 1800.0)
a, b, L = 2e-6, 1e-6, 3e-6
Q = 10e-3 / (320e-6 * 1e-6 * 0.2e-6)


def series(A, B, src, x, t, init=0.0, N=400):
    (kA, cA), (kB, cB) = A, B
    sA, sB = np.sqrt(kA / cA), np.sqrt(kB / cB)
    g = lambda w: kA / sA * np.cos(w * a / sA) * np.cos(w * b / sB) - kB / sB * np.sin(w * b / sB) * np.sin(w * a / sA)
    # roots are at least about pi / (a/sA + b/sB) apart on average: scan finely
    dw = np.pi / (a / sA + b / sB) / 60
    w, roots = dw / 2, []
    while len(roots) < N:
        if g(w) * g(w + dw) < 0:
            roots.append(brentq(g, w, w + dw, xtol=1e-6 * dw))
        w += dw
    out = np.zeros((len(t), len(x)))
    for r in roots:
        pA, pB = r / sA, r / sB
        # amplitudes u (A) and v (B) from continuity of T, or from continuity of flux where both of those vanish
        u, v = np.cos(pB * b), np.sin(pA * a)
        if np.hypot(u, v) < 1e-3:
            u, v = kB / sB * np.sin(pB * b), kA / sA * np.cos(pA * a)
        phi = np.array([u * np.sin(pA * xi) if xi <= a else v * np.cos(pB * (L - xi)) for xi in x])
        iA, iB = u * (1 - np.cos(pA * a)) / pA, v * np.sin(pB * b) / pB
        norm = cA * u * u * (a / 2 - np.sin(2 * pA * a) / (4 * pA)) + cB * v * v * (b / 2 + np.sin(2 * pB * b) / (4 * pB))
        e = np.exp(-r * r * t)
        out += np.outer((1 - e) * Q * (("a" in src) * iA + ("b" in src) * iB) / (norm * r * r), phi)
        if init:
            out += np.outer(e * init * (cA * iA + cB * iB) / norm, phi)
    return out


rows = []
def report(name, t, T, R, probe):
    s = np.abs(R).max()
    rise = R[-1] > R[1]
    tau = [cross(t, y / y[-1] if rise else 1 - y / y[0], 1 - np.exp(-1)) * 1e6 for y in (T, R)]
    rows.append(dict(case=name, probe=probe, max_error_percent=100 * np.abs(T - R)[1:].max() / s, max_error_after_10_steps_percent=100 * np.abs(T - R)[10:].max() / s,
                     final_engine_K=T[-1], final_reference_K=R[-1], tau_engine_us=tau[0], tau_reference_us=tau[1], tau_error_percent=100 * (tau[0] / tau[1] - 1)))

setup = {"uniform": (OX, OX, "ab"), "uniform_coarse_dt": (OX, OX, "ab"), "uniform_bdf1": (OX, OX, "ab"), "uniform_cn": (OX, OX, "ab"), "uniform_units": (OX, OX, "ab"),
         "layers_heavy_far": (OX, HV, "b"), "layers_heavy_near": (HV, OX, "b"), "decay_from_320K": (OX, OX, "")}
for n, (A, B, src) in setup.items():
    t, T = np.array(E[n]["t"]), np.array(E[n]["T"])
    R = series(A, B, src, [1e-6, 2.9e-6], t, 20.0 if n.startswith("decay") else 0.0)
    for i, p in enumerate(["x=1.0 um", "x=2.9 um"]):
        report(n, t, T[:, i], R[:, i], p)
um = 1e-6
for h0 in (0.05, 0.025, 0.0125):
    xe = axis([-20 * um, -2.5 * um, 2.5 * um, 20 * um], h0 * um, 1.1, 8 * h0 * um)
    ye = axis([0, 2 * um, 2.2 * um], h0 * um, 1.05, 2 * h0 * um)
    # strip stands on the oxide; the space beside it is given k = 1e-9, rho cp = 1 (no heat path)
    S = Heat2D(xe, ye, [(-1, 1, 0, 1, 1e-9, 1.0, 0), (-1, 1, 0, 2 * um, *OX, 0), (-2.5 * um, 2.5 * um, 2 * um, 1, *HV, Q / 5)])
    ts, ys = S.step([S.mean(-2.5 * um, 2.5 * um, 2 * um, 1)], 1e-10, 21e-6)
    print("strip reference", h0, S.n, ys[-1, 0])
for h in ("0.5", "0.25"):
    e = E[f"strip_h{h}"]; t = np.array(e["t"])
    report(f"strip_2d hmax {h} um", t, np.array(e["mean"]), np.interp(t, ts, ys[:, 0]), "strip mean")
with open(here / "exact.csv", "w", newline="") as f:
    w = csv.DictWriter(f, rows[0].keys()); w.writeheader()
    for r in rows:
        w.writerow({k: f"{v:.6g}" if isinstance(v, float) else v for k, v in r.items()})
        print(r["case"], r["probe"], *(f"{v:.5g}" for v in list(r.values())[2:]))
