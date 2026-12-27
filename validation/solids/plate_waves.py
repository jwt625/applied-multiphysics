# SPDX-License-Identifier: GPL-3.0-or-later
"""Reference frequencies of guided waves in a free cubic crystal plate (DevLog-072).

Plate -h/2 < z < h/2 with free faces, displacement u(z) exp(i k x), all three components, no assumption on the coupling
between the plane of propagation and the shear across it.

Route 1: Legendre spectral Galerkin over the thickness (order N): (A + ik (B - B^T) + k^2 G) u = w^2 M u with the full
stiffness tensor c_ijkl turned as a 4-index tensor (no Voigt or Bond matrices).
Route 2: partial waves. In a mirror plane the waves of one frequency are u = sum_j a_j (cos or sin)(q_j z); q_j^2 are
the two roots of the 2 x 2 Christoffel equation and the free faces give a 2 x 2 determinant per symmetry. Its root next
to each value of route 1 must agree.
For an isotropic solid the determinant is the Rayleigh-Lamb equation, which is evaluated as a third check in its
textbook form tan(q h/2) / tan(p h/2) = -(4 k^2 p q / (q^2 - k^2)^2)^(+-1), + for symmetric modes, without the
divisions. All three share only the wave equation.

A strip of length L that cannot move along x at both ends carries k = n pi / L; the reference list holds the frequencies
of all n, sorted. The elastic constants of silicon are those of materials/silicon.yaml (Hall 1967, p.758 Table III;
density p.757). Plate size: example values.

Output: validation/solids/plate_waves.json. Run: cd validation && uv run python solids/plate_waves.py
"""

from __future__ import annotations

import json
from functools import partial
from pathlib import Path

import numpy as np
from numpy.polynomial import legendre
from scipy.linalg import eigh
from scipy.optimize import brentq

HERE = Path(__file__).parent
SI = {"C11": 165.64e9, "C12": 63.94e9, "C44": 79.51e9, "rho": 2329.0}
H, L = 10e-6, 40e-6


def cubic(c11: float, c12: float, c44: float) -> np.ndarray:
    d = np.eye(3)
    c = c12 * np.einsum("ij,kl->ijkl", d, d) + c44 * (np.einsum("ik,jl->ijkl", d, d) + np.einsum("il,jk->ijkl", d, d))
    for i in range(3):
        c[i, i, i, i] += c11 - c12 - 2 * c44
    return c


def turned(c: np.ndarray, axes: np.ndarray) -> np.ndarray:
    """Components along new axes; rows of `axes` = new axes in crystal coordinates."""
    r = axes / np.linalg.norm(axes, axis=1)[:, None]
    assert np.allclose(r @ r.T, np.eye(3), atol=1e-14)
    return np.einsum("ai,bj,ck,dl,ijkl->abcd", r, r, r, r, c)


def galerkin(c: np.ndarray, rho: float, h: float, k: float, n: int) -> np.ndarray:
    """Angular frequencies of the waves in the plane of propagation; the shear waves across it must not couple."""
    x, w = legendre.leggauss(n + 2)
    p = np.stack([legendre.legval(x, np.eye(n)[j]) for j in range(n)])
    dp = np.stack([legendre.legval(x, legendre.legder(np.eye(n)[j])) if j else 0 * x for j in range(n)]) * 2 / h
    w = w * h / 2
    pp, pd, dd = (p * w) @ p.T, (p * w) @ dp.T, (dp * w) @ dp.T
    # weak form: conj(e_ij(v)) c_ijkl e_kl(u), d/dx -> ik, d/dz
    cxx, cxz, czx, czz = c[:, 0, :, 0], c[:, 0, :, 2], c[:, 2, :, 0], c[:, 2, :, 2]
    a = k * k * np.kron(cxx, pp) + np.kron(czz, dd) - 1j * k * np.kron(cxz, pd) + 1j * k * np.kron(czx, pd.T)
    m = rho * np.kron(np.eye(3), pp)
    y = np.arange(n, 2 * n)
    xz = np.r_[0:n, 2 * n : 3 * n]
    assert np.max(np.abs(a[np.ix_(xz, y)])) < 1e-12 * np.max(np.abs(a)), "in-plane and out-of-plane motion couple"
    a, m = a[np.ix_(xz, xz)], m[np.ix_(xz, xz)]
    return np.sqrt(np.abs(eigh((a + a.conj().T) / 2, m, eigvals_only=True)))


def free_faces(c: np.ndarray, rho: float, h: float, k: float, sym: bool, om: float) -> float:
    c11, c13, c33, c55 = c[0, 0, 0, 0], c[0, 0, 2, 2], c[2, 2, 2, 2], c[0, 2, 0, 2]
    a, b = rho * om**2 - c11 * k * k, rho * om**2 - c55 * k * k
    # (a - c55 q^2)(b - c33 q^2) = (c13 + c55)^2 k^2 q^2
    q2 = np.roots([c55 * c33, -(a * c33 + b * c55 + ((c13 + c55) * k) ** 2), a * b]).astype(complex)
    cols = []
    for q in np.sqrt(q2):
        # u_x = cos(qz) (sym) / sin(qz), u_z = i r sin(qz) (sym) / -i r cos(qz); r from the first Christoffel row
        r = (a - c55 * q * q) / ((c13 + c55) * k * q)
        s, co = np.sin(q * h / 2), np.cos(q * h / 2)
        if sym:
            sxz, szz = c55 * (-q + (-1) * k * r) * s, (c13 * k + c33 * q * r) * co
        else:
            sxz, szz = c55 * (q + k * r) * co, (c13 * k + c33 * q * r) * s
        # column factor that makes both entries even in q: the sign of the root does not matter
        cols.append([sxz, szz] if sym else [sxz / q, szz / q])
    m = np.array(cols).T
    d = m[0, 0] * m[1, 1] - m[0, 1] * m[1, 0]
    # equal roots cancel; two complex-conjugate roots make the difference imaginary
    d = d / (q2[0] - q2[1])
    return float(d.real if abs(d.real) >= abs(d.imag) else d.imag)


def rayleigh_lamb(cl: float, ct: float, h: float, k: float, om: float) -> float:
    p, q = np.sqrt(complex((om / cl) ** 2 - k * k)), np.sqrt(complex((om / ct) ** 2 - k * k))
    a, b = (q * q - k * k) ** 2, 4 * k * k * p * q
    sq, cq, sp, cp = np.sin(q * h / 2), np.cos(q * h / 2), np.sin(p * h / 2), np.cos(p * h / 2)
    scale = (abs(a) + abs(b)) * (abs(sq) + abs(cq)) * (abs(sp) + abs(cp))
    return min(abs(a * sq * cp + b * cq * sp), abs(b * sq * cp + a * cq * sp)) / scale


def strip(c: np.ndarray, rho: float, h: float, length: float, nk: int, keep: int) -> dict:
    rows, worst, conv = [], 0.0, 0.0
    for n in range(1, nk + 1):
        k = n * np.pi / length
        om = galerkin(c, rho, h, k, 24)
        om2 = galerkin(c, rho, h, k, 18)
        conv = max(conv, float(np.max(np.abs(om2[:7] / om[:7] - 1))))
        for j in range(7):
            best = np.inf
            for sym in (True, False):
                lo, hi = om[j] * (1 - 1e-5), om[j] * (1 + 1e-5)
                f = partial(free_faces, c, rho, h, k, sym)
                if f(lo) * f(hi) < 0:
                    root = brentq(f, lo, hi, xtol=1e-14 * om[j], rtol=1e-14)
                    best = min(best, abs(root / om[j] - 1))
            worst = max(worst, best)
            rows.append([float(om[j] / (2 * np.pi)), n])
    # thickness resonances (k = 0) that the end conditions allow: motion along z only
    for m in range(1, 4):
        rows.append([float(m / (2 * h) * np.sqrt(c[2, 2, 2, 2] / rho)), 0])
    rows.sort()
    rows = rows[:keep]
    f_hz, waves = [r[0] for r in rows], [r[1] for r in rows]
    return {"f_Hz": f_hz, "half_waves": waves, "routes_agree": worst, "order_18_vs_24": conv}


def square_plate(e: float, nu: float, rho: float, a: float, h: float, keep: int) -> list[float]:
    """Exact frequencies (Hz) of an isotropic plate a x a x h whose side faces are held along z and along their own
    direction in the plane: standing plate waves of wave number pi sqrt(m^2 + n^2) / a, and the shear waves across."""
    lam, mu = e * nu / ((1 + nu) * (1 - 2 * nu)), e / (2 * (1 + nu))
    c = cubic(lam + 2 * mu, lam, mu)
    out = []
    for m in range(5):
        for n in range(5):
            k = np.pi * np.hypot(m, n) / a
            if m and n:   # the wave with motion along z needs both
                out += list(galerkin(c, rho, h, k, 18)[:4] / (2 * np.pi))
            if m or n:
                out.append(float(np.sqrt(mu / rho) * k / (2 * np.pi)))
    return sorted(float(f) for f in out)[:keep]


def main() -> None:
    out: dict = {"thickness_m": H, "length_m": L, **SI, "cases": {}}
    # isotropic check, E 160 GPa and nu 0.25 as test numbers
    e, nu, rho = 160e9, 0.25, 2329.0
    lam, mu = e * nu / ((1 + nu) * (1 - 2 * nu)), e / (2 * (1 + nu))
    iso = cubic(lam + 2 * mu, lam, mu)
    r = strip(iso, rho, H, L, 10, 12)
    cl, ct = np.sqrt((lam + 2 * mu) / rho), np.sqrt(mu / rho)
    waves = [(f, n) for f, n in zip(r["f_Hz"], r["half_waves"], strict=True) if n]
    rl = float(max(rayleigh_lamb(cl, ct, H, n * np.pi / L, 2 * np.pi * f) for f, n in waves))
    out["isotropic_check"] = {"E": e, "nu": nu, "rho": rho, "rayleigh_lamb_residual": rl, **r}
    c = cubic(SI["C11"], SI["C12"], SI["C44"])
    for name, ax in {"100": [[1, 0, 0], [0, 1, 0], [0, 0, 1]], "110": [[1, 1, 0], [-1, 1, 0], [0, 0, 1]]}.items():
        out["cases"][name] = strip(turned(c, np.array(ax, float)), SI["rho"], H, L, 10, 12)
    out["square_plate"] = {"E": 200e9, "nu": 0.3, "rho": 8000.0, "a": 10.0, "h": 1.0}
    out["square_plate"]["f_Hz"] = square_plate(200e9, 0.3, 8000.0, 10.0, 1.0, 8)
    print(out["square_plate"])
    for r in (out["isotropic_check"], *out["cases"].values()):
        print(r)
        assert r["routes_agree"] < 1e-8 and r["order_18_vs_24"] < 1e-9
    assert rl < 1e-6
    (HERE / "plate_waves.json").write_text(json.dumps(out, indent=1) + "\n")


if __name__ == "__main__":
    main()
