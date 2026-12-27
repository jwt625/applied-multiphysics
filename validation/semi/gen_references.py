# SPDX-License-Identifier: GPL-3.0-or-later
"""References of the semiconductor solver (DevLog-069), independent of its code.

mos   closed form: capacitance of a metal-oxide-semiconductor capacitor in thermal equilibrium, from the first integral
      of the Poisson-Boltzmann equation in the silicon with the oxide in series.
devsim  copied from the sibling repository eo-modulator-atlas (GPL-3.0-or-later, same owner), file
      validation/reference/summary-s8.json at 5ce99b3: DEVSIM runs, extrapolated over meshes. Only copied, not run here.

ac    DEVSIM small-signal solve of a diode in forward bias, run here on three meshes (devsim_ac.py), extrapolated.

Run from validation/:  uv run python semi/gen_references.py [path to the sibling's summary-s8.json]
"""
import json
import math
import subprocess
import sys
from pathlib import Path

Q, KB, EPS0 = 1.602176634e-19, 1.380649e-23, 8.8541878128e-12
HERE = Path(__file__).parent


def mos(na: float, ni: float, tox: float, er_s: float, er_ox: float, temp: float) -> dict:
    vt = KB * temp / Q
    p0 = na / 2 + math.hypot(na / 2, ni)
    n0 = ni * ni / p0
    es, cox = er_s * EPS0, er_ox * EPS0 / tox

    def g(u: float) -> float:
        return p0 * (math.expm1(-u) + u) + n0 * (math.expm1(u) - u)

    rows = []
    for u in (-9.0, -5.0, -1.0, 2.0, 10.0, 20.0, 30.0, 33.0, 36.0, 39.0):
        field = math.copysign(math.sqrt(2 * Q * vt * g(u) / es), u)
        cs = Q * (p0 * -math.expm1(-u) + n0 * math.expm1(u)) / field
        rows.append({
            "surface_potential_V": u * vt,
            # gate potential minus the potential of the bulk
            "V": u * vt + es * field / cox,
            "C_F_m2": 1 / (1 / cox + 1 / cs),
            "Qgate_C_m2": es * field,
        })
    return {"NA_m3": na, "ni_m3": ni, "tox_m": tox, "eps_si": er_s, "eps_ox": er_ox, "T_K": temp,
            "bulk_potential_V": -vt * math.asinh(na / (2 * ni)), "status": "example values", "rows": rows}


def ac(*mode: str) -> dict:
    runs = []
    for refine in (1, 2, 4):
        p = subprocess.run([sys.executable, str(HERE / "devsim_ac.py"), str(refine), *mode], capture_output=True, text=True, check=True)
        runs.append(json.loads(next(x for x in p.stdout.splitlines() if x.startswith("RESULT "))[7:]))
    rows = []
    for a, b, c in zip(*(r["rows"] for r in runs), strict=True):
        row = {"V": c["V"]}
        for k in ("J_A_cm2", "C_F_cm2"):
            d1, d2 = b[k] - a[k], c[k] - b[k]
            q = d1 / d2 if d2 else 0
            row[k] = c[k] + d2 / (q - 1) if 1.4 < q < 16 else c[k]
            row[k + "_finest"] = c[k]
        rows.append(row)
    return {"source": f"DEVSIM {runs[-1]['devsim']}, validation/semi/devsim_ac.py, meshes of {[r['nodes'] for r in runs]} nodes, 1 kHz",
            "device": "p 1 um 1e17, n 15 um 1e15 1/cm^3 (example values)" if mode else "p 0.2 um 5e17, n 0.5 um 2e16 1/cm^3 (example values)", "parameters": runs[-1]["parameters"], "rows": rows}


def main() -> None:
    out = HERE / "references.json"
    data = json.loads(out.read_text()) if out.exists() else {}
    data["generator"] = "validation/semi/gen_references.py"
    data["mos"] = mos(1e23, 1e16, 5e-9, 11.7, 3.9, 300.0)
    data["ac"] = ac()
    data["reverse"] = ac("long")
    if len(sys.argv) > 1:
        s = json.loads(Path(sys.argv[1]).read_text())
        data["devsim"] = {
            "source": "eo-modulator-atlas validation/reference/summary-s8.json at 5ce99b3 (DEVSIM, mesh-extrapolated), date " + s["date"],
            "junction": {"Vbi_V": s["K10"]["Vbi_V"], "rows": [[r["V_pn"], r["C_F_cm2"]["value"]] for r in s["K10"]["rows"]], "columns": ["V", "C F/cm^2"]},
            "pin": {"rows": [[r["V_pn"], r["J_A_cm2"]["value"]] for r in s["K12"]["rows"]], "columns": ["V", "J A/cm^2"]},
            "rib": {"rows": [[r["V_pn"], r["C_si_only_F_cm"]["value"], r["C_F_cm"]["value"]] for r in s["K11"]["rows"]], "columns": ["V", "C silicon only F/cm", "C with oxide F/cm"]},
        }
    out.write_text(json.dumps(data, indent=1) + "\n")


if __name__ == "__main__":
    main()
