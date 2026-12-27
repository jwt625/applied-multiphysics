# Audit of the silicon observation table (2026-12-26)

Checked: `materials/observations/silicon.csv` (377 rows, 56 named sets), its sources file and 19 curve files, against page images. Nothing in the tables or in `materials/silicon.yaml` was changed.
Calculations: `audit_silicon_transport.py`, `audit_silicon_index.py` (run commands in their first lines).

## Verdict

**The numbers are well transcribed: no wrong value, exponent or sign in any model coefficient read from a primary page.** Two stated uncertainties are swapped. The real problems are in the sets: one is wrong in its secondary source, one is misprinted in its own paper, and several are incomplete.

- **Do not use:** Arora 1982 holes (284 instead of about 461 cm2/Vs at 300 K), Klaassen 1992 unified model (incomplete, and one printed coefficient contradicts the paper's own figure).
- **Recommended for the solver:** Sproul-Green n_i, Masetti mobility, Becker field law, Nedeljkovic plasma dispersion (section 5).

## 1. Does each set reproduce its source?

| Set | Result |
|---|---|
| Sproul-Green n_i, Eq. 14 | yes: within 0.4 % of the five table values (stated 0.5 %) |
| Wasserab n_i, Eq. 13 | yes: 0.2 to 3.0 % from the same values (stated 3 %) |
| Klaassen 1991 n_i | usable only with the gap set stored under another name; then n_i(300 K) = 1.17e10 cm-3 |
| Bludau, O'Donnell-Chen gaps; Green N_C, N_V | consistent: 1.1240 and 1.1248 eV at 300 K; N_C, N_V and the Bludau gap give 1.08e10, Green's own value. Sources not read in full |
| Caughey-Thomas 1967, doping and field | yes: v_m/E_c gives the stated 1375 and 487 cm2/Vs. The hole doping fit is 27 % below Thurber at 1e17 and 40 % at 1e18 cm-3; Thurber (p.26) also calls it a poor fit |
| Masetti As, P, B | yes: As is below P by 6.3 % at 1e19 and 34 % at 4e21 relative to As (stated 6 and 32 %); boron equals Fig. 5 |
| Thurber B; Thurber P | yes; P agrees with Masetti within 8 % to 1e19. The P polynomial collapses above 1e20 (zero at 5e20) |
| Klaassen 1992 unified | **no**, see section 2 |
| Arora electrons / holes | plausible (1339) / **no** |
| MINIMOS 6 mobility | 300 K only: four temperature exponents of the thesis table are missing |
| Scharf global fits | yes: electrons within 2 % of the fits per temperature; hole mu_0 is 10 % off at 233 K. The hole law has no saturation: 1.19e7 cm/s and rising at 1e5 V/cm. Never use above 5e4 V/cm |
| Scharf per temperature, holes | incomplete: b, c, E_0 columns not stored |
| Becker <100> | set complete; values match the page (no tabulated velocities to test against). <111> stores only beta |
| Richter, Niewelt Auger | Niewelt: 2.06e-30 against 2.11e-30 cm6/s (stated 2 %). Richter: 1.57e-30 at 1e16 cm-3, near Sinton's 1.66e-30. Both lack B_rel, a function in another paper; Richter also needs n_i,eff |
| Impact ionisation, six sets | the three refitted ones agree within 5 % for electrons at 3e5 to 4e5 V/cm. At 2e5 V/cm Okuto is 1.5 times lower for electrons and about 10 times lower for holes |
| Nedeljkovic, Soref-Bennett | coefficients match; Soref-Bennett gives the review's worked value, -1.66e-3 at 5e17 cm-3. Nedeljkovic not compared with its plots |
| Frey index fit | yes for the index (within 5e-6); no for Table 4 of dn/dT, see section 3 |
| Okada-Tokumaru expansion | transcription right; 1.9 % below Swenson at 300 K, 0.3 % at 600 K |

## 2. The two sets that fail

**Klaassen 1992.** The page prints r5 = -0.01552, as stored. With it F(0.1) is 4.35, 3.50, 2.66 for the three mass ratios; the fitted curves in Fig. 3 show about 7.1, 4.9, 3.2. The figure needs r5 between -0.71 and -0.77 (our reading, about 3 % error), so the printed value is probably a misprint. No citable corrected value was found. Effect: minority electrons at 1e19 cm-3 come out 188 instead of about 220 cm2/Vs in Fig. 6 (about 208 with the figure-derived r5; the remainder is unexplained). Majority mobility is not affected. The set also lacks Table 1 (p.954) and the constants 1.36e20 (Eq. 8) and 3.97e13 (Eq. A3).

**Arora holes.** The course page prints T^-2.33 for both carriers. For holes that gives 284 cm2/Vs, against 470 in Masetti and a stated accuracy of 13 %. With T^-2.23 the term is 407 and the total 461. The exponent -2.23 is inferred here; confirm in the paper before use.

## 3. The collector's claims

- **n_i 1.00e10 against 9.65e9: confirmed, and visible in the 1991 paper itself.** Its lightest wafer (1.4e14 cm-3) gives 9.72(40)e9, the others 9.94e9 to 1.04e10; 1.00e10 is their weighted mean without narrowing. The gap equals 1.8 meV. So: 1.00e10 with no narrowing model; 9.65e9 only with Schenk 1998; 1.17e10 with Klaassen's mobility. The stored Slotboom and del Alamo narrowing sets are the uncorrected ones: Klaassen 1991 p.39 says they rest on other mobilities and other n_i, so none of the three n_i values pairs with them.
- **Masetti boron from Thurber: confirmed.** Page 767 says five values were taken from its reference 13. That is the 1980 journal paper (J. Electrochem. Soc. 127, 2291), not the 1981 NBS report; the numbers are the same.
- **Electron exponent 2 against about 1: both are right as printed, and not interchangeable.** The 1967 law is 37 % faster at 5e3 and 42 % at 1e4 V/cm than Becker. Becker and Scharf agree within 1 %, but come from the same laboratory. Exponent, mu_0 and v_sat move together.
- **Frey dn/dT: confirmed, and larger at short wavelength:** the fit is 11, 7, 6, 5 % below Table 4 at 1.1, 1.2, 1.3, 1.5 um (295 K). The mean slope of Table 2 between 250 and 295 K equals the fit, and Table 4 is 3 to 8 % above it. Table 2 follows the fit to 5e-6, so it is probably fit output and not independent proof. Use the fit: 1.765e-4 at 1.55 um, against 1.80e-4 (Komma, secondary) and 1.82e-4 (Li).

## 4. Default index, 1.2 to 1.55 um

**Partly confirmed.** "0.003 to 0.006 below" holds for the raw numbers near 1.2 um. The library converts Li from air to vacuum (+0.001), and the sources are at 293, 295 and 300 K. On one basis (vacuum, 293 K, moved with the Frey slope) the default is 0.003 to 0.0045 below Frey, 0.001 to 0.004 below Schinke, and within 0.001 of Green 2008 at 1.20 to 1.31 um. Whether Schinke and Green are air or vacuum values is not stated in the database.

| Wavelength, um | Default (vacuum) | minus Frey | minus Schinke | minus Green 2008 |
|---|---|---|---|---|
| 1.20 | 3.5177 | -0.0045 | -0.0040 | -0.0010 |
| 1.25 | 3.5097 | -0.0038 | -0.0030 | -0.0001 |
| 1.30 | 3.5026 | -0.0032 | -0.0021 | +0.0008 |
| 1.31 | 3.5012 | -0.0031 | -0.0014 | +0.0005 |
| 1.40 | 3.4906 | -0.0024 | -0.0021 | +0.0018 |
| 1.55 | 3.4766 | -0.0018 | N/A | N/A |

Li states +-0.002, Frey about +-0.0001 (1.5 um). Frey is the only one of these read in the primary and measured in vacuum.

**Wire group index near 1.27 um (estimate, no new mode run):** Frey instead of Li adds about +0.017 (+0.4 %): 0.003 from the index and 0.014 from its slope (-0.155 against -0.144 per um). It uses the sensitivity in the Dulkeith RESULT.md. TE at 1270 nm would go from +0.51 to about +0.9 % error (still a pass); at 1550 nm +0.15 %, from +1.60 to about +1.75 %. 1485 nm stays a miss. No verdict changes.

## 5. Recommended defaults, 300 K

| Kind | Set | Valid range |
|---|---|---|
| Intrinsic density | Sproul-Green Eq. 14, no band-gap narrowing | 275 to 375 K; measured on p-type up to 3.6e16 cm-3. Alternative: 9.65e9 with Schenk narrowing, once implemented |
| Low-field mobility | Masetti: phosphorus or arsenic for electrons, boron for holes | 300 K only; carrier density 1e13 to 5e21 (P), 4e21 (As), 1.2e21 (B) cm-3. Majority carriers: at 1e19 the minority value is about 2 times higher (Klaassen Fig. 6) |
| Field mobility | Becker <100>: beta 0.992 (electrons), 1.181 (holes), v_sat 1.054e7 and 9.40e6 cm/s, with mu_0 replaced by Masetti | measured 2e3 to 2e4 V/cm, 243 to 323 K, high-ohmic silicon. Higher fields and doped silicon are extrapolation, but bounded by v_sat |
| Plasma dispersion | Nedeljkovic, rows 1.30 and 1.55 um | those wavelengths only; do not interpolate |

They fit together: Masetti's undoped limits (1414 and 470.5) are within 2 % of Becker's mu_0 (1440 and 474). In heavily doped regions the missing narrowing matters far more than the 3.5 % choice of n_i: the stored apparent sets give 50 to 83 meV at 1e19 cm-3.

## 6. Sources with limits on reproduction

The NIST terms: "None of our SRD may be reproduced, stored in a retrieval system or transmitted ... without prior permission" (https://www.nist.gov/srd/public-law). The Journal of Physical and Chemical Reference Data reprints are served from the same NIST service (srd.nist.gov). Whether single numbers are covered is a legal question not settled here. Thurber 1981 is an NBS Special Publication, not Standard Reference Data.

| Source | Observation rows | In `silicon.yaml` today | Openly citable replacement |
|---|---|---|---|
| Li 1980 | 6 (n 007-009, dndT 006-007, eps_r 002) | **default n (33 values) and dndT (34 values)**; Eq. 22; eps_r alternative | Frey 2006, 1.1 to 5.6 um, 20 to 300 K. Beyond 5.6 um: the Salzberg-Villa fit already stored (CC0) |
| Ho 1972 | 1 (k 003) | **default k (14 values)** | Glassbrenner and Slack 1964, Table I (5 % higher at 300 K) |
| JANAF 1998 | 1 (cp 003) | **default cp (8 values)** | below 300 K: Flubacher et al., Phil. Mag. 4, 273 (1959), 10.1080/14786435908233340, not read. Above 300 K: Dennison, cited by Shanks 1963 (10.1103/PhysRev.130.1743), not located |
| Desai 1986 | 2 (cp 001-002) | none | as for JANAF |
| Swenson 1983 | 2 (alpha 003-004) | **default alpha (15 values)** | Middelmann 2015 to 293.15 K; Okada-Tokumaru 1984 above 300 K (1.9 % step at 300 K) |

The 12 observation rows are single key values. The larger exposure is the four default tables in `silicon.yaml`.

## 7. Errors and exact corrections

Severity: high = a solver would get a wrong result; medium = misleading; low = record keeping. Ids without the prefix `silicon--`.

| Severity | Rows | Problem | Correction |
|---|---|---|---|
| high | mu_p_arora_1, _2_cm, _N_ref (001) | exponent -2.33 gives 284 cm2/Vs | mark the set unusable; in `conditions` write T^-2.23 only after reading the paper |
| high | mu_klaassen_r5--001 | matches the page, contradicts Fig. 3 | keep the value; note "printed value does not reproduce Fig. 3, which needs about -0.74; do not use" |
| high | klaassen-1992-unified (21 rows) | incomplete | add Table 1 (p.954): As 1417, 52.2, 43.4, 9.68e16, 3.43e20, 0.68, 2.0; P 1414, 68.5, 56.1, 9.20e16, 3.41e20, 0.711, 1.98; B 470.5, 44.9, 29.0, 2.23e17, 6.10e20, 0.719, 2.0; and 1.36e20 (Eq. 8), 3.97e13 (Eq. A3). Boron here uses mu_min + (mu_max - mu_min)/(...), not Masetti's exponential form |
| medium | dE_g_* 001 and 002 | uncorrected narrowing, no matching n_i in the table | note "not to be combined with n_i 001, 006, 007, 008 or with klaassen-1991-tuned"; add the unified fit of Klaassen, Slotboom, de Graaff, Solid-State Electron. 35, 125 (1992) when read |
| medium | klaassen-1991-tuned, gap-varshni-klaassen | n_i needs the gap rows but has another set_id | name the gap set in the note of n_i_C--001 |
| medium | becker-2011-n-111, -p-111 | only beta is in the set | repeat the shared mu_0, v_sat and exponents under these set ids |
| medium | all 16 Becker rows | field range missing | add "2e3 to 2e4 V/cm" to `conditions` |
| medium | mu_p_0--006 | hole fit without b, c, E_0 | add the three columns of Table 2 as curves |
| medium | both Scharf hole sets | no saturation above the measured field | note "not above 5e4 V/cm"; also note that the table gives no exponent for c |
| medium | minimos6-n, -p | temperature exponents missing | add gamma_1 -0.45, gamma_2 -0.15, gamma_3 3.2, gamma_4 0.065 (Table 3.22), or drop the lattice exponent |
| medium | mu_n_rational_* (14 rows) | no density limit | note "not above 1e20 cm^-3; the polynomial falls to zero by 5e20" |
| medium | richter-2012, niewelt-2022 | B_rel is not in the set | say so in the notes, with its reference |
| medium | dndT--001 to 003 | Table 4 disagrees with Table 2 and the fit of the same paper | note "3 to 8 % above the slope of Table 2; use the fit" |
| low | mu_p_N_r--002 and --003 | uncertainties swapped | --002 (300 K): 1e+22; --003 (296.15 K): 9e+21 |
| low | n_i--003, 004, 005 | marked primary_read; Table II takes them from Green 1990 | read_status `secondary` |
| low | n_i_prefactor, _T_exponent, _activation_T 002 | the "3 percent" is said of the 275 to 375 K data of this paper | replace the note: "describes the 1991 data within 3 percent; fitted to 500 to 1000 K conductivity data; estimated 20 percent uncertainty near 300 K" |
| low | masetti-1983-boron | origin | five values from Thurber et al., J. Electrochem. Soc. 127, 2291 (1980); same numbers as the 1981 report |
| low | mu_n_T_exponent--001, mu_p_T_exponent--001, n_i_C--001, gap set | 250 to 400 K is stated only for the narrowing | T_K `N/A`; the mobility figures span 200 to 500 K |
| low | k--001 | the 1681 K value is above the highest measured point, 1577 K | add to the note |
| low | dndT--005 | "about 6 percent" was for 1.3 um | "about 5 percent" (1.5 um) |

## 8. Not checked

- Primary papers behind the 93 secondary and 12 abstract rows. Bludau, O'Donnell-Chen, Dziewior, Misiakos, Altermatt, Green 1990 and Komma: no saved page was compared, only consistency.
- Nedeljkovic against its plotted curves; Becker and Scharf against raw transients; Richter against lifetime curves; the impact-ionisation sets against measured gain.
- The Slack 1964 origin of the heavily doped k rows; the sample temperature in Krupka and Cuffe.
- The group-index effect by a new mode run.
- Whether Schinke and Green give air or vacuum index.
