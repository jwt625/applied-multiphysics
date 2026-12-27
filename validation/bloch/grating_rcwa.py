# SPDX-License-Identifier: GPL-3.0-or-later
"""Diffraction efficiencies of lamellar gratings and glass wedges by rigorous coupled waves, own implementation.

Reference for the plane-wave ports of a periodic cell (packages/physics/test/bloch-ports.test.ts). Method: Moharam,
Grann, Pommet, Gaylord, J. Opt. Soc. Am. A 12, 1068 (1995), with the factorisation rules of Li, J. Opt. Soc. Am. A 13,
1870 (1996) for the magnetic field out of plane. The layer and both half spaces are solved in one linear system with
decaying exponentials only, so no growing term appears. Lengths in units of the vacuum wavelength; time convention
exp(+j w t) (loss: Im eps < 0). Test inputs only, no material data.

Run: uv run python bloch/grating_rcwa.py   (writes bloch/grating_reference.json)
"""

import json
from pathlib import Path

import numpy as np


def fourier(eps_ridge: complex, eps_gap: complex, fill: float, n: int) -> np.ndarray:
    """Toeplitz matrix of a ridge of relative width `fill` centred at x = 0."""
    m = np.arange(-2 * n, 2 * n + 1)
    c = (eps_ridge - eps_gap) * fill * np.sinc(m * fill) + 0j
    c[2 * n] += eps_gap
    i = np.arange(2 * n + 1)
    return c[(i[:, None] - i[None, :]) + 2 * n]


def grating(pol: str, period: float, fill: float, d: float, theta: float, e1: complex, e_ridge: complex,
            e_gap: complex, e3: complex, n: int) -> dict:
    k0 = 2 * np.pi
    N = 2 * n + 1
    m = np.arange(-n, n + 1)
    kx = np.sqrt(e1).real * np.sin(theta) + m / period
    root = lambda e: (lambda z: np.where(z.imag > 0, -z, z))(np.sqrt(e - kx**2 + 0j))
    k1, k3 = root(e1), root(e3)
    E, Ainv = fourier(e_ridge, e_gap, fill, n), fourier(1 / e_ridge, 1 / e_gap, fill, n)
    K, I = np.diag(kx), np.eye(N)
    if pol == "TM":  # E out of plane
        a1, a3, A = 1.0, 1.0, I.astype(complex)
        M = K @ K - E
    else:  # H out of plane
        a1, a3, A = 1 / e1, 1 / e3, Ainv
        M = np.linalg.solve(Ainv, K @ np.linalg.solve(E, K.astype(complex)) - I)
    q2, W = np.linalg.eig(M)
    # numpy.linalg.eig returned wrong vectors for the lossy case from 161 orders on (macOS arm64, 2026-12-27)
    if abs(M @ W - W * q2).max() > 1e-10 * abs(q2).max():
        raise ArithmeticError(f"eigenvectors of the layer are not accurate ({pol}, {N} orders)")
    q = np.sqrt(q2 + 0j)
    q = np.where(q.real < 0, -q, q)
    X = np.diag(np.exp(-k0 * q * d))
    V = A @ W @ np.diag(q)
    Z = np.zeros((N, N))
    # unknowns r, c+, c-, t: u and a du/d(k0 z) continuous at z = 0 and z = d
    S = np.block([
        [I, -W, -W @ X, Z],
        [1j * a1 * np.diag(k1), V, -V @ X, Z],
        [Z, W @ X, W, -I],
        [Z, -V @ X, V, 1j * a3 * np.diag(k3)],
    ])
    b = np.zeros(4 * N, complex)
    b[n] = -1
    b[N + n] = 1j * a1 * k1[n]
    s = np.linalg.solve(S, b)
    r, t = s[:N], s[3 * N:]
    p0 = (a1 * k1[n]).real
    R, T = (a1 * k1).real * abs(r) ** 2 / p0, (a3 * k3).real * abs(t) ** 2 / p0
    keep = lambda P: {str(int(j)): float(v) for j, v in zip(m, P) if v > 1e-12}
    return {"R": keep(R), "T": keep(T), "A": float(1 - R.sum() - T.sum())}


def wedges(period: float, height: float, theta: float, n_glass: float, slices: int, n: int = 8) -> dict:
    """Glass wedges (base = period, apex up) on glass under a wave from vacuum, E out of plane: a staircase of slices."""
    k0, e3, N = 2 * np.pi, n_glass**2, 2 * n + 1
    m = np.arange(-n, n + 1)
    kx = np.sin(theta) + m / period
    root = lambda e: (lambda z: np.where(z.imag > 0, -z, z))(np.sqrt(e - kx**2 + 0j))
    k1, k3, I = root(1), root(e3), np.eye(N)
    size = N * (2 * slices + 2)
    S, b = np.zeros((size, size), complex), np.zeros(size, complex)
    col = lambda i, s: slice(N * (1 + 2 * i + s), N * (2 + 2 * i + s))
    S[:N, :N], S[N:2 * N, :N] = I, 1j * np.diag(k1)
    b[n], b[N + n] = -1, 1j * k1[n]
    for i in range(slices):
        q2, W = np.linalg.eigh(np.diag(kx**2) - fourier(e3, 1, (i + 0.5) / slices, n).real)
        q = np.sqrt(q2 + 0j)
        V, X = W * q, np.exp(-k0 * q * height / slices)
        for j, (f, g, sg) in enumerate(((1, X, -1), (X, 1, 1))):  # upper face (j = 0), lower face (j = 1) of the slice
            u, v = slice(2 * N * (i + j), 2 * N * (i + j) + N), slice(2 * N * (i + j) + N, 2 * N * (i + j) + 2 * N)
            S[u, col(i, 0)], S[u, col(i, 1)] = sg * W * f, sg * W * g
            S[v, col(i, 0)], S[v, col(i, 1)] = -sg * V * f, sg * V * g
    S[-2 * N:-N, -N:], S[-N:, -N:] = -I, 1j * np.diag(k3)
    s = np.linalg.solve(S, b)
    p0 = k1[n].real
    return {"R": float((k1.real * abs(s[:N]) ** 2).sum() / p0), "T_0": float(k3[n].real * abs(s[-N:][n]) ** 2 / p0),
            "T_m1": float(k3[n - 1].real * abs(s[-N:][n - 1]) ** 2 / p0)}


CASES = [
    {"name": "lossless", "period": 1.8, "fill": 0.4, "d": 0.5, "theta_deg": 15, "e1": [1, 0], "ridge": [4, 0], "gap": [1, 0], "e3": [2.25, 0]},
    {"name": "lossy", "period": 1.8, "fill": 0.4, "d": 0.5, "theta_deg": 15, "e1": [1, 0], "ridge": [4, -1], "gap": [1, 0], "e3": [2.25, 0]},
    # order -1 and +1 in the first medium 0.8 deg from grazing
    {"name": "near grazing", "period": 1.0001, "fill": 0.4, "d": 0.2, "theta_deg": 0, "e1": [1, 0], "ridge": [4, 0], "gap": [1, 0], "e3": [2.25, 0]},
]


def main() -> None:
    out = []
    for c in CASES:
        z = {k: complex(*c[k]) for k in ("e1", "ridge", "gap", "e3")}
        for pol in ("TM", "TE"):
            run = lambda n: grating(pol, c["period"], c["fill"], c["d"], np.radians(c["theta_deg"]), z["e1"], z["ridge"], z["gap"], z["e3"], n)
            a, b = run(40), run(60)
            change = max(abs(a[s][k] - b[s][k]) for s in ("R", "T") for k in b[s])
            print(c["name"], pol, "R", sum(b["R"].values()), "T", sum(b["T"].values()), "A", b["A"], "change 81 to 121 orders", change)
            out.append({**c, "pol": pol, **b, "change_81_to_121_orders": change})
    # wedges 200 nm wide, 400 nm high at 800 THz; the staircase error falls with the slice height squared
    lam, ng = 299.792458 / 800, 1.47
    tapered = []
    for deg in (24, 60):
        a, b = (wedges(0.2 / lam, 0.4 / lam, np.radians(deg), ng, k) for k in (40, 80))
        ref = {k: (4 * b[k] - a[k]) / 3 for k in b}
        print("wedges", deg, ref, "sum - 1", sum(ref.values()) - 1)
        tapered.append({"theta_deg": deg, "f_THz": 800, "period_nm": 200, "height_nm": 400, "n_glass": ng, **ref})
    path = Path(__file__).parent / "grating_reference.json"
    path.write_text(json.dumps({"method": "rigorous coupled waves, 121 orders, own implementation (grating_rcwa.py)", "generated": "2026-12-27", "cases": out, "wedges": tapered}, indent=1) + "\n")


if __name__ == "__main__":
    main()
