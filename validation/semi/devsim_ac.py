# SPDX-License-Identifier: GPL-3.0-or-later
"""Low-frequency capacitance of a silicon diode from the small-signal (AC) solve of DEVSIM, an open device simulator.

One-dimensional diode, p side 0.2 um with 5e17 cm^-3, n side 0.5 um with 2e16 cm^-3 (example values), with the silicon
constants of DEVSIM's own simple_physics module (Apache-2.0). C = Im(I) / (2 pi f) for 1 V at the p contact, at two
frequencies to show that the low-frequency limit is reached. Prints JSON.

Run from validation/:  uv run python semi/devsim_ac.py <refine>
"""

from __future__ import annotations

import json
import math
import sys

import devsim as ds
import devsim.python_packages.simple_physics as sp
from devsim.python_packages.model_create import CreateNodeModel, CreateSolution

D, R = "dev", "reg"
refine = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0
P, L = 0.2e-4, 0.7e-4  # cm
ds.create_1d_mesh(mesh="m")
for pos, ps, tag in ((0, 5e-8, "top"), (P, 2e-8, "mid"), (L, 2e-7, "bot")):
    ds.add_1d_mesh_line(mesh="m", pos=pos, ps=ps / refine, tag=tag)
for c in ("top", "bot"):
    ds.add_1d_contact(mesh="m", name=c, tag=c, material="metal")
ds.add_1d_region(mesh="m", material="Si", region=R, tag1="top", tag2="bot")
ds.finalize_mesh(mesh="m")
ds.create_device(mesh="m", device=D)
sp.SetSiliconParameters(D, R, 300)
for n, v in (("taun", 1e-8), ("taup", 1e-8)):
    ds.set_parameter(device=D, region=R, name=n, value=v)
# the junction node counts as n side, so the results converge with first order in the cell size there
CreateNodeModel(D, R, "Acceptors", f"5e17*(1-step(x-{P}))")
CreateNodeModel(D, R, "Donors", f"2e16*step(x-{P})")
CreateNodeModel(D, R, "NetDoping", "Donors-Acceptors")
ds.circuit_element(name="V1", n1=sp.GetContactBiasName("top"), n2=0, value=0.0, acreal=1.0, acimag=0.0)
CreateSolution(D, R, "Potential")
sp.CreateSiliconPotentialOnly(D, R)
ds.set_parameter(device=D, name=sp.GetContactBiasName("bot"), value=0.0)
sp.CreateSiliconPotentialOnlyContact(D, R, "top", True)
sp.CreateSiliconPotentialOnlyContact(D, R, "bot")
OPT = {"type": "dc", "absolute_error": 1e4, "relative_error": 1e-10, "maximum_iterations": 60}
ds.solve(**{**OPT, "absolute_error": 1.0})
for n, m in (("Electrons", "IntrinsicElectrons"), ("Holes", "IntrinsicHoles")):
    CreateSolution(D, R, n)
    ds.set_node_values(device=D, region=R, name=n, init_from=m)
sp.CreateSiliconDriftDiffusion(D, R)
sp.CreateSiliconDriftDiffusionAtContact(D, R, "top", True)
sp.CreateSiliconDriftDiffusionAtContact(D, R, "bot")
ds.solve(**OPT)
KEYS = ("Permittivity", "ElectronCharge", "n_i", "V_t", "mu_n", "mu_p", "taun", "taup")
par = {k: ds.get_parameter(device=D, region=R, name=k) for k in KEYS}


def capacitance(f: float) -> float:
    ds.solve(type="ac", frequency=f)
    return -ds.get_circuit_node_value(node="V1.I", solution="ssac_imag") / (2 * math.pi * f)


rows = []
v = 0.0
for t in (-1.0, 0.0, 0.4, 0.5, 0.6, 0.7, 0.75):
    v = t if t < v else v
    while True:
        ds.circuit_alter(name="V1", value=v)
        ds.solve(**OPT)
        if abs(v - t) < 1e-9:
            break
        v = min(t, v + 0.05)
    rows.append({"V": t, "J_A_cm2": -ds.get_circuit_node_value(node="V1.I", solution="dcop"),
                 "C_F_cm2": capacitance(1e3), "C_1MHz_F_cm2": capacitance(1e6)})
nodes = len(ds.get_node_model_values(device=D, region=R, name="x"))
print("RESULT " + json.dumps({"devsim": ds.__version__, "refine": refine, "nodes": nodes, "parameters": par, "rows": rows}))
