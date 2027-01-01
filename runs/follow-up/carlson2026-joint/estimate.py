# ESTIMATE, not a solve: lumped heat paths with the temperatures at rest of series (a). Usage: uv run --no-project python estimate.py
# Silicon: one node, no spreading resistance. Gold (absorber and ribbons): one node. Sensor film: no heat capacity of its own.
import json
from math import e
from pathlib import Path

here = Path(__file__).parent
R = {r["id"]: r for r in map(json.loads, (here / "results/a.jsonl").read_text().splitlines())}
TAB = json.loads((here / "TABLE.json").read_text())["a"]
SD, KA, CV = 2e9 * 5e-7, 24.0, 19300 * 0.0037
A = {"sensor": 4.4e-8, "square": 1e-6, "attach": 8e-8, "long": 4.8e-6}  # faces on the silicon, m2
JA = {"sensor": 1.6e-8, "square": 5e-9, "attach": 2 * 0.14e-3**2}  # contacts with the ribbons, m2
V_GOLD = 4e-6 * 45e-6 + (0.14 * 0.66 + 0.83 * 0.05 + 2 * 0.47 * 0.14) * 1e-6 * 28e-6  # slight double count where ribbons meet the absorber


def series(*g):
    return 1 / sum(1 / x for x in g)


print("W/K: to the silicon (sensor, square, attach), joint path of the sensor | signal per heat in gold, pW/fJ | shares of a chip hit: sensor, gold, long pads | slow: estimate, model | ratio of peaks: estimate, model | returned: estimate, model | share into the sensor film, from the model; chip hit pW: estimate with it, model | absorber event pW: estimate, model")
for j, t in TAB.items():
    r, h, pads = R[f"{j} | rest"], None if j == "ideal" else float(j.split()[0]), "pads" in j
    T = {"sensor": 0.092, "square": r["square_mK"] / 1e3, "attach": r["attach_mK"] / 1e3, "long": r["long_mK"] / 1e3}
    S = {"sensor": r["si_under_sensor_mK"] / 1e3, "square": r["si_under_square_mK"] / 1e3, "attach": r["si_under_attach_mK"] / 1e3, "long": r["si_under_long_mK"] / 1e3}
    Ta, G = r["absorber_mK"] / 1e3, r["G"]
    up = {k: 5 * SD * A[k] * S[k] ** 4 for k in A}  # driven by the silicon
    dn = {k: 5 * SD * A[k] * T[k] ** 4 for k in A}  # driven by the metal
    rib = {"sensor": KA * (Ta + 0.092) / 2 * 0.14e-3 * 28e-6 / 0.56e-3, "square": KA * (Ta + T["square"]) / 2 * 0.05e-3 * 28e-6 / 0.69e-3, "attach": 1.0}
    con = {k: series(rib[k], h * JA[k]) if h is not None and (k == "sensor" or pads) else rib[k] for k in JA}
    # share of what enters a film from the silicon that goes on into the gold
    on = {k: con[k] / (con[k] + dn[k] + (G if k == "sensor" else 0)) for k in JA}
    tot = sum(up.values()) - sum(up[k] * (dn[k] / (con[k] + dn[k] + (G if k == "sensor" else 0))) for k in JA)  # the rest goes back
    gold = sum(up[k] * on[k] for k in JA) / tot
    sens = up["sensor"] / tot
    per_K = con["sensor"] * G / (con["sensor"] + G + dn["sensor"])  # W of signal per K of gold
    C = CV * V_GOLD * Ta
    loss = per_K + sum(series(con[k], dn[k]) for k in ("square", "attach")) + con["sensor"] * dn["sensor"] / (con["sensor"] + G + dn["sensor"])
    spike = sens * (1e-12 / (5e-6 * e)) * G / (con["sensor"] + G + dn["sensor"])
    a_peak = per_K * 1e-12 / C
    m = R[f"{j} | chip"]["ep_sensor"][0]  # share that enters the sensor film in 0.05 ms, from the model: the hit lies right under it
    film = KA * 0.092 * 5e-7  # W/K per square along the sensor film
    spike_m = (m * 1e-12 / (5e-6 * e) * G / (series(con["sensor"], 3 * film) + G + dn["sensor"]) + gold * a_peak) * 1e12  # 3 squares in parallel: a guess
    print(f"{j:14s} {series(dn['sensor'], con['sensor']):.2e} {series(dn['square'], con['square']):.2e} {series(dn['attach'], con['attach']):.2e} {con['sensor']:.2e} | {per_K / C * 1e-3:6.4f} | {sens:.3f} {gold:.3f} {up['long'] / tot:.3f} | {gold:.3f} {t['slow']:.3f} | {(spike + gold * a_peak * 1) / a_peak:9.3g} {t['ratio']:9.3g} | {per_K / loss:.3f} {t['returned_absorber']:.3f} | {m:.4f} {spike_m:6.0f} {t['chip_pW']:6.0f} | {a_peak * 1e12:5.1f} {t['absorber_pW']:5.1f}")
