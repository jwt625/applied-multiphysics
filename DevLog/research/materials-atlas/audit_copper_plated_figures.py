"""Re-read the vector figures of the TU Wien thesis (huang2013wien) and compare with the table.

Fig. 6.13 (PDF page 115, printed p.101): residual stress. Fig. 5.30 (PDF page 91, printed p.77): Sq.
Run from the repository root:
  uv run --no-project --with pymupdf python -I DevLog/research/materials-atlas/audit_copper_plated_figures.py <thesis.pdf>
"""
import csv
import re
import sys

import pymupdf

doc = pymupdf.open(sys.argv[1])
rows = list(csv.DictReader(open("materials/observations/copper-plated.csv")))


def axes(page):
    """Long black vertical and horizontal lines, paired by a shared corner."""
    v, h = [], []
    for g in page.get_drawings():
        r = g["rect"]
        if g.get("color") and max(g["color"]) < 0.05:
            if r.width < 0.1 and r.height > 80:
                v.append(r)
            if r.height < 0.1 and r.width > 150:
                h.append(r)
    return sorted([(a, b) for a in v for b in h if abs(a.x0 - b.x0) < 2 and abs(a.y1 - b.y0) < 2], key=lambda p: p[0].y0)


def markers(page, y0, y1):
    out = []
    for g in page.get_drawings():
        r = g["rect"]
        if g.get("fill") and 2.5 < r.width < 5.5 and 2.5 < r.height < 5.5 and y0 - 3 < r.y0 < y1 + 3:
            out.append((tuple(round(c, 1) for c in g["fill"]), (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2))
    return out


def compare(label, page, ax, xr, ymax, series, prop):
    v, h = ax
    xmax = h.x1
    for colour, thick in series.items():
        pts = [
            (xr[0] + (x - h.x0) / h.width * (xr[1] - xr[0]), (v.y1 - y) / v.height * ymax)
            for c, x, y in markers(page, v.y0, v.y1)
            if c == colour and x <= xmax + 1
        ]
        mine = [r for r in rows if r["source_id"] == "huang2013wien" and r["property"] == prop
                and float(r["thickness_um"]) == thick and "reading" == r["uncertainty_origin"]]
        for r in mine:
            m = re.search(r"cycle to (\d+) C", r["process"])
            t = float(m.group(1)) if m else 25.0
            near = min(pts, key=lambda p: abs(p[0] - t), default=(None, None))
            if near[0] is None or abs(near[0] - t) > 9:
                print(label, r["obs_id"], thick, t, "table", r["value"], "NO MARKER")
                continue
            d = float(r["value"]) - near[1]
            flag = " <-- outside stated reading error" if abs(d) > float(r["uncertainty"]) else ""
            print(f"{label} {r['obs_id']} {thick} um {t:.0f} C table {r['value']} read {near[1]:.1f} diff {d:+.1f}{flag}")
        print(label, thick, "um: markers", len(pts), "rows", len(mine))


p = doc[114]
a = axes(p)
assert len(a) == 3, a
compare("6.13a", p, a[0], (100, 700), 300, {(0, 0, 0.5): 1.5, (1, 0, 1): 3}, "sigma_residual")
compare("6.13b", p, a[1], (100, 700), 210, {(0, 0, 0.5): 5, (1, 0, 1): 8}, "sigma_residual")
compare("6.13c", p, a[2], (100, 700), 140, {(0, 0.2, 0.4): 10, (1, 0, 1): 15, (0.2, 0.6, 0.4): 20}, "sigma_residual")
p = doc[90]
a = axes(p)
compare("5.30", p, a[-1], (0, 700), 35, {(0, 0, 0.5): 20, (1, 0, 1): 15, (0.6, 0.3, 0.0): 5}, "Rq_surface")
