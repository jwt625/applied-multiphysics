"""Checks behind AUDIT-linbo3.md. Run: uv run --no-project --with numpy python audit_linbo3.py
Inputs are printed values of the cited sources; figure readings are marked."""
import numpy as np

EPS0 = 8.8541878128  # pF/m


def tens(C11, C12, C13, C14, C33, C44):
    c = np.zeros((6, 6))
    c[0, 0] = c[1, 1] = C11; c[0, 1] = c[1, 0] = C12
    c[0, 2] = c[2, 0] = c[1, 2] = c[2, 1] = C13; c[2, 2] = C33
    c[3, 3] = c[4, 4] = C44; c[5, 5] = (C11 - C12) / 2
    c[0, 3] = c[3, 0] = c[4, 5] = c[5, 4] = C14; c[1, 3] = c[3, 1] = -C14
    return c


def emat(e15, e22, e31, e33):
    return np.array([[0, 0, 0, 0, e15, -e22], [-e22, e22, 0, e15, 0, 0], [e31, e31, e33, 0, 0, 0]])


# C in GPa, e in C/m2, clamped permittivity
SETS = {
    'Warner 1967': ((203, 53, 75, 9, 245, 60), (3.7, 2.5, .2, 1.3), (44.0, 29.0)),
    'Smith-Welsh 1971': ((203, 57.3, 75.2, 8.5, 242.4, 59.5), (3.76, 2.43, .23, 1.33), (44.3, 27.9)),
    'Kovacs 1990': ((198.4, 54.72, 65.13, 7.88, 227.9, 59.65), (3.69, 2.42, .30, 1.77), (45.6, 26.3)),
    'Kushibiki 1999': ((199, 54.7, 68, 7.8, 234, 59.9), (3.66, 2.41, .33, 1.89), (44.95, 26.65)),
    'Ogi 2002': ((199.5, 55.27, 67.67, 8.7, 235.2, 59.48), (3.65, 2.39, .31, 1.72), (45.06, 26.2)),
}
print('1. full sets: d (pC/N) = e s, hydrostatic dh (measured 6.31 +- 0.014, Weis p.198), free permittivity')
for k, (C, e, eps) in SETS.items():
    s = np.linalg.inv(tens(*C) * 1e9); E = emat(*e); d = E @ s * 1e12
    dT = d @ E.T / EPS0
    print(f'{k:17s} d15 {d[0,4]:5.1f} d22 {d[1,1]:5.1f} d31 {d[2,0]:6.2f} d33 {d[2,2]:5.2f} dh {2*d[2,0]+d[2,2]:5.2f}'
          f' epsT11 {eps[0]+dT[0,0]:5.1f} epsT33 {eps[1]+dT[2,2]:5.1f} s11 {s[0,0]*1e12:5.2f} s14 {s[0,3]*1e12:5.2f} s33 {s[2,2]*1e12:5.2f}')
print('  Ogi Table III permittivity: Warner', 390/EPS0, 257/EPS0, ' Smith-Welsh', 392/EPS0, 247/EPS0)

print('2. unclamped minus clamped r (pm/V), eq. 14 of Andrushchak: sum p_ik d_lk')


def dr(p11, p12, p13, p14, p31, p33, p41, p44, d15, d22, d31, d33):
    return dict(r33=2*p31*d31 + p33*d33, r13=(p11+p12)*d31 + p13*d33,
                r22=(p11-p12)*d22 - p14*d15, r51=-2*p41*d22 + p44*d15)


A = (-.021, .060, .172, -.052, .141, .118, -.109, .121); W = (-.026, .090, .133, -.075, .179, .071, -.151, .146)
M = (-.023, .076, .147, .057, .157, .141, .051, .126)
for n, p, d in (('Andrushchak p,d', A, (66.6, 20.1, -.57, 6.9)), ('Avakyants p, Smith-Welsh d', W, (69.2, 20.8, -.85, 6.0)),
                ('Avakyants p, Yamada d', W, (74, 21, -.87, 16)), ('Avakyants p, Takizawa d', W, (77.1, 21.2, -.74, 10.5)),
                ('Mys p, Smith-Welsh d', M, (69.2, 20.8, -.85, 6.0))):
    print(f'  {n:28s}', {k: round(v, 2) for k, v in dr(*p, *d).items()})

print('3. wavelength: Takizawa report Figs. 3-6, constant stress (figure reading, +-0.1)')
T = {'r33': (30.91, 28.59, 27.60), 'r13': (9.72, 8.32, 8.02), 'r22': (6.55, 5.13, 4.90), 'r51': (32.2, 29.0, np.nan)}
for k, (a, b, c) in T.items():
    print(f'  {k} 633 {a} 1550 {b} 3390 {c}  1550/633 {b/a:.3f}  3390/633 {c/a:.3f}')
ne = lambda l: (1 + 2.9804*l*l/(l*l-.02047) + .5981*l*l/(l*l-.0666) + 8.9543*l*l/(l*l-416.08))**.5
f = lambda l: (1 - ne(l)**-2)**2
print('  Miller rule 1550/633:', round(f(1.55)/f(.6328), 3), ' Turner clamped 3390/633:', round(28/30.8, 3))
R = T['r33'][1] / T['r33'][0]
print('  clamped at 1550: Turner', round(30.8*R, 1), ' Turner/Kaminow 1980', round(28.8*R, 1), ' Turner 3390', round(28*T['r33'][1]/T['r33'][2], 1),
      ' Takizawa minus dr', round(28.2-.7, 1), round(28.6-.1, 1))

print('4. voltage length product change against r33 = 30.8, r33 only')
for r in (26.1, 26.6, 26.9, 27.3, 27.5, 28.0, 28.2, 28.6, 29.0, 29.4):
    print(f'  {r}: {100*(30.8/r-1):+.1f} %')
print('5. Li 2022 eq. 1 with n_eff as free input: r33 =', [(n, round(n*1.55*4.3/(ne(1.55)**4*.53*8.68*5e3)*1e6, 1)) for n in (1.9, 1.95, 2.0)])
print('   off-axis check of the 0.1-330 GHz film study: r13+2 r51 expected clamped at 1550 ', round(7.7*.856+2*18.2*.90, 1), ' reported 28.9 +- 2.0')

print('6. five-oscillator index fit, arXiv 2504.12752 eq. 3 and Table 1, undoped, 633 nm')
for one in (1, 0):
    l = 632.8; c = 48.4
    n = [(one+2.42+(50+c)/100*a/(l1**-2-l**-2)+(50-c)/100*b/(l2**-2-l**-2)+g/(2900**-2-l**-2)-h*l*l)**.5
         for a, l1, b, l2, g, h in ((4.91e-5, 225, 1.59e-5, 260, 1.32e-8, 2.02e-9), (4.59e-5, 218, 3.53e-5, 250, 9.25e-9, 6.52e-9))]
    print('  leading 1', 'as printed' if one else 'dropped', [round(x, 4) for x in n])
