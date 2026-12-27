"""Consistency calculations for the plated-copper audit. Run from the repository root:
  uv run --no-project python DevLog/research/materials-atlas/audit_copper_plated_checks.py
Inputs marked (reader) are not table values; their origin is given beside them."""
import csv
import math

O = "materials/observations/"
rows = {r["obs_id"].replace("copper-plated--", ""): r for r in csv.DictReader(open(O + "copper-plated.csv"))}


def val(k):
    return float(rows[k]["value"])


print("1. Model inputs in US units (rounded factor 6.895 MPa per ksi)")
for name, ksi, printed in (("yield", 25, 172.38), ("tangent modulus", 150, 1034.2), ("E, Gupta 2004", 15000, 103420), ("Ni yield, Gupta 2004", 46, 317.0)):
    print(f"   {name}: {ksi} ksi x 6.895 = {ksi*6.895:.3f} MPa, x 6.894757 = {ksi*6.894757:.3f}, printed {printed}")

print("2. Modulus of dense copper by direction, elastic constants (reader): C11 168.4, C12 121.4, C44 75.4 GPa, common handbook set, from memory")
c11, c12, c44 = 168.4, 121.4, 75.4
s11 = (c11 + c12) / ((c11 - c12) * (c11 + 2 * c12))
s12 = -c12 / ((c11 - c12) * (c11 + 2 * c12))
s44 = 1 / c44
j = s11 - s12 - s44 / 2
for d, g in (("<100>", 0), ("<110>", 0.25), ("<111>", 1 / 3)):
    print(f"   E{d} = {1/(s11-2*j*g):.0f} GPa")
nu = 0.35
print("   indentation modulus to E with nu 0.35: 136.4 ->", round(136.4 * (1 - nu**2)), " 116 ->", round(116 * (1 - nu**2)))
print("   biaxial 164.0 (gan2005, 25 C) -> E", round(164.0 * (1 - nu)))
da = (17.0 - 2.6) * 1e-6  # (reader) copper 17e-6 as in jiang/McCann inputs, silicon 2.6e-6
for s in (2.0, 2.5):
    print(f"   slope {s} MPa/K on Si, expansion difference 14.4e-6 -> biaxial {s/da/1e3:.0f} GPa -> E {s/da/1e3*(1-nu):.0f}")

print("3. Stress-free temperature an elastic model needs to give the measured room-temperature stress (T = 25 C + stress / slope)")
for t in ("035", "036", "039", "042", "013", "017", "025", "001", "005"):
    r = rows["sigma_residual--" + t]
    s = float(r["value"])
    print(f"   {r['thickness_um']} um, {r['process'].split('; ')[-1]}: {s:.0f} MPa -> {25+s/2.5:.0f} to {25+s/2.0:.0f} C")
print("   film stress implied by 66.5 C on glass (E 117, nu 0.34, 17 against 3.8e-6): ", round(117e3 / 0.66 * 13.2e-6 * 41.5), "MPa")
print("   via, linear model from 367 C to 30 C: table residual stress", val("sigma_residual--046"), "MPa against film yield", val("sigma_y--005"))

print("4. Wiedemann-Franz, L0 2.44e-8, 298 K")
for k in (72, 70, 90, 127):
    print(f"   k {k} -> resistivity {2.44e-8*298/k*1e8:.1f} uohm cm")
for k in ("rho_e--010", "rho_e--012", "rho_e--014", "rho_e--009", "rho_e--005"):
    print(f"   {k} {val(k)*1e8:.2f} uohm cm -> k {2.44e-8*298/val(k):.0f}")
for i in range(1, 6):
    k = val(f"k--{3+2*i:03d}")
    print(f"   rho_e--{i:03d}: table {val(f'rho_e--{i:03d}'):.3g}, from k {2.44e-8*298/k:.3g}")
for f in (1e6, 1e7):
    print(f"   thermal penetration depth in bulk copper at {f/1e6:.0f} MHz (reader, frequency not stated by the source): {1e6*math.sqrt(1.16e-4/math.pi/f):.1f} um")

print("5. 0.2 % offset stress from the digitized curves against the printed yield")
for c, y in (("001", "009"), ("002", "010"), ("003", "011"), ("004", "012"), ("005", "013"), ("006", "014")):
    p = [(float(a), float(b)) for a, b in list(csv.reader(open(O + f"curves/copper-plated--stress_strain--{c}.csv")))[1:]]
    e = p[1][1] / p[1][0]
    out = None
    for (a0, b0), (a1, b1) in zip(p[1:], p[2:]):
        f0, f1 = b0 - e * (a0 - 0.002), b1 - e * (a1 - 0.002)
        if f0 > 0 >= f1:
            u = f0 / (f0 - f1)
            out = b0 + u * (b1 - b0)
            break
    print(f"   curve {c}: chord slope {e/1e3:.0f} GPa, offset {out and round(out)}, peak {max(b for _, b in p):.0f}, printed {val('sigma_y--'+y):.0f}")

print("6. Via yield, six values: mean, population and sample deviation")
v = [113, 115, 130, 125, 135, 120]
m = sum(v) / 6
q = sum((x - m) ** 2 for x in v)
print("  ", m, round(math.sqrt(q / 6), 2), round(math.sqrt(q / 5), 2))
print("7. Diffusion fits against the tabulated diffusivities at 179 C")
for i, d in enumerate((1.3e-26, 2.8e-29, 3.3e-28, 1.2e-28, 8.2e-30), 1):
    print(f"   {i}: {val(f'deltaD0_diffusion--{i:03d}')*math.exp(-val(f'Q_diffusion--{i:03d}')/8.617e-5/452.15):.2g} printed {d}")
