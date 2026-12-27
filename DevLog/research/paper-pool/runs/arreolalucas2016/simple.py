"""Hand estimate of the plate modes: a straight beam. Lengthwise modes n/(2L) sqrt(E/rho); bending modes of a Timoshenko beam
(shear factor 5/6) with free ends, by a Ritz sum of Legendre polynomials. The two lists are merged and numbered.
Modes across the width are not in it, so it is not expected to number the modes well above the first of those.
Run: uv run --project validation python <this file>"""
import json
from pathlib import Path

import numpy as np
from numpy.polynomial import legendre as Lg

here = Path(__file__).parent
cal = json.loads((here / "calibration.json").read_text())
L, W, rho, E, nu = 1.474, 0.355, 2708.0, cal["E_GPa"] * 1e9, cal["nu"]
G = E / (2 * (1 + nu))
N = 60
x, w = Lg.leggauss(2 * N)
P = np.array([Lg.legval(x, np.eye(N)[i]) for i in range(N)])
D = np.array([Lg.legval(x, Lg.legder(np.eye(N)[i])) for i in range(N)]) * 2 / L
w = w * L / 2
A, I, ks = W, W**3 / 12, 5 / 6
m = lambda a, b: (a * w) @ b.T
K = np.block([[ks * G * A * m(D, D), -ks * G * A * m(D, P)], [-ks * G * A * m(P, D), E * I * m(D, D) + ks * G * A * m(P, P)]])
M = np.block([[rho * A * m(P, P), np.zeros((N, N))], [np.zeros((N, N)), rho * I * m(P, P)]])
C = np.linalg.inv(np.linalg.cholesky(M))
lam = np.linalg.eigvalsh(C @ K @ C.T)
bend = np.sqrt(np.clip(lam, 0, None)) / (2 * np.pi)
bend = bend[bend > 1.0]
rod = np.arange(1, 200) * np.sqrt(E / rho) / (2 * L)
f = np.sort(np.concatenate([bend, rod]))
print("six lowest:", np.round(f[:6], 1), " first width shear mode about", round(np.sqrt(G / rho) / (2 * W)), "Hz")
out = {str(n): round(float(f[n - 1]), 2) for n in [*range(1, 32), 94, 95, 96]}
(here / "simple.json").write_text(json.dumps(out, indent=1) + "\n")
print(out)
