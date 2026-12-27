"""Hand estimate: one uniform layered beam, 1100 um long, all layers over the full length, no end plate (as in the text of the paper).
Euler-Bernoulli, f_n = b_n^2 / (2 pi L^2) sqrt(EI / m), EI about the neutral axis of the layered section.
Run: uv run --project validation python <this file>"""
import json
from math import cos, cosh, pi, sqrt
from pathlib import Path

L = 1100e-6
# thickness, width, E, density (Table 2 and constants as printed)
lay = [(10e-6, 70e-6, 160e9, 2320), (0.2e-6, 60e-6, 70e9, 2700), (0.5e-6, 50e-6, 345e9, 3300), (1.0e-6, 30e-6, 70e9, 2700)]
z, ea, es, ei, m = 0.0, 0.0, 0.0, 0.0, 0.0
for t, w, e, r in lay:
    c = z + t / 2
    ea += e * w * t; es += e * w * t * c; ei += e * w * (t**3 / 12 + t * c * c); m += r * w * t
    z += t
ei -= es * es / ea
roots = []
for lo in (1.0, 4.0, 7.0):
    a, b = lo, lo + 1.5
    f = lambda x: cos(x) * cosh(x) + 1
    for _ in range(200):
        c = (a + b) / 2
        if f(a) * f(c) <= 0: b = c
        else: a = c
    roots.append(a)
fr = [b * b / (2 * pi * L * L) * sqrt(ei / m) for b in roots]
out = {"roots": roots, "f_kHz": [x / 1e3 for x in fr], "r21": fr[1] / fr[0], "r31": fr[2] / fr[0]}
(Path(__file__).parent / "simple.json").write_text(json.dumps(out, indent=1) + "\n")
print(out)
