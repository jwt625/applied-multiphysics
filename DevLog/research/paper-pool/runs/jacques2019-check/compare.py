# SPDX-License-Identifier: GPL-3.0-or-later
"""Simulation (device-curves.json) against the paper's own simulated and measured curves (paper-curves.json). Writes compare.json."""
import json, pathlib
import numpy as np
from fv import cross

here = pathlib.Path(__file__).parent
P, D = (json.loads((here / f).read_text()) for f in ("paper-curves.json", "device-curves.json"))
out = {}
C = 1 - np.exp(-1)
print("== Fig. 1(c), the paper's simulated turn-off (2.0 um TiN; 2 x 1.0 um doped)")
for dev, w in (("tin", "heater width 2.0 um"), ("npp", "baseline")):
    q = np.array(P[f"fig1c_{dev}_off"]); t, y = q[:, 0], 1 - q[:, 1]
    keep = np.r_[True, np.diff(t) > 1e-9]; t, y = t[keep], y[keep]
    start = t[np.argmax(y > 0.002)]
    te = cross(t, y, C)
    S = D[f"{w} {dev}"]; ts, s = np.array(S["t_us"]), np.array(S["s"])
    # time from 10 % to 63 % does not depend on where the switching instant sits on the axis
    d = lambda a, b: cross(a, b, C) - cross(a, b, 0.1)
    r = dict(curve_leaves_1_at_us=start, one_over_e_on_axis_us=te, difference_us=te - start, t10_to_63_paper_us=d(t, y), t10_to_63_ours_us=d(ts, s), one_over_e_ours_us=cross(ts, s, C))
    r["shift_paper_minus_ours_us"] = {f"{int(100*v)} %": cross(t, y, v) - cross(ts, s, v) for v in (.1, .2, .3, .5, .63, .8, .9)}
    out[f"fig1c_{dev}"] = r; print(dev, json.dumps(r, default=lambda v: round(float(v), 3)))
print("== Fig. 10(b), measured traces, first full rise at -100 us and fall at 0 us")
for dev in ("tin", "npp"):
    q = np.array(P[f"fig10b_{dev}"]); q = q[np.r_[True, np.diff(q[:, 0]) > 0]]
    t, v = q[:, 0], -q[:, 1]
    for name, t0, sgn in (("rise", -100, 1), ("fall", 0, -1), ("rise2", 100, 1)):
        a, b = np.interp([t0 - 5, t0 + 95], t, v)
        g = np.linspace(t0 - 4, t0 + 95, 9901); y = (np.interp(g, t, v) - a) / (b - a)
        lead = g[np.argmax(y > 0.02)] - t0
        r = dict(points_on_edge=int(((t > t0 - 2) & (t < t0 + 15)).sum()), overshoot_percent=100 * (y.max() - 1), peak_at_us=g[y.argmax()] - t0, one_over_e_to_plateau_us=cross(g, y, C) - t0,
                 one_over_e_to_peak_us=cross(g, y / y.max(), C) - t0, leaves_start_at_us=lead, t10_90_us=cross(g, y, .9) - cross(g, y, .1))
        out[f"fig10b_{dev}_{name}"] = r; print(dev, name, {k: round(float(x), 2) for k, x in r.items()})
print("== Fig. 10(a), measured minus simulated small-signal response, dB relative to 1 kHz (20 log)")
res = {}
for case in ("baseline", "top oxide 0.5 um", "top oxide 3.0 um", "window 400 x 200 um"):
    for dev in ("tin", "npp"):
        S = D[f"{case} {dev}"]; f = np.array(S["f_kHz"]); H = np.abs(np.array(S["re"]) + 1j * np.array(S["im"]))
        sim = lambda x: 20 * (np.interp(np.log(x), np.log(f), np.log10(H)) - np.interp(0, np.log(f), np.log10(H)))
        q = np.array(sorted(P[f"fig10a_{dev}"]))
        res[case, dev] = (q[:, 0], q[:, 1], sim(q[:, 0]))
    print(case)
    fx = [2, 5, 10, 20, 30, 40, 50, 60, 80, 100, 140, 200]
    e = {}
    for dev in ("tin", "npp"):
        x, m, s = res[case, dev]
        e[dev] = np.interp(np.log(fx), np.log(x), m - s)
        print("  ", dev, "meas", np.round(np.interp(np.log(fx), np.log(x), m), 1), "\n       sim ", np.round(np.interp(np.log(fx), np.log(x), s), 1), "\n       diff", np.round(e[dev], 1))
        i = np.argmax(m < -3); out[f"fig10a_{dev}_f3dB_read_kHz"] = float(np.exp(np.interp(3, [-m[i - 1], -m[i]], np.log([x[i - 1], x[i]]))))
        k = np.argmax((m < -20 * np.log10(np.e)) )
    print("   tin - npp diff", np.round(e["tin"] - e["npp"], 1))
    out[f"fig10a_measured_minus_simulated_dB {case}"] = dict(f_kHz=fx, tin=e["tin"].tolist(), npp=e["npp"].tolist())
print({k: round(v, 1) for k, v in out.items() if "f3dB" in k})
json.dump(out, open(here / "compare.json", "w"), indent=1, default=float)
