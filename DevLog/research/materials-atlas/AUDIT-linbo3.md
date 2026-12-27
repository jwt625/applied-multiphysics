# Audit: lithium niobate observations (2026-12-26)

Checked: `materials/observations/linbo3-congruent.csv` (459 rows), its sources file and curves. Calculations: `audit_linbo3.py` in this folder. Table and YAML were not edited.

**Result: numbers pass, labels do not all pass.** 421 of 459 rows were compared with a page image or the source text; no wrong value was found. Errors are in attribution, basis and conditions: 0 high, 5 medium groups, 11 low groups. No random sample was drawn (no seed), because almost all rows were read.

## 1. r33

**Film values (26.1, 26.9, 27.3 at 1550 nm; 29.7 pm/V in the O-band) are partly circular.** Each comes from the drive voltage of a device and a simulated field-optical overlap. An error in overlap, gap or film geometry goes straight into r33, so these values cannot test a modulator simulation of the same kind.

| Source | How r33 was obtained | Index definition |
|---|---|---|
| Chelladurai 2025, 26.9 +- 0.9 | plasmonic slot, sidebands give Vpi; overlap from mode and field simulation, nominal geometry, permittivity 27/45 from literature; then angle fit | n_e^3 |
| Li 2022, 27.3 and 26.1 +- 0.4 | Vpi of a 5 mm waveguide, 200 kHz; simulated overlap 0.53 | n_e^4 / n_eff |
| Zdravkovic 2026, 29.7 | r33 free in a modulator fit; simulated overlap and n_eff; wavelength about 1.308 um (Fig. 2a) | n_e^4 / n_eff |

- The stated +-0.9 is the fit error only. The same fit gives r13 + 2 r42 = 28.9 +- 2.0 pm/V; bulk clamped values scaled to 1550 nm give about 39. The method therefore has an unexplained off-axis bias; its effect on r33 is unknown.
- Bulk values (Ueki, Nakano, Andrushchak, Anderson, Takizawa) use an interferometer and a known crystal shape: direct.

**30.8 pm/V is clamped (Turner 1966, quoted by Weis and Gaylord), at 633 nm.**

**Change with wavelength.** An open primary source not in the table has it: K. Takizawa, final report KAKENHI 19560038 (2010), https://kaken.nii.ac.jp/en/file/KAKENHI-PROJECT-19560038/19560038seika.pdf, the same work as Yonekura 2008. Bulk congruent, constant stress, read from Figs. 3 to 6 (about +-0.1 pm/V):

| pm/V | 633 nm | 1550 nm | 3390 nm | 1550/633 |
|---|---|---|---|---|
| r33 | 30.9 | 28.6 | 27.6 | 0.925 |
| r13 | 9.7 | 8.3 | 8.0 | 0.86 |
| r22 | 6.55 | 5.1 | 4.9 | 0.78 |
| r51 | 32.2 | 29.0 | N/A | 0.90 |

- Miller's rule gives only -3 % for r33; measured is -7.5 %. Turner's clamped pair (30.8 to 28 at 3390 nm, 0.909) supports the measurement (0.893).
- The report's Table 2 gives r33 = 30.52 +- 0.03 at 633 nm against 30.9 in its figure. The gap is about as large as the length change of the crystal (0.3), but the report states on p.3 that its values exclude it (corrected 2026-12-26); not resolved. Unclamped r33 at 1550 nm is thus 28.2 to 28.6.
- Unclamped minus clamped, from photoelastic and piezoelectric values: 0.1 to 0.8 pm/V.
- Clamped at 1550 nm: 28.5 (Turner), 26.6 (Kaminow 1980, 28.8 at 633 nm), 29.0 (Turner 3390 nm scaled back), 27.5 to 28.5 (Takizawa minus the difference).

**Defensible range, 1550 nm film (judgement, not a statistical interval):** GHz 26.6 to 29.0, central 28.0; low frequency 27 to 29, central 28.4. A bonded film is partly clamped; the difference is below 1 pm/V.

| r33 (pm/V) | 26.1 | 26.6 | 26.9 | 28.0 | 28.5 | 29.0 |
|---|---|---|---|---|---|---|
| Vpi L against r33 = 30.8 | +18.0 % | +15.8 % | +14.5 % | +10.0 % | +8.1 % | +6.2 % |

Any correct 1550 nm value raises simulated Vpi L. r33 does not explain a simulation that already needs too much voltage.

## 2. Permittivity and loss

- Clamped 44.3 / 27.9 is supported at GHz: Robertson 43.4-44.7 / 25.6-26.5, Lee 41.5-43.3 / 27.9-28.7. Range about 43-46 / 26-28.5. Unclamped 85.2 / 28.7 is supported.
- **No independent film permittivity exists in the table.** Film 27 / 45 is a literature mean put into a model that then agrees with the device. Ogi's 45.05 / 26.2 is also an average.
- **Weis and Gaylord Table 1 reference numbers are shifted.** Ogi 2002 and Bouchy 2022 independently give 44.0 / 29.0 as Warner and 44.3 / 27.9 as Smith and Welsh. Row [23] is therefore Smith and Welsh, row [22] Warner, row [25] Teague, row [26] Yamada; row [24] is probably Savage (inferred). The collector's suspicion about [25] and [26] is right, and the fault is wider.
- **Loss tangent 0.004 or 0.008: not decided.** Both cite Lee 2001 (90 to 147 GHz), which is not open. The Kharel device does not decide: its limit of 0.007 dB/cm/GHz allows both. Neither should be a default without that frequency range.

## 3. Elastic, piezoelectric, signs

Hydrostatic d_h = d33 + 2 d31 calculated from each set, against 6.31 +- 0.014 pC/N measured (Weis p.198):

| Set | C33 | C13 | e33 | d_h |
|---|---|---|---|---|
| Warner 1967 (default) | 245 | 75 | 1.3 | 4.00 |
| Smith and Welsh 1971 | 242.4 | 75.2 | 1.33 | 4.31 |
| Ogi 2002 | 235.2 | 67.67 | 1.72 | 6.09 |
| Kovacs 1990 | 227.9 | 65.13 | 1.77 | 6.40 |
| Kushibiki 1999 | 234 | 68 | 1.89 | 6.62 |

- The doubt about C33, C13 and e33 is justified. Replace C and e together, never singly.
- r51 = 28 is doubtful: Kaminow 1980 has 18.2 (fringing fields corrected), Andrushchak 18.6, Jazbinsek 18.
- p14 and p41 are negative with IRE 1949 axes (C14 > 0, d22 > 0). With Andrushchak's numbers this gives clamped r51 = 18.7 (printed 18.6); positive p41 would give 27.4. The Mys 2015 set has the opposite signs and must not be mixed in. Unsigned Weis rows are magnitudes only.
- The default file mixes sets: C and e are Warner, permittivity is Smith and Welsh. The Kaminow 1980 and unclamped Pockels alternatives are composites of rows; Turner's row is one set.

## 4. Index fit left out by the collector

arXiv 2504.12752, Eq. 3: the paper's equation is at fault, not the collector's units. The printed leading 1 is counted twice. As printed, 633 nm gives 2.497 / 2.427; without it 2.288 / 2.212 (expected 2.287 / 2.203). It can be entered with this note.

## Use in simulation

| Default | Now | Proposed |
|---|---|---|
| r33, 1550 nm | 30.8 | 28.0 +- 1.5, "derived: bulk clamped scaled by measured dispersion". Keep 30.8 for 633 nm; film values as alternatives |
| r13, r22 at 1550 nm | 8.6, 3.4 | 7.4, 2.7 (same scaling, derived) |
| r51 | 28 | 18.2 at 633 nm; 16.4 at 1550 nm (derived) |
| C (GPa) | Warner | Ogi: C11 199.5, C12 55.27, C13 67.67, C14 8.7, C33 235.2, C44 59.48 |
| e (C/m2) | Warner | Ogi: e15 3.65, e22 2.39, e31 0.31, e33 1.72 |
| Permittivity | 44.3 / 27.9 | keep; correct the attribution. Use 45.05 / 26.2 where strict consistency with Ogi matters |
| Loss tangent | none | set no default |

## Exact corrections

Prefix of every id: `linbo3-congruent--`.

| Severity | Rows | Correction |
|---|---|---|
| medium | eps_r--001 to 004 | note: original is Smith and Welsh 1971, not Warner (by Ogi Table III, Bouchy Table 4) |
| medium | eps_r--005 to 008 | note: original is Warner 1967, not Savage |
| medium | eps_r--009 to 016 | 84.6/28.6: probably Savage 1966 (inferred). 43.9/23.7: Teague 1975. 84.1/28.1/46.5/27.3: Yamada. Assign by value |
| medium | r_eo--024 to 027, 031, 032 | note: simulated overlap, n_e^3, nominal geometry; 0.9 is fit error only; r13 + 2 r42 inconsistent with bulk |
| medium | r_eo--033, 034 | basis measured to evaluated; note simulated overlap 0.53 and n_e^4/n_eff |
| medium | r_eo--036, 037 | wavelength_um about 1.308 (Fig. 2a); note simulated overlap and n_eff |
| medium | YAML r_eo, C, e_piezo, eps_r locator | see "Use in simulation"; eps_r locator is Smith and Welsh |
| low | r_eo--028 to 030 | frequency about 1e7 Hz (stated by the quoting paper) |
| low | r_eo--035 | primary data now reachable in the Takizawa report |
| low | r_eo--054 to 057 | original: Kaminow and Johnston 1967, 10.1103/PhysRev.160.519; by title a source analysis, so "measured" is not shown |
| low | r_eo--068 to 071 | frequency_Hz 1000 (stated) |
| low | r_eo--082 to 085 | values match the usual unclamped set; condition not stated in the source |
| low | p_pe rows of Weis Table 7, p13 and p33 | note where missing: measured p13 and p33 include a secondary effect (0.043, 0.154) |
| low | p_pe--068 to 075 | sign resolved: opposite axis sense to IRE 1949 |
| low | tan_delta--003, 004 | original covers 90 to 147 GHz; keep both, unresolved |
| low | dndT--001 | value at 300 K is 0; -1.69e-21 is rounding noise |
| low | dndT--001 to 004 | "congruent" conflicts with the YAML ("composition not stated"); check the paper |
| low | YAML C note | a 180 degree turn about z flips C14, e22, d22, r22, p14, p41, but not e15 |
| add | new rows | Takizawa Figs. 3 to 6 and Table 2; the index fit of section 4 |

## Not checked

- Against the source: dndT and alpha of Moretti (5 rows), Zelmon (2), Yao (6), and the literature points behind eps_r--019 to 043 (25). Bashir conductivity curves: end points and minimum only.
- Originals not read: Turner 1966, Kaminow 1980, Warner 1967, Smith and Welsh 1971, Jazbinsek and Zgonik 2002, Lee 2001, Yonekura 2008 (abstract only), Kushibiki 1999, Kovacs 1990.
- To settle the rest, in this order: Lee 2001 (10.1063/1.1399305), Yonekura 2008 (10.1143/JJAP.47.5503), Jazbinsek and Zgonik 2002 (10.1007/s003400200818), Kaminow 1980 (J. Appl. Phys. 51, 4379), Warner 1967.
