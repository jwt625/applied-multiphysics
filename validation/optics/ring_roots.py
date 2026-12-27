# SPDX-License-Identifier: GPL-3.0-or-later
"""Exact resonances of the example model sims/open-ring-resonator.yaml: a ring (index n, radii r1 < r2) in a uniform
cladding (index c), 2D, E_z out of plane (TM), open outside.

E_z = J_m(c k r) inside, A J_m(n k r) + B Y_m(n k r) in the ring, C H1_m(c k r) outside (outgoing, e^{-i w t}); E_z and
dE_z/dr continuous at r1 and r2. Complex root of the 4x4 determinant, 30 digits. Q = -Re k / (2 Im k).
Run from validation/: uv run python optics/ring_roots.py
"""
from __future__ import annotations

import json
import pathlib
import sys

import mpmath as mp
import numpy as np
import scipy.special as sp

mp.mp.dps = 30
N, C, R1, R2 = 3.4767, 1.4444, *(map(float, sys.argv[1:3]) if len(sys.argv) > 2 else (0.75, 1.05))  # indices; um
C0 = 299792458


def det(k, m):
    d = lambda f, z: (f(m - 1, z) - f(m + 1, z)) / 2  # noqa: E731
    J, Y, H = mp.besselj, mp.bessely, mp.hankel1
    a, b, e, g = C * k * R1, N * k * R1, N * k * R2, C * k * R2
    return mp.det(mp.matrix([
        [J(m, a), -J(m, b), -Y(m, b), 0],
        [C * d(J, a), -N * d(J, b), -N * d(Y, b), 0],
        [0, J(m, e), Y(m, e), -H(m, g)],
        [0, N * d(J, e), N * d(Y, e), -C * d(H, g)],
    ]))


def det_fast(k, m):
    """The same determinant in double precision, for the starting points."""
    a, b, e, g = C * k * R1, N * k * R1, N * k * R2, C * k * R2
    z = 0 * k
    J, Y, H, dJ, dY, dH = sp.jv, sp.yv, sp.hankel1, sp.jvp, sp.yvp, sp.h1vp
    M = np.array([[J(m, a), -J(m, b), -Y(m, b), z], [C * dJ(m, a), -N * dJ(m, b), -N * dY(m, b), z], [z, J(m, e), Y(m, e), -H(m, g)], [z, N * dJ(m, e), N * dY(m, e), -C * dH(m, g)]])
    return np.linalg.det(np.moveaxis(M, (0, 1), (-2, -1)))


def main() -> None:
    out = []
    for m in range(0, 24):
        X, Y = np.meshgrid(np.linspace(2 * np.pi / 1.72, 2 * np.pi / 1.38, 500), np.linspace(-0.45, 0.01, 200))
        A = np.pad(np.abs(det_fast(X + 1j * Y, m)), 1, constant_values=np.inf)
        I = A[1:-1, 1:-1]
        low = (I <= A[:-2, 1:-1]) & (I <= A[2:, 1:-1]) & (I <= A[1:-1, :-2]) & (I <= A[1:-1, 2:])
        for x, y in zip(X[low], Y[low]):
            try:
                k = mp.findroot(lambda z: det(z, m), mp.mpc(x, y), tol=1e-20, maxsteps=30)
            except (ValueError, ZeroDivisionError):
                continue
            lam = float(2 * mp.pi / k.real)
            if 1.4 < lam < 1.7 and k.imag < 0 and float(-k.real / (2 * k.imag)) > 5 and all(abs(lam - r["lambda_um"]) > 1e-7 or m != r["m"] for r in out):
                out.append({"m": m, "lambda_um": lam, "f_Hz": C0 / (lam * 1e-6), "Q": float(-k.real / (2 * k.imag))})
    for r in sorted(out, key=lambda r: r["lambda_um"]):
        print(r)
    if len(sys.argv) < 3:
        pathlib.Path(__file__).with_name("ring_roots.json").write_text(json.dumps({"by": "validation/optics/ring_roots.py (mpmath, 30 digits)", "n_ring": N, "n_cladding": C, "r_inner_um": R1, "r_outer_um": R2, "polarization": "E_z out of plane", "roots": out}, indent=1) + "\n")


if __name__ == "__main__":
    main()
