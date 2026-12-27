# Consistency checks for AUDIT-film-elastic.md. Reads the observation tables only.
# Run from the repo root: uv run --no-project --with numpy python DevLog/research/materials-atlas/audit_film_elastic.py
import csv
from pathlib import Path

import numpy as np

OBS = Path(__file__).resolve().parents[3] / "materials" / "observations"
EPS0 = 8.8541878128e-12


def load(name):
    with open(OBS / f"{name}.csv", newline="") as f:
        return {r["obs_id"].split("--", 1)[1]: r for r in csv.DictReader(f)}


def val(t, key):
    return float(t[key]["value"])


def vl(E, nu, rho):
    return np.sqrt(E * (1 - nu) / ((1 + nu) * (1 - 2 * nu)) / rho)


aln, mo, ox, sin = (load(n) for n in ("aln", "molybdenum", "sio2-film-elastic", "si3n4-film"))

print("== AlN: v = sqrt(C33D/rho), kt2 = e33^2/(C33D eps33S); C33 read as constant field")
rho, eps_ts = val(aln, "rho--001"), val(aln, "eps_r--002")
sets = {}
for r in aln.values():
    if r["set_id"] not in ("", "N/A") and r["property"] in ("C", "e_piezo"):
        sets.setdefault(r["set_id"], {})[r["component"]] = (float(r["value"]), r["uncertainty"])
for name, s in sets.items():
    g = {k: v[0] for k, v in s.items()}
    if "C33" not in g:
        continue
    line = f"{name:16s} v_unstiffened {np.sqrt(g['C33'] / rho):6.0f}"
    if "e33" in g:
        c33d = g["C33"] + g["e33"] ** 2 / (eps_ts * EPS0)
        line += f"  C33D {c33d / 1e9:6.1f} GPa  v {np.sqrt(c33d / rho):6.0f}  kt2 {g['e33'] ** 2 / (c33d * eps_ts * EPS0):.4f}"
        line += "" if name.startswith("tsubouchi") else "  (permittivity from tsubouchi-1985)"
        ue = s["e33"][1]
        if ue != "N/A":
            ks = [(g["e33"] + d * float(ue)) ** 2 / (eps_ts * EPS0) for d in (-1, 1)]
            line += "  kt2 range from e33 error {:.3f} to {:.3f}".format(*[k / (g["C33"] + k) for k in ks])
    if "C12" in g:
        c66 = (g["C11"] - g["C12"]) / 2
        m = np.array([[g["C11"], g["C12"], g["C13"]], [g["C12"], g["C11"], g["C13"]], [g["C13"], g["C13"], g["C33"]]])
        line += f"  posdef {bool(np.linalg.eigvalsh(m).min() > 0 and g['C44'] > 0 and c66 > 0)}  C66 {c66 / 1e9:.1f}"
    else:
        # needed: C11 > |C12| and (C11 + C12) C33 > 2 C13^2
        line += f"  C12 missing; stable for C12 > {(2 * g['C13'] ** 2 / g['C33'] - g['C11']) / 1e9:.0f} and < {g['C11'] / 1e9:.0f} GPa"
    print(line)
print(f"measured: {val(aln, 'c--001'):.0f} (picosecond), {val(aln, 'c--006'):.0f} (resonator fit); rho v^2 = {rho * val(aln, 'c--001') ** 2 / 1e9:.1f} GPa")
print(f"frequency 2 n v / lambda, pure film (n 2.149): {2 * 2.149 * 11052 / 400e-9 / 1e9:.1f} GHz; (Mg,Zr) film x 0.126 (n 2.254, 9724 m/s): {2 * 2.254 * 9724 / 400e-9 / 1e9:.1f} GHz")
a = 2 * val(aln, "alpha--001") + val(aln, "alpha--002")
print(f"TC of C33 implied by tcv--001: {(2 * val(aln, 'tcv--001') - a) * 1e6:.0f} ppm/K; stored C_T_coefficient--002: {float(aln['C_T_coefficient--002']['value']) * 1e6:+.0f}")
for k in ("d_piezo--001", "d_piezo--002"):
    print(k, "implied e33,f = d33,f C33 with C33 395 GPa:", round(val(aln, k) * 395e9, 2), "C/m2")

print("\n== Mo: Voigt, Reuss, Hill averages against the quoted polycrystal values")
for name, (i, e) in {"bolef": (1, 1), "dickinson": (4, 2), "katahara": (7, 3), "featherston": (10, 4)}.items():
    c11, c12, c44 = (val(mo, f"C--{i + j:03d}") for j in range(3))
    B, gv = (c11 + 2 * c12) / 3, (c11 - c12 + 3 * c44) / 5
    gr = 5 * (c11 - c12) * c44 / (4 * c44 + 3 * (c11 - c12))
    G = (gv + gr) / 2
    E, nu = 9 * B * G / (3 * B + G), (3 * B - 2 * G) / (6 * B + 2 * G)
    print(f"{name:12s} B {B / 1e9:.1f} G {G / 1e9:.1f} E {E / 1e9:.1f} nu {nu:.3f} | quoted E {val(mo, f'E--{e:03d}') / 1e9:.1f} nu {val(mo, f'nu--{e:03d}'):.3f} | A {2 * c44 / (c11 - c12):.2f} | v_L {np.sqrt((B + 4 * G / 3) / 10200):.0f}")
B, G = val(mo, "K_S--001"), val(mo, "G--004")
print(f"liu          E {9 * B * G / (3 * B + G) / 1e9:.1f} nu {(3 * B - 2 * G) / (6 * B + 2 * G):.3f} v_L {np.sqrt((B + 4 * G / 3) / 10200):.0f}")
print("sputtered: E from E_reduced, diamond 1141 GPa / 0.07 and film nu 0.30 (our assumptions):")
for k in ("E_reduced--010", "E_reduced--019", "E_reduced--001", "E_reduced--027"):
    inv = 1 / val(mo, k) - (1 - 0.07**2) / 1141e9
    print(f"  {k}: {val(mo, k) / 1e9:.0f} -> {(1 - 0.09) / inv / 1e9:.0f} GPa")

print("\n== Oxide: velocity from E, nu, rho of one source")
for label, i in (("GC as dep", 1), ("DIBS as dep", 2), ("SPECTOR as dep", 3), ("GC 500 C", 4), ("DIBS 500 C", 5), ("SPECTOR 500 C", 6)):
    E, nu, r = val(ox, f"E--{i:03d}"), val(ox, f"nu--{i:03d}"), val(ox, f"rho--{i + 3:03d}")
    uE, un, ur = (float(ox[k]["uncertainty"]) for k in (f"E--{i:03d}", f"nu--{i:03d}", f"rho--{i + 3:03d}"))
    v = vl(E, nu, r)
    u = np.sqrt((vl(E + uE, nu, r) - v) ** 2 + (vl(E, nu + un, r) - v) ** 2 + (vl(E, nu, r + ur) - v) ** 2)
    print(f"granata2020 {label:15s} {v:.0f} +- {u:.0f}")
for label, j, i, d in (("as dep", 7, 15, 10), ("500 C", 8, 21, 11), ("900 C", 9, 27, 12)):
    r = val(ox, f"rho--{d:03d}")
    c11, c33, c66, c44, c13, c12 = (val(ox, f"C--{i + n:03d}") for n in range(6))
    print(f"bracco2026 {label:7s} iso {vl(val(ox, f'E--{j:03d}'), val(ox, f'nu--{j:03d}'), r):.0f}  normal {np.sqrt(c33 / r):.0f}  in plane {np.sqrt(c11 / r):.0f}  C11-2C66-C12 {(c11 - 2 * c66 - c12) / 1e9:.2f} GPa")
for nu in (0.17, 0.24):
    print(f"berger2024 PECVD annealed, E 78 GPa, rho 2160, nu {nu} assumed: {vl(78e9, nu, 2160):.0f}")
print("bulk fused silica E 73 nu 0.165 rho 2200:", round(vl(73e9, 0.165, 2200)))
print(f"devos: {410e-9 / (2 * 1.470 * 23.5e-12):.0f}; +-0.1 ps gives {5940 * 0.1 / 23.5:.0f}, +-1 % index gives {59.4:.0f}")
print("E needed for 5640 m/s, nu 0.17: rho 2200 ->", round(2200 * 5640**2 / vl(1, 0.17, 1) ** 2 / 1e9, 1), "GPa; rho 2100 ->", round(2100 * 5640**2 / vl(1, 0.17, 1) ** 2 / 1e9, 1))
for lab, E, nu, r in (("TEOS thermal CVD low", 51e9, 0.24, 2160), ("TEOS thermal CVD high", 62e9, 0.24, 2160), ("TEOS bending beam", 59e9, 0.24, 2160), ("CVD silane", 75e9, 0.17, 2160), ("thermal E 72.2 +- 2.5", 72.2e9, 0.17, 2200)):
    print(f"cross-source {lab}: {vl(E, nu, r):.0f}")
print("TEOS C11 76 GPa, rho 2100 to 2200:", round(np.sqrt(76e9 / 2100)), round(np.sqrt(76e9 / 2200)))

print("\n== Nitride")
for i in range(1, 6):
    print("xu2023", sin[f"E--{i:03d}"]["thickness_um"], round(vl(val(sin, f"E--{i:03d}"), val(sin, f"nu--{i:03d}"), val(sin, f"rho--{i + 10:03d}"))))
print("gyger measured 10500; PECVD E 108.5 to 153, nu 0.27, rho 2200 to 2410:", round(vl(108.5e9, 0.27, 2410)), round(vl(153e9, 0.27, 2200)))
