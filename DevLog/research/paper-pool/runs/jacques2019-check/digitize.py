# SPDX-License-Identifier: GPL-3.0-or-later
"""Read curve coordinates from the vector drawings of the paper PDF (path given as argument). Writes paper-curves.json.
Axis positions are the tick marks of the same drawings. Fig. 1(c) step curves, Fig. 2(a,b) markers, Fig. 10(a) markers, Fig. 10(b) traces."""
import json, pathlib, sys
import pymupdf

d = pymupdf.open(sys.argv[1])
lin = lambda v, a, b, A, B: A + (v - a) * (B - A) / (b - a)
mid = lambda r: ((r[0] + r[2]) / 2, (r[1] + r[3]) / 2)
def path(x):
    p = []
    for it in x["items"]:
        for q in it[1:]:
            if hasattr(q, "x") and (not p or (q.x, q.y) != p[-1]):
                p.append((q.x, q.y))
    return p
def boxes(ds, box):
    out = {"red": [], "blue": []}
    for x in ds:
        r = x["rect"]
        if x["type"] == "s" and len(x["items"]) == 1 and 2 < r.width < 5 and abs(r.width - r.height) < 0.1 and x["color"] in ((1, 0, 0), (0, 0, 1)):
            c = mid(r)
            if box[0] - 3 < c[0] < box[2] + 3 and box[1] < c[1] < box[3]:
                out["red" if x["color"] == (1, 0, 0) else "blue"].append(c)
    return out
out = {}
# Fig. 1(c): solid turn-off curves are strokes; axis x 0..60 us, y 0..1
ds = d[3].get_drawings()
for i, n in ((168, "tin_off"), (170, "npp_off")):
    out["fig1c_" + n] = [(lin(x, 334.884, 454.829, 0, 60), lin(y, 411.975, 334.252, 0, 1)) for x, y in path(ds[i])]
# Fig. 2(b): x 2..8 um, y 5..12 us
ds = d[5].get_drawings()
m = boxes(ds, (273, 247, 362, 340))
for c, n in (("red", "tin"), ("blue", "npp")):
    out["fig2b_" + n] = [(lin(x, 273.04, 361.29, 2, 8), lin(y, 339.6, 247.73, 5, 12)) for x, y in m[c]]
# Fig. 10(a): log x 1 kHz at 147.78, 100 kHz at 260.253; y -25..5 dB
ds = d[11].get_drawings()
m = boxes(ds, (147.5, 160, 291, 273))
for c, n in (("red", "tin"), ("blue", "npp")):
    out["fig10a_" + n] = [(10 ** lin(x, 147.78, 260.253, 0, 2), lin(y, 272.26, 161.145, -25, 5)) for x, y in m[c] if not (x < 200 and y > 240)]  # drops the two legend markers
# Fig. 10(b): x -200..200 us at 340.80, 470.62; y -400..400 mV
for i, n, y0, y1 in ((111, "tin", None, None), (72, "npp", None, None)):
    out["fig10b_" + n] = [(lin(x, 340.80, 470.62, -200, 200), y) for x, y in path(ds[i])]
json.dump(out, open(pathlib.Path(__file__).parent / "paper-curves.json", "w"))
for k, v in out.items():
    print(k, len(v), [(round(a, 2), round(b, 3)) for a, b in (v if len(v) < 40 else v[:6] + v[-2:])])
