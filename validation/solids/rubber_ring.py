# SPDX-License-Identifier: GPL-3.0-or-later
"""Rubber ring pressed into a groove: a second calculation, written from the equations alone (audit of 2026-12-30).

Plane strain, W = C10 (J^(-2/3) I1 - 3) + C01 (J^(-4/3) I2 - 3) + K/2 (J - 1)^2. With F33 = 1 the invariants of the
plane part are enough: c = F:F, J = det F, I1 = c + 1, I2 = c + J^2. Nine-node quadrilaterals with a linear, separate
pressure; contact and friction are integrated at two Gauss points per edge (penalty with augmentation), the walls are
formulas, not a mesh. Nothing here comes from packages/physics. Units: mm, MPa, N/mm (printed as N/m).

    uv run python solids/rubber_ring.py --press 0.4 --mu 0.6 --n 12 --steps 40
"""

import argparse
import json

import numpy as np
import scipy.sparse as sp
from scipy.sparse.linalg import splu

R, D, RC = 1.25, 1.9, 0.4  # radius of the ring, depth of the groove, radius of its corners
C10, C01 = 0.736, 0.184
# contact: more points than freedoms of an edge make the pressure scatter
G2, W2 = np.array([-1, 1]) / np.sqrt(3), np.ones(2)
G3, W3 = np.array([-np.sqrt(0.6), 0, np.sqrt(0.6)]), np.array([5, 8, 5]) / 9


def lag(t):
    return np.array([t * (t - 1) / 2, 1 - t * t, t * (t + 1) / 2]), np.array([t - 0.5, -2 * t, t + 0.5])


def disc(n, thin):
    """Disc from a square block of n x n cells (half side 0.5 R, bulged) and `len(thin)` layers around it."""
    m, ids, xy = 2 * n, {}, []

    def node(x, y):
        k = (round(x, 9), round(y, 9))
        if k not in ids:
            ids[k] = len(xy)
            xy.append((x, y))
        return ids[k]

    def inner(i, j):  # square bulged towards a circle
        a, b = 2 * i / m - 1, 2 * j / m - 1
        s = max(abs(a), abs(b))
        if s == 0:
            return 0.0, 0.0
        th = around(a / s, b / s)
        cx, cy = np.cos(th), np.sin(th)
        q = 0.62 * R * s
        k = 0.6 + 0.4 * (1 - s)  # share of the square shape
        f = 1 / max(abs(cx), abs(cy))
        return q * cx * (k * f / np.sqrt(2) * 1.2 + (1 - k)), q * cy * (k * f / np.sqrt(2) * 1.2 + (1 - k))

    def around(a, b):  # equal angles on every side of the square
        if abs(a) >= abs(b):
            return np.pi / 4 * b / a + (0 if a > 0 else np.pi)
        return np.pi / 2 - np.pi / 4 * a / b + (0 if b > 0 else np.pi)

    cells, edges = [], []
    for i in range(0, m, 2):
        for j in range(0, m, 2):
            cells.append([node(*inner(i + a, j + b)) for b in range(3) for a in range(3)])
    ring = [(m, j) for j in range(m)] + [(m - i, m) for i in range(m)]
    ring += [(0, m - j) for j in range(m)] + [(i, 0) for i in range(m)]
    lv = np.concatenate([[0], np.cumsum(thin)]) / np.sum(thin)
    lv = np.interp(np.arange(2 * len(thin) + 1) / 2, np.arange(len(thin) + 1), lv)

    def outer(k, layer):
        i, j = ring[k % len(ring)]
        x, y = inner(i, j)
        th = np.arctan2(y, x)
        t = lv[layer]
        return x + t * (R * np.cos(th) - x), y + t * (R * np.sin(th) - y)

    for k in range(0, len(ring), 2):
        for q in range(len(thin)):
            cells.append([node(*outer(k + b, 2 * q + a)) for b in range(3) for a in range(3)])
        edges.append([node(*outer(k + b, 2 * len(thin))) for b in range(3)])
    return np.array(xy), np.array(cells), np.array(edges)


def groove(x, y, w):
    """Distance to the groove (> 0 outside the wall), its gradient and hessian factor, and arc length from the middle of
    the bottom, for places above the bottom. The nearest of its pieces counts."""
    s = np.where(x >= 0, 1.0, -1.0)
    ax, h = np.abs(x), w / 2
    g = np.full(x.shape, np.inf)
    nx, ny, cu, arc = (np.zeros_like(x) for _ in range(4))

    def put(on, g1, n1, n2, c1, a1):
        t = on & (np.abs(g1) < np.abs(g))
        g[t], nx[t], ny[t], cu[t], arc[t] = g1[t], (n1 * np.ones_like(x))[t], (n2 * np.ones_like(x))[t], c1[t], a1[t]

    z, l0 = np.zeros_like(x), h - RC
    put(ax <= l0, y + D, 0.0, 1.0, z, ax)
    dx, dy = ax - l0, y + D - RC
    r = np.hypot(dx, dy) + 1e-300
    put((dx > 0) & (dy < 0), RC - r, -dx / r, -dy / r, -1 / r, l0 + RC * np.arctan2(dx, -dy))
    l1 = l0 + RC * np.pi / 2
    put((y >= RC - D) & (y <= -RC), h - ax, -1.0, 0.0, z, l1 + y + D - RC)
    dx, dy = ax - h - RC, y + RC
    r = np.hypot(dx, dy) + 1e-300
    l2 = l1 + D - 2 * RC
    put((dx < 0) & (dy > 0), r - RC, dx / r, dy / r, 1 / r, l2 + RC * np.arctan2(dy, -dx))
    put(ax >= h + RC, y, 0.0, 1.0, z, l2 + RC * np.pi / 2 + ax - h - RC)
    return g, s * nx, ny, cu, s * arc


def law(F):
    """First Piola stress and tangent without the pressure part, J and its derivatives. F: (..., 4) = xx xy yx yy."""
    J = F[..., 0] * F[..., 3] - F[..., 1] * F[..., 2]
    H = np.stack([F[..., 3], -F[..., 2], -F[..., 1], F[..., 0]], -1)
    c = (F * F).sum(-1)
    a, b = J ** (-2 / 3), J ** (-4 / 3)
    wc = C10 * a + C01 * b
    wj = C10 * (-2 / 3) * a / J * (c + 1) + C01 * (-4 / 3 * b / J * c + 2 / 3 * b * J)
    wcj = -2 / 3 * C10 * a / J - 4 / 3 * C01 * b / J
    wjj = 10 / 9 * C10 * a / J**2 * (c + 1) + C01 * (28 / 9 * b / J**2 * c - 2 / 9 * b)
    return J, H, wc, wj, wcj, wjj


def peak(p, s):
    """Largest pressure of a contact from its middle half: there p^2 is close to a parabola in the place s (Hertz)."""
    k = np.unravel_index(np.argmax(p), p.shape)
    on = (p > 0) & (np.abs(s - s[k]) < 0.8)  # one contact spot of the groove, not the other side of it
    x, y = s[on], p[on]
    mid, half = np.average(x, weights=y), np.sqrt(np.average((x - np.average(x, weights=y)) ** 2, weights=y)) * 2
    c = np.abs(x - mid) < half / 2
    if c.sum() < 4:
        return float("nan")
    f = np.polyfit(x[c] - mid, y[c] ** 2, 2)
    return float(np.sqrt(f[2] - f[1] ** 2 / (4 * f[0]))) if f[0] < 0 else float("nan")


class Ring:
    def __init__(self, n, layers, K, pen, soft=1e-3):
        self.X, self.T, self.E = disc(n, layers)
        nn, nc = len(self.X), len(self.T)
        self.K, self.nn, self.nc = K, nn, nc
        B, w, self.M = [], [], []
        for a, wa in zip(G3, W3, strict=True):
            for b, wb in zip(G3, W3, strict=True):
                (Na, da), (Nb, db) = lag(a), lag(b)
                d = np.stack([np.outer(Nb, da).ravel(), np.outer(db, Na).ravel()])
                Jm = np.einsum("ak,ckx->cax", d, self.X[self.T])
                det = np.linalg.det(Jm)
                assert det.min() > 0, "folded cell in the reference mesh"
                B.append(np.einsum("cxa,ak->ckx", np.linalg.inv(Jm), d))
                w.append(det * wa * wb)
                self.M.append([1, a, b])
        self.B, self.w, self.M = np.stack(B, 1), np.stack(w, 1), np.array(self.M)
        self.N = np.stack([lag(t)[0] for t in G2])
        tan = np.einsum("qk,ekx->eqx", np.stack([lag(t)[1] for t in G2]), self.X[self.E])
        self.we = np.hypot(tan[..., 0], tan[..., 1]) * W2
        self.dN = np.stack([lag(t)[1] for t in G2])
        self.pen = pen
        dof = np.empty((nc, 21), int)
        dof[:, 0:18:2], dof[:, 1:18:2] = 2 * self.T, 2 * self.T + 1
        dof[:, 18:] = 2 * nn + 3 * np.arange(nc)[:, None] + np.arange(3)
        self.dof, self.nd = dof, 2 * nn + 3 * nc
        self.edof = np.empty((len(self.E), 6), int)
        self.edof[:, 0::2], self.edof[:, 1::2] = 2 * self.E, 2 * self.E + 1
        mass = np.zeros(nn)
        np.add.at(mass, self.T, self.w.sum(1)[:, None] / 9)
        self.soft = np.repeat(mass, 2) * soft * 2 * (C10 + C01) / R**2

    def solid(self, z):
        u, p = z[: 2 * self.nn].reshape(-1, 2), z[2 * self.nn :].reshape(-1, 3)
        B, w = self.B, self.w
        F = np.einsum("cki,cqkj->cqij", u[self.T], B).reshape(self.nc, 9, 4) + np.array([1.0, 0, 0, 1])
        self.minJ = (F[..., 0] * F[..., 3] - F[..., 1] * F[..., 2]).min()
        if self.minJ <= 0.02:
            return None
        J, H, wc, wj, wcj, wjj = law(F)
        pq = p @ self.M.T
        P = 2 * wc[..., None] * F + (wj + pq)[..., None] * H
        A = np.einsum("cq,cqa,cqb->cqab", 2 * wcj, F, H)
        A = A + A.swapaxes(-1, -2) + np.einsum("cq,cqa,cqb->cqab", wjj, H, H)
        A += 2 * wc[..., None, None] * np.eye(4)
        x = np.zeros((4, 4))
        x[0, 3] = x[3, 0] = 1
        x[1, 2] = x[2, 1] = -1
        A += (wj + pq)[..., None, None] * x
        g = np.zeros((self.nc, 9, 4, 18))
        g[:, :, 0, 0::2], g[:, :, 1, 0::2] = B[..., 0], B[..., 1]
        g[:, :, 2, 1::2], g[:, :, 3, 1::2] = B[..., 0], B[..., 1]
        fe, Ke = np.zeros((self.nc, 21)), np.zeros((self.nc, 21, 21))
        fe[:, :18] = np.einsum("cq,cqa,cqam->cm", w, P, g)
        fe[:, 18:] = np.einsum("cq,cq,qs->cs", w, J - 1 - pq / self.K, self.M)
        Ke[:, :18, :18] = np.einsum("cqam,cqan->cmn", g, np.einsum("cq,cqab,cqbn->cqan", w, A, g))
        Kp = np.einsum("cq,cqa,cqam,qs->cms", w, H, g, self.M)
        Ke[:, :18, 18:], Ke[:, 18:, :18] = Kp, Kp.swapaxes(1, 2)
        Ke[:, 18:, 18:] = -np.einsum("cq,qs,qt->cst", w / self.K, self.M, self.M)
        return fe, Ke

    def walls(self, x, lid, w):
        """distance, normal, curvature, arc length for both walls: groove (0), lid (1)"""
        g = groove(x[..., 0], x[..., 1], w)
        o = np.zeros_like(g[0])
        return [g, (lid - x[..., 1], o, o - 1, o, x[..., 0])]

    def contact(self, z, lid, mu, w, tan=True):
        x = np.einsum("qk,eki->eqi", self.N, (self.X + z[: 2 * self.nn].reshape(-1, 2))[self.E])
        fe, Ke, tot, now = np.zeros((len(self.E), 6)), np.zeros((len(self.E), 6, 6)), [], []
        S = np.zeros((2, 2, 6))
        S[:, 0, 0::2], S[:, 1, 1::2] = self.N, self.N
        for k, (g, nx, ny, cu, s) in enumerate(self.walls(x, lid, w)):
            tn = np.maximum(0, self.ln[k] - self.pen * g)
            nv, tv = np.stack([nx, ny], -1), np.stack([-ny, nx], -1)
            if k == 0:
                tv = -tv  # arc length runs along +x on the bottom as on the lid
            trial = self.lt[k] + self.pen * (s - self.s0[k])
            slip = np.abs(trial) > mu * tn
            tt = np.where(slip, np.sign(trial) * mu * tn, trial)
            on = tn > 0
            tt = np.where(on, tt, 0)
            f = -tn[..., None] * nv + tt[..., None] * tv  # on the wall
            wq = self.we
            fe += np.einsum("eq,eqi,qia->ea", wq, f, S)
            if tan:
                nn_, tt_ = np.einsum("eqi,eqj->eqij", nv, nv), np.einsum("eqi,eqj->eqij", tv, tv)
                tn_ = np.einsum("eqi,eqj->eqij", tv, nv)
                e = self.pen * on
                D = e[..., None, None] * nn_ - (tn * cu)[..., None, None] * tt_
                D = D + (e * ~slip)[..., None, None] * tt_ - (e * slip * mu * np.sign(trial))[..., None, None] * tn_
                # turning of the tangent with the place on a round wall: dt/dx = -(cu n) t
                D = D - (tt * cu)[..., None, None] * tn_.swapaxes(-1, -2)
                Ke += np.einsum("eq,qia,eqij,qjb->eab", wq, S, D, S)
            tot.append((wq[..., None] * f).sum((0, 1)))
            now.append((tn, tt, s, g))
        return fe, Ke, tot, now

    def system(self, z, z0, lid, mu, w, tan=True):
        out = self.solid(z)
        if out is None:
            return None
        fe, Ke = out
        ce, Kc, tot, now = self.contact(z, lid, mu, w, tan)
        r = np.zeros(self.nd)
        np.add.at(r, self.dof, fe)
        np.add.at(r, self.edof, ce)
        size = np.zeros(self.nd)
        np.add.at(size, self.dof[:, :18], np.abs(fe[:, :18]))
        m = 2 * self.nn
        r[:m] += self.soft * (z[:m] - z0[:m])
        if not tan:
            return r, size, None, tot, now
        # middle node and pressure belong to one cell each: eliminate them there
        soft = np.zeros((self.nc, 5, 5))
        soft[:, [0, 1], [0, 1]] = self.soft[self.dof[:, 8:10]]
        inn, out_ = [8, 9, 18, 19, 20], [k for k in range(18) if k not in (8, 9)]
        Kii, Kio = Ke[:, inn][:, :, inn] + soft, Ke[:, inn][:, :, out_]
        di = self.dof[:, inn]
        X = np.linalg.solve(Kii, np.concatenate([Kio, r[di][..., None]], 2))
        Kc2 = Ke[:, out_][:, :, out_] - Kio.swapaxes(1, 2) @ X[..., :16]
        do = self.dof[:, out_]
        keep = np.ones(self.nd, bool)
        keep[di] = False
        num = np.cumsum(keep) - 1
        rr = -r
        np.add.at(rr, do, np.einsum("coa,co->ca", Kio, X[..., 16]))
        k0 = np.flatnonzero(keep)
        i = [np.repeat(num[do], 16, 1).ravel(), np.repeat(num[self.edof], 6, 1).ravel(), np.arange(len(k0))]
        j = [np.tile(num[do], (1, 16)).ravel(), np.tile(num[self.edof], (1, 6)).ravel(), np.arange(len(k0))]
        v = [Kc2.ravel(), Kc.ravel(), self.soft[k0]]
        A = sp.csc_matrix((np.concatenate(v), (np.concatenate(i), np.concatenate(j))), shape=(len(k0), len(k0)))
        d = np.zeros(self.nd)
        d[k0] = splu(A, permc_spec="MMD_AT_PLUS_A", options={"SymmetricMode": True}, diag_pivot_thresh=0.01).solve(
            rr[k0]
        )
        d[di] = -X[..., 16] - np.einsum("cio,co->ci", X[..., :16], d[do])
        return r, size, d, tot, now

    def balance(self, z, z0, lid, mu, w):
        for _ in range(60):
            r, size, d, tot, now = self.system(z, z0, lid, mu, w)
            err = np.linalg.norm(r) / np.linalg.norm(size)
            if err < 1e-10:
                return z, tot, now
            a, best = min(1.0, 0.03 / np.abs(d[: 2 * self.nn]).max()), None
            for _ in range(7):
                t = self.system(z + a * d, z0, lid, mu, w, False)
                e = np.inf if t is None else np.linalg.norm(t[0]) / np.linalg.norm(t[1])
                if best is None or e < best[0]:
                    best = (e, a)
                if e < err:
                    break
                a /= 2
            if not np.isfinite(best[0]):
                raise RuntimeError("no step without a cell turned inside out")
            z = z + best[1] * d
        raise RuntimeError(f"not balanced: {err:.1e}")

    def run(self, w, mu, travels, aug=6, tell=None):
        z = np.zeros(self.nd)
        z[0 : 2 * self.nn : 2] = w / 2 - R
        z[1 : 2 * self.nn : 2] = R - D
        shape = (2, len(self.E), 2)
        self.ln, self.lt = np.zeros(shape), np.zeros(shape)
        pos = np.einsum("qk,eki->eqi", self.N, (self.X + z[: 2 * self.nn].reshape(-1, 2))[self.E])
        self.s0 = np.stack([q[4] for q in self.walls(pos, 2 * R - D, w)])
        rows = []
        for t in travels:
            z0, lid = z.copy(), 2 * R - D - t
            for _ in range(aug):
                z, tot, now = self.balance(z, z0, lid, mu, w)
                z0 = z.copy()
                new = np.stack([q[0] for q in now]), np.stack([q[1] for q in now])
                change = np.abs(new[0] - self.ln).sum() / new[0].sum()
                self.ln, self.lt = new
                if change < 1e-4:
                    break
            self.s0 = np.stack([q[2] for q in now])
            # pressure per deformed length at the Gauss points
            x = (self.X + z[: 2 * self.nn].reshape(-1, 2))[self.E]
            d = np.einsum("qk,eki->eqi", self.dN, x)
            here = np.hypot(d[..., 0], d[..., 1]) * W2
            p = self.ln * self.we / here
            top = [peak(p[k], now[k][2]) for k in range(2)]
            on = self.ln[1] > 0
            rows.append(
                dict(
                    travel=t,
                    Fy=1e3 * tot[1][1],
                    Fx=1e3 * tot[1][0],
                    fit=top,
                    pmax=p[1].max(),
                    pmax_groove=p[0].max(),
                    width=float((here * on).sum()),
                    groove=[1e3 * v for v in tot[0]],
                    minJ=float(self.minJ),
                    change=float(change),
                )
            )
            if tell:
                tell(rows[-1])
        self.z = z
        return rows


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--press", type=float, default=0.2)
    a.add_argument("--mu", type=float, default=0.3)
    a.add_argument("--w", type=float, default=3.4)
    a.add_argument("--K", type=float, default=184)
    a.add_argument("--n", type=int, default=12)
    a.add_argument("--layers", type=int, default=6)
    a.add_argument("--steps", type=int, default=20)
    a.add_argument("--pen", type=float, default=2000, help="MPa/mm")
    a.add_argument("--soft", type=float, default=1e-3, help="spring to the last state, over the shear modulus")
    o = a.parse_args()
    ring = Ring(o.n, np.linspace(1.6, 0.6, o.layers), o.K, o.pen, o.soft)
    tr = [0.004, 0.007] + [o.press * k / o.steps for k in range(1, o.steps + 1)]
    show = {round(v, 9) for v in (0.05, 0.1, 0.2, 0.3, 0.4)}
    ring.run(o.w, o.mu, tr, tell=lambda r: print(json.dumps(r), flush=True) if round(r["travel"], 9) in show else None)
