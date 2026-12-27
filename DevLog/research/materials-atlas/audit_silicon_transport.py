"""Independent check of the silicon transport sets (2026-12-26).
Run from the repo root: uv run --no-project --with numpy python DevLog/research/materials-atlas/audit_silicon_transport.py
Coefficients come from materials/observations/silicon.csv, except values marked "page", typed from the page image."""
import csv
import math
import numpy as np

ROWS = list(csv.DictReader(open("materials/observations/silicon.csv")))
def S(sid):
    return {r["property"]: float(r["value"]) for r in ROWS if r["set_id"] == sid and r["value"]}
def V(oid):
    return float(next(r for r in ROWS if r["obs_id"] == "silicon--" + oid)["value"])
def curve(oid):
    r = list(csv.reader(open(f"materials/observations/curves/silicon--{oid}.csv")))[1:]
    return {float(a): float(b) for a, b in r}
exp, log, K = math.exp, math.log, 8.617333e-5

print("== intrinsic density, cm^-3")
sg, wa = S("ni-sproul-green-1991"), S("ni-wasserab")
ni = lambda s, T: s["n_i_prefactor"] * 1e-6 * (T / 300) ** s["n_i_T_exponent"] * exp(-s["n_i_activation_T"] / T)
for T, v in curve("n_i--001").items():
    print(f"T={T:.0f} table={v*1e-6:.4g} eq14={ni(sg,T):.4g} ({100*(ni(sg,T)*1e6/v-1):+.2f}%) eq13={ni(wa,T):.4g} ({100*(ni(wa,T)*1e6/v-1):+.2f}%)")
g = S("gap-varshni-klaassen")
Eg = lambda T: g["E_g_0"] - g["E_g_varshni_alpha"] * T * T / (T + g["E_g_varshni_beta"])
C = V("n_i_C--001") * 1e-12
print(f"Klaassen Eq.19: Vg(300)={Eg(300):.5f} n_i(300)={math.sqrt(C*300**3*exp(-Eg(300)/(K*300))):.4g}")
nc, nv = S("N_C-green-poly"), S("N_V-green-poly")
NC, NV = (sum(s[f"{p}_poly_{i}"] for i in range(3)) * 1e-6 for s, p in ((nc, "N_C"), (nv, "N_V")))
b = S("bludau-1974-high"); lo = S("bludau-1974-low")
eb = lambda s, T: s["E_g_poly_A"] + s["E_g_poly_B"] * T + s["E_g_poly_C"] * T * T
print(f"NC={NC:.4g} NV={NV:.4g} Eg Bludau(300)={eb(b,300):.5f}; both fits at 170 K {eb(lo,170):.5f} {eb(b,170):.5f}; n_i={math.sqrt(NC*NV)*exp(-eb(b,300)/(2*K*300)):.4g} (Green 1990: 1.08e10)")
o = S("odonnell-chen-1991"); hw = o["E_g_phonon_energy"]
print(f"ODonnell-Chen Eg(300)={o['E_g_0']-o['E_g_huang_rhys_S']*hw*(1/math.tanh(hw/(2*K*300))-1):.5f}")
print(f"narrowing equivalent to 1.00e10 against 9.65e9: {K*300*2e3*log(1.0/0.965):.2f} meV; 9.70e9: {K*300*2e3*log(1.0/0.97):.2f} meV; 1.17e10: {K*300*2e3*log(1.17):.2f} meV")
for sid in ("bgn-slotboom", "bgn-delalamo"):
    s = S(sid)
    f = lambda N: 1e3 * s["dE_g_V_ref"] * (log(N / (s["dE_g_N_ref"] * 1e-6)) + math.sqrt(log(N / (s["dE_g_N_ref"] * 1e-6)) ** 2 + s["dE_g_c"]))
    print(sid, "meV:", " ".join(f"{N:.0e}:{f(N):.2f}" for N in (1e15, 1e16, 3.3e16, 1e17, 1e18, 1e19, 1e20)))

print("== low-field mobility, cm^2/Vs")
def mas(s, N, c):
    m = lambda k: s[f"mu_{c}_{k}"] * 1e4
    Nr, Ns = s[f"mu_{c}_N_r"] * 1e-6, s[f"mu_{c}_N_s"] * 1e-6
    a, be = s[f"mu_{c}_alpha"], s[f"mu_{c}_beta"]
    third = m("1") / (1 + (Ns / N) ** be)
    if c == "p":
        return m("0") * exp(-s["mu_p_N_pc"] * 1e-6 / N) + m("max") / (1 + (N / Nr) ** a) - third
    return m("0") + (m("max") - m("0")) / (1 + (N / Nr) ** a) - third
As, P, B = S("masetti-1983-arsenic"), S("masetti-1983-phosphorus"), S("masetti-1983-boron")
print("As below P, stated 6 % at 1e19 and 32 % at 4e21:", [f"{100*(1-mas(As,N,'n')/mas(P,N,'n')):.1f}%" for N in (1e19, 4e21)])
def tb(s, N):
    return 1e4 * (s["mu_p_0"] * exp(-s["mu_p_N_pc"] * 1e-6 / N) + s["mu_p_max"] / (1 + (N * 1e6 / s["mu_p_N_r"]) ** s["mu_p_alpha"]))
def tp(s, N):
    x = math.log10(N / 1e16); q = lambda k: s["mu_n_rational_" + k]
    return 10 ** ((q("A0") + q("A1") * x + q("A2") * x**2 + q("A3") * x**3) / (1 + q("B1") * x + q("B2") * x**2 + q("B3") * x**3))
def ct(s, N, c):
    k = lambda n: s[f"mu_{c}_{n}"]
    return 1e4 * (k("min") + (k("max") - k("min")) / (1 + (N * 1e6 / k("N_ref")) ** k("alpha")))
def mm(s, N, c):
    k = lambda n: s[f"mu_{c}_{n}"]
    return 1e4 * (k("min") + (k("L") - k("min")) / (1 + (N * 1e6 / k("N_ref")) ** k("alpha")))
def ar(s, N, c, T=300, e=-2.33):
    t = T / 300; k = lambda n: s[f"mu_{c}_arora_{n}"]
    return 1e4 * k("1") * t**-.57 + k("2_cm") * T**e / (1 + (N * 1e6 / (k("N_ref") * t**2.4)) ** (.88 * t**-.146))
tP, tB, cn, cp, mn, mp, an, ap = (S(x) for x in ("thurber-phosphorus-300", "thurber-boron-300", "caughey-thomas-1967-n", "caughey-thomas-1967-p", "minimos6-n", "minimos6-p", "arora-1982-n", "arora-1982-p"))
print("N       | n: Masetti-P Masetti-As Thurber-P CT67 MINIMOS Arora | p: Masetti-B Thurber-B CT67 MINIMOS Arora(-2.33) Arora(-2.23)")
for N in (1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 5e20):
    print(f"{N:.0e} | {mas(P,N,'n'):7.1f} {mas(As,N,'n'):7.1f} {tp(tP,N):7.1f} {ct(cn,N,'n'):7.1f} {mm(mn,N,'n'):7.1f} {ar(an,N,'n'):7.1f} | {mas(B,N,'p'):6.1f} {tb(tB,N):6.1f} {ct(cp,N,'p'):6.1f} {mm(mp,N,'p'):6.1f} {ar(ap,N,'p'):6.1f} {ar(ap,N,'p',e=-2.23):6.1f}")

print("== Klaassen unified model. Table 1 (page 954) and the constants 1.36e20 (Eq. 8), 3.97e13 (Eq. A3) are not in the table")
k = S("klaassen-1992-unified"); q = lambda n: k["mu_klaassen_" + n]
def G(P_, m, T=300):
    return 1 - q("s1") / (q("s2") + (T / 300 / m) ** q("s4") * P_) ** q("s3") + q("s5") / ((m * 300 / T) ** q("s7") * P_) ** q("s6")
def F(P_, r):
    return (q("r1") * P_ ** q("r6") + q("r2") + q("r3") * r) / (P_ ** q("r6") + q("r4") + q("r5") * r)
Pg = np.logspace(-2, 4, 4001); Gv = np.array([G(p, 1.0) for p in Pg]); i = Gv.argmin()
print(f"G(P) at 300 K, m=1: minimum {Gv[i]:.3f} at P={Pg[i]:.2f}, G(1e4)={Gv[-1]:.2f}; F(0.01)={F(.01,1):.2f} F(1e5)={F(1e5,1):.2f}  (Figs. 2, 3)")
TAB1 = {"n": (1414., 68.5, 9.20e16, .711), "p": (470.5, 44.9, 2.23e17, .719)}  # page
def kla(c, ND, NA, n, p):
    mx, mi, Nr, a = TAB1[c]; muN, muc = mx * mx / (mx - mi), mi * mx / (mx - mi)
    Z = lambda N, c0, r: N * (1 + 1 / (c0 + (r / N) ** 2)) if N > 0 else 0.
    ND, NA = Z(ND, q("Z_c_donor"), q("Z_N_ref_donor") * 1e-6), Z(NA, q("Z_c_acceptor"), q("Z_N_ref_acceptor") * 1e-6)
    m, mo = (1., q("m_ratio_h")) if c == "n" else (q("m_ratio_h"), 1.)
    maj, mino, oth = (ND, NA, p) if c == "n" else (NA, ND, n)
    Nsc = ND + NA + oth
    Pp = 1 / (q("f_CW") / (3.97e13 * Nsc ** (-2 / 3)) + q("f_BH") * (n + p) / (1.36e20 * m))
    Ne = maj + G(Pp, m) * mino + oth / F(Pp, m / mo)
    return 1 / (1 / mx + 1 / (muN * Nsc / Ne * (Nr / Nsc) ** a + muc * (n + p) / Ne))
for N in (1e15, 1e17, 1e18, 1e19, 1e20):
    print(f"N={N:.0e} majority e {kla('n',N,0,N,0):.0f} (Masetti P {mas(P,N,'n'):.0f}), majority h {kla('p',0,N,0,N):.0f} (Masetti B {mas(B,N,'p'):.0f}); minority e {kla('n',0,N,0,N):.0f}, minority h {kla('p',N,0,N,0):.0f}")

print("== drift velocity, 1e6 cm/s, 300 K")
c1, c2 = S("caughey-thomas-1967-field-n"), S("caughey-thomas-1967-field-p")
def vct(s, c, E):
    x = E * 100 / s[f"mu_{c}_E_crit"]; b_ = s[f"mu_{c}_field_beta"]
    return s[f"v_sat_{c}"] * 100 * x / (1 + x**b_) ** (1 / b_)
def vb(mu, vs, b_, E):
    return mu * E / (1 + (mu * E / vs) ** b_) ** (1 / b_)
bn, bp = S("becker-2011-n-100"), S("becker-2011-p-100"); b11n, b11p = S("becker-2011-n-111"), S("becker-2011-p-111")
print("rows in becker-2011-n-111:", sorted(b11n), "p-111:", sorted(b11p))
def sch(s, c, E):
    if c == "n":
        return E / (1 / (s["mu_n_0"] * 1e4) + E / (s["v_sat_n"] * 100))
    E0 = s["mu_p_field_E0"]; e = E * 100; d = max(0, e - E0)
    return E * 1e4 / (1 / s["mu_p_0"] + s["mu_p_field_b"] * d + s["mu_p_field_c"] * d * d)
sf, sx = S("scharf-klanner-2015-free"), S("scharf-klanner-2015-fixed-low-field")
print("mu_0 = v_m/E_c:", c1["v_sat_n"] / c1["mu_n_E_crit"] * 1e4, c2["v_sat_p"] / c2["mu_p_E_crit"] * 1e4, "(stated 1375, 487)")
print("E V/cm | e: CT67 Becker100 Becker111 Scharf Scharf-fixed | h: CT67 Becker100 Becker111 Scharf Scharf-fixed")
for E in (5e2, 1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5):
    a_ = [vct(c1, "n", E), vb(1440, 1.054e7, .992, E), vb(1440, 1.054e7, 1.075, E), sch(sf, "n", E), sch(sx, "n", E)]
    h_ = [vct(c2, "p", E), vb(474, .94e7, 1.181, E), vb(474, .94e7, .924, E), sch(sf, "p", E), sch(sx, "p", E)]
    print(f"{E:7.0f} | " + " ".join(f"{x/1e6:6.2f}" for x in a_) + " | " + " ".join(f"{x/1e6:6.2f}" for x in h_))
print("Scharf global fit against its fits per temperature (mu_0 e, v_sat e, mu_0 h):")
for T in (233, 273, 293, 333):
    print(T, [f"{100*(V('mu_n_0--003')*(T/300)**V('mu_n_0_T_exponent--001')/curve('mu_n_0--005')[T]-1):+.1f}%", f"{100*(V('v_sat_n--002')*(T/300)**V('v_sat_n_T_exponent--001')/curve('v_sat_n--004')[T]-1):+.1f}%", f"{100*(V('mu_p_0--004')*(T/300)**V('mu_p_0_T_exponent--001')/curve('mu_p_0--006')[T]-1):+.1f}%"])
print("Jacoboni v_sat(300) =", V("v_sat_n_v0--001") * 100 / (1 + V("v_sat_n_C--001") * exp(.5)), "cm/s")

print("== Auger")
r, w = S("richter-2012"), S("niewelt-2022")
print("Niewelt ambipolar limit:", 1e12 * (w["C_auger_n"] * w["g_eeh_max"] + w["C_auger_p"] * w["g_ehh_max"]), "(stated within 2 % of 2.11e-30)")
print("Richter high-injection coefficient at 1e16, 1e17:", [f"{r['C_auger_dn_cm']*n**(r['C_auger_dn_exponent']-1):.3g}" for n in (1e16, 1e17)], "(Sinton 1.66e-30)")
for N in (1e15, 1e16, 1e17, 1e18, 1e19):
    ge = 1 + r["g_eeh_G"] * (1 - math.tanh((N * 1e6 / r["g_eeh_N0"]) ** r["g_eeh_x"])); gh = 1 + r["g_ehh_G"] * (1 - math.tanh((N * 1e6 / r["g_ehh_N0"]) ** r["g_ehh_x"]))
    nw = lambda C_, gm: C_ * 1e12 * (1 + (gm - 1) / (1 + (N * 1e6 / w["g_N_ref"]) ** 2))
    print(f"N={N:.0e} low-injection C n-type Richter {r['C_auger_n']*1e12*ge:.3g} Niewelt {nw(w['C_auger_n'],w['g_eeh_max']):.3g}; p-type {r['C_auger_p']*1e12*gh:.3g} {nw(w['C_auger_p'],w['g_ehh_max']):.3g}")

print("== impact ionisation at 300 K, 1/cm")
for tag in ("original", "lgad"):
    m, v, ok = S("massey-" + tag), S("overstraeten-" + tag), S("okuto-" + tag)
    for E in (2e5, 3e5, 4e5):
        for c in "np":
            e = E * 100
            a1 = m[f"alpha_ii_{c}_massey_A"] * exp(-(m[f"alpha_ii_{c}_massey_C"] + 300 * m[f"alpha_ii_{c}_massey_D"]) / e)
            a2 = v[f"alpha_ii_{c}_overstraeten_A"] * exp(-v[f"alpha_ii_{c}_overstraeten_B"] / e)
            a3 = ok[f"alpha_ii_{c}_okuto_A"] * e * exp(-(ok[f"alpha_ii_{c}_okuto_B"] / e) ** 2)
            print(f"{tag} {c} E={E:.0e}: Massey {a1/100:.3g} Overstraeten {a2/100:.3g} Okuto {a3/100:.3g}")

print("== plasma dispersion")
for lam in ("1.30", "1.55"):
    n_, s_ = S("nedeljkovic-2011-" + lam), S("soref-bennett-" + lam)
    for N in (1e17, 5e17, 1e18, 1e19):
        y = [n_[f"fc_{a}_{c}_coef"] * N ** n_[f"fc_{a}_{c}_exponent"] for a, c in (("dn", "n"), ("dn", "p"), ("dalpha", "n"), ("dalpha", "p"))]
        z = [s_["fc_dn_n_coef"] * N, s_["fc_dn_p_coef"] * N**.8, s_["fc_dalpha_n_coef"] * N, s_["fc_dalpha_p_coef"] * N]
        print(lam, f"N={N:.0e} -dn_e {y[0]:.3g}/{z[0]:.3g} -dn_h {y[1]:.3g}/{z[1]:.3g} da_e {y[2]:.3g}/{z[2]:.3g} da_h {y[3]:.3g}/{z[3]:.3g} (Nedeljkovic/Soref); sum -dn {y[0]+y[1]:.3g}/{z[0]+z[1]:.3g}")

print("== Klaassen r5: printed value against the paper's own Figs. 3 and 6")
# Read from Fig. 3 (dashed fit at P = 0.1; reading error about 3 %) and Fig. 6 (solid model curve; about 5 %)
fig3 = {1.33: 7.1, 1.0: 4.87, 0.67: 3.24}
fig6 = {1e17: 665, 1e18: 335, 1e19: 220, 1e20: 205}
for r_, v in fig3.items():
    x = .1 ** q("r6")
    need = ((q("r1") * x + q("r2") + q("r3") * r_) / v - x - q("r4")) / r_
    print(f"m1/m2={r_}: Fig. 3 {v}, printed r5 gives {F(.1,r_):.2f}; r5 needed {need:.3f}")
for r5 in (q("r5"), -0.71, -0.77):
    k["mu_klaassen_r5"] = r5
    print(f"r5={r5}: F(0.1) =", [f"{F(.1,x):.2f}" for x in fig3], " minority e:", [f"{kla('n',0,N,0,N):.0f} (Fig. 6 {v})" for N, v in fig6.items()], " majority e, h at 1e19:", f"{kla('n',1e19,0,1e19,0):.0f} {kla('p',0,1e19,0,1e19):.0f}")
