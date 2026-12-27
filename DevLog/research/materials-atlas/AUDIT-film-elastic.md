# Audit of the film elastic tables: oxide, molybdenum, AlN, nitride (2026-12-26)

Checked: `sio2-film-elastic.csv` (89 rows), `molybdenum.csv` (102), `aln.csv` (107), `si3n4-film.csv` (100), their sources files and the one curve. Nothing in the tables or in `materials/*.yaml` was changed. Calculations: `audit_film_elastic.py`. Row prefixes: O = oxide, M = molybdenum, A = AlN, N = nitride.

## Verdict

**No wrong value, unit, exponent or sign was found in the 305 rows marked primary_read.** The errors are in conditions, uncertainties and meaning. The worst are a frequency taken from a different (doped) film, a rocking curve width of the wrong sample, and AlN temperature coefficients whose printed sign is contradicted by another row.

- 303 primary rows were compared with page images; A k--021 and N k--010 only with text. Process details and some thicknesses were checked in text.
- 80 of the 83 secondary rows were compared with the quoting page (not with the originals).
- Re-read from figures: Ogi Fig. 3 (22 values, all within 10 m/s and 0.2 GPa), Kalaswad Figs. 7 and 11 (53 values, within 30 kg/m3 and 0.5 GPa), Fig. 9, and the Huynh points.
- Category checks passed: reduced modulus is kept apart (M), effective e31,f and d33,f are named as such, resonator fits and bulk-scaled velocities are flagged, and rho v^2 of AlN is not called constant-field C33.

## 1. Consistency

**AlN**, density 3260. Stiffened velocity along c and kt2 = e33^2 / (C33D eps33S):

| Set | v, m/s | kt2 | Remark |
|---|---|---|---|
| Tsubouchi 1985 | 11354 | 6.0 % | complete, constant field stated |
| Sotnikov 2010 | 11167 | 4.7 % (4.0 to 5.3) | permittivity not in the table; Tsubouchi value used here only |
| Kurz 2019 | 11068 | 6.1 % (3.2 to 9.6) | same; no C12 |
| measured | 11052 +- 10; 11400 | no kt2 row | sputtered film; resonator fit |

Tsubouchi is 2.7 % above the picosecond value and Kurz agrees with it. The five sets with C12 are positive definite; Kurz and Carlotti cannot be fully tested. Clamped d33,f = e33/C33 is 3.9 pm/V (Tsubouchi) or 3.5 (Sotnikov): the 3.4 of Dubois fits, but 5.0 (A d_piezo--001) and 5.57 (--005) are too high for a clamped film.

**Molybdenum.** The Hill average of each single-crystal set gives the quoted E and nu within 0.1 GPa and 0.001: E 319 to 323 GPa at 273 to 300 K, and 323.5 from the independent polycrystal data of Liu. Featherston (0 K) is an outlier (C44 11 to 14 % above the other sets extrapolated to 0 K).

**Oxide**, velocity from E, nu and density of one source, m/s:

| Film | Computed | Measured |
|---|---|---|
| Granata: Grand Coater, as deposited / 500 C | 5577 +- 194 / 5910 +- 76 | none |
| Granata: DIBS, as deposited / 500 C | 6307 +- 176 / 6566 +- 192 | none; density 1910 to 2020 is doubtful |
| Granata: SPECTOR, as deposited / 500 C | 5860 +- 45 / 5829 +- 55 | see next row |
| Bracco, same coater, normal, as deposited / 500 / 900 C | 6258 / 6230 / 5962 | 6260 +- 10 as deposited |
| Berger, PECVD annealed (nu 0.17 to 0.24 assumed) | 6230 to 6520 | none; indentation modulus |

The SPECTOR mismatch comes from the Poisson ratio, which Bracco corrects from 0.14 to 0.23 +- 0.05; this gives about 6200.

**Nitride.** The five Xu films give 9940 to 10040 m/s, 5 % below the 10500 of Gyger; sputtered nitride measures 10206.

## 2. Longitudinal velocity of an oxide film several micrometres thick

No row measures a thermal, LPCVD or PECVD film thicker than 1.2 um. The +- below are our estimates.

- **Thermal: 5.94 +- 0.10 km/s.** From E 72.2 +- 2.5 GPa, nu 0.17 and 2200 kg/m3 (three sources), equal to bulk. The 5.95 of Huynh is not independent: it was scaled to bulk, and the 400 +- 10 nm thickness alone means +- 0.15.
- **LPCVD: 5.94 +- 0.07 km/s.** One study, 0.3 to 1.2 um. The stated 0.025 covers the period only; a 1 % index error adds 0.06.
- **PECVD: 5.9 +- 0.2 km/s, weakly supported.** Only a quoted range, 5.8 to 6.0. Indentation suggests more. Thermal-CVD TEOS films (E 51 to 62 GPa) suggest 5.3 to 5.8, but that mixes sources.

**5.64 km/s is outside the range for thermal and LPCVD oxide** (it needs E near 65 GPa). **For PECVD it is outside the quoted range; a soft, hydrated film could reach it, but no row shows this.** Measured values that low exist only for rough, granular sputtered films (5.33 and 5.47). Dense sputtered oxide is 5.9 to 6.3.

## 3. Recommended defaults, room temperature

| Material | Default | Conditions |
|---|---|---|
| Mo bulk | C11 464.8, C12 161.6, C44 108.9 GPa (Katahara); E 322 GPa, nu 0.296; 10200 kg/m3; alpha 5.07e-6 /K at 293 K; k 138 W/(m K) | adiabatic; originals not read; k needs a rights decision |
| Mo sputtered | no default | E_reduced 95 to 160 GPa gives E about 94 to 169 (our estimate); density 6300 to 10450; both fall with Ar pressure. Dense low-pressure film: bulk constants as an upper bound |
| AlN crystal | no default yet; Sotnikov once its permittivity and field condition are read | do not complete it with other papers |
| AlN sputtered, c axis | Tsubouchi, whole set | only complete set, but fitted on epitaxial film; velocity 2.7 % high, kt2 6.0 % is for good texture |
| LPCVD nitride, stoichiometric | Xu 0.21 um set: E 265 GPa, nu 0.214, 3024 kg/m3, +1080 MPa | fitted to resonators, so no evidence for a resonator model; other E 173 to 254, bulge test 212 +- 14 |
| LPCVD nitride, low stress | no default | E 200 to 243 GPa, stress 174 to 275 MPa |
| PECVD nitride | no default | E 109 to 153 GPa (indentation), 2200 to 2410 kg/m3, stress -675 to +483 MPa |
| Oxide, thermal and LPCVD | bulk: E 73 GPa, nu 0.17, 2200 kg/m3, 5.94 km/s | as in section 2 |
| Oxide, PECVD | no default for E; 5.9 +- 0.2 km/s if a velocity is needed | 1920 kg/m3 as deposited, 2160 after 450 C |
| Oxide, ion-beam sputtered | Bracco set of the matching anneal | anisotropic; one coater |

## 4. Errors

Medium = misleading in use; low = record keeping. No high-severity error found.

| Row | Stored | Correct | Severity |
|---|---|---|---|
| A c--001, C_from_velocity--001, rho--002, tcv--001 | 109 GHz | 109 GHz is the (Mg,Zr)-doped film. Pure AlN: about 119 GHz (2 n v / 400 nm, n 2.149); N/A for density | medium |
| A tcv--001 | room temperature | 190 to 300 K (Fig. 5) | low |
| A d_piezo--002 | rocking curve about 7 degree | 5.6 degree (PDF p.75); the 7.2 degree film could not be measured. The abstract mixes them. Method: double-side interferometry | medium |
| A C_T_coefficient--001 to 005 | positive, "check against a second source" | as printed, but tcv--001 implies about -115 ppm/K for C33 against +100: do not use | medium |
| A d_piezo--001, 005 | no warning | above e33/C33 of every set; note it | medium |
| A alpha--001, 002 | 5.27, 4.15 ppm/K, no temperature | not room-temperature values: Kroencke Fig. 6 shows about 2.5 to 3 at 300 K | medium |
| O E--003, 006; nu--003, 006 | 78 GPa; 0.14, 0.11 | superseded: 79 +- 1, 78 +- 2 GPa; 0.23, 0.20 +- 0.05 (Bracco Table I). The E rows carry no note | medium |
| O c--001, c--004 to 014 | uncertainty 25; 20 | period or reading error only; 1 % index error adds about 60 m/s | medium |
| O c--003 | uncertainty 10 | reading only; absolute +- 150 before scaling | medium |
| M E_reduced--001 to 027 | uncertainty 1 GPa | reading only; plotted bars (25 indents) are mostly 1.5 to 3.5 GPa | medium |
| M rho--001 to 026 | 640 for all, "the plotted error bar" | bars differ: about 550 to 880 kg/m3 | medium |
| N rho--001 to 010 | 10 to 200 kg/m3 | fit error only: the same fits give the silicon substrate 2530, true 2330, so the scale may be 9 % off | medium |
| M C, E, G, nu (gong2024) | "adiabatic or isothermal not stated" | adiabatic (Fig. 3 caption; Katahara by the text) | low |
| O E--007 to 009, nu--007 to 009 | p.22 Table III | uncertainties are in Table I, p.11 | low |
| O E--010, sigma_residual--001 | thickness N/A | nominal 1 um for indentation; about 0.7 um for stress | low |
| N k--010 | process not recorded | LPCVD, about 0.1 um (p.4 and supporting text) | low |
| N k--007 | 0.3 | Table I; the text of the same page says 0.4 to 0.7 | low |
| A k--022, 023 | measured, substrate not given | inputs chosen for a device model "based on" the tests on four substrates | low |
| A k--024 | epitaxial | Si-doped (1e19 cm-3), homoepitaxial on AlN | low |
| A C--022 to 034, e_piezo--007 to 009 | c-axis film | source says only "thin film" | low |

## 5. Rights decisions before publication

- **NSRDS:** M k--001, 002 (NSRDS-NBS 16). Hidnert and NBS Monograph 29 (curve, 13 points) are not in that series.
- **Compilations:** A rho--003, 004 (Ioffe); the literature tables of Urban (37 A rows), Gong (23 M rows) and Ftouni (7 N rows). Citing the originals after reading them is safer.
- **Digitised figures:** Kalaswad (53 points, a complete data set), Ogi (22). No long curve is stored.
- **Licence N/A** for most sources; the Tsubouchi copy is marked as licensed to one university. Bracco (CC BY 4.0) and Gan (CC BY) are clear.

## 6. Not checked (not held)

- A: Dubois, Yarar, Belkerk (8 abstract rows), Ioffe (2). M: the Liu abstract (values confirmed in Gong Table II, uncertainties not). N alpha--007.
- All originals quoted by Urban, Gong, Ftouni, Nagakubo 2019, Berger and Tsubouchi.

## 7. Corrections applied (2026-12-26 14:09)

Each was checked against the paper first. 145 rows changed, no stored value changed. Row prefixes as in section 4.

Medium:
- A c--001, C_from_velocity--001, tcv--001: frequency 1.19e11 Hz, computed from Table I. **rho--002 left as it was**: its frequency was already N/A.
- A d_piezo--002: 5.6 degree, double-side interferometry, locator p.75.
- A C_T_coefficient--001 to 005: note "do not use", with the contradicting -115 ppm/K.
- A d_piezo--001, 005: note, too high for a clamped film. The upper error limit of Kurz (e33 1.95) would give 5.2 pm/V, so only --005 is above every error bar.
- A alpha--001, 002: note, not room-temperature values; temperature not stated.
- O E--003, 006, nu--003, 006: published value kept, corrected value of Bracco Table I in the note.
- O c--001, c--004 to 014: note on what the uncertainty covers, and the 1 % index error.
- O c--003: note, reading only; +- 150 m/s from the thickness.
- M E_reduced--001 to 027: uncertainty is now the plotted bar of each point, read from the figure image: 1.5 to 3.3 GPa. For --004 the marker hides the bar (below about 1 GPa).
- M rho--001 to 026: bar of each point, 560 to 880 kg/m3.
- N rho--001 to 010: note, fit error only; silicon substrate 2530 instead of 2330 kg/m3 in the same fits.

Low:
- A tcv--001: 190 to 300 K. Note added: the authors say their value may be too large.
- M C, E, G, nu from gong2024 (23 rows): adiabatic, with the place in the paper.
- O E--007 to 009, nu--007 to 009: locator p.11 Table I.
- O E--010, sigma_residual--001: nominal 1 um; about 0.7 um.
- N k--010: LPCVD, 0.11 um (the supporting text prints about 110 nm, and about 100 nm in the fabrication part).
- N k--007: note, 0.4 to 0.7 in the text.
- A k--022, 023: basis `evaluated` (it was `fitted`, not `measured` as section 4 says); four substrates named.
- A k--024: Si-doped, homoepitaxial on AlN.
- A C--022 to 034, e_piezo--007 to 009: "thin film; growth and texture not stated".
