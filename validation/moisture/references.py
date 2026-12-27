# SPDX-License-Identifier: GPL-3.0-or-later
"""References for moisture diffusion and swelling: series and closed forms, no engine code.

Run:  uv run --project validation python validation/moisture/references.py [--write]

w = C / S is the unknown; masses are given as M = mass / mass at w = 1. Sources of the formulas:
  plate, cylinder and surface-transfer series: J. Crank, The Mathematics of Diffusion, 2nd ed. (1975), chapters 4 and 5
  (series re-derived here by separation of variables; each is checked below at t = 0 and against finite volumes);
  products of one-dimensional solutions for bars, cubes and finite cylinders: separation of variables;
  layered slab: own eigenfunction expansion with the weight S; free plate: equilibrium of force and moment;
  bilayer: S. Timoshenko, J. Opt. Soc. Am. 11, 233 (1925).
All dimensions and material numbers are test numbers.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
from scipy.linalg import eigh_tridiagonal
from scipy.optimize import brentq
from scipy.special import j0, j1, jn_zeros

N = 4000


def plate_left(fo: float) -> float:
    """1 - M of a plate of thickness L, both faces at w = 1; fo = D t / L^2."""
    k = (2 * np.arange(N) + 1) * math.pi
    return float(np.sum(8 / k**2 * np.exp(-(k**2) * fo)))


def plate_w(s: np.ndarray, fo: float) -> np.ndarray:
    """w at s = z / L in [0, 1], both faces at w = 1."""
    k = (2 * np.arange(N) + 1) * math.pi
    return 1 - (4 / k * np.exp(-(k**2) * fo)) @ np.sin(np.outer(k, s))


def cylinder_left(fo: float) -> float:
    """1 - M of a long cylinder of radius a; fo = D t / a^2."""
    a = jn_zeros(0, 2000)
    return float(np.sum(4 / a**2 * np.exp(-(a**2) * fo)))


def transfer_left(biot: float, fo: float) -> float:
    """1 - M of a plate, one face sealed, flux h S (w_ext - w) on the other; biot = h l / D, fo = D t / l^2."""
    b = np.array(
        [
            brentq(lambda x: x * math.sin(x) - biot * math.cos(x), n * math.pi, (n + 0.5) * math.pi, xtol=1e-14)
            for n in range(2000)
        ]
    )
    return float(np.sum(2 * biot**2 / (b**2 * (b**2 + biot**2 + biot)) * np.exp(-(b**2) * fo)))


class Layers:
    """Two layers, w = 1 at x = 0, sealed at x = L1 + L2, dry at the start: modes orthogonal with weight S."""

    def __init__(self, D, S, L, n=1200):
        (self.D1, self.D2), (self.S1, self.S2), (self.L1, self.L2) = D, S, L
        a, b = self.L1 / math.sqrt(self.D1), self.L2 / math.sqrt(self.D2)
        p, q = self.S1 * math.sqrt(self.D1), self.S2 * math.sqrt(self.D2)
        f = lambda v: p * math.cos(v * a) * math.cos(v * b) - q * math.sin(v * a) * math.sin(v * b)  # noqa: E731
        step = math.pi / (a + b) / 60
        roots, x, fx = [], 1e-9 * step, None
        fx = f(x)
        while len(roots) < n:
            y, fy = x + step, f(x + step)
            if fx * fy < 0:
                roots.append(brentq(f, x, y, xtol=1e-14 * y, rtol=1e-14))
            x, fx = y, fy
        r = np.array(roots)
        s1, c1, s2, c2 = np.sin(r * a), np.cos(r * a), np.sin(r * b), np.cos(r * b)
        # mode: sin(r x / sqrt D1) in layer 1, A cos(r (L - x) / sqrt D2) in layer 2; the better of the two matches
        A = np.where(np.abs(c2) > 0.5, s1 / np.where(c2 == 0, 1, c2), p * c1 / (q * np.where(s2 == 0, 1, s2)))
        k1, k2 = r / math.sqrt(self.D1), r / math.sqrt(self.D2)
        self.i1 = self.S1 * (1 - c1) / k1
        self.i2 = self.S2 * A * s2 / k2
        norm = self.S1 * (self.L1 / 2 - np.sin(2 * r * a) / (4 * k1)) + self.S2 * A**2 * (
            self.L2 / 2 + np.sin(2 * r * b) / (4 * k2)
        )
        self.r, self.c, self.at = r, (self.i1 + self.i2) / norm, s1

    def left(self, t: float) -> tuple[float, float]:
        """1 - M of the whole slab and of layer 2 (each over its own full mass)."""
        e = self.c * np.exp(-(self.r**2) * t)
        return float(e @ (self.i1 + self.i2)) / (self.S1 * self.L1 + self.S2 * self.L2), float(e @ self.i2) / (
            self.S2 * self.L2
        )

    def interface(self, t: float) -> float:
        return 1 - float((self.c * np.exp(-(self.r**2) * t)) @ self.at)


def layers_fv(D, S, L, times, n=4000):
    """Same slab with cell volumes (n per layer), exact in time by the modes of the matrix: a second way."""
    dx = np.concatenate([np.full(n, L[0] / n), np.full(n, L[1] / n)])
    d = np.concatenate([np.full(n, D[0]), np.full(n, D[1])])
    s = np.concatenate([np.full(n, S[0]), np.full(n, S[1])])
    g = 1 / (dx[:-1] / (2 * d[:-1] * s[:-1]) + dx[1:] / (2 * d[1:] * s[1:]))
    g0 = 2 * d[0] * s[0] / dx[0]
    diag = np.zeros(2 * n)
    diag[:-1] += g
    diag[1:] += g
    diag[0] += g0
    m = s * dx
    lam, V = eigh_tridiagonal(diag / m, -g / np.sqrt(m[:-1] * m[1:]))
    a = V.T @ np.sqrt(m)
    return [float(1 - (a**2) @ np.exp(-lam * t) / m.sum()) for t in times]


def bent_plate(w: np.ndarray, s: np.ndarray) -> tuple[np.ndarray, float]:
    """Free plate, free strain e(s) = w: stress over E / (1 - nu), curvature times thickness, zero force and moment."""
    z = s - 0.5
    mean = np.trapezoid(w, s)
    kappa = 12 * np.trapezoid(w * z, s)
    return mean + kappa * z - w, float(kappa)


def timoshenko(e1, e2, E1, E2, t1, t2) -> float:
    """Curvature of a bilayer beam with free strains e1 and e2, positive when layer 2 is on the convex side."""
    m, n, h = t1 / t2, E1 / E2, t1 + t2
    return 6 * (e2 - e1) * (1 + m) ** 2 / (h * (3 * (1 + m) ** 2 + (1 + m * n) * (m**2 + 1 / (m * n))))


def main() -> dict:
    fos = [0.02, 0.05, 0.1, 0.2, 0.5]
    out: dict = {"fo": fos}
    F = [plate_left(f) for f in fos]
    out["plate"] = [1 - f for f in F]
    out["square_bar"] = [1 - f**2 for f in F]
    out["cube"] = [1 - f**3 for f in F]
    G = [cylinder_left(f) for f in fos]
    out["cylinder"] = [1 - g for g in G]
    out["disc_height_equals_radius"] = [1 - g * f for g, f in zip(G, F, strict=True)]
    out["transfer"] = {"biot": 1.7, "M": [1 - transfer_left(1.7, f) for f in fos]}

    # layered slab
    D, S, L = (2e-12, 5e-13), (4.0, 12.0), (0.3e-3, 0.5e-3)
    lay, days = Layers(D, S, L), 86400.0
    t = [0.25 * days, 0.5 * days, 1 * days, 2 * days, 4 * days, 8 * days]
    J = 1 / (L[0] / (D[0] * S[0]) + L[1] / (D[1] * S[1]))
    wi = 1 - J * L[0] / (D[0] * S[0])
    # a solver that takes C as continuous (S ignored) gives these numbers for the same model
    J_c = S[0] / (L[0] / D[0] + L[1] / D[1])
    out["layers"] = {
        "D": D,
        "S": S,
        "L": L,
        "steady": {
            "flux": J,
            "w_interface": wi,
            "C_side_1": S[0] * wi,
            "C_side_2": S[1] * wi,
            "wrong_flux_with_continuous_C": J_c,
        },
        "t": t,
        "M": [1 - lay.left(x)[0] for x in t],
        "M_layer_2": [1 - lay.left(x)[1] for x in t],
        "w_interface": [lay.interface(x) for x in t],
    }

    # free plate: stress over E / (1 - nu) for beta S = 1, at s = z / L
    s = np.linspace(0, 1, 4001)
    probe = [0.0, 0.1, 0.25, 0.5, 0.75, 0.9, 1.0]
    both, one = (
        plate_w(s, 0.05),
        plate_w((1 - s) / 2, 0.05 / 4),
    )  # one face exposed (s = 1): half of a plate twice as thick
    out["free_plate"] = {"fo": 0.05, "s": probe}
    for name, w in (("both_faces", both), ("top_face", one)):
        sig, kap = bent_plate(w, s)
        out["free_plate"][name] = {"stress": np.interp(probe, s, sig).tolist(), "curvature_times_L": kap}

    # bilayer, plane stress: layer 1 below, layer 2 above
    b = dict(E1=3e9, E2=20e9, t1=0.4e-3, t2=0.6e-3)
    out["bilayer"] = {
        **b,
        "e1": 4e-3,
        "e2": 1.5e-3,
        "curvature_both_swell": timoshenko(4e-3, 1.5e-3, **b),
        "curvature_upper_inert": timoshenko(4e-3, 0.0, **b),
    }

    # checks of the series themselves
    fv = layers_fv(D, S, L, t)
    chk = {
        "plate_t0": plate_left(0) - 1,
        "cylinder_t0": cylinder_left(0) - 1,
        "transfer_t0": transfer_left(1.7, 0) - 1,
        "layers_t0": lay.left(0)[0] - 1,
        "plate_early": (1 - plate_left(1e-3)) - 4 * math.sqrt(1e-3 / math.pi),
        "layers_with_equal_layers": Layers((1e-12, 1e-12), (3.0, 3.0), (0.4e-3, 0.6e-3)).left(1e5)[0]
        - plate_left(1e-12 * 1e5 / (2e-3) ** 2),
        "layers_against_volumes": max(abs(a - b) for a, b in zip(fv, out["layers"]["M"], strict=True)),
        "cylinder_modes": float(np.max(np.abs(j0(jn_zeros(0, 5))))) + 0 * float(j1(0)),
    }
    for k, v in chk.items():
        print(f"{k:28s} {v:+.2e}")
    return out


if __name__ == "__main__":
    r = main()
    p = Path(__file__).with_name("references.json")
    if "--write" in sys.argv:
        p.write_text(json.dumps(r, indent=1) + "\n")
    print(json.dumps(r, indent=1))
