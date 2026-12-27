# SPDX-License-Identifier: GPL-3.0-or-later
"""(1) Bandwidth from the engine's own stored step curves (read only). (2) Bandwidth under the paper's large sine drive, voltage-squared power.
(3) 2.0 um TiN with thinner top oxide against the paper's Fig. 1(c). (4) Resistance check. Writes extra.json."""
import csv, json, pathlib
import numpy as np
from device import build, F, C
from fv import cross, f3db

here = pathlib.Path(__file__).parent
D, P = (json.loads((here / f).read_text()) for f in ("device-curves.json", "paper-curves.json"))
out = {}
for dev, n in (("metal", "tin"), ("doped", "npp")):
    r = [(float(q["t_us"]), float(q["dT_core_K"])) for q in csv.DictReader(open(here.parent / "jacques2019" / f"{dev}-step-curve.csv"))]
    t, T = np.array(r).T; T = T / T[-1]; w = 2 * np.pi * F * 1e-6
    # transform of the piecewise-linear step response's derivative, exact per segment
    sl = np.diff(T) / np.diff(t)
    H = np.array([np.sum(sl * (np.exp(-1j * x * t[:-1]) - np.exp(-1j * x * t[1:])) / (1j * x)) for x in w])
    S = D[f"baseline {n}"]; H2 = np.array(S["re"]) + 1j * np.array(S["im"])
    out[f"{dev} engine"] = dict(f3dB_kHz=f3db(F, H) / 1e3, own_solver_f3dB_kHz=f3db(F, H2) / 1e3, tau_temperature_us=cross(t, T, C),
                               max_step_difference_percent=100 * float(np.abs(np.interp(t, S["t_us"], S["s"]) - T).max()))
    h = lambda f: np.interp(np.log(f), np.log(F), H2.real) + 1j * np.interp(np.log(f), np.log(F), H2.imag)
    x = np.linspace(0, 2 * np.pi, 721)[:-1]
    fs = np.geomspace(0.5e3, 3e5, 80)
    for name, bias, amp in (("V 0 to Vpi", .5, .5), ("V Vpi/4 to 3 Vpi/4", .5, .25), ("small signal", .7071, .01)):
        pp, fu = [], []
        for f in fs:   # P/Ppi = (bias + amp sin)^2 = b^2 + a^2/2 + 2ab sin - a^2/2 cos 2x
            ph = np.pi * (bias**2 + amp**2 / 2 + 2 * bias * amp * (h(f) * np.exp(1j * x)).imag - amp**2 / 2 * (h(2 * f) * np.exp(2j * x)).real)
            I = (1 - np.cos(ph)) / 2
            pp.append(np.ptp(I)); fu.append(abs(np.mean(I * np.exp(-1j * x))))
        g = lambda a: dict(f3dB_kHz=f3db(fs, np.array(a)) / 1e3, peaking_dB=20 * np.log10(max(a) / a[0]))
        out[f"{dev} sine drive {name}"] = dict(peak_to_peak=g(pp), fundamental=g(fu))
q = np.array(P["fig1c_tin_off"]); keep = np.r_[True, np.diff(q[:, 0]) > 1e-9]; tp, yp = q[keep, 0], 1 - q[keep, 1]
for tt in (0.44, 0.5, 1.0):
    S = build("tin", w=2.0, t_top=tt); c = S.mean(-1, .25e-6, 0, .22e-6); t, y = S.step([c], 5e-10, 3e-4); s = y[:, 0] / (c @ S.steady())
    out[f"TiN 2.0 um, top oxide {tt} um: paper Fig. 1(c) minus ours, us, at 10 30 50 63 80 %"] = [round(cross(tp, yp, v) - cross(t * 1e6, s, v), 2) for v in (.1, .3, .5, C, .8)]
out["TiN thickness from 0.54 kohm, 2.3e6 S/m, 320 x 7.5 um (nm)"] = 320 / 7.5 / (2.3e6 * 540) * 1e9
out["doped heater: 6 parallel strips of 100 um (Fig. 4b), 1 x 0.09 um, 1e5 S/m (kohm; measured 1.02)"] = 100e-6 / (1e5 * .09e-12) / 6 / 1e3
out["inductance for R/(2 pi L) = 33 kHz with 540 ohm (mH)"] = 540 / (2 * np.pi * 33e3) * 1e3
json.dump(out, open(here / "extra.json", "w"), indent=1, default=float)
for k, v in out.items(): print(k, json.dumps(v, default=lambda a: round(float(a), 3)))
