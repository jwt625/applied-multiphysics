# SPDX-License-Identifier: GPL-3.0-or-later
"""Is the measured-minus-simulated difference one and the same filter for both heaters?

Diagnostic only; the heat model is not touched. A first-order shelf G = (1 + i f/fz) / (1 + i f/fp), G(0) = 1, is fitted to the DOPED heater's
measured Fig. 10(a) divided by the simulated small-signal response. It is then applied unchanged to the TiN simulation (a prediction), and
to the simulated pi-swing step of both. The filter is placed after the interferometer (detector, oscilloscope) or before the heater (drive).
Writes common-filter.json.
"""
import json, pathlib
import numpy as np
from scipy.optimize import least_squares
from fv import cross

here = pathlib.Path(__file__).parent
P, D = (json.loads((here / f).read_text()) for f in ("paper-curves.json", "device-curves.json"))
C = 1 - np.exp(-1)
db = lambda x: 20 * np.log10(np.abs(x))
def sim(case, dev, f):
    S = D[f"{case} {dev}"]; F = np.log(S["f_kHz"])
    return np.interp(np.log(f), F, S["re"]) + 1j * np.interp(np.log(f), F, S["im"])
G = lambda f, p: (1 + 1j * f / p[0]) / (1 + 1j * f / p[1])
def shelf_time(t, y, p):
    """y filtered by G, uniform time grid in ms (f in kHz); exact for piecewise-linear input to first order."""
    k = p[1] / p[0]; w = 2 * np.pi * p[1]; dt = t[1] - t[0]; e = np.exp(-w * dt)
    z = np.empty_like(y); z[0] = y[0]
    for i in range(1, len(y)):
        z[i] = z[i - 1] * e + (y[i] + y[i - 1]) / 2 * (1 - e)
    return k * y + (1 - k) * z
out = {}
for log_factor in (20, 10):
    r = {}
    for dev in ("npp", "tin"):
        q = np.array(sorted(P[f"fig10a_{dev}"])); f, m = q.T
        for case in ("baseline",):
            s = log_factor / 20 * (db(sim(case, dev, f)) - db(sim(case, dev, np.array([1.0]))))
            r[dev] = (f, m, s)
    f, m, s = r["npp"]
    fit = least_squares(lambda p: s + log_factor / 20 * (db(G(f, np.exp(p))) - db(G(1.0, np.exp(p)))) - m, np.log([6.0, 10.0]))
    p = np.exp(fit.x)
    o = dict(zero_kHz=p[0], pole_kHz=p[1], high_frequency_gain_dB=20 * np.log10(p[1] / p[0]))
    for dev in ("npp", "tin"):
        f, m, s = r[dev]
        g = log_factor / 20 * (db(G(f, p)) - db(G(1.0, p)))
        o[f"rms_dB_{dev}_heat_model_only"] = np.sqrt(np.mean((s - m) ** 2))
        o[f"rms_dB_{dev}_with_shelf"] = np.sqrt(np.mean((s + g - m) ** 2))
        ff = np.geomspace(1, 300, 2000)
        h = log_factor / 20 * (db(sim("baseline", dev, ff) * G(ff, p))); h -= h[0]
        o[f"f3dB_kHz_{dev}_with_shelf"] = ff[np.argmax((h < -3.0103))]; o[f"peak_{dev}"] = [ff[h.argmax()], h.max()]
        if log_factor == 20:
            S = D[f"baseline {dev}"]; t = np.arange(0, 100, 0.02); x = np.interp(t, S["t_us"], S["s"])
            I = (1 - np.cos(np.pi * x)) / 2
            for name, y in (("no shelf", I), ("shelf after interferometer", shelf_time(t / 1e3, I, p)), ("shelf on phase, then interferometer", (1 - np.cos(np.pi * shelf_time(t / 1e3, x, p))) / 2)):
                o[f"{dev} {name}"] = dict(one_over_e_us=cross(t, y / y[-1], C), one_over_e_of_peak_us=cross(t, y / y.max(), C), overshoot_percent=100 * (y.max() / y[-1] - 1), peak_us=t[y.argmax()])
    out[f"{log_factor} log"] = o
    print(log_factor, json.dumps(o, indent=1, default=lambda v: round(float(v), 3)))
json.dump(out, open(here / "common-filter.json", "w"), indent=1, default=float)
