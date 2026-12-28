# SPDX-License-Identifier: GPL-3.0-or-later
"""Evaluation cases LIB-NN: library models with a formula or a published value that had no stored comparison (DevLog-091).

The reference values come from accuracy/references.json (exact solutions and formulas), from eval/expected (cases of a
sibling model with the same dimensions) and from the literature (written here with the page or table). `quantity` and
`provenance` are shown to visitors: plain words. gate: false, because no limit was set before the results were known.

Run from validation/: uv run python accuracy/build_cases.py [--check]
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import yaml

REPO = Path(__file__).resolve().parents[2]
REF = json.loads(Path(__file__).with_name("references.json").read_text())
OUT = REPO / "eval/cases/b"
FD = json.loads((REPO / "validation/optics/thin_strip_fd.json").read_text())["cases"]


def expected(case: str, metric: str) -> float:
    t = json.loads((REPO / f"eval/expected/{case}.json").read_text())
    return next(x["value"] for x in t["targets"] if x["metric_id"] == metric)


def scalar(name: str) -> dict:
    return {"kind": "scalar", "name": name}


def node(name: str, **more) -> dict:
    return {"kind": "result", "node": name, **more}


def expr(e: str, **terms) -> dict:
    return {"kind": "expr", "expr": e, "terms": terms}


# model, title, physics tag, dimension, study, rows: (metric, quantity, value, unit, extract, form, citation, locator, params)
FORMULA, SOLVER, PAPER_SIM, MEASURED = "closed_form", "solver_ref", "paper_sim", "paper_measured"
OWN = "validation/accuracy/references.py"


def rows_thin(name: str, above: bool) -> list:
    out = []
    for c in FD:
        if c["silicon_below"] == above:
            continue
        um = c["oxide_above_um"] if above else c["oxide_below_um"]
        where, par = f"{um} um of oxide {'above' if above else 'below'}", {("t_top" if above else "t_box"): um}
        tag = str(um).replace(".", "p")
        cite = ("own calculation with finite differences on a graded grid, extrapolated from three grids; a second method, matching of slab modes, agrees within 0.02 %", "")
        out.append((f"neff_{tag}", f"Effective index, {where}", c["n_eff"], "1", scalar("neff_0"), SOLVER, *cite, par))
        if not above:
            out.append((f"loss_{tag}", f"Leakage loss, {where}", c["loss_db_per_m"], "dB/m", scalar("lossDbPerM_0"), SOLVER, *cite, par))
    return out


BAKER = ("C. Baker et al., Photoelastic coupling in gallium arsenide optomechanical disk resonators, Opt. Express 22, 14072 (2014)", "Table 3, p.11")
WANG = ("X. Wang et al., IEEE Photon. Technol. Lett. 32(19), 1281-1284 (2020)", "p.1284")
VM = ("N. D. Mankame, G. K. Ananthasuresh, J. Micromech. Microeng. 11(5), 452-462 (2001)", "Fig. 5, p.458, as given in the public verification problem VM223")
ECTC = ("ECTC 2011, doi 10.1109/ECTC.2011.5898527", "Table 3, p.3")
HADLEY = ("G. R. Hadley, J. Lightwave Technol. 20(7), 1219-1231 (2002)", "as tabulated in the femwell benchmarks")
TUBE = ("own calculation with the integral equation of a thin-walled tube (Hallen)", "")
STEP = ("step to the resonance, not shown: own calculation with the integral equation of a thin-walled tube (Hallen)", "")


def crossing(a: str, b: str, c: str, **more: str) -> dict:
    """Value where the reactance is zero: Lagrange polynomial over the reactances at 2.9, 3.0 and 3.1 GHz."""
    e = f"({a})*xb*xc/((xa-xb)*(xa-xc)) + ({b})*xa*xc/((xb-xa)*(xb-xc)) + ({c})*xa*xb/((xc-xa)*(xc-xb))"
    return {"kind": "combine", "expr": e, "targets": {"xa": "X_2.9", "xb": "X", "xc": "X_3.1", **more}}


POZAR = ("D. M. Pozar, Microwave Engineering", "ch. 6, circular cavity")
r = REF
slow, plate, egg, coil = r["slow-strip-guided-waves"], r["surface-wave-cell"], r["egg-in-changing-water"], r["coil-current-crowding"]
CASES = [
    ("anti-reflection-quarter-wave-layer", "Quarter-wave layer on glass, 600 THz, 24 deg", ["optics-scattering"], "2D-periodic", "s", [
        ("R", "Reflectance", r["anti-reflection-quarter-wave-layer"]["R"], "1", scalar("R"), FORMULA, "film formula for one layer between two media", "", {}),
        ("T", "Transmittance", r["anti-reflection-quarter-wave-layer"]["T"], "1", scalar("T"), FORMULA, "film formula for one layer between two media", "", {})]),
    ("anti-reflection-glass-wedges", "Glass wedges, 600 THz, 24 deg", ["optics-scattering"], "2D-periodic", "s", [
        ("R", "Reflectance", r["anti-reflection-glass-wedges"]["R"], "1", scalar("R"), SOLVER, "own calculation with coupled waves on a staircase of slices", "", {}),
        ("T", "Transmittance, straight through", r["anti-reflection-glass-wedges"]["T_0"], "1", scalar("T_0"), SOLVER, "own calculation with coupled waves on a staircase of slices", "", {})]),
    ("glass-disc-two-wires", "Two conducting wires under a glass disc", ["optics-scattering"], "2D", "straight", [
        ("width_glass", "Total scattering width, disc and wires", r["glass-disc-two-wires"]["with_glass"], "m", scalar("sigma2d_total"), FORMULA, "exact series of cylinder waves about every body", "", {}),
        ("width_wires", "Total scattering width, wires alone", r["glass-disc-two-wires"]["wires_alone"], "m", scalar("sigma2d_total"), FORMULA, "exact series of cylinder waves about every body", "", {"nd": 1})]),
    ("surface-wave-cell", "Two lowest waves of a free plate", ["solid-modal"], "2D-periodic", "modes", [
        (f"f_{i}", f"Frequency, {n} wave", plate[f"f_{i}"], "Hz", scalar(f"f_{i}"), FORMULA, "Rayleigh-Lamb equations of a free plate", "", {}) for i, n in enumerate(("lowest", "second"))]),
    ("slow-strip-guided-waves", "Guided waves of a heavy strip", ["solid-modal"], "2D-periodic", "modes", [
        (f"f_{i}", f"Frequency, mode {i + 1}", slow[f"f_{i}"], "Hz", scalar(f"f_{i}"), FORMULA, "frequency equation of a layer between two layers", "", {}) for i in range(4)]),
    ("egg-in-changing-water", "Round egg in water of changing temperature", ["heat-transient"], "2D-axisym", "periodic", [
        ("amplitude", "Temperature swing at the centre, 1 mHz", egg["amplitude_1mHz"], "K", node("centre_amplitude_1mHz"), FORMULA, "exact solution of two concentric spheres", "", {"a_white": 20}),
        ("lag", "Lag of the centre in periods, 1 mHz", egg["lag_1mHz"], "1", node("centre_lag_1mHz"), FORMULA, "exact solution of two concentric spheres", "", {"a_white": 20})]),
    ("silicon-cantilever-vibration", "Silicon cantilever, first bending frequency", ["solid-modal"], "3D", "modes", [
        ("f_bend_1", "First bending frequency", r["silicon-cantilever-vibration"]["f_bend_1"], "Hz", scalar("f_0"), FORMULA, "Euler-Bernoulli beam, clamped at one end", "", {})]),
    ("coil-current-crowding", "Ten-turn copper coil at low frequency", ["magnetostatics"], "2D-axisym", "std", [
        ("Rdc", "Direct-current resistance", coil["Rdc"], "ohm", scalar("Rdc_coil"), FORMULA, "exact resistance of ten rings of round wire", "", {"f": 0.1}),
        ("L", "Inductance, 100 Hz", coil["L_low"], "H", scalar("L_coil"), FORMULA, "Maxwell, mutual inductance of two circles, and the ring formula", "", {"f": 0.1})]),
    ("silicon-hot-strip", "Hot strip in silicon", ["heat-cond"], "2D", "st", [
        ("T_const", "Strip temperature, constant conductivity", r["silicon-hot-strip"]["T_const"], "K", node("T_const"), FORMULA, "Fourier series of a heated strip in a slab", "", {}),
        ("T_var", "Strip temperature, conductivity at the local temperature", r["silicon-hot-strip"]["T_var"], "K", node("T_var"), FORMULA, "the same series with the Kirchhoff integral of the conductivity", "", {})]),
    ("open-ring-resonator", "Open silicon ring, order 11", ["optics-modes"], "2D", "s", [
        ("f", "Resonance frequency", r["open-ring-resonator"]["f"], "Hz", scalar("f_0"), FORMULA, "exact complex resonance of a ring (Bessel and Hankel functions)", "", {}),
        ("Q", "Quality factor", r["open-ring-resonator"]["Q"], "1", scalar("Q_0"), FORMULA, "exact complex resonance of a ring (Bessel and Hankel functions)", "", {})]),
    ("thin-nitride-strip-top-oxide", "Thin nitride strip under oxide and air", ["optics-modes"], "2D", "modes", rows_thin("", True)),
    ("thin-nitride-strip-substrate-leakage", "Thin nitride strip over silicon", ["optics-modes"], "2D", "modes", rows_thin("", False)),
    ("gaas-microdisk-om", "GaAs disk, breathing mode and optomechanical coupling", ["coupled-optomechanics"], "2D-axisym", "eig", [
        ("f_rbm1", "Frequency of the first breathing mode", 1.375e9, "Hz", node("fm"), PAPER_SIM, *BAKER, {}),
        ("g0_mb", "Vacuum coupling rate, moving boundary", 1.33e6 / (2 * math.pi), "Hz", expr("abs(g)", g=node("g0mb")), PAPER_SIM, *BAKER, {}),
        ("g0_pe", "Vacuum coupling rate, photoelastic", 1.21e6 / (2 * math.pi), "Hz", expr("abs(g)", g=node("g0pe")), PAPER_SIM, *BAKER, {})]),
    ("si-microheater-to", "Titanium heater on a silicon guide", ["coupled-thermo-optic"], "2D", "std1", [
        ("P_pi", "Power for half a wave", 8.5e-3, "W", node("Ppi"), MEASURED, *WANG, {})]),
    ("hot-arm-actuator", "Silicon hot-arm actuator at 15 V", ["coupled-thermoelastic"], "3D", "std1", [
        ("tip", "Deflection of the tip", 27e-6, "m", expr("abs(u)", u=node("tip_uy")), PAPER_SIM, *VM, {})]),
    ("bimetal-strip", "Bimetal strip, deflection", ["solid-thermal-stress"], "2D", "std1", [
        ("rise", "Rise a quarter of the length from the centre", r["bimetal-strip"]["dw"], "m", expr("b - a", a=node("uy_mid", index=0), b=node("uy_mid", index=1)), FORMULA, "S. Timoshenko, J. Opt. Soc. Am. 11(3), 233 (1925)", "bending of a bimetal strip", {})]),
    ("chip-warpage-2d", "Interposer on a substrate, bow", ["solid-thermal-stress"], "2D", "std1", [
        ("bow_interposer", "Bow over the interposer", r["chip-warpage-2d"]["bow_interposer"], "m", expr("a - b", a=node("uy_bottom", index=0), b=node("uy_bottom", index=1)), FORMULA, "laminate theory, every layer as long as the interposer", "", {}),
        ("warpage", "Bow over the substrate", 13.2 * 25.4e-6, "m", expr("a - b", a=node("uy_bottom", index=0), b=node("uy_bottom", index=2)), PAPER_SIM, *ECTC, {})]),
    None,  # LIB-18, withdrawn: the plate's modes lie so close together around the formula value that any of them agrees with it
    ("heat-plate-fin", "Heat-spreading plate, NAFEMS T4", ["heat-cond"], "2D", "std1", [
        ("T_E", "Temperature at point E", expected("HT-01", "T_E"), "degC", node("T_E"), FORMULA, "exact series for NAFEMS test T4", "", {})]),
    ("kirsch-plate", "Plate with a hole", ["solid-linear"], "2D", "std1", [
        ("K_t", "Stress concentration at the hole", expected("SM-01", "K_t"), "1", node("kt"), FORMULA, "Kirsch solution of a hole in an endless plate", "", {})]),
    ("helmholtz-coil", "Helmholtz coil", ["magnetostatics"], "2D-axisym", "std1", [
        ("B_center", "Flux density at the centre", expected("EM-04", "B_center"), "T", node("B_center"), FORMULA, "Biot-Savart law for two rings", "", {})]),
    ("cylinder-cavity", "Cylindrical cavity, 3D", ["rf-resonator"], "3D", "eig", [
        *[(m, f"Frequency {m[2:]}", expected("RF-21", m), "Hz", node(m), FORMULA, *POZAR, {}) for m in ("f_TM010", "f_TE111", "f_TM011", "f_TE211", "f_TM110")],
        ("Q_d", "Quality factor from dielectric loss", expected("RF-21", "Q_dielectric"), "1", node("Q_d"), FORMULA, *POZAR, {})]),
    ("hadley-rib-wo02", "Rib waveguide, slab 0.3 um", ["optics-modes"], "2D", "modes", [
        ("n_eff", "Effective index of the first mode", 3.412492, "1", scalar("neff_0"), PAPER_SIM, *HADLEY, {})]),
    ("si-rib-waveguide", "Rib waveguide, slab 0.1 um", ["optics-modes"], "2D", "modes", [
        ("n_eff", "Effective index of the first mode", 3.412126, "1", scalar("neff_0"), PAPER_SIM, *HADLEY, {})]),
    ("joule-wire", "Joule-heated wire", ["heat-cond"], "2D-axisym", "std1", [
        ("T_center", "Temperature at the axis", expected("CP-03", "T_center"), "K", node("T_center"), FORMULA, "exact solution of a uniformly heated wire with convection", "", {}),
        ("T_surface", "Temperature at the surface", expected("CP-03", "T_surface"), "K", node("T_surface"), FORMULA, "exact solution of a uniformly heated wire with convection", "", {})]),
    ("half-wave-dipole", "Half-wave dipole, 3 GHz", ["rf-antenna"], "3D", "s", [
        ("R", "Input resistance", r["half-wave-dipole"]["R"], "ohm", expr("a/2", a=scalar("Zin_1_re")), SOLVER, *TUBE, {}),
        ("X", "Input reactance", r["half-wave-dipole"]["X"], "ohm", expr("a/2", a=scalar("Zin_1_im")), SOLVER, *TUBE, {}),
        ("D", "Directivity", r["half-wave-dipole"]["D"], "1", scalar("D_max"), SOLVER, *TUBE, {}),
        ("f", "Frequency of the run", 3e9, "Hz", scalar("freq"), SOLVER, *STEP, {}),
        *[(f"{q}_{x}", f"Input {n} at {x} GHz", r["half-wave-dipole"][f"{q}_{x}"], "ohm", expr("a/2", a=scalar(f"Zin_1_{s}")), SOLVER, *STEP, {"f0": f"{x} GHz"}) for x in (2.9, 3.1) for q, n, s in (("X", "reactance", "im"), ("R", "resistance", "re"))],
        ("f_res", "Frequency without reactance", r["half-wave-dipole"]["f_res"], "Hz", crossing("f*2.9/3", "f", "f*3.1/3", f="f"), SOLVER, *TUBE, {}),
        ("R_res", "Input resistance at that frequency", r["half-wave-dipole"]["R_res"], "ohm", crossing("ra", "rb", "rc", ra="R_2.9", rb="R", rc="R_3.1"), SOLVER, *TUBE, {})]),
]


class Plain(yaml.SafeDumper):
    """The model format has no anchors."""

    def ignore_aliases(self, data: object) -> bool:
        return True


def build() -> dict[str, str]:
    out = {}
    for i, case in enumerate(CASES):
        if case is None: continue
        sim, title, physics, dim, study, rows = case
        cid = f"LIB-{i + 1:02d}"
        refs = []
        for metric, quantity, value, unit, extract, form, cite, loc, params in rows:
            t = {"id": metric, "quantity": quantity, "metric_id": metric, "value": value, "unit": unit, "tolerance": {"rel": 0.1}, "basis": "P", "form": form, "gate": False,
                 "provenance": {"citation": cite, "locator": loc or cite, "accessed": "2026-12-27"}, "extract": extract}
            if form in (FORMULA, SOLVER):
                t["provenance"]["generator"] = "validation/accuracy/build_cases.py"
            if params:
                t["spec"] = {"sim": f"sims/{sim}.yaml", "study": study, "params": params}
            refs.append(t)
        case = {"schema": "amp-eval/0", "id": cid, "class": "b", "title": title, "status": "unvalidated", "untestable_reason": None, "physics": physics, "dimension": dim, "units": "SI",
                "references": refs, "reference_results": [], "spec": {"sim": f"sims/{sim}.yaml", "study": study},
                "rights": {"source_license": "own formulas and calculations (GPL-3.0-or-later); published values cited", "allowed": ["cite_values", "re_derive_setup"], "forbidden": ["copy_text", "copy_figures"]},
                "notes": "Compared after the result was known, so without a limit (gate false). Shown with its accuracy.", "created": "2026-12-27"}
        head = f"# {cid}: {title}\n# Written by validation/accuracy/build_cases.py; do not edit by hand.\n"
        out[f"{cid}.yaml"] = head + yaml.dump(case, Dumper=Plain, sort_keys=False, allow_unicode=False, width=150)
    return out


def main() -> int:
    files, bad = build(), 0
    for name, text in files.items():
        p = OUT / name
        if "--check" in sys.argv:
            if not p.exists() or p.read_text() != text:
                bad += 1
                print(f"{name} differs from the generator")
        else:
            p.write_text(text)
    print(f"{len(files)} cases, {bad} to correct")
    return 1 if bad else 0


if __name__ == "__main__":
    raise SystemExit(main())
