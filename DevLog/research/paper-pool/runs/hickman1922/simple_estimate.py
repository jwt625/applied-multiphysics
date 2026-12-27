# SPDX-License-Identifier: GPL-3.0-or-later
# Simple estimate of R(f)/Rdc for the coils of the blind file, without the engine: skin effect of an isolated straight wire
# (Bessel) plus the loss of that wire in the uniform transverse field of all other turns, taken as thin rings. The effect
# of the changed current distribution of the neighbours is left out. Also prints the exact value of the two test cases.
# Run: uv run --offline --no-project --with scipy --with numpy python simple_estimate.py
import numpy as np
from scipy.special import ellipe, ellipk, ive, jv, kve
from scipy.integrate import quad

MU0, SIGMA, d, p, N = 4e-7 * np.pi, 5.81e7, 5.19e-3, 6e-3, 160
a = d / 2
k_of = lambda f: (1 - 1j) * np.sqrt(np.pi * f * MU0 * SIGMA)
skin = lambda f: (k_of(f) * a / 2 * jv(0, k_of(f) * a) / jv(1, k_of(f) * a)).real

def ring_H(R, r, z):   # H_r, H_z per ampere of a thin ring of radius R at distance z
    q = (R + r) ** 2 + z * z; m = 4 * R * r / q; K, E = ellipk(m), ellipe(m); g = (R - r) ** 2 + z * z
    c = 1 / (2 * np.pi * np.sqrt(q))
    return c * z / r * (-K + (R * R + r * r + z * z) / g * E), c * (K + (R * R - r * r - z * z) / g * E)

def G(f):   # added R/Rdc per (H per ampere)^2
    k = k_of(f); w = 2 * np.pi * f
    i = quad(lambda r: abs(jv(1, k * r)) ** 2 * r, 0, a)[0]
    P = w * w * SIGMA / 2 * 4 * MU0 ** 2 / abs(k * jv(0, k * a)) ** 2 * np.pi * i   # W/m at 1 A/m peak
    return 2 * P * SIGMA * np.pi * a * a

for D in (8.24, 15.77, 22.62, 30.39):
    R = D / 200; z = (np.arange(N) - (N - 1) / 2) * p
    H2 = []
    for i in range(N):
        o = np.delete(z, i); hr, hz = ring_H(R, R, z[i] - o); H2.append(hr.sum() ** 2 + hz.sum() ** 2)
    for f in (1000, 2000, 3000):
        print(D, f, 'skin %.4f mean %.4f middle %.4f' % (skin(f), skin(f) + G(f) * np.mean(H2), skin(f) + G(f) * H2[N // 2]))

# test 1: isolated straight wire at 3 kHz
print('isolated wire 3 kHz %.7f' % skin(3000))
# test 2: endless solenoid of a solid sheet, current n I per length: H = nI inside, 0 outside, sheet r1..r2
w = 2 * np.pi * 3000
r1, r2 = 0.0412 - a, 0.0412 + a
q = np.sqrt(1j * w * MU0 * SIGMA)
# I_n = ive e^x (growing), K_n = kve e^-x; scaled to r2 and r1 so that nothing overflows
I = lambda n, r: ive(n, q * r) * np.exp(abs((q * r).real) - q.real * r2)
K = lambda n, r: kve(n, q * r) * np.exp(-q * r + q * r1)
c = np.linalg.solve([[I(0, r1), K(0, r1)], [I(0, r2), K(0, r2)]], [1, 0])
dH = lambda r: q * (c[0] * I(1, r) - c[1] * K(1, r))   # J = -dH/dr
P = quad(lambda r: abs(dH(r)) ** 2 * r, r1, r2, epsabs=0, epsrel=1e-11, limit=200)[0] * 2 * np.pi / SIGMA   # per length, |nI| = 1
print('sheet 3 kHz %.8f' % (P * SIGMA * np.log(r2 / r1) / (2 * np.pi)))
