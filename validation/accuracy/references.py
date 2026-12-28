# SPDX-License-Identifier: GPL-3.0-or-later
"""Exact solutions and formulas for library models that had no stored reference value (DevLog-091).

Every function reads the dimensions of its model from sims/<id>.yaml and states the equation it solves. Material values
that the model takes from the material library are read from materials/*.yaml by the evaluation at the stated condition;
they are written here with the condition, and `mat()` states the file.

Run from validation/: uv run python accuracy/references.py    (prints and writes accuracy/references.json)
"""

from __future__ import annotations

import importlib.util
import json
import math
import re
import sys
from pathlib import Path

import numpy as np
import yaml
from scipy import integrate, optimize, special

REPO = Path(__file__).resolve().parents[2]
C0, MU0 = 299792458.0, 1.25663706212e-6  # m/s (exact); H/m, CODATA 2018
UNIT = {"um": 1e-6, "nm": 1e-9, "mm": 1e-3, "GHz": 1e9, "THz": 1e12, "mHz": 1e-3, "GPa": 1e9, "K": 1, "1": 1, "deg": math.pi / 180,
        "m/s": 1, "kg/m^3": 1, "W/mm": 1e3, "A": 1, "kHz": 1e3}


def sim(name: str) -> dict:
    """Numeric parameters of a model in SI units (expressions are left out)."""
    p = yaml.safe_load((REPO / f"sims/{name}.yaml").read_text())["params"]
    out = {k: v["value"] * UNIT[v.get("unit", "1")] for k, v in p.items() if isinstance(v["value"], (int, float))}
    written = {k: re.fullmatch(r"([-+.\de]+) (\S+)", v["value"]) for k, v in p.items() if isinstance(v["value"], str)}  # "46 mm"
    return out | {k: float(m[1]) * UNIT[m[2]] for k, m in written.items() if m and m[2] in UNIT}


def module(path: str):
    spec = importlib.util.spec_from_file_location(re.sub(r"\W", "_", path), REPO / "validation" / path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def stack_reflectance(n: list[float], d: float, theta: float, lam: float) -> dict:
    """One film between two media, field across the plane of incidence (s): r = (r12 + r23 e) / (1 + r12 r23 e)."""
    kz = [np.sqrt(x**2 - math.sin(theta) ** 2 + 0j) for x in n]
    r12, r23 = (kz[0] - kz[1]) / (kz[0] + kz[1]), (kz[1] - kz[2]) / (kz[1] + kz[2])
    e = np.exp(2j * 2 * math.pi / lam * kz[1] * d)
    R = abs((r12 + r23 * e) / (1 + r12 * r23 * e)) ** 2
    return {"R": float(R), "T": float(1 - R)}


N_SILICA_600 = 1.462761358628438  # materials/fused-silica.yaml n (Malitson 1965) at 600 THz


def quarter_wave() -> dict:
    p = sim("anti-reflection-quarter-wave-layer")
    return stack_reflectance([1, p["n_ar"], N_SILICA_600], p["t_ar"], p["theta"], C0 / p["f0"])


def glass_wedges() -> dict:
    """Coupled waves on a staircase, own implementation (validation/bloch/grating_rcwa.py), extrapolated in the step."""
    w, lam = module("bloch/grating_rcwa.py").wedges, C0 / 600e12
    a, b = (w(200e-9 / lam, 400e-9 / lam, math.radians(24), N_SILICA_600, k) for k in (40, 80))
    return {k: (4 * b[k] - a[k]) / 3 for k in ("R", "T_0")}


def plate_waves() -> dict:
    """Rayleigh-Lamb equations of a free plate, plane strain, half thickness h: antisymmetric and symmetric root."""
    p = sim("surface-wave-cell")
    mu, h, k = p["E"] / (2 * (1 + p["nu"])), p["depth"] / 2, 2 * math.pi / p["lam"]
    ct = math.sqrt(mu / p["rho"])
    cl = ct * math.sqrt(2 * (1 - p["nu"]) / (1 - 2 * p["nu"]))

    def f(w, sym):
        a, b = np.sqrt((w / cl) ** 2 - k**2 + 0j), np.sqrt((w / ct) ** 2 - k**2 + 0j)
        s, c = np.sin, np.cos
        A, B = (k**2 - b**2) ** 2, 4 * k**2 * a * b
        d = A * c(a * h) * s(b * h) + B * s(a * h) * c(b * h) if sym else A * s(a * h) * c(b * h) + B * c(a * h) * s(b * h)
        return float((d / (b if sym else a)).real)

    w = np.linspace(0.2, 1.6, 4001) * ct * k
    out = []
    for sym in (False, True):
        v = [f(x, sym) for x in w]
        i = next(i for i in range(len(w) - 1) if v[i] * v[i + 1] < 0)
        out.append(optimize.brentq(f, w[i], w[i + 1], args=(sym,), xtol=1e-3) / (2 * math.pi))
    return {"f_0": min(out), "f_1": max(out)}


def slow_strip() -> dict:
    """Layer of thickness w between two layers of the other density, outer edges held: 6 x 6 determinant for each symmetry.

    u = d(phi)/dx + d(psi)/dy, v = d(phi)/dy - d(psi)/dx, exp(i k x); phi and psi are waves with ky = a and ky = b.
    """
    p = sim("slow-strip-guided-waves")
    lam_, mu = p["E"] * p["nu"] / ((1 + p["nu"]) * (1 - 2 * p["nu"])), p["E"] / (2 * (1 + p["nu"]))
    h, H, k = p["w_strip"] / 2, 5 * p["w_strip"], 2 * math.pi * p["f_ref"] / p["v_guess"]

    def cols(w, rho, y, y0, part):
        """columns: u, v / i, syy, sxy / i of the potentials cos or sin about y0; phi = 1st and 2nd, psi = 3rd and 4th"""
        a = np.sqrt(rho * w**2 / (lam_ + 2 * mu) - k**2 + 0j)
        b = np.sqrt(rho * w**2 / mu - k**2 + 0j)
        z, out = y - y0, []
        for q, pot, kind in part:
            m = a if pot == "phi" else b
            # g, g', g'' of the profile; sin divided by its wavenumber keeps the function real and finite
            g, d1 = (np.cos(m * z), -m * np.sin(m * z)) if kind == "c" else (np.sin(m * z) / m, np.cos(m * z))
            d2 = -(m**2) * g
            if pot == "phi":
                r = [1j * k * g, d1, -lam_ * k**2 * g + (lam_ + 2 * mu) * d2, 2 * mu * 1j * k * d1]
            else:
                r = [d1, -1j * k * g, -2 * mu * 1j * k * d1, mu * (d2 + k**2 * g)]
            # psi is taken as i psi so that all rows have one phase
            out.append([x * q for x in r])
        return np.array(out).T

    def det(w, sym):
        rho1, rho2 = p["rho"] * p["heavier"], p["rho"]
        inner = [(1, "phi", "c"), (1j, "psi", "s")] if sym else [(1, "phi", "s"), (1j, "psi", "c")]
        outer = [(1, "phi", "c"), (1, "phi", "s"), (1j, "psi", "c"), (1j, "psi", "s")]
        A, B, D = cols(w, rho1, h, 0, inner), cols(w, rho2, h, h, outer), cols(w, rho2, H, h, outer)
        M = np.zeros((6, 6), complex)
        M[:4, :2], M[:4, 2:], M[4:, 2:] = A, -B, D[:2]
        s = np.array([1, 1, 1 / (mu * k), 1 / (mu * k), 1, 1]) / k
        M = (M.T * s).T
        M = M / abs(M).max(axis=0)
        d = np.linalg.det(M)
        return d

    f = np.linspace(0.2e9, 3e9, 6000)
    roots = []
    for sym in (True, False):
        d = np.array([det(2 * math.pi * x, sym) for x in f])
        ph = np.exp(-1j * np.angle(d[np.argmax(abs(d))]))  # one constant phase: the determinant is real up to it
        r = (d * ph).real
        assert np.max(abs((d * ph).imag)) < 1e-6 * np.max(abs(d)), "determinant is not real"
        for i in np.nonzero(r[:-1] * r[1:] < 0)[0]:
            roots.append(optimize.brentq(lambda x: (det(2 * math.pi * x, sym) * ph).real, f[i], f[i + 1], xtol=1e-2))
    roots.sort()
    return {f"f_{i}": r for i, r in enumerate(roots[:4])}


EGG = {"white": (0.5645, 1026.9, 3910.0), "yolk": (0.427, 1015.6, 3074.0)}  # k, rho, cp at 313.15 K, materials/egg-*.yaml


def egg_sphere() -> dict:
    """The model with a round white (radius b_white): T = A sinh(s r) / r in the yolk, (B sinh + C cosh) / r around it."""
    p, out = sim("egg-in-changing-water"), {}
    a, b = p["r_yolk"], p["b_white"]
    for name, f in (("0p5mHz", 0.5e-3), ("1mHz", 1e-3)):
        sy, sw = (np.sqrt(2j * math.pi * f * EGG[m][1] * EGG[m][2] / EGG[m][0]) for m in ("yolk", "white"))
        ky, kw = EGG["yolk"][0], EGG["white"][0]
        d = lambda s, r, g, dg: (s * r * dg(s * r) - g(s * r)) / r**2  # noqa: E731  derivative of g(s r) / r
        sh, ch = np.sinh, np.cosh
        M = np.array([[sh(sy * a) / a, -sh(sw * a) / a, -ch(sw * a) / a],
                      [ky * d(sy, a, sh, ch), -kw * d(sw, a, sh, ch), -kw * d(sw, a, ch, sh)],
                      [0, sh(sw * b) / b, ch(sw * b) / b]])
        centre = np.linalg.solve(M, [0, 0, p["dT"]])[0] * sy
        out[f"amplitude_{name}"] = float(abs(centre))
        out[f"lag_{name}"] = float((-np.angle(centre)) % (2 * math.pi) / (2 * math.pi))
    return out


def cantilever() -> dict:
    """Slender clamped beam: f = b^2 / (2 pi L^2) sqrt(E h^2 / (12 rho)), cos b cosh b = -1; E along [110] of cubic silicon."""
    p, (c11, c12, c44), rho = sim("silicon-cantilever-vibration"), (165.64e9, 63.94e9, 79.51e9), 2329.0
    s11 = (c11 + c12) / ((c11 - c12) * (c11 + 2 * c12))
    s12 = -c12 / ((c11 - c12) * (c11 + 2 * c12))
    E = 1 / (s11 - (s11 - s12 - 0.5 / c44) / 2)
    b = [optimize.brentq(lambda x: math.cos(x) + 1 / math.cosh(x), *r) for r in ((1, 3), (4, 6))]
    f = [x**2 / (2 * math.pi * p["L"] ** 2) * math.sqrt(E * p["h"] ** 2 / (12 * rho)) for x in b]
    return {"E_110_Pa": E, "f_bend_1": f[0], "f_bend_2": f[1]}


def coil() -> dict:
    """Rings of round wire: resistance of a ring 1 / R = sigma (r - sqrt(r^2 - a^2)); inductance of the ten rings at low
    frequency from Maxwell's mutual inductance of two circles and L = mu0 r (ln(8 r / a) - 7/4) of one ring."""
    p, sigma = sim("coil-current-crowding"), 59559078.481996395  # materials/copper.yaml sigma at 293.15 K (Matula 1979)
    a = p["dw"] / 2
    rings = [(p["ra"] + i * p["p"], j * p["p"]) for i in range(2) for j in range(-2, 3)]
    L = 0.0
    for i, (r1, z1) in enumerate(rings):
        L += MU0 * r1 * (math.log(8 * r1 / a) - 1.75)
        for r2, z2 in rings[i + 1:]:
            m = 4 * r1 * r2 / ((r1 + r2) ** 2 + (z1 - z2) ** 2)
            k = math.sqrt(m)
            L += 2 * MU0 * math.sqrt(r1 * r2) * ((2 / k - k) * special.ellipk(m) - 2 / k * special.ellipe(m))
    return {"Rdc": sum(1 / (sigma * (r - math.sqrt(r * r - a * a))) for r, _ in rings), "L_low": L}


SI_K = ([200, 250, 300, 400, 500, 600, 700, 800], [266, 195, 156, 105, 80, 64, 52, 43])  # materials/silicon.yaml, loglog


def hot_strip() -> dict:
    """Constant conductivity: double cosine series of a heated strip in a slab on a cold plate (sides and top insulated).

    Conductivity k(T): the integral of k over temperature obeys the same equation (Kirchhoff), so at every point
    integral from Tc to T of k = k(Tc) (T_const - Tc); averaged over the strip.
    """
    p = sim("silicon-hot-strip")
    W, H, w, t, Tc, k0 = p["W"], p["t_si"], p["w_s"], p["t_s"], p["T_c"], 156.0
    Q = p["P_l"] / (w * t)
    # depth z from the top; Fourier in x (cos 2 pi n x / W), exact in z for each n
    zg, wz = np.polynomial.legendre.leggauss(12)
    xg, wx = np.polynomial.legendre.leggauss(60)
    z, x = (zg + 1) * t / 2, xg * w / 2
    T = np.zeros((len(x), len(z)))
    for n in range(0, 40000):
        q = 2 * math.pi * n / W
        src = Q * (w / W if n == 0 else 2 * math.sin(q * w / 2) / (math.pi * n))
        if n == 0:
            g = src / k0 * (t * (H - t) + (t**2 - z**2) / 2)
        else:  # source over 0..t, zero slope at 0, zero at H: particular 1/q^2 minus cosh(q z) cosh(q (H - t)) ... / cosh(q H)
            e = lambda y: np.exp(-q * y)  # noqa: E731
            s = (e(t - z) + e(t + z)) * (1 + e(2 * (H - t))) / (2 * (1 + e(2 * H)))
            g = src / (k0 * q * q) * (1 - s)
        T += np.cos(q * x)[:, None] * g[None, :]
    lx, ly = np.log(SI_K[0]), np.log(SI_K[1])
    kT = lambda u: math.exp(np.interp(math.log(u), lx, ly))  # noqa: E731
    tg = np.linspace(Tc, 800, 20001)
    K = integrate.cumulative_simpson([kT(u) for u in tg], x=tg, initial=0)
    var = np.interp(k0 * T, K, tg)
    m = lambda F: float(wx @ F @ wz / 4)  # noqa: E731
    return {"T_const": Tc + m(T), "T_var": m(var)}


def disc_and_wires() -> dict:
    """Plane wave on a dielectric circle and two conducting circles, field along the axes: multipole expansion.

    Outgoing Hankel series about each centre, coupled with Graf's addition theorem; boundary conditions per order.
    exp(-i w t). Total scattering width from the forward amplitude (optical theorem; nothing absorbs).
    """
    p = sim("glass-disc-two-wires")
    k, n = 2 * math.pi / p["lam"], p["n_glass"]
    y = -(p["R"] + p["g"] + p["a"])
    out = {}
    for name, bodies in (("with_glass", [(0, 0, p["R"], n), (-p["p"] / 2, y, p["a"], None), (p["p"] / 2, y, p["a"], None)]),
                         ("wires_alone", [(-p["p"] / 2, y, p["a"], None), (p["p"] / 2, y, p["a"], None)])):
        prev = None
        for extra in (0, 10):
            orders = [np.arange(-(m := (60 if r > 1e-6 else 14) + extra), m + 1) for _, _, r, _ in bodies]
            off = np.cumsum([0] + [len(o) for o in orders])
            M, b = np.eye(off[-1], dtype=complex), np.zeros(off[-1], complex)
            tm, scale = [], []
            for (_, _, r, nn), o in zip(bodies, orders):
                J, Jp, H, Hp = special.jv(o, k * r), special.jvp(o, k * r), special.hankel1(o, k * r), special.h1vp(o, k * r)
                if nn is None:
                    s = -J / H
                else:
                    Ji, Jip = special.jv(o, nn * k * r), special.jvp(o, nn * k * r)
                    s = -(nn * Jip * J - Ji * Jp) / (nn * Jip * H - Ji * Hp)
                tm.append(s)
                scale.append(1 / H)  # unknown = coefficient times H(k r): all of comparable size
            for i, (xi, yi, ri, _) in enumerate(bodies):  # incident wave along -y
                b[off[i]:off[i + 1]] = tm[i] / scale[i] * np.exp(-1j * k * yi) * (1j ** orders[i]) * np.exp(1j * orders[i] * math.pi / 2)
                for j, (xj, yj, rj, _) in enumerate(bodies):
                    if i == j:
                        continue
                    R, ph = math.hypot(xi - xj, yi - yj), math.atan2(yi - yj, xi - xj)
                    m, q = orders[i][:, None], orders[j][None, :]
                    G = special.hankel1(q - m, k * R) * np.exp(1j * (q - m) * ph)
                    M[off[i]:off[i + 1], off[j]:off[j + 1]] = -(tm[i] / scale[i])[:, None] * G * scale[j][None, :]
            c = np.linalg.solve(M, b)
            amp = 0  # forward amplitude, direction -y
            for i, (xi, yi, _, _) in enumerate(bodies):
                amp += np.exp(1j * k * yi) * np.sum(c[off[i]:off[i + 1]] * scale[i] * (-1j) ** orders[i] * np.exp(-1j * orders[i] * math.pi / 2))
            width = float(-4 / k * amp.real)
            if prev is not None:
                out[name], out[f"{name}_change"] = width, abs(width / prev - 1)
            prev = width
    return out


def dipole() -> dict:
    """Tube dipole with an even field over the gap: Hallen's integral equation (validation/a/gen_em.py). Open tube ends,
    the model has flat ones. The error falls as 1/N, so the last two steps are extrapolated."""
    sys.path.insert(0, str(REPO / "validation/a"))  # gen_em.py imports its neighbour
    p, solve = sim("half-wave-dipole"), module("a/gen_em.py").hallen_dipole
    (z1, d1), (z2, d2) = (solve(p["l"] / 2, p["r_w"], n, C0 / p["f0"], gap=p["g"]) for n in (184, 368))
    z = 2 * z2 - z1

    def at(f: float) -> tuple[complex, float]:
        (a, _), (b, d) = (solve(p["l"] / 2, p["r_w"], n, C0 / f, gap=p["g"]) for n in (184, 368))
        return 2 * b - a, d

    f_res = optimize.brentq(lambda f: at(f)[0].imag, 0.95 * p["f0"], p["f0"], xtol=1e4)
    return {"R": z.real, "X": z.imag, "D": 2 * d2 - d1, "change": abs(z2 - z1) / abs(z), "f_res": f_res, "R_res": at(f_res)[0].real,
            **{f"{q}_{x}": getattr(at(x * 1e9)[0], s) for x in (2.9, 3.1) for q, s in (("R", "real"), ("X", "imag"))}}


def main() -> None:
    mp = json.loads((REPO / "validation/mp/references.json").read_text())
    roots = json.loads((REPO / "validation/optics/ring_roots.json").read_text())["roots"]
    ring = min(roots, key=lambda r: abs(r["f_Hz"] - 189.09e12))
    out = {
        "anti-reflection-quarter-wave-layer": quarter_wave(), "anti-reflection-glass-wedges": glass_wedges(),
        "surface-wave-cell": plate_waves(), "slow-strip-guided-waves": slow_strip(), "egg-in-changing-water": egg_sphere(),
        "silicon-cantilever-vibration": cantilever(), "coil-current-crowding": coil(), "silicon-hot-strip": hot_strip(),
        "glass-disc-two-wires": disc_and_wires(),
        "bimetal-strip": {"dw": mp["bimetal-strip"]["dw_centre_to_quarter_m"]},
        "chip-warpage-2d": {"kappa": mp["chip-warpage-2d"]["kappa_1_per_m"], "bow_interposer": mp["chip-warpage-2d"]["bow_over_interposer_length_m"]},
        "ln-fbar-2d": {"f_te1": mp["ln-fbar-2d"]["2d_plane_strain"][1]["f1_Hz"]},
        "half-wave-dipole": dipole(),
        "open-ring-resonator": {"f": ring["f_Hz"], "Q": ring["Q"], "m": ring["m"]},
    }
    Path(__file__).with_name("references.json").write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
