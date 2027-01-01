"""Lumped estimate of the slowest decay time against the feedback conductance. SI. uv run --no-project --with numpy python estimate.py"""
import numpy as np
Sd, hj, ka = 1e3, 5.3, 24.0
A = dict(s=4.4e-8, g=1e-6, a=8e-8); cv = 19300 * 0.0037
V = dict(a=4e-6 * 45e-6 + (0.56 * 0.14 + 0.94 * 0.14 + 0.69 * 0.05) * 28e-12 * 1e3 * 1e-3 * 1.0, s=2.2e-14, g=5e-13)
# temperatures from the frozen steady state; silicon as one node, linked to the bath by the coupling under the long pads (silicon there at Te)
for name, Ts, Tg, Ta, joint, Tm, Te in [("printed joint", .092, .07362, .07531, hj * 1.6e-8, .060, .050), ("ideal joint", .092, .08836, .09173, 1.0, .070, .058)]:
    Ra, Rg = ka * Ta * .14e-3 * 28e-6 / .56e-3, ka * Tg * .05e-3 * 28e-6 / .69e-3
    C = np.array([cv * V[k] * T for k, T in (("a", Ta), ("s", Ts), ("g", Tg))] + [cv * 1e-13 * Ta, 2329 * 2.5e-4 * Tm**3 * 9.1e-9])   # last two: ribbon end at the sensor, silicon
    for G in (0, 1e-9, 1e-8, 1e-7, 1e-6, 1e-5):
        K = np.zeros((5, 5))
        for i, g in ((0, 5 * Sd * A["a"] * Ta**4), (1, 5 * Sd * A["s"] * Ts**4 + G), (2, 5 * Sd * A["g"] * Tg**4)): K[i, i] += g; K[i, 4] -= g * (Tm / {0: Ta, 1: Ts, 2: Tg}[i])**4; K[4, i] -= g; K[4, 4] += g * (Tm / {0: Ta, 1: Ts, 2: Tg}[i])**4
        sheet, pads = 4 * 380e-6 * .63 * Tm**3, 5 * Sd * 4.8e-6 * Te**4; K[4, 4] += sheet * pads / (sheet + pads)
        K[1, 4] += G * (Tm / Ts)**4; K[4, 1] += G; K[4, 4] -= G * (Tm / Ts)**4   # the feedback layer does not lead to the silicon
        for i, j, g in ((0, 3, Ra), (2, 3, Rg), (1, 3, joint)): K[i, i] += g; K[j, j] += g; K[i, j] -= g; K[j, i] -= g
        print(f"{name}: feedback {G:.0e} W/K, slowest decay {1e3 / min(np.linalg.eigvals(K / C[:, None]).real):.2f} ms")
