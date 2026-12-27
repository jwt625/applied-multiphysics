# SPDX-License-Identifier: GPL-3.0-or-later
"""Complex resonances of a disc whose index depends on the wavelength, exact.

Same matching condition as disc_roots.py, with the index a function n(k) continued to complex k: a polynomial of degree 9 in
k through the table `n_table` (vacuum wavelength in um, index) of disc_dispersive_roots.json. The table holds the silicon
index of materials/silicon.yaml at 293.15 K as the engine reads it. Every root is also computed with the index held at its
value at Re k (`Q_held`): Q / Q_held is close to n_g / n. Independent of the finite elements.
Run from validation/: uv run python optics/disc_dispersive.py
"""
from __future__ import annotations

import json
import pathlib

import mpmath as mp
import numpy as np

mp.mp.dps = 30
FILE = pathlib.Path(__file__).with_name("disc_dispersive_roots.json")


def condition(pol: str, n, m: int):
    """Outgoing H2 for exp(+j omega t): decay = Im x > 0. x = k R."""

    def f(x):
        N = n(x)
        c = N if pol == "TM" else 1 / N
        d = lambda g, z: (g(m - 1, z) - g(m + 1, z)) / 2  # noqa: E731
        return c * d(mp.besselj, N * x) * mp.hankel2(m, x) - mp.besselj(m, N * x) * d(mp.hankel2, x)

    return f


def main() -> None:
    data = json.loads(FILE.read_text())
    R, t = data["R_um"], np.array(data["n_table"])
    k = 2 * np.pi / t[:, 0]
    k0, s = k.mean(), np.ptp(k) / 2
    c = np.polyfit((k - k0) / s, t[:, 1], 9)
    fit = float(np.abs(np.polyval(c, (k - k0) / s) - t[:, 1]).max())
    n = lambda x: mp.polyval([mp.mpf(float(v)) for v in c], (x / R - k0) / s)  # noqa: E731
    out = []
    for pol in ("TM", "TE"):
        for m in range(3, 9):
            got: list = []
            for i in range(30):
                try:
                    r = mp.findroot(condition(pol, n, m), mp.mpc(R * (3.75 + 1.6 * i / 29), 1e-4), tol=1e-20, maxsteps=30)
                except (ValueError, ZeroDivisionError):
                    continue
                lam = 2 * np.pi * R / float(r.real)
                if t[0, 0] + 0.03 < lam < t[-1, 0] - 0.03 and 0 < r.imag < 0.1 and all(abs(r - o) > 1e-8 for o in got):
                    got.append(r)
                    held = mp.findroot(condition(pol, lambda _x, N=n(r.real): N, m), r, tol=1e-20)
                    out.append({"pol": pol, "m": m, "x_re": float(r.real), "x_im": float(r.imag), "Q": float(r.real / (2 * r.imag)), "Q_held": float(held.real / (2 * held.imag))})
    data |= {"by": "validation/optics/disc_dispersive.py (mpmath, 30 digits)", "x": "k R; x_im > 0 = decay", "fit_error": fit, "roots": out}
    FILE.write_text(json.dumps(data, indent=1) + "\n")
    for r in out:
        print(r)


if __name__ == "__main__":
    main()
