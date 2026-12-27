# SPDX-License-Identifier: GPL-3.0-or-later
"""Exact reference values for eddy currents, solid turns and superconductors (DevLog-070).

Series and Bessel functions only, no finite elements and no code of the engine. Run from the folder validation:
    uv run python magnetics/gen_reference.py
Writes magnetics/reference.json. All dimensions and conductivities are example values. Phasors exp(+j w t), peak values.
"""

import json
import math
from pathlib import Path

import mpmath as mp

mp.mp.dps = 40
MU0 = mp.mpf("1.25663706212e-6")  # the engine's constant (CODATA 2018)
J, PI = mp.mpc(0, 1), mp.pi


def pair(z, w):
    """R and L of an impedance."""
    return float(mp.re(z)), float(mp.im(z) / w)


def solve2(m, b):
    """2 x 2 system by Cramer's rule: the Bessel functions I and K differ by many orders of magnitude."""
    det = m[0][0] * m[1][1] - m[0][1] * m[1][0]
    return (b[0] * m[1][1] - m[0][1] * b[1]) / det, (m[0][0] * b[1] - b[0] * m[1][0]) / det


def wire_internal(a, sigma, w):
    """Impedance per metre inside a round wire: k J0(ka) / (2 pi a sigma J1(ka)), k^2 = -j w mu0 sigma."""
    k = mp.sqrt(-J * w * MU0 * sigma)
    return k * mp.besselj(0, k * a) / (2 * PI * a * sigma * mp.besselj(1, k * a))


def round_wire():
    a, b, sigma = mp.mpf("1e-3"), mp.mpf("5e-3"), mp.mpf("5.8e7")
    rows = []
    for d in ("5", "2", "1", "0.5", "0.2", "0.1"):
        delta = mp.mpf(d) * a
        w = 2 / (MU0 * sigma * delta**2)
        r, li = pair(wire_internal(a, sigma, w), w)
        rows.append(
            {
                "depth_over_radius": float(d),
                "f_Hz": float(w / (2 * PI)),
                "R": r,
                "L": li + float(MU0 / (2 * PI) * mp.log(b / a)),
            }
        )
    return {"a": float(a), "b": float(b), "sigma": float(sigma), "Rdc": float(1 / (PI * a**2 * sigma)), "rows": rows}


def magnetic_wire():
    """Round wire with relative permeability 20: as round_wire with mu = mu_r mu0 inside."""
    a, b, sigma, mur = mp.mpf("1e-3"), mp.mpf("5e-3"), mp.mpf("1e7"), 20
    rows = []
    for d in ("1", "0.2"):
        w = 2 / (mur * MU0 * sigma * (mp.mpf(d) * a) ** 2)
        k = mp.sqrt(-J * w * mur * MU0 * sigma)
        z = k * mp.besselj(0, k * a) / (2 * PI * a * sigma * mp.besselj(1, k * a))
        r, li = pair(z, w)
        ind = li + float(MU0 / (2 * PI) * mp.log(b / a))
        rows.append({"depth_over_radius": float(d), "f_Hz": float(w / (2 * PI)), "R": r, "L": ind})
    return {"a": float(a), "b": float(b), "sigma": float(sigma), "mu_r": mur, "rows": rows}


def two_wires(n_terms=60):
    """Two equal round wires, currents +I and -I, nothing else. Harmonics about each wire, moved to the other one.

    Outside wire 1: A = mu0/(2 pi) [-ln r + sum b_n (a/r)^n cos n t]; wire 2 is the mirror image with opposite sign.
    Field of wire 2 near wire 1: ln s + sum over m of r^m cos(m t) with binomial factors. The wire answers an incoming
    r^n with b_n = c_n a^n J_{n+1}(ka) / J_{n-1}(ka) (A and dA/dr continuous, mu = mu0 everywhere).
    """
    a, s, sigma = mp.mpf("1e-3"), mp.mpf("2.5e-3"), mp.mpf("5.8e7")
    rows = []
    for d in ("2", "1", "0.5", "0.25"):
        w = 2 / (MU0 * sigma * (mp.mpf(d) * a) ** 2)
        k = mp.sqrt(-J * w * MU0 * sigma)
        t = [None] + [mp.besselj(n + 1, k * a) / mp.besselj(n - 1, k * a) for n in range(1, n_terms + 1)]
        q = a / s
        m = mp.matrix(n_terms, n_terms)
        v = mp.matrix(n_terms, 1)
        for i in range(1, n_terms + 1):
            v[i - 1] = t[i] * (-(q**i) / i)
            for n in range(1, n_terms + 1):
                m[i - 1, n - 1] = (1 if i == n else 0) + t[i] * mp.binomial(n + i - 1, i) * q ** (n + i)
        b = mp.lu_solve(m, v)
        mean = MU0 / (2 * PI) * (mp.log(s / a) - sum(b[n - 1] * q**n for n in range(1, n_terms + 1)))
        r, ind = pair(2 * (J * w * mean + wire_internal(a, sigma, w)), w)
        rows.append({"depth_over_radius": float(d), "f_Hz": float(w / (2 * PI)), "R": r, "L": ind})
    return {
        "a": float(a),
        "spacing": float(s),
        "sigma": float(sigma),
        "terms": n_terms,
        "Rdc": float(2 / (PI * a**2 * sigma)),
        "rows": rows,
    }


def london_coax():
    """Solid superconducting core (radius a), shell from b to c, currents +I and -I, stationary."""
    a, b, c = mp.mpf("1e-6"), mp.mpf("2e-6"), mp.mpf("2.4e-6")
    rows = []
    for lam in ("0.1e-6", "0.3e-6", "1e-6"):
        la = mp.mpf(lam)
        core = la * MU0 / (2 * PI * a) * mp.besseli(0, a / la) / mp.besseli(1, a / la)
        # A - U = D I0(r/la) + E K0(r/la), dA/dr = -mu0 I / (2 pi b) at b and 0 at c
        m = [[mp.besseli(1, r / la) / la, -mp.besselk(1, r / la) / la] for r in (b, c)]
        x = solve2(m, [-MU0 / (2 * PI * b), 0])
        shell = x[0] * mp.besseli(0, b / la) + x[1] * mp.besselk(0, b / la)
        rows.append({"lambda": float(la), "L": float(MU0 / (2 * PI) * mp.log(b / a) + core + shell)})
    return {"a": float(a), "b": float(b), "c": float(c), "rows": rows}


def sphere():
    """Conducting sphere in a uniform field B0 along z: A_phi = f(r) sin(theta), f = C j1(kr) inside."""
    a, sigma, b0 = mp.mpf("0.01"), mp.mpf("5.8e7"), mp.mpf(1)

    def j1(x):
        return mp.sin(x) / x**2 - mp.cos(x) / x

    rows = []
    for d in ("1", "0.3", "0.15"):
        w = 2 / (MU0 * sigma * (mp.mpf(d) * a) ** 2)
        k = mp.sqrt(-J * w * MU0 * sigma)
        f1 = j1(k * a)
        g1 = mp.diff(lambda r, k=k: r * j1(k * r), a)
        # C f1 = B0/2 (a + D/a^2), C g1 = B0/2 (2a - D/a^2)
        c = b0 / 2 * 3 * a / (f1 + g1)
        loss = (
            sigma
            * w**2
            / 2
            * 8
            * PI
            / 3
            * mp.quad(lambda r, c=c, k=k: abs(c * j1(k * r)) ** 2 * r**2, mp.linspace(0, a, 9))
        )
        centre = 2 * c * k / 3
        dipole = 2 * c * f1 / (b0 * a) - 1  # D / a^3; -1 for a perfect conductor
        rows.append(
            {
                "depth_over_radius": float(d),
                "f_Hz": float(w / (2 * PI)),
                "P": float(loss),
                "Bz_re": float(mp.re(centre)),
                "Bz_im": float(mp.im(centre)),
                "D_re": float(mp.re(dipole)),
                "D_im": float(mp.im(dipole)),
            }
        )
    return {"a": float(a), "sigma": float(sigma), "B0": 1.0, "rows": rows}


def foil_coil():
    """N foil turns in series of a long coil, a slice of height h between two planes normal to the field."""
    layers, sigma = 3, mp.mpf("5.8e7")
    r0, t, gap, h = (mp.mpf(v) for v in ("5e-3", "0.5e-3", "0.1e-3", "1e-3"))
    inner = [r0 + i * (t + gap) for i in range(layers)]
    rdc = sum(2 * PI / (sigma * h * mp.log((r + t) / r)) for r in inner)
    rows = []
    for d in ("2", "1", "0.5", "0.2"):  # skin depth over foil thickness
        w = 2 / (MU0 * sigma * (mp.mpf(d) * t) ** 2)
        k = mp.sqrt(J * w * MU0 * sigma)
        flux, z, r_prev = mp.mpf(0), mp.mpf(0), mp.mpf(0)  # flux = r A
        for i in range(layers):
            r1 = inner[i]
            r2 = r1 + t
            b1, b2 = MU0 / h * (layers - i), MU0 / h * (layers - i - 1)
            flux += b1 * (r1**2 - r_prev**2) / 2
            # A = x0 I1(kr) + x1 K1(kr) + U / r, B = k (x0 I0 - x1 K0)
            x = solve2([[k * mp.besseli(0, k * r), -k * mp.besselk(0, k * r)] for r in (r1, r2)], [b1, b2])
            u = flux - r1 * (x[0] * mp.besseli(1, k * r1) + x[1] * mp.besselk(1, k * r1))
            z += 2 * PI * J * w * u
            flux = r2 * (x[0] * mp.besseli(1, k * r2) + x[1] * mp.besselk(1, k * r2)) + u
            r_prev = r2
        r, ind = pair(z, w)
        rows.append({"depth_over_thickness": float(d), "f_Hz": float(w / (2 * PI)), "R": r, "L": ind})
    return {
        "layers": layers,
        "r0": float(r0),
        "t": float(t),
        "gap": float(gap),
        "h": float(h),
        "sigma": float(sigma),
        "Rdc": float(rdc),
        "rows": rows,
    }


def main():
    out = {
        "generator": "validation/magnetics/gen_reference.py",
        "mu0": float(MU0),
        "units": "SI, planar results per metre",
        "round_wire": round_wire(),
        "magnetic_wire": magnetic_wire(),
        "two_wires": two_wires(),
        "london_coax": london_coax(),
        "sphere": sphere(),
        "foil_coil": foil_coil(),
    }
    short = two_wires(40)
    rows = zip(short["rows"], out["two_wires"]["rows"], strict=True)
    worst = max(abs(x["R"] / y["R"] - 1) + abs(x["L"] / y["L"] - 1) for x, y in rows)
    assert worst < 1e-9 and math.isfinite(worst), f"series of the two wires not converged: {worst}"
    Path(__file__).with_name("reference.json").write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
