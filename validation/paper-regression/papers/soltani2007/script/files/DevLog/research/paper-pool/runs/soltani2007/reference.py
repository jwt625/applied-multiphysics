# Independent answers (scipy) for the solver tests, and the effective-index disk model. From the repo root:
#   OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 uv run --project validation --no-sync python \
#     DevLog/research/paper-pool/runs/soltani2007/reference.py
import json
from pathlib import Path

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.optimize import brentq
from scipy.special import jv, jvp, yv, yvp

HERE = Path(__file__).parent
idx = json.loads((HERE / "index.json").read_text())
n_si, n_ox = CubicSpline(idx["nm"], idx["si"]), CubicSpline(idx["nm"], idx["sio2"])


def roots(f, lo, hi, step):
    x = np.arange(lo, hi + step, step)
    y = np.array([f(v) for v in x])
    out = []
    for i in range(len(x) - 1):
        if y[i] * y[i + 1] < 0:
            r = brentq(f, x[i], x[i + 1], xtol=1e-10, rtol=1e-14)
            if abs(f(r)) < 1e-3 * max(abs(y[i]), abs(y[i + 1])):  # a sign change through a pole is not a root
                out.append(r)
    return out


def slab_neff(nm, layers, walls):
    """Fundamental TE index of a stack [(n, thickness um)], E = 0 on both outer faces (walls) or open outer layers."""
    k0 = 2e3 * np.pi / nm

    def f(ne):
        (n0, d0), (n1, d1) = layers[0], layers[-1]
        g0, g1 = k0 * np.sqrt(ne**2 - n0**2), k0 * np.sqrt(ne**2 - n1**2)
        u, v = 1.0, (g0 / np.tanh(g0 * d0) if walls else g0)
        for n, d in layers[1:-1]:
            q = k0 * np.sqrt(complex(n**2 - ne**2))
            c, s = np.cos(q * d).real, np.sin(q * d)
            u, v = c * u + (s / q).real * v, -(q * s).real * u + c * v
        return v + (g1 / np.tanh(g1 * d1) if walls else g1) * u

    nmax = max(n for n, _ in layers)
    return max(roots(f, max(layers[0][0], layers[-1][0]) + 1e-6, nmax - 1e-6, 0.01))


def stack(nm, cap=0.03, t=0.225):
    return [(float(n_ox(nm)), 1.2), (float(n_si(nm)), t), (float(n_ox(nm)), cap), (1.0, 1.2 - t - cap)]


# Test A: homogeneous disk, field uniform in z (H along z), radius 20 um, n = 2.85, air to a metal wall at 22 um
def test_a(m, n=2.85, R=20.0, Ro=22.0):
    def f(nm):
        k = 2e3 * np.pi / nm
        b = -jvp(m, k * Ro) / yvp(m, k * Ro)
        h, dh = jv(m, k * R) + b * yv(m, k * R), jvp(m, k * R) + b * yvp(m, k * R)
        return jvp(m, n * k * R) * h / dh - n * jv(m, n * k * R)

    return sorted(roots(f, 1500, 1720, 0.05), reverse=True)


# Test B: the real layer stack with real dispersion filling a metal cylinder of 20 um: beta R = zero of J_m'
nm_grid = np.arange(1440, 1641, 5.0)
beta = CubicSpline(nm_grid, [2e3 * np.pi / x * slab_neff(x, stack(x), True) for x in nm_grid])


def test_b(m, R=20.0):
    return sorted(roots(lambda nm: jvp(m, beta(nm) * R), 1450, 1630, 0.2), reverse=True)


# Simple formula: slab index of the open stack in a 2D disk of radius 20 um with vertical wall, air outside
ne = CubicSpline(nm_grid, [slab_neff(x, stack(x), False) for x in nm_grid])


def disk(m, R=20.0):
    def f(nm):
        k, n = 2e3 * np.pi / nm, ne(nm)
        return jvp(m, n * k * R) * yv(m, k * R) / yvp(m, k * R) - n * jv(m, n * k * R)

    return roots(f, 1450, 1630, 0.2)


def order(m, nm, index):  # radial order = 1 + zeros of J_m below the disk edge
    x = np.linspace(1e-6, 1, 6000) * 2e3 * np.pi / nm * index * 20
    y = jv(m, x)
    return 1 + int(np.sum(y[1:-1] * y[2:] < 0))


def main():
    A, B, D = [], [], []
    for p, c in ((1, 226), (3, 208), (5, 194)):
        A += [{"p": p, "m": m, "lam": v} for m in range(c - 2, c + 3) for v in test_a(m) if order(m, v, 2.85) == p]
    b_index = lambda v: float(beta(v)) * v / (2e3 * np.pi)
    for p in (1, 3, 5):
        near = [(abs(v - 1531.5), m) for m in range(140, 245) for v in test_b(m) if order(m, v, b_index(v)) == p]
        c = min(near)[1]
        B += [{"p": p, "m": m, "lam": v} for m in (c - 2, c + 2) for v in test_b(m) if order(m, v, b_index(v)) == p]
    for m in range(130, 245):
        D += [{"p": order(m, v, float(ne(v))), "m": m, "lam": v} for v in disk(m)]
    D = [d for d in D if d["p"] <= 11 and 1495 < d["lam"] < 1570]
    fam = []
    for p in range(1, 11):
        f = sorted((d for d in D if d["p"] == p), key=lambda d: d["m"])
        i = min(range(len(f)), key=lambda j: abs(f[j]["lam"] - 1531.5))
        fam.append({"p": p, "centre_m": f[i]["m"], "centre_nm": f[i]["lam"], "spacing_nm": (f[i - 2]["lam"] - f[i + 2]["lam"]) / 4})
        print(fam[-1])
    out = {
        "tests": {"A": {"n": 2.85, "modes": A}, "B": {"modes": B}},
        "disk_model": {"slab_neff_1531p5": float(ne(1531.5)), "families": fam, "modes": D},
    }
    (HERE / "reference.json").write_text(json.dumps(out, indent=1) + "\n")
    print(len(A), len(B), out["disk_model"]["slab_neff_1531p5"])


main()
