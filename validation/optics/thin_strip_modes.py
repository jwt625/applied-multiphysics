# SPDX-License-Identifier: GPL-3.0-or-later
"""Thin nitride strip (sims/thin-nitride-strip-top-oxide.yaml, -substrate-leakage.yaml): a second, independent method beside
the finite differences of thin_strip_fd.py. Film mode matching: the section is cut into the part with the strip and the part
beside it; in each the field is a sum of the slab modes of the layer stack (Ey = 0 and Hy = 0 families) with exact hyperbolic
functions along x, and Ey, Ez, Hy and Hz are matched on the side wall of the strip. The slab modes come from high-order
polynomial elements that shrink towards the strip faces. For the leakage the coordinate in the silicon is rotated into the
complex plane. Half window with an electric wall on x = 0, electric walls outside.

Run: cd validation && uv run python optics/thin_strip_modes.py    (writes optics/thin_strip_modes.json)
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import scipy.linalg as la

LAM, N_SIN, N_OX, N_SI, N_AIR = 1.55, 1.9962797317, 1.4444232909, 3.4784333072, 1.0
W_STRIP, T_STRIP, WIDTH = 1.5, 0.08, 20.0
K0 = 2 * np.pi / LAM


def toward(a: float, b: float, first: float, h_max: float, ends: tuple[bool, bool]) -> np.ndarray:
    """Nodes from a to b, small at the marked ends, doubling up to h_max."""
    def one(length: float) -> list[float]:
        x, h = [0.0], first
        while x[-1] < length:
            x.append(x[-1] + h)
            h = min(2 * h, h_max)
        return [v * length / x[-1] for v in x]
    if all(ends):
        half = np.array(one((b - a) / 2))
        return np.concatenate([a + half, (b - half[::-1])[1:]])
    x = np.array(one(b - a))
    return a + x if ends[0] else b - x[::-1]


def elements(nodes: np.ndarray, dz: np.ndarray, order: int):
    """Matrices of the 1D elements: function returning int w u v, int w u v', int w u' v' for a weight per element."""
    g, wg = np.polynomial.legendre.leggauss(order + 2)
    # hierarchic shapes: two linear ones and integrated Legendre polynomials
    leg = np.polynomial.legendre.legvander(g, order)
    shape = [(1 - g) / 2, (1 + g) / 2] + [(leg[:, k] - leg[:, k - 2]) / np.sqrt(4 * k - 2) for k in range(2, order + 1)]
    slope = [-np.ones_like(g) / 2, np.ones_like(g) / 2] + [leg[:, k - 1] * np.sqrt((2 * k - 1) / 2) for k in range(2, order + 1)]
    s, d = np.array(shape), np.array(slope)
    ss, sd, dd = (s * wg) @ s.T, (s * wg) @ d.T, (d * wg) @ d.T
    n_el = len(nodes) - 1
    dofs = np.array([[e, e + 1, *(n_el + 1 + e * (order - 1) + np.arange(order - 1))] for e in range(n_el)])
    size = n_el * order + 1

    def assemble(w: np.ndarray, kind: str) -> np.ndarray:
        out = np.zeros((size, size), dtype=np.result_type(dz, float))
        for e in range(n_el):
            j = dz[e] / 2
            out[np.ix_(dofs[e], dofs[e])] += w[e] * {"ss": ss * j, "sd": sd, "dd": dd / j}[kind]
        return out

    return assemble, size, n_el


def slab_modes(k: np.ndarray, m: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """k v = lam m v with v^T m v = 1 (without conjugation)."""
    lam, v = la.eigh(k, m) if np.isrealobj(k) else la.eig(k, m)
    return lam, v / np.sqrt(np.einsum("ij,ik,kj->j", v, m, v).astype(v.dtype))


def solve(top: float, below: float, silicon: bool, guess: float, order: int = 6, first: float = 0.005, h_max: float = 1.0) -> tuple[float, float, int]:
    air, t_si = 6.0, 2.0
    parts = [toward(-below, 0, first, h_max, (False, True)), toward(0, T_STRIP, first, h_max, (True, True))[1:],
             toward(T_STRIP, T_STRIP + top, first, h_max, (True, False))[1:], toward(T_STRIP + top, T_STRIP + top + air, 0.1, h_max, (True, False))[1:]]
    if silicon:
        parts.insert(0, np.linspace(-below - t_si, -below, 21)[:-1])
    y = np.concatenate(parts)
    mid, dz = (y[1:] + y[:-1]) / 2, np.diff(y)
    if silicon:
        dz = np.where(mid < -below, dz * (1 - 1.0j), dz)
    beside = np.where(mid < -below, N_SI**2 if silicon else N_OX**2, np.where(mid < T_STRIP + top, N_OX**2, N_AIR**2))
    strip = np.where((mid > 0) & (mid < T_STRIP), N_SIN**2, beside)
    assemble, size, n_el = elements(y, dz, order)
    one = np.ones(n_el)
    inner = np.array([i for i in range(size) if i not in (0, n_el)])  # Ex, Ez = 0 on the walls above and below
    mass = assemble(one, "ss")
    sec = []
    for eps in (strip, beside):
        q2, f = slab_modes((K0**2 * assemble(eps, "ss") - assemble(one, "dd"))[np.ix_(inner, inner)], mass[np.ix_(inner, inner)])
        phi = np.zeros((size, len(inner)), dtype=f.dtype)
        phi[inner] = f
        p2, chi = slab_modes(K0**2 * mass - assemble(1 / eps, "dd"), assemble(1 / eps, "ss"))
        sec.append((eps, q2, phi, p2, chi))
    (e1, q1, f1, p1, c1), (e2, q2, f2, p2, c2) = sec
    m1 = assemble(1 / e1, "ss")
    o21, p21 = f2.T @ mass @ f1, c2.T @ m1 @ c1
    a2, b2 = o21 * q1 / q2[:, None], p21 * p1 / p2[:, None]  # amplitudes beside the strip from Hy and Ey
    r1, r2 = f1.T @ assemble(1 / e1, "sd") @ c1, f1.T @ assemble(1 / e2, "sd") @ c2
    s1 = c1.T @ assemble(1 / e1, "sd")
    h1, h2, c12 = s1 @ f1, s1 @ f2, c1.T @ m1 @ c2
    half, rest = W_STRIP / 2, WIDTH - W_STRIP / 2

    def matrix(beta: complex) -> np.ndarray:
        def tanh_k(k2: np.ndarray, length: float) -> tuple[np.ndarray, np.ndarray]:
            k = np.sqrt(beta**2 - k2 + 0j)
            t = np.tanh(k * length)
            return k * t, k / t
        (s_e1, s_m1), (s_e2, s_m2) = tuple(tanh_k(q1, half)[:1] + tanh_k(p1, half)[1:]), tuple(tanh_k(q2, rest)[:1] + tanh_k(p2, rest)[1:])
        s_e2, s_m2 = -s_e2, -s_m2
        g = beta / K0
        return np.block([
            [np.diag(s_e1) - (o21.T * s_e2) @ a2, -g * (r1 - r2 @ b2)],
            [g * (h1 - h2 @ a2), np.diag(s_m1) - (c12 * s_m2) @ b2],
        ])

    def smallest(beta: complex) -> complex:
        m = matrix(beta)
        scale = np.sqrt(np.abs(np.diag(m)))
        m = m / scale[:, None] / scale
        lu = la.lu_factor(m)
        v = np.ones(len(m), dtype=complex)
        val = 0j
        for _ in range(12):
            w = la.lu_solve(lu, v)
            val = (v @ v) / (v @ w) if abs(v @ w) > 0 else 0j
            v = w / la.norm(w)
        return val

    # secant search for the index at which the matching matrix is singular
    n0, n1 = complex(guess), complex(guess + 2e-6)
    f0, f1_ = smallest(n0 * K0), smallest(n1 * K0)
    for _ in range(25):
        n2 = n1 - f1_ * (n1 - n0) / (f1_ - f0)
        n0, f0, n1 = n1, f1_, n2
        if abs(n1 - n0) < 1e-13:
            break
        f1_ = smallest(n1 * K0)
    else:
        raise RuntimeError("search did not converge")
    return float(n1.real), float(abs(n1.imag) * K0 * 1e6 * 20 / np.log(10)), 2 * size - 2


def main() -> None:
    fd = json.loads(Path(__file__).with_name("thin_strip_fd.json").read_text())["cases"]
    out = []
    for c in fd:
        top, below, silicon = c["oxide_above_um"], c["oxide_below_um"], c["silicon_below"]
        # the starts are round numbers, not the values of the other method
        guess = 1.452 if top == 5 else 1.4475 if top == 1 else 1.4452
        runs = [solve(top, below, silicon, guess, o, f) for o, f in ((4, 0.01), (6, 0.005), (8, 0.0025))]
        row = {"oxide_above_um": top, "oxide_below_um": below, "silicon_below": silicon, "unknowns": [u for *_, u in runs], "n_eff_runs": [round(n, 8) for n, *_ in runs], "n_eff": round(runs[-1][0], 7)}
        if silicon:
            row |= {"loss_db_per_m_runs": [round(d, 4) for _, d, _ in runs], "loss_db_per_m": round(runs[-1][1], 3)}
        print(row, "| other method", c["n_eff"], c.get("loss_db_per_m"), flush=True)
        out.append(row)
    Path(__file__).with_suffix(".json").write_text(json.dumps({"indices": {"nitride": N_SIN, "oxide": N_OX, "silicon": N_SI, "air": N_AIR}, "wavelength_um": LAM, "cases": out}, indent=1) + "\n")


if __name__ == "__main__":
    main()
