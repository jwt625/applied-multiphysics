# Silicon draft: checks and effect (2026-12-26)

Draft: `drafts/silicon.yaml`. Script: `draft_silicon_effect.ts` (modes `models`, `cases <scratch> [ids]`, `compare <scratch>`). `materials/` is unchanged. The draft passes `packages/materials/scripts/validate.ts` (37 files, 0 issues). Observation rows are cited in the draft.

## Proposed defaults
| Item | Default | Valid range | Alternative |
|---|---|---|---|
| n_i | Sproul-Green, no band-gap narrowing (warned) | 275-375 K | Wasserab, 300-1000 K |
| Low-field mobility | Masetti, sets P, As, B, majority carriers | 300 K, 1e14-1.2e21 cm^-3 | Caughey-Thomas, 1e14-1e20 cm^-3 |
| Field law | Becker, <100>, mu_0 from Masetti | 300 K, 2e3-2e4 V/cm; beyond needs `extrapolate` and is flagged | Caughey-Thomas, 4e3-1e5 V/cm; Scharf, electrons, 5e3-5e4 V/cm |
| Plasma dispersion | Nedeljkovic, 1.30 and 1.55 um only | electrons to 4e19, holes to 1e20 cm^-3 | Soref-Bennett |
| n, dndT | Frey, vacuum | 1.1-5.6 um, 20-300 K | Li table (present default), Li Eq. 22, Salzberg-Villa-Tatian |
| k | Glassbrenner-Slack | 200-800 K | none |
| alpha | Middelmann, then Okada Eq. 5 nodes | 198-293 K, 300-1500 K | none |

**Left empty.** Lifetimes (N/A, with reason); Auger (set incomplete); narrowing, minority mobility; mobility away from 300 K; n above 300 K. cp keeps the JANAF values: the rows hold no replacement.

**Permittivity.** The rows support 11.665 at 300 K (Krupka, 6.6-11.5 GHz, error about 0.1 %) and 11.66 at 293 K (optical long-wave limit). The 11.7 in SC-01 is 0.30 % high, outside that error; the effect on its peak field is about 0.15 % (eps^-1/2 estimate, SC-01 not run). Use as a static value is an assumption.

## Model against paper
| Quantity | Difference | Paper value from |
|---|---|---|
| n_i at 275, 300, 325, 350, 375 K | -0.14, +0.37, -0.36, +0.19, -0.03 % | Sproul-Green Table II |
| n_i Wasserab, 300, 350 K | +2.24, +0.66 % (stated 3 %) | same |
| Masetti P/As mobility ratio, 1e19 and 4e21 | 1.062, 1.336 against stated 1.06, 1.32 (second is outside the stored range) | p. 766 |
| Masetti boron, 1e19, 1e20 | -0.7, +0.2 % | Fig. 5, our reading |
| Caughey-Thomas doping, 1e17, 1e18 | electrons -3.6, -0.7 %; holes +2.0, -3.6 % | Figs. 1, 2, our reading |
| Becker velocity | only mu_0 and v_sat limits reproduced; electrons within 0.01 % of Scharf at 5e3 and 2e4 V/cm | same laboratory, so not independent; holes have no check |
| Caughey-Thomas field, 4e3 V/cm | electrons +0.4 %, holes -4.9 % | Fig. 3, our reading |
| Nedeljkovic 1.55 um, holes 1e17 | dn -0.15 %, absorption +0.07 % | Table 2 |
| Nedeljkovic 1.55 um, electrons 3.2e17 | dn -1.8 % | Fig. 5, our reading |
| Nedeljkovic 1.30 um | dn, electrons 3.2e17: -5.8 %; **holes 5e17: -11.7 %** | Figs. 5, 6, our reading |
| Soref-Bennett 1.55 um, both 5e17 | +0.4 % | Reed 2010 p. 519 |
| Frey n at 1.1, 1.3, 1.5, 2 um, 295 K | under 0.01 % | Frey Table 2 |

A hand reading of Fig. 6 at 1.55 um, holes 5e17, is also about 15 % above the fit. Expect 10 to 15 % on the hole index term near 5e17.

## Property change, draft against present
| Property | Change |
|---|---|
| n, 293 K, at 1.25, 1.31, 1.55, 2, 4 um | +0.11, +0.09, +0.05, +0.04, +0.05 % |
| dndT, same points | -5.7, -5.1, -3.2, -0.8, +2.1 % |
| k at 250, 298, 350, 400, 500, 600 K | +2.1, +5.5, +6.0, +6.2, +5.0, +3.4 % |
| alpha at 250, 298, 350, 400, 500, 600 K | +0.1, -1.4, -1.7, -1.2, -0.4, -0.3 % |
| cp, eps_r, rho, E, nu | 0 |

## Case change
Run with a temporary copy of the materials folder; each run under 40 s, peak 1.64 GB.

| Case | Change | Verdict |
|---|---|---|
| MEAS-001, as written (Li slope with Frey n) | group index: TM +0.12 to +0.20 %; TE at most +0.08 % | unchanged (`ng_TE_1485` fails before and after) |
| MEAS-001, slope also from Frey | TE +0.12 to +0.46 %, TM +0.30 to +0.49 % | unchanged |
| PK-01 via stress | cu_srr, si_srr_2a +0.23 %, rim_ur -1.05 % | **pass -> fail** |
| PK-04 interposer line | 0 | pass |
| PK-05 interposer thermal | dT_mean -5.18 % | pass |
| PK-06 die warpage | w_curv +0.32 % | **pass -> fail** |
| PK-08 bump array | R_bump -1.75 %, heat +1.78 % | **pass -> fail** |
| PK-10 waveguide heater | dT_heater -0.13 % | pass |

The three failures compare with closed forms or bounds computed from the old alpha (2.60098e-6 1/K) or k (149.038 W/(m K)), recorded in the case files. Regenerated references should pass; that was not tested.

- Library users: `tsv-stress-axisym` (PK-01), `tsv-stress-3d` (PK-02), `cpw-si-interposer` (PK-04), `interposer-thermal-3d` (PK-05), `die-warpage-3d` (PK-06), `bump-array-thermal` (PK-08), `waveguide-heater-3d` (PK-10), MEAS-001, MEAS-004.
- Skipped: PK-02 (near-duplicate of PK-01); MEAS-004 (takes only unchanged values from the library).
- Copied old numbers, not library references: `sims/waveguide-heater-to.yaml` (k, n, dndT; PK-11, and the 2D phase part of PK-10) and `sims/hybrid-bond-pad.yaml` (alpha). They do not see the draft. PK-11 was not run.

## To do with activation
- n now needs a temperature: a call without T, or above 300 K, gives no value. The present table gives its 293 K value.
- Seven tests pass with the present file and fail with the draft: `library.test.ts` (3), `models.test.ts` (1, expects no models yet), `photonics-packaging.test.ts` (2), `fx3-engine.test.ts` (1). `validation/modes2/gates.ts` also reads n without T (read, not run).
- Regenerate PK-01, PK-02, PK-06, PK-08 references; `validation/pkg/common_pkg.py` holds the old alpha and k.

## What the models block cannot express
- One doping range serves all sets of a law, so 1.2e21 cm^-3 (boron) also caps P (5e21) and As (4e21). Field ranges are likewise shared by both carriers.
- T only gates a law: Becker's temperature exponents do not fit.
- Masetti uses carrier density; the law takes total doping.
- No law for the Scharf hole form, the Thurber phosphorus polynomial, Auger, narrowing or minority mobility. Property fits lack the Okada form, so alpha is a table.

## Rights
Open: cp (JANAF); the Li 1980 table, Eq. 22 coefficients and permittivity alternative. MEAS-001 must leave `li1980_eq22` before the Li entries can go. Whether single numbers are covered is a legal question, not settled here.

## Not checked
Becker's paper itself (not held locally); hole velocity; the Scharf alternative through `getModel`; Nedeljkovic absorption at 1.30 um; Soref-Bennett at 1.30 um; PK-02, PK-11 and SC-01 runs.
