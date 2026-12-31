"""Hand estimate: network of a few nodes, no finite elements. Units SI. Run: uv run --no-project python estimate.py (standard library only)."""
import math
Sd, hj, hb, Tb, Tc = 2e9 * 5e-7, 5.3, 5.3, 0.020, 0.092
A = dict(tes=4.4e-8, g=1e-6, att=8e-8, long=2.64e-6 + 2.16e-6, joint=1.6e-8)
kau, ksi, t = 24.0, 0.63, 380e-6
def solve(ideal, cut):
    # nodes: absorber a, square pad g, silicon middle m, silicon under long pads e, long pads l
    # silicon sheet between middle and long pads: heat goes both ways, about 1.2 mm each on a width of about 2 mm (rough;
    # with the opening only the front strip of 1.95 mm carries it well)
    shape = 2 * (1.95 if cut else 3.0) / 1.2 * t * ksi / 4          # q = shape (Tm^4 - Te^4)
    rib = lambda w, L: kau / 2 * w * 28e-6 / L                        # q = rib (T1^2 - T2^2)
    Ra, Rg = rib(0.14e-3, 0.56e-3), rib(0.05e-3, 0.69e-3)
    def res(Tr, Tg, Ta, Tm, Te, Tl):
        j = 0 if ideal else hj * A['joint'] * (Tc - Tr)
        ep = lambda a, x, y: Sd * a * (x**5 - y**5)
        qa, qg = Ra * (Tr**2 - Ta**2), Rg * (Tr**2 - Tg**2)
        qs = shape * (Tm**4 - Te**4)
        return [(Tc - Tr) if ideal else j - qa - qg, qg - ep(A['g'], Tg, Tm), qa - ep(A['att'], Ta, Tm),
                ep(A['tes'], Tc, Tm) + ep(A['g'], Tg, Tm) + ep(A['att'], Ta, Tm) - qs, qs + ep(A['long'], Tl, Te), hb * A['long'] * (Tb - Tl) - ep(A['long'], Tl, Te)], ep(A['tes'], Tc, Tm) + qa + qg
    x = [0.085, 0.08, 0.08, 0.05, 0.035, 0.021]
    norm = lambda r: math.sqrt(sum(v * v for v in r))
    sc = [1 if ideal else 1e-10] + [1e-10] * 5
    f = lambda x: [a / s for a, s in zip(res(*x)[0], sc)]
    for _ in range(200):
        r = f(x); n = 6; J = [[0.0] * (n + 1) for _ in range(n)]
        for k in range(n):
            y = list(x); y[k] += 1e-8; ry = f(y)
            for i in range(n): J[i][k] = (ry[i] - r[i]) / 1e-8
        for i in range(n): J[i][n] = -r[i]
        for i in range(n):
            p = max(range(i, n), key=lambda q: abs(J[q][i])); J[i], J[p] = J[p], J[i]
            for q in range(n):
                if q != i:
                    m = J[q][i] / J[i][i]
                    for c in range(i, n + 1): J[q][c] -= m * J[i][c]
        d = [J[i][n] / J[i][i] for i in range(n)]; lam = 1.0
        while lam > 1e-6 and (min(a + lam * b for a, b in zip(x, d)) <= 0.001 or norm(f([a + lam * b for a, b in zip(x, d)])) > norm(r) * (1 + 1e-9)): lam /= 2
        x = [a + lam * b for a, b in zip(x, d)]
        if max(map(abs, d)) < 1e-12: break
    return x, res(*x)[1]
for ideal in (False, True):
    for cut in (False, True):
        x, P = solve(ideal, cut)
        print(f"{'ideal joint' if ideal else 'printed joint'}, {'cutout' if cut else 'full silicon'}: heat {P*1e12:.0f} pW; ribbon {x[0]*1e3:.1f}, square pad {x[1]*1e3:.1f}, absorber {x[2]*1e3:.1f}, silicon middle {x[3]*1e3:.1f}, silicon under long pads {x[4]*1e3:.1f}, long pads {x[5]*1e3:.1f} mK")
