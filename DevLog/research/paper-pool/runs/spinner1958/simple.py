"""Hand estimate: Saint-Venant torsion of a straight bar, f_n = n/(2L) sqrt(G/rho) sqrt(K/Ip), with its own fit of G to the square bar
(9797 Hz), so that only the ratio of sqrt(K/Ip) enters. No warping inertia, no end effect. Run: uv run --project validation python <this file>"""
import json
from math import pi, sqrt, tanh
from pathlib import Path


def shape(w: float, d: float) -> float:
    a, b = max(w, d), min(w, d)
    k = a * b**3 / 3 * (1 - 192 / pi**5 * b / a * sum(tanh(n * pi * a / (2 * b)) / n**5 for n in range(1, 200, 2)))
    return sqrt(k / (a * b * (a * a + b * b) / 12))


sq = shape(3.15, 3.15)
out = {"1": [9797.0, 2 * 9797.0]}
for r in ["1.237", "1.65", "1.98", "2.198", "2.473", "2.827", "3.298", "3.957", "4.938", "6.586", "9.908"]:
    f = 9797 * shape(3.143, 3.143 / float(r)) / sq
    out[r] = [round(f, 1), round(2 * f, 1)]
(Path(__file__).parent / "simple.json").write_text(json.dumps(out, indent=1) + "\n")
print(out)
