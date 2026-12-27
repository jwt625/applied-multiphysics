# SPDX-License-Identifier: GPL-3.0-or-later
"""Own cell-centred finite-volume heat solver on a graded tensor grid (independent of the engine: other method, mesh, language).

rho cp dT/dt = div(k grad T) + Q per unit depth. Bottom fixed, sides insulated, top insulated or convective. T is the rise
above the bottom temperature. Step response: L-stable two-stage SDIRK (order 2) with step doubling; frequency response:
direct complex solve of (K + i w M) T = Q.
"""
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as sla


def axis(breaks, h0, ratio=1.25, hmax=1e9):
    """Cell edges between break points, size h0 at each inner break, growing by `ratio` away from it."""
    out = [breaks[0]]
    for i, (a, b) in enumerate(zip(breaks[:-1], breaks[1:])):
        L = b - a
        left, right = i > 0, i < len(breaks) - 2
        w = []
        if left and right:
            s = h0
            while 2 * (sum(w) + s) < L:
                w.append(s); s = min(s * ratio, hmax)
            w = np.array(w + w[::-1]) if w else np.array([1.0])
        else:
            s = h0
            while sum(w) < L:
                w.append(s); s = min(s * ratio, hmax)
            w = np.array(w if left or not right else w[::-1])
        out += list(a + np.cumsum(w) * L / w.sum())
        out[-1] = b
    return np.array(out)


class Heat2D:
    def __init__(self, xe, ye, regions, h_top=0.0):
        """regions: list of (x0, x1, y0, y1, k, rho_cp, Q); later ones overwrite earlier ones."""
        self.xe, self.ye = xe, ye
        x, y = (xe[1:] + xe[:-1]) / 2, (ye[1:] + ye[:-1]) / 2
        dx, dy = np.diff(xe), np.diff(ye)
        nx, ny = len(x), len(y)
        k, c, q = (np.full((ny, nx), np.nan) for _ in range(3))
        X, Y = np.meshgrid(x, y)
        for x0, x1, y0, y1, kk, cc, qq in regions:
            m = (X > x0) & (X < x1) & (Y > y0) & (Y < y1)
            k[m], c[m], q[m] = kk, cc, qq
        assert np.isfinite(k).all()
        self.X, self.Y, self.V = X, Y, np.outer(dy, dx)
        idx = np.arange(nx * ny).reshape(ny, nx)
        gx = dy[:, None] / (dx[None, :-1] / 2 / k[:, :-1] + dx[None, 1:] / 2 / k[:, 1:])
        gy = dx[None, :] / (dy[:-1, None] / 2 / k[:-1] + dy[1:, None] / 2 / k[1:])
        I = np.concatenate([idx[:, :-1].ravel(), idx[:-1].ravel()])
        J = np.concatenate([idx[:, 1:].ravel(), idx[1:].ravel()])
        G = np.concatenate([gx.ravel(), gy.ravel()])
        n = nx * ny
        diag = np.bincount(I, G, n) + np.bincount(J, G, n)
        diag[idx[0]] += dx * k[0] / (dy[0] / 2)
        if h_top:
            diag[idx[-1]] += dx / (dy[-1] / 2 / k[-1] + 1 / h_top)
        self.K = sp.csc_matrix((np.r_[-G, -G, diag], (np.r_[I, J, np.arange(n)], np.r_[J, I, np.arange(n)])), shape=(n, n))
        self.M = (c * self.V).ravel()
        self.F = (q * self.V).ravel()
        self.n = n

    def mean(self, x0, x1, y0, y1):
        m = ((self.X > x0) & (self.X < x1) & (self.Y > y0) & (self.Y < y1)).ravel()
        w = np.where(m, self.V.ravel(), 0.0)
        return w / w.sum()

    def steady(self):
        return sla.spsolve(self.K, self.F)

    def step(self, probes, dt0, t_end, per_level=80):
        g = 1 - 1 / np.sqrt(2)
        T, t, dt = np.zeros(self.n), 0.0, dt0
        ts, ys = [0.0], [[0.0] * len(probes)]
        while t < t_end * (1 - 1e-9):
            lu = sla.splu(self.K + sp.diags(self.M / (g * dt), format="csc"))
            for _ in range(per_level):
                k1 = lu.solve(self.F - self.K @ T) / (g * dt)
                k2 = lu.solve(self.F - self.K @ (T + (1 - g) * dt * k1)) / (g * dt)
                T = T + dt * ((1 - g) * k1 + g * k2)
                t += dt
                ts.append(t); ys.append([p @ T for p in probes])
                if t >= t_end:
                    break
            dt *= 2
        return np.array(ts), np.array(ys)

    def freq(self, probes, f):
        out = []
        for fi in f:
            T = sla.splu((self.K + sp.diags(2j * np.pi * fi * self.M, format="csc")).tocsc()).solve(self.F.astype(complex))
            out.append([p @ T for p in probes])
        return np.array(out)


def cross(t, y, v):
    """First crossing of level v by a rising curve (linear interpolation)."""
    i = int(np.argmax(y >= v))
    return t[i - 1] + (t[i] - t[i - 1]) * (v - y[i - 1]) / (y[i] - y[i - 1])


def f3db(f, H):
    """Frequency where |H| falls to 1/sqrt(2) of its value at the first frequency (log interpolation)."""
    a = np.abs(H) / abs(H[0])
    i = int(np.argmax(a < 2 ** -0.5))
    return float(np.exp(np.interp(-(2 ** -0.5), [-a[i - 1], -a[i]], np.log([f[i - 1], f[i]]))))
