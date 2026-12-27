# SPDX-License-Identifier: GPL-3.0-or-later
"""Complex resonances of an open dielectric disc in vacuum (2D), exact.

u = J_m(n k r) inside, A H1_m(k r) outside (outgoing, e^{-i w t}); u and p du/dr continuous at r = R, with p = 1 inside
and outside for TM (E_z) and p = 1/n^2 inside, 1 outside for TE (H_z). With x = k R:
    F(x) = c J_m'(n x) H1_m(x) - J_m(n x) H1_m'(x) = 0,   c = n (TM), 1/n (TE);   Q = -Re x / (2 Im x).
All roots in a rectangle of the complex x plane: argument principle on F (number of zeros), then Newton starts until
that number is found. Independent of the finite elements. Run from validation/: uv run python optics/disc_roots.py
"""
from __future__ import annotations

import datetime
import json
import pathlib

import mpmath as mp
import numpy as np
import scipy.special as sp

mp.mp.dps = 30


def func(pol: str, n: float, m: int):
    c = mp.mpmathify(n) if pol == "TM" else 1 / mp.mpmathify(n)

    def f(x):
        d = lambda g, z: (g(m - 1, z) - g(m + 1, z)) / 2  # noqa: E731
        return c * d(mp.besselj, n * x) * mp.hankel1(m, x) - mp.besselj(m, n * x) * d(mp.hankel1, x)

    return f


def fast(pol: str, n: float, m: int):
    """The same function in double precision for arrays (contour and starting points only)."""
    c = n if pol == "TM" else 1 / n
    return lambda x: c * sp.jvp(m, n * x) * sp.hankel1(m, x) - sp.jv(m, n * x) * sp.h1vp(m, x)


def count(g, x0, x1, y0, y1, points=20000) -> int:
    """Zeros of g in the rectangle: winding number of g along the boundary."""
    c = [complex(x0, y0), complex(x1, y0), complex(x1, y1), complex(x0, y1), complex(x0, y0)]
    z = np.concatenate([a + (b - a) * np.linspace(0, 1, points, endpoint=False) for a, b in zip(c, c[1:])] + [[c[0]]])
    v = g(z)
    step = np.angle(v[1:] / v[:-1])
    assert np.abs(step).max() < 1.0, f"contour step too coarse {np.abs(step).max()}"
    w = step.sum() / (2 * np.pi)
    assert abs(w - round(w)) < 1e-6
    return round(w)


def roots(pol, n, m, x0, x1, y0=-0.4, y1=0.02):
    f = func(pol, n, m)
    g = fast(pol, n, m)
    want = count(g, x0, x1, y0, y1)
    # starting points: local minima of |g| on a grid, then Newton in 30 digits
    X, Y = np.meshgrid(np.linspace(x0, x1, 1200), np.linspace(y0, y1, 300))
    A = np.abs(g(X + 1j * Y))
    P = np.pad(A, 1, constant_values=np.inf)
    low = np.ones_like(A, bool)
    for i, j in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        low &= A <= P[1 + i : 1 + i + A.shape[0], 1 + j : 1 + j + A.shape[1]]
    got: list = []
    for x, y in zip(X[low], Y[low]):
        try:
            r = mp.findroot(f, mp.mpc(x, y), tol=1e-22, maxsteps=40)
        except (ValueError, ZeroDivisionError):
            continue
        if x0 < r.real < x1 and y0 < r.imag < y1 and all(abs(r - q) > 1e-9 for q in got):
            got.append(r)
    assert len(got) == want, f"{pol} m={m}: {len(got)} of {want} roots"
    return sorted(got, key=lambda z: z.real)


def main() -> None:
    n, lo, hi, mmax = 2.5, 0.5, 7.2, 16
    out = []
    for pol in ("TM", "TE"):
        for m in range(mmax + 1):
            for r in roots(pol, n, m, lo, hi):
                out.append({"pol": pol, "m": m, "x_re": float(r.real), "x_im": float(-r.imag), "Q": float(-r.real / (2 * r.imag))})
    # absorbing disc: index n + i kappa for e^{-i w t}; Newton from the root without absorption
    lossy = []
    for pol, m, kappa in (("TM", 9, 1e-4), ("TE", 7, 1e-3)):
        x0 = next(r for r in out if r["pol"] == pol and r["m"] == m)
        r = mp.findroot(func(pol, mp.mpc(n, kappa), m), mp.mpc(x0["x_re"], -x0["x_im"]), tol=1e-22)
        lossy.append({"pol": pol, "m": m, "kappa": kappa, "x_re": float(r.real), "x_im": float(-r.imag), "Q": float(-r.real / (2 * r.imag))})
    p = pathlib.Path(__file__).with_name("disc_roots.json")
    p.write_text(json.dumps({"generated": datetime.date.today().isoformat(), "by": "validation/optics/disc_roots.py (mpmath, 30 digits)", "n": n, "window": [lo, hi], "im_window": [-0.4, 0.02], "orders": [0, mmax], "x": "k R = 2 pi f R / c; x_im > 0 = decay", "roots": out, "lossy": lossy}, indent=1) + "\n")
    for r in lossy + out:
        if r["Q"] > 8:
            print(r["pol"], r["m"], f"{r['x_re']:.5f} {r['x_im']:.3e} Q {r['Q']:.4g}")


if __name__ == "__main__":
    main()
