# SPDX-License-Identifier: GPL-3.0-or-later
"""Measured Fig. 10(a) minus simulation for three readings of 'sine wave with Vpi/2 amplitude' (heater power = voltage squared), for both heaters.
A one-zero one-pole shelf (after the interferometer) is fitted to the doped heater only and applied unchanged to TiN. Writes drive.json."""
import json, pathlib
import numpy as np
from scipy.optimize import least_squares

here = pathlib.Path(__file__).parent
D, P = (json.loads((here / f).read_text()) for f in ("device-curves.json", "paper-curves.json"))
x = np.linspace(0, 2 * np.pi, 721)[:-1]
db = lambda a: 20 * np.log10(np.abs(a))
def resp(dev, f, bias, amp, kind):
    S = D[f"baseline {dev}"]; L = np.log(S["f_kHz"])
    h = lambda f: np.interp(np.log(f), L, S["re"]) + 1j * np.interp(np.log(f), L, S["im"])
    ph = np.pi * (bias**2 + amp**2 / 2 + 2 * bias * amp * (h(f) * np.exp(1j * x)).imag - amp**2 / 2 * (h(2 * f) * np.exp(2j * x)).real)
    I = (1 - np.cos(ph)) / 2
    return np.ptp(I) if kind == "peak-to-peak" else abs(np.mean(I * np.exp(-1j * x)))
g = lambda f, p: db((1 + 1j * f / p[0]) / (1 + 1j * f / p[1])) - db((1 + 1j / p[0]) / (1 + 1j / p[1]))
out = {}
for name, b, a in (("small signal", .7071, .01), ("Vpi/2 peak to peak", .5, .25), ("0 to Vpi", .5, .5)):
    for kind in ("fundamental", "peak-to-peak"):
        d, o = {}, {}
        for dev in ("npp", "tin"):
            f, m = np.array(sorted(P[f"fig10a_{dev}"])).T
            s = np.array([resp(dev, v, b, a, kind) for v in f]); d[dev] = (f, m, db(s) - db(s[0]))
        f, m, s = d["npp"]
        p = np.exp(least_squares(lambda q: s + g(f, np.exp(q)) - m, np.log([6., 10.])).x)
        o["shelf_fitted_to_doped"] = dict(zero_kHz=p[0], pole_kHz=p[1], gain_dB=db(p[1] / p[0]))
        for dev in ("npp", "tin"):
            f, m, s = d[dev]
            o[dev] = dict(rms_dB_without=np.sqrt(np.mean((s - m)**2)), rms_dB_with=np.sqrt(np.mean((s + g(f, p) - m)**2)),
                          measured_minus_simulated_dB_at_10_20_50_100_200_kHz=[round(float(np.interp(np.log(v), np.log(f), m - s)), 1) for v in (10, 20, 50, 100, 200)])
        out[f"{name}, {kind}"] = o
        print(name, kind, json.dumps(o, default=lambda v: round(float(v), 2)))
json.dump(out, open(here / "drive.json", "w"), indent=1, default=float)
