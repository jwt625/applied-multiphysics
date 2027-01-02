# SPDX-License-Identifier: GPL-3.0-or-later
"""Reference values for laminar flow: closed forms, series and similarity solutions, each computed by two routes.

Usage (from validation/):
  uv run python fluids/closed_forms.py            # write fluids/closed-forms.json
  uv run python fluids/closed_forms.py --check    # compute again and compare with the stored file, write nothing

Route 1 gives the stored value (closed form, series or shooting). Route 2 solves or checks the governing equations
on its own, mostly by Chebyshev collocation. Where the flow has been reduced to ordinary differential equations
(FC-07, FC-08, FC-12, FC-17, FC-19, FC-21) both routes start from the same reduced equations. `disagreement`
is the relative difference of the two (absolute where the value is zero). Where route 2 is a check of the
equations, `second_route` is null and `disagreement` is their relative residual. Every quantity is
dimensionless; the inputs are synthetic.
The entries are described in DevLog/research/fluids/closed-forms-and-textbook.md.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "a"))

from common import iso_now, versions  # noqa: E402  (pins the BLAS threads before numpy loads)

import mpmath as mp  # noqa: E402  isort: skip
import numpy as np  # noqa: E402  isort: skip
from numpy.polynomial.legendre import leggauss  # noqa: E402  isort: skip
from scipy.integrate import solve_bvp, solve_ivp  # noqa: E402  isort: skip
from scipy.linalg import eig, expm  # noqa: E402  isort: skip
from scipy.optimize import brentq, fsolve, minimize_scalar  # noqa: E402  isort: skip
from scipy.special import j0, j1, jn_zeros, jv  # noqa: E402  isort: skip

OUT = Path(__file__).with_name("closed-forms.json")
PI = math.pi
Rows = list[tuple]  # (quantity, route 1, route 2), or (quantity, route 1, None, relative residual of the equations)


# --- Chebyshev collocation ------------------------------------------------------------------------------------

def cheb(n: int, a: float, b: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Points from a to b (n + 1), differentiation matrix, Clenshaw-Curtis weights."""
    k = np.arange(n + 1)
    x = -np.cos(PI * k / n)
    c = np.where((k == 0) | (k == n), 2.0, 1.0) * (-1.0) ** k
    dx = x[:, None] - x[None, :] + np.eye(n + 1)
    d = np.outer(c, 1 / c) / dx
    d -= np.diag(d.sum(axis=1))
    w = np.zeros(n + 1)
    v = np.ones(n - 1)
    th = PI * k[1:-1] / n
    for j in range(1, n // 2 + n % 2):
        v -= 2 * np.cos(2 * j * th) / (4 * j * j - 1)
    if n % 2 == 0:
        v -= np.cos(n * th) / (n * n - 1)
    w[1:-1] = 2 * v / n
    w[0] = w[-1] = 1 / (n * n - 1) if n % 2 == 0 else 1 / n**2
    s = (b - a) / 2
    return a + (x + 1) * s, d / s, w * s


def value_at(x: np.ndarray, f: np.ndarray, x0: float) -> Any:
    """Barycentric interpolation on Chebyshev points."""
    hit = np.isclose(x, x0, rtol=0, atol=1e-14)
    if hit.any():
        return f[hit][0]
    w = (-1.0) ** np.arange(len(x))
    w[0] *= 0.5
    w[-1] *= 0.5
    q = w / (x0 - x)
    return (q @ f) / q.sum()


def linear_bvp(op: np.ndarray, rhs: np.ndarray, rows: list[tuple[int, np.ndarray, complex]]) -> np.ndarray:
    a, r = op.copy(), rhs.copy()
    for i, row, val in rows:
        a[i], r[i] = row, val
    return np.linalg.solve(a, r)


def newton(res: Callable[[np.ndarray], np.ndarray], jac: Callable[[np.ndarray], np.ndarray],
           f: np.ndarray) -> np.ndarray:
    for _ in range(40):
        step = np.linalg.solve(jac(f), -res(f))
        f = f + step
        if np.abs(step).max() < 1e-12:
            return f
    raise RuntimeError("Newton did not converge")


# --- Flow only, steady ------------------------------------------------------------------------------------------

def annulus() -> Rows:
    ri, ro, g, mu = 0.5, 1.0, 1.0, 1.0
    ln = math.log(ro / ri)

    def slope(r: float) -> float:
        return g / (4 * mu) * (-2 * r + (ro**2 - ri**2) / (r * ln))

    flow = PI * g / (8 * mu) * (ro**4 - ri**4 - (ro**2 - ri**2) ** 2 / ln)
    rm = math.sqrt((ro**2 - ri**2) / (2 * ln))
    umax = g / (4 * mu) * (ro**2 - rm**2 + (ro**2 - ri**2) * math.log(rm / ro) / ln)
    r, d, w = cheb(40, ri, ro)
    e = np.eye(len(r))
    u = linear_bvp(d @ d + np.diag(1 / r) @ d, np.full(len(r), -g / mu), [(0, e[0], 0), (-1, e[-1], 0)])
    top = brentq(lambda x: value_at(r, d @ u, x), 0.6, 0.9, xtol=1e-14)
    return [("flow_rate", flow, 2 * PI * w @ (r * u)), ("u_max", umax, value_at(r, u, top)),
            ("shear_inner", mu * slope(ri), mu * (d @ u)[0]), ("shear_outer", -mu * slope(ro), -mu * (d @ u)[-1])]


def duct_velocity(x: np.ndarray, y: np.ndarray, a: float, b: float, terms: int = 200) -> np.ndarray:
    """-laplace(u) = 1 on |x| < a/2, |y| < b/2; single series in the short direction b."""
    out = (b * b / 4 - y * y) / 2
    for i in range(terms):
        m = (2 * i + 1) * PI / b
        ratio = np.exp(m * (np.abs(x) - a / 2)) * (1 + np.exp(-2 * m * np.abs(x))) / (1 + math.exp(-m * a))
        out = out - 4 * (-1) ** i / (b * m**3) * np.cos(m * y) * ratio
    return out


def duct(aspect: float) -> Rows:
    """Sides aspect x 1. f Re (Fanning, hydraulic diameter), Nu for uniform axial heating (H1) and uniform wall T."""
    a, b = aspect, 1.0
    dh = 2 * a * b / (a + b)
    odd = np.arange(1, 400, 2)
    mean = b * b / 12 * (1 - 192 * b / (PI**5 * a) * np.sum(np.tanh(odd * PI * a / (2 * b)) / odd**5))
    centre = float(duct_velocity(np.array(0.0), np.array(0.0), a, b))
    m, n = np.meshgrid(odd, odd, indexing="ij")
    lam = (m * PI / a) ** 2 + (n * PI / b) ** 2
    u_mn = 16 / (PI**2 * m * n) / lam  # double sine series, mean square of a mode is 1/4
    nu_h1 = dh**2 / 4 * mean**2 / np.sum(u_mn**2 / lam / 4)
    # uniform wall temperature: lowest eigenvalue, Galerkin in cosines of the quarter duct
    k = np.arange(1, 24, 2)
    gx, gw = leggauss(60)
    x, wx = (gx + 1) * a / 4, gw * a / 4
    y, wy = (gx + 1) * b / 4, gw * b / 4
    cx, cy = np.cos(np.outer(k, PI * x / a)), np.cos(np.outer(k, PI * y / b))
    uu = duct_velocity(x[:, None], y[None, :], a, b) / mean
    size = len(k) ** 2
    mass = np.einsum("ix,jy,xy,kx,ly,x,y->ijkl", cx, cy, uu, cx, cy, wx, wy, optimize=True).reshape(size, size)
    stiff = (((k * PI / a) ** 2)[:, None] + ((k * PI / b) ** 2)[None, :]).ravel() * a * b / 16
    nu_t = dh**2 / 4 / np.linalg.eigvalsh(mass / np.sqrt(np.outer(stiff, stiff))).max()

    # route 2: two-dimensional Chebyshev collocation on the whole cross-section
    q = 36
    xc, dx, wxc = cheb(q, -a / 2, a / 2)
    yc, dy, wyc = cheb(q, -b / 2, b / 2)
    one = np.eye(q - 1)
    lap = np.kron((dx @ dx)[1:-1, 1:-1], one) + np.kron(one, (dy @ dy)[1:-1, 1:-1])
    w2 = np.kron(wxc[1:-1], wyc[1:-1]) / (a * b)
    inv = np.linalg.inv(lap)
    u = -inv @ np.ones(len(w2))
    um = w2 @ u
    th = -inv @ (u / um)
    v = u.copy()
    eigen = 0.0
    for _ in range(60):
        new = -inv @ (u / um * v)
        eigen = (w2 @ (v * v)) / (w2 @ (v * new))
        v = new / np.abs(new).max()
    return [("f_re", dh**2 / (2 * mean), dh**2 / (2 * um)),
            ("u_max_over_mean", centre / mean, u[len(u) // 2] / um),
            ("nu_h1", nu_h1, dh**2 / 4 / (w2 @ (u * th) / um)), ("nu_t", nu_t, dh**2 / 4 * eigen)]


def taylor_couette() -> Rows:
    r1, r2, om, mu, rho = 0.5, 1.0, 1.0, 1.0, 1.0
    a = -om * r1**2 / (r2**2 - r1**2)
    b = om * r1**2 * r2**2 / (r2**2 - r1**2)
    dp = rho * (a * a * (r2**2 - r1**2) / 2 + 2 * a * b * math.log(r2 / r1) + b * b / 2 * (1 / r1**2 - 1 / r2**2))
    r, d, w = cheb(40, r1, r2)
    e = np.eye(len(r))
    op = d @ d + np.diag(1 / r) @ d - np.diag(1 / r**2)
    u = linear_bvp(op, np.zeros(len(r)), [(0, e[0], om * r1), (-1, e[-1], 0)])
    shear = mu * (d @ u - u / r)
    return [("torque_on_inner", -4 * PI * mu * b, 2 * PI * r1**2 * shear[0]),
            ("torque_on_outer", 4 * PI * mu * b, -2 * PI * r2**2 * shear[-1]),
            ("u_mid_gap", a * 0.75 + b / 0.75, value_at(r, u, 0.75)),
            ("pressure_outer_minus_inner", dp, rho * w @ (u * u / r))]


def jeffery_hamel(re: float, al: float) -> Rows:
    """f''' + 2 Re al f f' + 4 al^2 f' = 0, f(0) = 1, f'(0) = 0, f(1) = 0; Re = u_centre r al / nu, al half angle."""
    def rhs(_: float, y: np.ndarray) -> list[float]:
        return [y[1], y[2], -2 * re * al * y[0] * y[1] - 4 * al * al * y[1]]

    def shoot(s: float, dense: bool = False) -> Any:
        return solve_ivp(rhs, (0, 1), [1, 0, s], method="DOP853", rtol=1e-13, atol=1e-14, dense_output=dense)

    grid = np.linspace(-40, -0.05, 60)
    ends = [shoot(s).y[0, -1] for s in grid]
    i = max(j for j in range(len(grid) - 1) if ends[j] * ends[j + 1] < 0)
    s = brentq(lambda q: shoot(q).y[0, -1], grid[i], grid[i + 1], xtol=1e-13)
    sol = shoot(s, True)
    x, d, _ = cheb(40, 0, 1)
    d2, e = d @ d, np.eye(len(x))
    # integrated once: f'' + Re al f^2 + 4 al^2 f = const, the constant is the extra unknown

    def res(z: np.ndarray) -> np.ndarray:
        f, c = z[:-1], z[-1]
        r = d2 @ f + re * al * f * f + 4 * al * al * f - c
        r[0], r[-1] = (d @ f)[0], f[-1]
        return np.append(r, f[0] - 1)

    def jac(z: np.ndarray) -> np.ndarray:
        f, n = z[:-1], len(x)
        j = np.zeros((n + 1, n + 1))
        j[:n, :n] = d2 + np.diag(2 * re * al * f + 4 * al * al)
        j[:n, n] = -1
        j[0, :], j[n - 1, :] = 0, 0
        j[0, :n], j[n - 1, :n], j[n, :n] = d[0], e[-1], e[0]
        return j

    f = newton(res, jac, np.append(1 - x**2, -2.0))[:-1]
    return [("curvature_at_centre", s, (d2 @ f)[0]), ("wall_slope", sol.y[1, -1], (d @ f)[-1]),
            ("u_half_over_centre", sol.sol(0.5)[0], value_at(x, f, 0.5))]


def stagnation(m: int) -> Rows:
    """f''' + m f f'' + 1 - f'^2 = 0; m = 1 plane (Hiemenz), m = 2 axisymmetric (Homann)."""
    def rhs(_: float, y: np.ndarray) -> np.ndarray:
        return np.array([y[1], y[2], -m * y[0] * y[2] - 1 + y[1] ** 2])

    def end(s: float, length: float) -> float:
        return solve_ivp(rhs, (0, length), [0, 0, s], method="DOP853", rtol=1e-13, atol=1e-14).y[1, -1] - 1

    lo, hi = (1.2, 1.3) if m == 1 else (1.28, 1.36)
    s = brentq(lambda q: end(q, 5.0), lo, hi, xtol=1e-14)
    s = brentq(lambda q: end(q, 6.5), s - 1e-4, s + 1e-4, xtol=1e-15)
    sol = solve_ivp(rhs, (0, 6.5), [0, 0, s], method="DOP853", rtol=1e-13, atol=1e-14, dense_output=True)
    x, d, _ = cheb(60, 0, 10)
    d2, e = d @ d, np.eye(len(x))
    d3 = d2 @ d

    def res(f: np.ndarray) -> np.ndarray:
        r = d3 @ f + m * f * (d2 @ f) + 1 - (d @ f) ** 2
        r[0], r[1], r[-1] = f[0], (d @ f)[0], (d @ f)[-1] - 1
        return r

    def jac(f: np.ndarray) -> np.ndarray:
        j = d3 + m * (np.diag(d2 @ f) + np.diag(f) @ d2) - 2 * np.diag(d @ f) @ d
        j[0], j[1], j[-1] = e[0], d[0], d[-1]
        return j

    f = newton(res, jac, x - 1 + np.exp(-x))
    return [("wall_shear", s, (d2 @ f)[0]), ("u_over_outer_at_1", sol.sol(1.0)[1], value_at(x, d @ f, 1.0)),
            ("displacement", 6.5 - sol.y[0, -1], 10 - f[-1])]


def concentric_spheres(lam: float) -> Rows:
    """Stokes flow, inner sphere (radius 1) moves with speed 1 along z in a fixed outer sphere (radius 1/lam)."""
    r1, r2 = 1.0, 1 / lam

    def rows(r: float) -> list[list[float]]:
        return [[2 / r**3, 2 / r, 2, 2 * r * r], [-1 / r**3, 1 / r, 2, 4 * r * r]]

    c = np.linalg.solve(np.array(rows(r1) + rows(r2)), [1, 1, 0, 0])
    factor = (1 - lam**5) / (1 - 9 * lam / 4 + 5 * lam**3 / 2 - 9 * lam**5 / 4 + lam**6)
    # route 2: the power put in equals the viscous dissipation, integrated over the volume
    gx, gw = leggauss(60)
    r, wr = r1 + (gx + 1) * (r2 - r1) / 2, gw * (r2 - r1) / 2
    fr = 2 * (c[0] / r**3 + c[1] / r + c[2] + c[3] * r**2)
    ft = -(-c[0] / r**3 + c[1] / r + 2 * c[2] + 4 * c[3] * r**2)
    dfr = 2 * (-3 * c[0] / r**4 - c[1] / r**2 + 2 * c[3] * r)
    dft = -(3 * c[0] / r**4 - c[1] / r**2 + 8 * c[3] * r)
    err, ett = dfr, (ft + fr) / r
    ert = (r * dft - ft - fr) / (2 * r)  # times sin(theta); err, ett = e_phiphi times cos(theta)
    power = 2 * np.sum(wr * r**2 * 2 * PI * ((err**2 + 2 * ett**2) * 2 / 3 + 2 * ert**2 * 4 / 3))
    return [("drag_over_6_pi_mu_a_U", factor, power / (6 * PI)),
            ("drag_over_6_pi_mu_a_U_from_coefficients", 4 * c[1] / 3, power / (6 * PI))]


def slip_channel() -> Rows:
    h, ls, g, mu = 1.0, 0.1, 1.0, 1.0
    y, d, w = cheb(20, 0, h)
    e = np.eye(len(y))
    u = linear_bvp(d @ d, np.full(len(y), -g / mu), [(0, e[0] - ls * d[0], 0), (-1, e[-1] + ls * d[-1], 0)])
    return [("flow_rate", g / (12 * mu) * h**3 * (1 + 6 * ls / h), w @ u), ("u_wall", g * h * ls / (2 * mu), u[0])]


def brinkman() -> Rows:
    """mu u'' - mu/K u + G = 0, half gap 1, K = 0.01. A shallow cell of depth s has K = s^2/12."""
    k = 0.01
    s = math.sqrt(k)
    y, d, w = cheb(60, -1, 1)
    e = np.eye(len(y))
    u = linear_bvp(d @ d - np.eye(len(y)) / k, -np.ones(len(y)), [(0, e[0], 0), (-1, e[-1], 0)])
    return [("flow_rate", 2 * k * (1 - s * math.tanh(1 / s)), w @ u),
            ("u_centre", k * (1 - 1 / math.cosh(1 / s)), u[30]), ("wall_shear", s * math.tanh(1 / s), (d @ u)[0])]


def moffatt(angle_deg: float) -> Rows:
    """Eddies in a corner of full angle 2 al: psi = r^(p + 1) f(theta), sin(2 al p) + p sin(2 al) = 0."""
    al2 = math.radians(angle_deg)

    def eq(z: np.ndarray) -> list[float]:
        p = complex(z[0], z[1])
        v = np.sin(al2 * p) + p * math.sin(al2)
        return [v.real, v.imag]

    z = fsolve(eq, [4.21 / al2, 2.25 / al2 * 0.8], xtol=1e-14)
    p, q = z[0], abs(z[1])
    # route 2: quadratic eigenproblem f'''' + ((p+1)^2 + (p-1)^2) f'' + (p+1)^2 (p-1)^2 f = 0 in p^2, clamped walls
    x, d, _ = cheb(40, -1, 1)
    scale = 2 / al2
    # clamped fourth derivative: f = (1 - x^2) g
    d2 = d @ d
    s = np.diag(np.append(np.insert(1 / (1 - x[1:-1] ** 2), 0, 0), 0))
    d4 = (np.diag(1 - x**2) @ d2 @ d2 - 8 * np.diag(x) @ d2 @ d - 12 * d2) @ s
    a2, a4 = d2[1:-1, 1:-1] * scale**2, d4[1:-1, 1:-1] * scale**4
    n = len(a2)
    one, zero = np.eye(n), np.zeros((n, n))
    # in P = p^2: P^2 f + P (2 f'' - 2 f) + (f'''' + 2 f'' + f) = 0
    big = np.block([[zero, one], [-(a4 + 2 * a2 + one), -(2 * a2 - 2 * one)]])
    roots = np.sqrt(np.linalg.eigvals(big).astype(complex))
    best = roots[np.argmin(abs(roots - complex(p, q)))]
    return [("p_real", p, best.real), ("p_imag", q, abs(best.imag)),
            ("size_ratio", math.exp(PI / q), math.exp(PI / abs(best.imag))),
            ("velocity_ratio", math.exp(PI * p / q), math.exp(PI * best.real / abs(best.imag)))]


# --- Flow only, in time -------------------------------------------------------------------------------------------

def disc_laplace(n: int) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Axisymmetric Laplacian on the unit disc in s = r^2 (regular on the axis, no condition needed there)."""
    s, d, w = cheb(n, 0, 1)
    return s, d, w, 4 * (np.diag(s) @ d @ d + d)


def womersley(alpha: float) -> Rows:
    """u_t = Re(e^{i w t}) + nu lap u on the unit pipe, nu = 1, w = alpha^2; values relative to steady flow."""
    z = alpha * np.exp(0.75j * PI)
    mean = 8 / (1j * alpha**2) * (1 - 2 * jv(1, z) / (z * jv(0, z)))
    centre = 4 / (1j * alpha**2) * (1 - 1 / jv(0, z))
    s, d, w, lap = disc_laplace(40)
    e = np.eye(len(s))
    u = linear_bvp((lap - 1j * alpha**2 * e).astype(complex), -np.ones(len(s), complex), [(-1, e[-1], 0)])
    m2, c2 = 8 * (w @ u), 4 * u[0]
    return [("mean_amplitude", abs(mean), abs(m2)), ("mean_phase_rad", np.angle(mean), np.angle(m2)),
            ("centre_amplitude", abs(centre), abs(c2)), ("centre_phase_rad", np.angle(centre), np.angle(c2))]


def startup_pipe() -> Rows:
    lam = jn_zeros(0, 60)
    s, _, w, lap = disc_laplace(40)
    a = lap[:-1, :-1]
    steady = 1 - s[:-1]
    out: Rows = []
    for t in (0.05, 0.2, 0.5):
        u = steady - expm(a * t) @ steady
        decay = np.exp(-(lam**2) * t)
        out += [(f"u_centre_t{t}", 1 - np.sum(8 / (lam**3 * j1(lam)) * decay * j0(0)), u[0]),
                (f"mean_over_steady_t{t}", 1 - 32 * np.sum(decay / lam**4), 2 * (w[:-1] @ u))]
    return out


def taylor_green() -> Rows:
    """Decaying vortices carried by a constant velocity (1, 0.5); box 2 pi, nu = 0.05, t = 2."""
    nu, t_end, c = 0.05, 2.0, (1.0, 0.5)
    n = 32
    x = 2 * PI * np.arange(n) / n
    xx, yy = np.meshgrid(x, x, indexing="ij")
    k = np.fft.fftfreq(n, 1 / n)
    kx, ky = np.meshgrid(k, k, indexing="ij")
    k2 = kx**2 + ky**2
    k2i = np.where(k2 == 0, 1, k2)
    keep = (abs(kx) < n / 3) & (abs(ky) < n / 3)

    def vel(wh: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        psi = wh / k2i
        return np.fft.ifft2(1j * ky * psi).real + c[0], np.fft.ifft2(-1j * kx * psi).real + c[1]

    def rate(wh: np.ndarray) -> np.ndarray:
        u, v = vel(wh)
        adv = u * np.fft.ifft2(1j * kx * wh).real + v * np.fft.ifft2(1j * ky * wh).real
        return -np.fft.fft2(adv) * keep - nu * k2 * wh

    wh = np.fft.fft2(2 * np.sin(xx) * np.sin(yy))  # u = sin x cos y, v = -cos x sin y
    steps = 800
    h = t_end / steps
    for _ in range(steps):
        k1 = rate(wh)
        k2_ = rate(wh + h / 2 * k1)
        k3 = rate(wh + h / 2 * k2_)
        wh = wh + h / 6 * (k1 + 2 * k2_ + 2 * k3 + rate(wh + h * k3))
    u, v = vel(wh)
    f = math.exp(-2 * nu * t_end)
    px, py = x[3], x[5]
    return [("u_at_point", c[0] + math.sin(px - c[0] * t_end) * math.cos(py - c[1] * t_end) * f, u[3, 5]),
            ("v_at_point", c[1] - math.cos(px - c[0] * t_end) * math.sin(py - c[1] * t_end) * f, v[3, 5]),
            ("mean_square_fluctuation", f * f / 2, np.mean((u - c[0]) ** 2 + (v - c[1]) ** 2))]


def beltrami() -> Rows:
    """Ethier-Steinman three-dimensional flow, a = pi/4, d = pi/2, nu = 1, on [-1, 1]^3. Route 2: residuals."""
    a, d = PI / 4, PI / 2

    def field(x: float, y: float, z: float, t: float) -> np.ndarray:
        e = math.exp(-d * d * t)
        ex, ey, ez = math.exp(a * x), math.exp(a * y), math.exp(a * z)
        sx, cx = math.sin(a * x + d * y), math.cos(a * x + d * y)
        sy, cy = math.sin(a * y + d * z), math.cos(a * y + d * z)
        sz, cz = math.sin(a * z + d * x), math.cos(a * z + d * x)
        p = -a * a / 2 * (ex**2 + ey**2 + ez**2 + 2 * sx * cz * ey * ez + 2 * sy * cx * ez * ex + 2 * sz * cy * ex * ey)
        return np.array([-a * (ex * sy + ez * cx) * e, -a * (ey * sz + ex * cy) * e, -a * (ez * sx + ey * cz) * e,
                         p * e * e])

    c1 = {1: 4 / 5, 2: -1 / 5, 3: 4 / 105, 4: -1 / 280}
    c2 = {1: 8 / 5, 2: -1 / 5, 3: 8 / 315, 4: -1 / 560}
    h = 0.02
    worst = np.zeros(4)
    for point in ([0.3, -0.4, 0.5, 0.1], [-0.7, 0.2, 0.6, 0.0], [0.9, 0.8, -0.5, 0.05]):
        q = np.array(point)
        f0 = field(*q)
        first, second = np.zeros((4, 4)), np.zeros((4, 4))
        for i in range(4):
            second[i] = -205 / 72 * f0
            for j in c1:
                up, dn = field(*(q + np.eye(4)[i] * j * h)), field(*(q - np.eye(4)[i] * j * h))
                first[i] += c1[j] * (up - dn)
                second[i] += c2[j] * (up + dn)
        first /= h
        second /= h * h
        for i in range(3):
            conv = f0[:3] @ first[:3, i]
            size = abs(conv) + abs(first[3, i])
            worst[i] = max(worst[i], abs(first[3, i] + conv + first[i, 3] - second[:3, i].sum()) / size)
        worst[3] = max(worst[3], abs(first[0, 0] + first[1, 1] + first[2, 2]) / np.abs(first[:3, :3]).max())
    f = field(0.3, -0.4, 0.5, 0.1)
    rows = [(f"{n}_at_0.3_-0.4_0.5_t0.1", v, None, r) for n, v, r in zip("uvw", f[:3], worst[:3], strict=True)]
    return [*rows, ("p_at_0.3_-0.4_0.5_t0.1", f[3], None, worst.max())]


# --- Flow with heat ------------------------------------------------------------------------------------------------

def graetz() -> Rows:
    """Pipe, developed flow, wall temperature step, no axial conduction; x* = x / (D Re Pr)."""
    def phi(beta: float, r: float) -> float:
        return float(mp.exp(-beta * r * r / 2) * mp.hyp1f1(0.5 - beta / 4, 1, beta * r * r))

    beta = [float(mp.findroot(lambda b: mp.hyp1f1(0.5 - b / 4, 1, b), 4 * n + 2.7)) for n in range(10)]
    gx, gw = leggauss(50)
    r, wr = (gx + 1) / 2, gw / 2
    wt = wr * r * (1 - r * r)
    modes = np.array([[phi(b, q) for q in r] for b in beta])
    coef = (modes @ wt) / (modes**2 @ wt)
    half = np.array(beta) ** 2 / 2
    bulk = 4 * coef * (modes @ wt)
    # slope at the wall from the integral of the mode equation: -phi'(1) = beta^2 * int r (1 - r^2) phi
    slope = coef * 2 * half * (modes @ wt)
    beta_p = float(mp.findroot(lambda b: mp.hyp1f1(0.25 - b / 4, 0.5, b), 1.68))

    s, d, w, lap = disc_laplace(60)
    a = lap[:-1, :-1] / (2 * (1 - s[:-1]))[:, None]
    vals = np.linalg.eigvals(a)
    out = [("nu_uniform_wall_t", half[0], -vals.real.max())]
    for xs in (0.01, 0.05):
        z = 4 * xs
        th = np.append(expm(a * z) @ np.ones(len(a)), 0)
        b2 = w @ (2 * (1 - s) * th)
        g = np.exp(-half * z)
        out += [(f"nu_local_x{xs}", 2 * (slope @ g) / (bulk @ g), 2 * -2 * (d @ th)[-1] / b2),
                (f"bulk_x{xs}", bulk @ g, b2)]
    y, dy, _ = cheb(40, -1, 1)
    ap = (dy @ dy)[1:-1, 1:-1] / (1.5 * (1 - y[1:-1] ** 2))[:, None]
    out.append(("nu_uniform_wall_t_plates", 8 * beta_p**2 / 3, 4 * -np.linalg.eigvals(ap).real.max()))
    return out


def uniform_flux() -> Rows:
    s, _, w, lap = disc_laplace(20)
    e = np.eye(len(s))
    u = 2 * (1 - s)
    th = linear_bvp(lap, -u, [(-1, e[-1], 0)])
    pipe = 1 / (w @ (u * th))
    y, d, wy = cheb(20, 0, 1)
    e = np.eye(len(y))
    u = 6 * y * (1 - y)
    both = linear_bvp(d @ d, -u, [(0, e[0], 0), (-1, e[-1], 0)])
    one = linear_bvp(d @ d, -u, [(0, e[0], 0), (-1, d[-1], 0)])
    # both walls: each takes half of the heat; hydraulic diameter is twice the gap
    return [("nu_pipe", 48 / 11, pipe), ("nu_plates_both_heated", 140 / 17, 2 * 0.5 / (wy @ (u * both))),
            ("nu_plates_one_heated", 70 / 13, 2 / (wy @ (u * one)))]


def taylor_aris(pe: float) -> Rows:
    """Effective axial diffusion over molecular diffusion; Pe = mean velocity * radius (or half gap) / D."""
    s, d, w, lap = disc_laplace(20)
    u = 2 * (1 - s) - 1
    e = np.eye(len(s))
    g = linear_bvp(lap, pe * u, [(-1, e[-1], 0)])  # the solvability condition makes the wall flux zero
    pipe = 1 - pe * (w @ (u * g))
    y, dy, wy = cheb(20, 0, 1)
    u = 1.5 * (1 - y * y) - 1
    e = np.eye(len(y))
    g = linear_bvp(dy @ dy, pe * u, [(0, dy[0], 0), (-1, e[-1], 0)])
    return [("pipe", 1 + pe**2 / 48, pipe), ("plates", 1 + 2 * pe**2 / 105, 1 - pe * (wy @ (u * g)))]


def vertical_slot() -> Rows:
    """Walls at T = -1/2 and +1/2, unit gap, no net flow; velocity in units of g beta dT d^2 / nu."""
    x, d, w = cheb(20, -0.5, 0.5)
    n = len(x)
    a = np.zeros((n + 1, n + 1))  # the last unknown is the pressure gradient that closes the net flow
    a[:n, :n], a[:n, n] = d @ d, 1
    a[0], a[n - 1] = 0, 0
    a[0, 0] = a[n - 1, n - 1] = 1
    a[n, :n] = w
    b = np.append(-x, 0.0)
    b[0] = b[n - 1] = 0
    v = np.linalg.solve(a, b)[:n]
    return [("v_max", 1 / (72 * math.sqrt(3)), value_at(x, v, 1 / math.sqrt(12))),
            ("heat_carried_up", 1 / 720, w @ (v * x)), ("wall_shear", 1 / 12, -(d @ v)[-1])]


def benard_det(ra: float, a: float, sigma: float, pr: float) -> float:
    """Even modes between rigid plates at fixed temperature; zero at a mode. Lengths in d, rates in kappa / d^2."""
    roots = np.roots([1, -(sigma + sigma / pr), sigma**2 / pr, ra * a * a]).astype(complex)
    q = np.sqrt(roots + a * a)
    m = np.array([np.ones(3), q * np.tanh(q / 2), 1 / (roots - sigma)])
    vandermonde = (roots[0] - roots[1]) * (roots[1] - roots[2]) * (roots[2] - roots[0])
    return float((np.linalg.det(m) / vandermonde).real)


def rayleigh_benard() -> Rows:
    pr = 0.71

    def crit(a: float) -> float:
        return brentq(lambda r: benard_det(r, a, 0.0, pr), 1650, 1800, xtol=1e-10)

    best = minimize_scalar(crit, bracket=(3.0, 3.1, 3.2), tol=1e-10)
    aw = PI  # box of length 2 d
    grow = [brentq(lambda s, ra=ra: benard_det(ra, aw, s, pr), lo, hi, xtol=1e-13) for ra, lo, hi in
            ((1500.0, -3.0, -0.2), (2000.0, 0.2, 3.0))]

    x, d, _ = cheb(32, -0.5, 0.5)
    d2 = d @ d
    s = np.diag(np.append(np.insert(1 / (0.25 - x[1:-1] ** 2), 0, 0), 0))
    d4 = ((np.diag(0.25 - x**2) @ d2 @ d2 - 8 * np.diag(x) @ d2 @ d - 12 * d2) @ s)[1:-1, 1:-1]
    d2 = d2[1:-1, 1:-1]
    one, zero = np.eye(len(d2)), np.zeros_like(d2)

    def crit2(a: float) -> float:
        bi, lap = d4 - 2 * a * a * d2 + a**4 * one, d2 - a * a * one
        # bi W = Ra a^2 T, lap T = -W
        vals = eig(np.block([[bi, zero], [one, lap]]), np.block([[zero, a * a * one], [zero, zero]]), right=False)
        vals = vals[np.isfinite(vals)]
        return float(min(v.real for v in vals if abs(v.imag) < 1e-3 * abs(v) and 100 < v.real < 1e5))

    def growth(ra: float, a: float) -> float:
        bi, lap = d4 - 2 * a * a * d2 + a**4 * one, d2 - a * a * one
        vals = eig(np.block([[pr * bi, -pr * ra * a * a * one], [one, lap]]), np.block([[lap, zero], [zero, one]]),
                   right=False)
        return float(vals.real[np.isfinite(vals)].max())

    h = 1e-2
    f = [crit2(3.117 + i * h) for i in (-2, -1, 0, 1, 2)]
    fit = np.polyfit(np.array([-2, -1, 0, 1, 2]) * h, f, 4)
    low = minimize_scalar(lambda t: np.polyval(fit, t), bounds=(-h, h), method="bounded", options={"xatol": 1e-12})
    return [("ra_critical", best.fun, float(low.fun)), ("wavenumber_critical", best.x, 3.117 + low.x),
            ("ra_critical_box_2", crit(aw), crit2(aw)), ("growth_ra1500_box_2_pr0.71", grow[0], growth(1500.0, aw)),
            ("growth_ra2000_box_2_pr0.71", grow[1], growth(2000.0, aw))]


def viscous_heating() -> Rows:
    """Walls at T = 0; temperature in mu U^2 / k with U the centre (Poiseuille) or wall (Couette) speed."""
    y, d, _ = cheb(20, -1, 1)
    e = np.eye(len(y))
    ends = [(0, e[0], 0), (-1, e[-1], 0)]
    u = linear_bvp(d @ d, np.full(len(y), -2.0), ends)
    t = linear_bvp(d @ d, -((d @ u) ** 2), ends)
    uc = linear_bvp(d @ d, np.zeros(len(y)), [(0, e[0], 0), (-1, e[-1], 1)])
    tc = linear_bvp(d @ d, -((d @ uc) ** 2), ends)
    return [("poiseuille_t_centre", 1 / 3, t[10]), ("poiseuille_wall_flux_half_gap", 4 / 3, -(d @ t)[-1]),
            ("couette_t_centre", 1 / 8, tc[10])]


def conjugate_channel() -> Rows:
    """Channel 0 < y < 1 over a wall -0.5 < y < 0, period 4, conductivity ratio 10, Pe = mean speed * gap / kappa = 100.

    Heat flux cos(k x) enters the outer face of the wall, the top of the channel is insulated, the flow is developed.
    T = Re(theta(y) exp(i k x)); the x mean is zero. Values in flux * gap / fluid conductivity.
    """
    k, pe, ks, t = PI / 2, 100.0, 10.0, 0.5
    # route 1: power series in y about the interface, theta'' = (k^2 + 6 i k Pe (y - y^2)) theta
    mp.mp.dps = 50
    try:
        g = mp.mpc(0, 6 * k * pe)

        def series(c0: int, c1: int) -> tuple[Any, Any]:
            c = [mp.mpc(c0), mp.mpc(c1)]
            for n in range(260):
                v = mp.mpf(k) ** 2 * c[n]
                if n >= 1:
                    v += g * c[n - 1]
                if n >= 2:
                    v -= g * c[n - 2]
                c.append(v / ((n + 2) * (n + 1)))
            return mp.fsum(c), mp.fsum(n * q for n, q in enumerate(c))

        (v1, s1), (v2, s2) = series(1, 0), series(0, 1)
        slope = -s1 / s2  # theta'(0+) for theta(0) = 1 and an insulated top
        top = complex(v1 + slope * v2)
        slope = complex(slope)
    finally:
        mp.mp.dps = 15
    # wall: theta = cosh(k y) + slope / (ks k) sinh(k y); outer flux -ks theta'(-t) = 1
    ch, sh = math.cosh(k * t), math.sinh(k * t)
    scale = 1 / (-ks * (-k * sh + slope / ks * ch))
    face, outer, flux = scale, scale * (ch - slope / (ks * k) * sh), -slope * scale
    top *= scale
    # route 2: Chebyshev on both layers
    yf, df, _ = cheb(60, 0, 1)
    yw, dw, _ = cheb(24, -t, 0)
    nf, nw = len(yf), len(yw)
    a = np.zeros((nf + nw, nf + nw), complex)
    b = np.zeros(nf + nw, complex)
    a[:nw, :nw] = dw @ dw - k * k * np.eye(nw)
    a[nw:, nw:] = df @ df - np.diag(k * k + 6j * k * pe * yf * (1 - yf))
    for i in (0, nw - 1, nw, nf + nw - 1):
        a[i] = 0
    a[0, :nw], b[0] = -ks * dw[0], 1
    a[nw - 1, nw - 1], a[nw - 1, nw] = 1, -1
    a[nw, :nw], a[nw, nw:] = ks * dw[-1], -df[0]
    a[-1, nw:] = df[-1]
    th = np.linalg.solve(a, b)
    alt = {"outer_face": th[0], "interface": th[nw], "interface_flux": -(df @ th[nw:])[0], "top": th[-1]}
    out: Rows = []
    for name, v in (("outer_face", outer), ("interface", face), ("interface_flux", flux), ("top", top)):
        out += [(f"{name}_amplitude", abs(v), abs(alt[name])), (f"{name}_phase_rad", np.angle(v), np.angle(alt[name]))]
    return out


def rotating_disk(length: float = 28.0) -> Rows:
    """von Karman: H' = -2F, F'' = F^2 - G^2 + F' H, G'' = 2 F G + G' H; needs the swirl component."""
    def rhs(_: np.ndarray, y: np.ndarray) -> np.ndarray:
        f, df, g, dg, h = y
        return np.array([df, f * f - g * g + df * h, dg, 2 * f * g + dg * h, -2 * f])

    def bc(a: np.ndarray, b: np.ndarray) -> np.ndarray:
        return np.array([a[0], a[2] - 1, a[4], b[0], b[2]])

    x = np.linspace(0, length, 400)
    guess = np.array([0.5 * x * np.exp(-x), 0.5 * (1 - x) * np.exp(-x), np.exp(-x), -np.exp(-x),
                      -0.88 * (1 - np.exp(-x))])
    sol = solve_bvp(rhs, bc, x, guess, tol=1e-10, max_nodes=200000)
    if not sol.success:
        raise RuntimeError(sol.message)
    z, d, _ = cheb(100, 0, length)
    n, d2, e = len(z), d @ d, np.eye(101)

    def res(v: np.ndarray) -> np.ndarray:
        f, g, h = v[:n], v[n : 2 * n], v[2 * n :]
        r1, r2, r3 = d2 @ f - f * f + g * g - h * (d @ f), d2 @ g - 2 * f * g - h * (d @ g), d @ h + 2 * f
        r1[0], r1[-1], r2[0], r2[-1], r3[0] = f[0], f[-1], g[0] - 1, g[-1], h[0]
        return np.concatenate([r1, r2, r3])

    def jac(v: np.ndarray) -> np.ndarray:
        f, g, h = v[:n], v[n : 2 * n], v[2 * n :]
        zero = np.zeros((n, n))
        a = np.block([[d2 - np.diag(2 * f) - np.diag(h) @ d, np.diag(2 * g), -np.diag(d @ f)],
                      [-np.diag(2 * g), d2 - np.diag(2 * f) - np.diag(h) @ d, -np.diag(d @ g)], [2 * e, zero, d]])
        for i in (0, n - 1, n, 2 * n - 1, 2 * n):
            a[i] = 0
            a[i, i] = 1
        return a

    v = newton(res, jac, np.concatenate([0.5 * z * np.exp(-z), np.exp(-z), -0.88 * (1 - np.exp(-z))]))
    return [("radial_shear", sol.y[1, 0], (d @ v[:n])[0]), ("swirl_shear", sol.y[3, 0], (d @ v[n : 2 * n])[0]),
            ("inflow_speed", -sol.y[4, -1], -v[-1])]


# id, title, inputs, route 1, route 2, tolerated disagreement, function
CASES: list[tuple[str, str, dict[str, Any], str, str, float, Callable[[], Rows]]] = [
    ("FC-01", "Pressure-driven flow in an annulus", {"r_inner": 0.5, "r_outer": 1, "G": 1, "mu": 1},
     "closed form", "collocation", 1e-9, annulus),
    *[(f"FC-02-{a}", f"Rectangular duct, sides {a} to 1: friction and Nusselt numbers", {"aspect": a},
       "Fourier series; Galerkin for nu_t", "two-dimensional collocation", 1e-5, lambda a=a: duct(float(a)))
      for a in (1, 2, 4, 8)],
    ("FC-03", "Flow between cylinders, inner one turning", {"r1": 0.5, "r2": 1, "omega1": 1, "mu": 1, "rho": 1},
     "closed form", "collocation", 1e-9, taylor_couette),
    ("FC-04", "Oscillating pipe flow (Womersley), number 5", {"alpha": 5},
     "Bessel functions", "complex collocation", 1e-9, lambda: womersley(5.0)),
    ("FC-05", "Start of pipe flow from rest", {"times": "nu t / a^2 = 0.05, 0.2, 0.5"},
     "Bessel series", "collocation and matrix exponential", 1e-8, startup_pipe),
    ("FC-06", "Decaying vortices carried by a constant velocity", {"nu": 0.05, "t": 2, "velocity": [1, 0.5]},
     "closed form", "pseudo-spectral time integration", 1e-7, taylor_green),
    ("FC-07-plane", "Plane stagnation flow (Hiemenz)", {}, "shooting", "collocation and Newton", 1e-7,
     lambda: stagnation(1)),
    ("FC-07-axi", "Axisymmetric stagnation flow (Homann)", {}, "shooting", "collocation and Newton", 1e-7,
     lambda: stagnation(2)),
    ("FC-08-diverging", "Flow in a wedge (Jeffery-Hamel), outflow", {"Re": 50, "half_angle_deg": 5},
     "shooting", "collocation and Newton", 1e-8, lambda: jeffery_hamel(50.0, math.radians(5))),
    ("FC-08-converging", "Flow in a wedge (Jeffery-Hamel), inflow", {"Re": -50, "half_angle_deg": 5},
     "shooting", "collocation and Newton", 1e-8, lambda: jeffery_hamel(-50.0, math.radians(5))),
    ("FC-09", "Creeping flow, sphere moving inside a sphere", {"radius_ratio": 0.5},
     "closed form", "dissipation integral", 1e-9, lambda: concentric_spheres(0.5)),
    ("FC-10", "Channel with slip at the walls", {"gap": 1, "slip_length": 0.1}, "closed form", "collocation", 1e-9,
     slip_channel),
    ("FC-11", "Channel with a drag term (Brinkman, Hele-Shaw)", {"half_gap": 1, "K": 0.01}, "closed form",
     "collocation", 1e-9, brinkman),
    ("FC-12-90", "Corner eddies (Moffatt), 90 degrees", {"angle_deg": 90}, "root of the corner equation",
     "eigenvalues by collocation", 1e-5, lambda: moffatt(90)),
    ("FC-12-60", "Corner eddies (Moffatt), 60 degrees", {"angle_deg": 60}, "root of the corner equation",
     "eigenvalues by collocation", 1e-5, lambda: moffatt(60)),
    ("FC-13", "Thermal entry with a wall temperature step (Graetz)", {"x*": "0.01, 0.05"},
     "Kummer functions, 10 terms", "collocation and matrix exponential", 1e-6, graetz),
    ("FC-14", "Developed Nusselt numbers at uniform wall flux", {}, "closed form", "collocation", 1e-9, uniform_flux),
    ("FC-15", "Spreading of a solute (Taylor-Aris)", {"Pe": 10}, "closed form", "collocation", 1e-9,
     lambda: taylor_aris(10.0)),
    ("FC-16", "Buoyant flow in a tall slot", {"T_walls": [-0.5, 0.5], "gap": 1}, "closed form", "collocation", 1e-9,
     vertical_slot),
    ("FC-17", "Onset of convection in a layer heated from below", {"Pr": 0.71, "box_length": 2},
     "determinant of the even modes", "eigenvalues by collocation", 1e-6, rayleigh_benard),
    ("FC-18", "Heating by viscous friction", {"half_gap": 1, "k": 1, "mu": 1}, "closed form", "collocation", 1e-9,
     viscous_heating),
    ("FC-19", "Channel over a conducting wall with a periodic heat flux",
     {"Pe": 100, "k_wall/k_fluid": 10, "wall": 0.5, "period": 4}, "power series, 50 digits", "two-layer collocation",
     1e-8, conjugate_channel),
    ("FC-20", "Three-dimensional decaying flow (Ethier-Steinman)", {"a": "pi/4", "d": "pi/2", "nu": 1, "rho": 1},
     "closed form", "residual of the equations at three points, eighth-order differences", 1e-7, beltrami),
    ("FC-21", "Rotating disk (von Karman), needs swirl", {}, "boundary value solver", "collocation and Newton", 1e-6,
     rotating_disk),
]


def build() -> dict[str, Any]:
    cases = []
    for cid, title, inputs, first, second, tol, fn in CASES:
        t0 = time.perf_counter()
        rows = []
        for name, a, b, *residual in fn():
            a = float(a)
            if b is None:
                diff = float(residual[0])
            else:
                b = float(b)
                diff = abs(a - b) / abs(a) if a else abs(b)
            rows.append({"quantity": name, "value": a, "second_route": b, "disagreement": diff})
        worst = max(r["disagreement"] for r in rows)
        ok = worst <= tol
        print(f"{cid:17s} {worst:8.1e} (limit {tol:.0e}) {'ok' if ok else 'FAILED'} {time.perf_counter() - t0:5.1f} s")
        cases.append({"id": cid, "title": title, "inputs": inputs, "route_1": first, "route_2": second,
                      "limit": tol, "worst_disagreement": worst, "ok": ok, "values": rows})
    return {"schema": "amp-fluids-closed-forms/0", "generator": "validation/fluids/closed_forms.py",
            "generated_at": iso_now(), "versions": versions(),
            "units": "dimensionless, see DevLog/research/fluids/closed-forms-and-textbook.md", "cases": cases}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    rec = build()
    bad = [c["id"] for c in rec["cases"] if not c["ok"]]
    worst = max(rec["cases"], key=lambda c: c["worst_disagreement"])
    print(f"largest disagreement {worst['worst_disagreement']:.1e} in {worst['id']}")
    if a.check:
        old = {c["id"]: c for c in json.loads(OUT.read_text())["cases"]}
        for c in rec["cases"]:
            stored = {r["quantity"]: r["value"] for r in old.pop(c["id"], {"values": []})["values"]}
            new = {r["quantity"]: r["value"] for r in c["values"]}
            if stored.keys() != new.keys() or any(abs(new[k] - stored[k]) > c["limit"] * abs(stored[k]) for k in new):
                bad.append(f"{c['id']} differs from the stored file")
        bad += [f"{k} only in the stored file" for k in old]
    elif not bad:
        OUT.write_text(json.dumps(rec, indent=1) + "\n")
    print("FAILED: " + ", ".join(bad) if bad else "all ok")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
