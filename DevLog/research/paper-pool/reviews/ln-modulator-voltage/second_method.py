"""Second method for one device (Xu 2020 cross-section), sharing no code with the engine.

Static field: finite volumes for V on a stretched rectangular grid (half section, mirror plane through the signal centre).
Mode: full-vector finite differences on a Yee grid (Zhu and Brown, Opt. Express 10, 853 (2002)), diagonal anisotropy.
Index change: NO overlap integral. The mode is solved twice, at +U and -U, with the Pockels change added to the permittivity;
VpiL = lambda / (4 |dn/dV|) for equal and opposite arms. Shear term r51 left out here and sized separately (printed).
Run from the repo root: OMP_NUM_THREADS=2 nice -n 10 uv run --offline --project validation python <this file>
"""
import json, os, sys, time
from pathlib import Path
os.environ.setdefault("OMP_NUM_THREADS", "2")
import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as sla

LAM = 1.55
# geometry, um (same inputs as runs/xu2020/setup.yaml)
WS, GAP, WG, T_EL, T_BOX, FILM, SLAB, WTOP, COT = 19.5, 7.0, 80.0, 0.9, 4.7, 0.6, 0.3, 4.0, 0.48773259
XC = WS / 2 + GAP / 2
SELL = lambda l, B, C: np.sqrt(1 + sum(b * l * l / (l * l - c) for b, c in zip(B, C)))
N_O = SELL(LAM, (2.6734, 1.229, 12.614), (0.01764, 0.05914, 474.6))      # Zelmon 1997, congruent
N_E = SELL(LAM, (2.9804, 0.5981, 8.9543), (0.02047, 0.0666, 416.08))
N_OX = SELL(LAM, (0.6961663, 0.4079426, 0.8974794), (0.0684043**2, 0.1162414**2, 9.896161**2))  # Malitson 1965
SETS = {"free1550": (28.4, 8.3, 29.0, 85.2, 28.7), "clamped1550": (28.0, 7.4, 16.4, 44.3, 27.9)}

def in_ln(x, y):
    half = WTOP / 2 + (FILM - y) * COT
    return ((y > 0) & (y < SLAB)) | ((y >= SLAB) & (y < FILM) & (np.abs(x - XC) < half))

def sub(x, y, hx, hy, n=8):
    o = (np.arange(n) + 0.5) / n - 0.5
    return x[:, None, None, None] + hx * o[None, None, :, None], y[None, :, None, None] + hy * o[None, None, None, :]

def stretched(a, b, h0, ratio, far):
    """grid lines from a uniform block [a, b] outward to far[0], far[1]"""
    left, x, h = [], a, h0
    while x > far[0] + 1e-9:
        h *= ratio; x = max(far[0], x - h); left.append(x)
    right, x, h = [], b, h0
    while x < far[1] - 1e-9:
        h *= ratio; x = min(far[1], x + h); right.append(x)
    return left[::-1], right

def static(hx, hy, y0, y1, eps_perp, eps_par):
    nx, ny = round(10 / hx), round((y1 - y0) / hy)
    xu, yu = XC - 5 + hx * np.arange(nx + 1), y0 + hy * np.arange(ny + 1)
    # signal from x = 0; put lines on the outer ground edge by stretching (width of the far edge is not critical)
    l, r = stretched(xu[0], xu[-1], hx, 1.15, (0.0, 500.0)); b, t = stretched(yu[0], yu[-1], hy, 1.15, (-500.0, 500.0))
    # box/substrate interface on a grid line
    b = np.array(b); b[np.argmin(np.abs(b + T_BOX))] = -T_BOX
    x, y = np.concatenate([l, xu, r]), np.concatenate([b, yu, t])
    xm, ym = (x[1:] + x[:-1]) / 2, (y[1:] + y[:-1]) / 2; dx, dy = np.diff(x), np.diff(y)
    ox, oy = (np.arange(6) + .5) / 6 - .5, (np.arange(6) + .5) / 6 - .5
    X, Y = xm[:, None, None, None] + dx[:, None, None, None] * ox[None, None, :, None], ym[None, :, None, None] + dy[None, :, None, None] * oy[None, None, None, :]
    f = in_ln(X, Y).mean(axis=(2, 3))
    bg = np.where(ym[None, :] < -T_BOX, 11.7, np.where(ym[None, :] < 0, 3.9, 1.0)) * np.ones((len(xm), 1))
    ex, ey = 1 / (f / eps_par + (1 - f) / bg), f * eps_perp + (1 - f) * bg   # near-vertical walls: series in x, parallel in y
    NX, NY = len(x), len(y); idx = np.arange(NX * NY).reshape(NX, NY)
    gx = np.zeros((NX - 1, NY)); gx[:, :-1] += ex * dy[None, :] / 2 / dx[:, None]; gx[:, 1:] += ex * dy[None, :] / 2 / dx[:, None]
    gy = np.zeros((NX, NY - 1)); gy[:-1] += ey * dx[:, None] / 2 / dy[None, :]; gy[1:] += ey * dx[:, None] / 2 / dy[None, :]
    rows, cols, vals = [], [], []
    for a, c, g in ((idx[:-1], idx[1:], gx), (idx[:, :-1], idx[:, 1:], gy)):
        a, c, g = a.ravel(), c.ravel(), g.ravel(); rows += [a, c, a, c]; cols += [a, c, c, a]; vals += [g, g, -g, -g]
    K = sp.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(NX * NY,) * 2)
    XX, YY = np.meshgrid(x, y, indexing="ij"); e = 1e-6; lay = (YY > SLAB - e) & (YY < SLAB + T_EL + e)
    sig = lay & (XX < WS / 2 + e); gnd = lay & (XX > WS / 2 + GAP - e) & (XX < WS / 2 + GAP + WG + e)
    V = np.where(sig, 1.0, 0.0).ravel(); fixed = (sig | gnd).ravel(); fr = np.flatnonzero(~fixed)
    V[fr] = sla.spsolve(K[fr][:, fr].tocsc(), -(K[fr] @ V))
    i0, j0 = len(l), len(b)
    return xu, yu, V.reshape(NX, NY)[i0:i0 + nx + 1, j0:j0 + ny + 1]

def mode(eps, hx, hy, guess, vec=None):
    """largest-index TE mode; eps = (ex, ey, ez) arrays on the Yee points, all of shape (nx, ny)"""
    k0 = 2 * np.pi / LAM; nx, ny = eps[0].shape; N = nx * ny
    d = lambda n, h: sp.diags([-np.ones(n), np.ones(n - 1)], [0, 1]) / h
    Ux, Uy = sp.kron(d(nx, hx), sp.identity(ny)).tocsr(), sp.kron(sp.identity(nx), d(ny, hy)).tocsr(); Vx, Vy = -Ux.T, -Uy.T
    ex, ey, iz = (sp.diags(a.ravel()) for a in (eps[0], eps[1], 1 / eps[2])); I = sp.identity(N); k2 = k0 * k0
    A, B = k2 * I + Ux @ iz @ Vx, k2 * I + Uy @ iz @ Vy; C, D = ex + Vy @ Uy / k2, ey + Vx @ Ux / k2
    P = sp.bmat([[-Ux @ iz @ Vy @ Vx @ Uy / k2 + A @ C, Ux @ iz @ Vy @ D - A @ Vy @ Ux / k2],
                 [Uy @ iz @ Vx @ C - B @ Vx @ Uy / k2, -Uy @ iz @ Vx @ Vy @ Ux / k2 + B @ D]]).tocsc()
    w, v = sla.eigs(P, k=3, sigma=(guess * k0) ** 2, v0=vec, tol=1e-12)
    n = np.sqrt(w.real) / k0; te = np.array([np.sum(abs(v[:N, i]) ** 2) for i in range(len(w))])
    # TE0 = TE mode without sign change along x at mid film
    def nodes(i):
        a = v[:N, i].reshape(nx, ny).real; s = a[:, np.argmax(np.abs(a).max(axis=0))]; s = s[np.abs(s) > 0.05 * np.abs(s).max()]; return np.sum(np.diff(np.sign(s)) != 0)
    ok = [i for i in range(len(w)) if te[i] > 0.5 and nodes(i) == 0]
    if not ok: raise RuntimeError(f"no TE0 near {guess}: n {n}, te {te}")
    i = max(ok, key=lambda j: n[j]); return n[i], v[:, i], te[i]

def run(name, hx, hy, y0=-2.1, y1=1.5, U=200.0):
    t = time.time(); r33, r13, r51, ep, ez = SETS[name]
    xu, yu, V = static(hx, hy, y0, y1, ep, ez); nx, ny = len(xu) - 1, len(yu) - 1
    x, y = xu[:nx], yu[:ny]; q = lambda a: a[:nx, :ny]
    Ex = np.zeros((nx + 1, ny + 1)); Ex[:-1] = -(V[1:] - V[:-1]) / hx * 1e6            # at (i+1/2, j), V/m per V
    Exn = np.zeros_like(Ex); Exn[1:-1] = (Ex[1:-1] + Ex[:-2]) / 2                       # at nodes (Ez points)
    Exy = np.zeros_like(Ex); Exy[:, :-1] = (Exn[:, 1:] + Exn[:, :-1]) / 2               # at (i, j+1/2)
    Eyy = np.zeros_like(Ex); Eyy[:, :-1] = -(V[:, 1:] - V[:, :-1]) / hy * 1e6
    def eps_at(px, py, n_ln, how):
        X, Y = sub(px, py, hx, hy); m = in_ln(X, Y); e = np.where(m, n_ln**2, np.where(Y < 0, N_OX**2, 1.0)); f = m.mean(axis=(2, 3))
        if how == "x": return (1 / (1 / e).mean(axis=2)).mean(axis=2), f
        if how == "y": return (1 / (1 / e).mean(axis=3)).mean(axis=2), f
        return e.mean(axis=(2, 3)), f
    e0 = [eps_at(x + hx / 2, y, N_E, "x"), eps_at(x, y + hy / 2, N_O, "y"), eps_at(x, y, N_O, "a")]
    de = [-N_E**4 * r33 * 1e-12 * q(Ex) * e0[0][1], -N_O**4 * r13 * 1e-12 * q(Exy) * e0[1][1], -N_O**4 * r13 * 1e-12 * q(Exn) * e0[2][1]]
    n0, v0, te = mode([a for a, _ in e0], hx, hy, 1.95)
    npl, _, _ = mode([a + U * b for (a, _), b in zip(e0, de)], hx, hy, n0, v0.real); nmi, _, _ = mode([a - U * b for (a, _), b in zip(e0, de)], hx, hy, n0, v0.real)
    dn = (npl - nmi) / (2 * U); vpil = LAM * 1e-4 / (4 * abs(dn)); N = nx * ny
    a, b = v0[:N].reshape(nx, ny).real, v0[N:].reshape(nx, ny).real
    shear = 2 * np.sum(-N_E**2 * N_O**2 * r51 * 1e-12 * q(Eyy) * e0[1][1] * a * b) / np.sum(de[0] * a * a)
    g = np.sum(q(Ex) * e0[0][1] * a * a) / np.sum(a * a) * GAP * 1e-6
    r = dict(set=name, hx_nm=hx * 1e3, hy_nm=hy * 1e3, neff=float(n0), te=float(te), dn_per_V=float(dn), VpiL_Vcm=float(vpil), shear_r51_relative=float(shear), Ex_center_V_per_m=float(Exn[nx // 2, np.argmin(abs(y - 0.3))]), overlap_plain=float(abs(g)), seconds=round(time.time() - t, 1))
    print(r, flush=True); return r

if __name__ == "__main__":
    rows = [run(n, *h) for n in SETS for h in ((0.0625, 0.030), (0.05, 0.025), (0.03125, 0.020))]
    Path(__file__).with_name("results-second-method.json").write_text(json.dumps(rows, indent=1) + "\n")
