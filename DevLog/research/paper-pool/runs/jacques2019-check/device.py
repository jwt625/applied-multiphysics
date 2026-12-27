# SPDX-License-Identifier: GPL-3.0-or-later
"""Jacques 2019 cross-sections solved with fv.py, inputs read from the paper itself (Table 3; Fig. 4; pp. 10458-10460).

Not in the paper: TiN thickness and oxide above the heater ("withheld"). t_h, t_top below are the pilot's assumptions for a like-for-like
comparison; other values are run as variants. Writes device.csv and device-curves.json.
"""
import csv, json, pathlib
import numpy as np
from fv import Heat2D, axis, cross, f3db

here = pathlib.Path(__file__).parent
um = 1e-6
SI, OX, TIN = 2330 * 711.0, 2203 * 709.0, 5240 * 598.0
K = dict(bulk=148.0, wg=90.0, slab=55.0, npp=25.0, tin=28.0, ox=1.38)
F = np.geomspace(100, 1e6, 61)
C = 1 - np.exp(-1)


def build(dev, w=None, t_h=0.12, t_top=1.0, W=40.0, H=18.0, box=2.0, h0=0.02, cox=OX, h_air=10.0):
    ytop = 0.22 + 2.0 + t_h + t_top
    x = [0.0, 0.25]                       # half model, symmetry plane at x = 0
    y = [-(H - ytop), -box, 0.0, 0.09, 0.22]
    R = [(-1, 1e4, -1e4, -box, K["bulk"], SI, 0.0), (-1, 1e4, -box, ytop, K["ox"], cox, 0.0)]
    P = 1.0 / 320e-6                      # 1 W over 320 um
    if dev == "tin":
        w = w or 7.5
        x += [w / 2]; y += [2.22, 2.22 + t_h]
        R += [(-1, 0.25, 0, 0.22, K["wg"], SI, 0.0), (-1, w / 2, 2.22, 2.22 + t_h, K["tin"], TIN, P / (w * t_h * um * um))]
    else:
        w = w or 2.0                      # total of the two strips
        x += [1.05, 1.05 + w / 2]
        R += [(0.25, 1.05, 0, 0.09, K["slab"], SI, 0.0), (-1, 0.25, 0, 0.22, K["wg"], SI, 0.0),
              (1.05, 1.05 + w / 2, 0, 0.09, K["npp"], SI, P / (w * 0.09 * um * um))]
    x += [W / 2]; y += [ytop]
    xe, ye = (axis([v * um for v in b], h0 * um, 1.2) for b in (x, y))
    R = [(a * um, b * um, c * um, d * um, *r) for a, b, c, d, *r in R]
    return Heat2D(xe, ye, R, h_top=h_air)


rows, curves = [], {}
def run(name, dev, full=False, **kw):
    S = build(dev, **kw)
    core = S.mean(-1, 0.25 * um, 0, 0.22 * um)
    t, y = S.step([core], 5e-10, 300e-6)
    end = float(core @ S.steady())
    s = y[:, 0] / end
    I = (1 - np.cos(np.pi * s)) / 2
    H = S.freq([core], F)[:, 0]
    f3 = f3db(F, H)
    r = dict(device=dev, case=name, cells=S.n, dT_core_K_per_mW=end * 1e-3, tau_temperature_us=cross(t, s, C) * 1e6, tau_transmission_pi_us=cross(t, I, C) * 1e6,
             t10_90_transmission_us=(cross(t, I, .9) - cross(t, I, .1)) * 1e6, f3dB_kHz=f3 / 1e3, single_pole_tau_from_f3dB_us=1e6 / (2 * np.pi * f3),
             f_half_amplitude_kHz=float(np.exp(np.interp(-.5, -np.abs(H) / abs(H[0]), np.log(F)))) / 1e3)
    rows.append(r)
    print(*(f"{v:.4g}" if isinstance(v, float) else v for v in r.values()), flush=True)
    if full:
        curves[name + " " + dev] = dict(t_us=(t * 1e6).tolist(), s=s.tolist(), f_kHz=(F / 1e3).tolist(), re=(H / end).real.tolist(), im=(H / end).imag.tolist())


if __name__ == "__main__":
    for dev in ("tin", "npp"):
        run("baseline", dev, True)
        run("baseline, cells halved", dev, h0=0.01)
        for tt in (0.44, 0.5, 2.0, 3.0):
            run(f"top oxide {tt} um", dev, True, t_top=tt)
        run("oxide heat capacity -20 %", dev, cox=0.8 * OX)
        run("window 80 x 36 um", dev, W=80.0, H=36.0)
        run("window 400 x 200 um", dev, True, W=400.0, H=200.0)
        for w in (2.0, 2.5, 3.25, 4.0, 5.5, 7.5):
            run(f"heater width {w} um", dev, True, w=w)
    for th in (0.034, 0.05, 0.2):
        run(f"TiN thickness {th} um", "tin", t_h=th)
    with open(here / "device.csv", "w", newline="") as f:
        w = csv.DictWriter(f, rows[0].keys()); w.writeheader()
        w.writerows({k: f"{v:.5g}" if isinstance(v, float) else v for k, v in r.items()} for r in rows)
    json.dump(curves, open(here / "device-curves.json", "w"))
