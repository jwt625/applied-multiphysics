# SPDX-License-Identifier: GPL-3.0-or-later
"""Thin nitride strip in oxide under air (sims/thin-nitride-strip-top-oxide.yaml, -substrate-leakage.yaml): a second
formulation, full-vector finite differences on a graded Yee grid for the transverse electric field (method of Zhu and
Brown, Opt. Express 10, 853 (2002), doi 10.1364/oe.10.000853). Half window, electric wall on x = 0 (fundamental TE mode).
For the leakage the silicon below carries a complex stretched layer. Indices are those of the material library.
Three grids per case; the limit assumes second order between the two finest.

Run: cd validation && uv run python optics/thin_strip_fd.py    (writes optics/thin_strip_fd.json)
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as sla

LAM, N_SIN, N_OX, N_SI, N_AIR = 1.55, 1.9962797317, 1.4444232909, 3.4784333072, 1.0
W_STRIP, T_STRIP = 1.5, 0.08
K0 = 2 * np.pi / LAM


def graded(h0: float, h_max: float, ratio: float, length: float) -> np.ndarray:
    """Nodes from 0 to length, first step near h0, growing by ratio up to h_max."""
    x, h = [0.0], h0
    while x[-1] < length:
        x.append(x[-1] + h)
        h = min(h * ratio, h_max)
    return np.array(x) * length / x[-1]


def both_ends(h0: float, h_max: float, ratio: float, length: float) -> np.ndarray:
    half = graded(h0, h_max, ratio, length / 2)
    return np.concatenate([half, (length - half[::-1])[1:]])


def solve(top: float, below: float, level: int, guess: float, silicon: bool) -> tuple[float, float]:
    """n_eff and loss (dB/m) with `top` um of oxide above and `below` um under the strip; level 0, 1, 2 halves the grid."""
    h, nc = 0.5**level, 2 * 2**level
    hy, half_w, width, t_si, t_pml, air = T_STRIP / nc, W_STRIP / 2, 20.0, 0.5, 1.5, 6.0
    x = np.concatenate([half_w - graded(0.01 * h, 0.08 * h, 1.2, half_w)[::-1], half_w + graded(0.01 * h, 0.6 * h, 1.12, width - half_w)[1:]])
    y_si = np.linspace(-below - t_si - t_pml, -below, round((t_si + t_pml) / (0.05 * h)) + 1)[:-1] if silicon else np.array([])
    y_low = -both_ends(hy, 0.3 * h, 1.12, below)[::-1] if silicon else -graded(hy, 0.6 * h, 1.12, below)[::-1]
    y = np.concatenate([y_si, y_low, np.linspace(0, T_STRIP, nc + 1)[1:], T_STRIP + both_ends(hy, 0.3 * h, 1.12, top)[1:], T_STRIP + top + graded(hy, 0.5 * h, 1.15, air)[1:]])
    xc, yc = ((x[1:] + x[:-1]) / 2)[None, :], ((y[1:] + y[:-1]) / 2)[:, None]
    eps = np.where(yc < -below, N_SI**2, np.where(yc < T_STRIP + top, N_OX**2, N_AIR**2)) * np.ones_like(xc)
    eps = np.where((xc < half_w) & (yc > 0) & (yc < T_STRIP), N_SIN**2, eps)
    z = y.astype(complex) if silicon else y
    if silicon:
        start = -below - t_si
        m = y < start
        z[m] = y[m] + 1j * t_pml * ((start - y[m]) / t_pml) ** 3
    dx, dy = np.diff(x), np.diff(z)
    mx, my = (dx[1:] + dx[:-1]) / 2, (dy[1:] + dy[:-1]) / 2
    nx, ny = len(dx), len(dy)
    # permittivity averaged over the dual cell of each component
    ex = (eps[1:] * dy[1:, None] + eps[:-1] * dy[:-1, None]) / (2 * my[:, None])
    ey = (eps[:, 1:] * dx[1:] + eps[:, :-1] * dx[:-1]) / (2 * mx)
    ez = (ex[:, 1:] * dx[1:] + ex[:, :-1] * dx[:-1]) / (2 * mx)

    def to_cells(d: np.ndarray) -> sp.spmatrix:  # inner nodes (0 on the walls) to cells
        n = len(d)
        return sp.diags(1 / d) @ sp.diags([np.ones(n - 1), -np.ones(n - 1)], [0, -1], shape=(n, n - 1))

    def to_nodes(d: np.ndarray) -> sp.spmatrix:  # cells to inner nodes
        n = len(d)
        return sp.diags(1 / d) @ sp.diags([-np.ones(n), np.ones(n)], [0, 1], shape=(n, n + 1))

    ident = sp.identity
    dz_x, dz_y = sp.kron(ident(ny - 1), to_cells(dx)), sp.kron(to_cells(dy), ident(nx - 1))
    dex_y, dey_x = sp.kron(to_cells(dy), ident(nx)), sp.kron(ident(ny), to_cells(dx))
    dh_y, dh_x = sp.kron(to_nodes(my), ident(nx)), sp.kron(ident(ny), to_nodes(mx))
    d_y, d_x = sp.kron(to_nodes(my), ident(nx - 1)), sp.kron(ident(ny - 1), to_nodes(mx))
    e_x, e_y, inv = sp.diags(ex.ravel()), sp.diags(ey.ravel()), sp.diags(1 / ez.ravel())
    a = sp.bmat([
        [K0**2 * e_x + dh_y @ dex_y + dz_x @ inv @ d_x @ e_x, -dh_y @ dey_x + dz_x @ inv @ d_y @ e_y],
        [-dh_x @ dex_y + dz_y @ inv @ d_x @ e_x, K0**2 * e_y + dh_x @ dey_x + dz_y @ inv @ d_y @ e_y],
    ]).tocsc() / K0**2
    v = sla.eigs(a, k=1, sigma=guess**2, return_eigenvectors=False)
    n = complex(np.sqrt(v[0]))
    return n.real, float(abs(n.imag) * K0 * 1e6 * 20 / np.log(10))


def main() -> None:
    out = []
    for silicon, top, below, guess in [(False, 5, 20, 1.4522), (False, 1, 20, 1.4478), (False, 0.75, 20, 1.4453), (True, 5, 3, 1.45183), (True, 5, 4, 1.45204), (True, 5, 6, 1.45211)]:
        g = [solve(top, below, k, guess, silicon) for k in range(3)]
        lim = [b + (b - a) / 3 for a, b in zip(g[1], g[2], strict=True)]
        row = {"oxide_above_um": top, "oxide_below_um": below, "silicon_below": silicon, "n_eff_grids": [round(n, 8) for n, _ in g], "n_eff": round(lim[0], 7)}
        if silicon:
            row |= {"loss_db_per_m_grids": [round(d, 4) for _, d in g], "loss_db_per_m": round(lim[1], 3)}
        print(row, flush=True)
        out.append(row)
    p = Path(__file__).with_suffix(".json")
    p.write_text(json.dumps({"indices": {"nitride": N_SIN, "oxide": N_OX, "silicon": N_SI, "air": N_AIR}, "wavelength_um": LAM, "cases": out}, indent=1) + "\n")


if __name__ == "__main__":
    main()
