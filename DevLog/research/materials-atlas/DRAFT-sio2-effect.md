# Draft silicon dioxide values: corrections and effect (2026-12-26)

Drafts: `drafts/sio2-thermal-oxide.yaml`, `drafts/fused-silica.yaml` (not active). Script: `draft_sio2_effect.py`. Basis: `AUDIT-sio2.md`.

## 1. Table corrections

All 19 rows of the error table are applied, each checked first against the local copy of its source. 67 of 254 rows changed; one value: photoelastic p11 at 550 nm, 0.090 to 0.092 (Jog 1957, Table II, p.106). No unit, curve, component or form changed. The present materials files and `sims/` contain no silica photoelastic constant, so the wrong number was used nowhere.

Where this differs from the audit:
- Waxler index at 20 C: "quoted" is not a basis in `FORMAT.md`. The basis stays `measured` (by Malitson); the row is now `secondary` and names both papers.
- Error bars behind the 0.02 reading errors are not uniformly 0.1 to 0.2: thermal oxide 0.11 to 0.21, CVD oxide (Kading) 0.05 to 0.33, LPCVD oxide (Goodson) 0.08 to 0.19. The notes give these.
- The sputtered-film conductivity 0.12 is now `sio2-pecvd-teos--k_eff--019`, because an id must contain its property; `k--012` is retired.
- Rego 2023 does not restate that its index is relative to vacuum; this follows from the measurement method, and the notes say so.
- Fibre photoelastic rows: core and cladding confirmed in the abstract only.

## 2. Draft defaults that change

| Property | Present | Draft | Range |
|---|---|---|---|
| Thermal oxide n, 1.55 um (vacuum) | 1.4444 | 1.4502 (bulk x 1.004, 0.21 to 1.65 um) | +-0.4 %, includes bulk; ratio from an abstract, films up to 350 nm |
| Thermal oxide k, W/(m K) | 1.38 (bulk) | 1.36 inside the film, 0.3 um and thicker | +-0.15 |
| same, 0.019 to 0.14 um | none | 1.18 (alternative `thin_below_150nm`) | +-0.15 |
| Thermal oxide eps_r | 3.9, frequency not stated | 3.88 at 1 MHz; 3.83 at 36 GHz (bulk) as alternative | not stated; +-0.012 |
| Thermal oxide E, GPa / nu | 73 / 0.16 | 72.2 / 0.17 | +-2.5 / not stated |
| Thermal oxide density, kg/m3 | N/A | 2200 | 2200 to 2250 |
| Fused silica eps_r | 3.75 at 100 MHz | 3.83 at 36 GHz; 3.75 kept as alternative | +-0.012 |
| Fused silica tan delta | N/A | 3.9e-4 at 36 GHz; 1.4e-3 at 144 GHz as alternative | 2.6e-4 to 5.2e-4 |

Expansion of thermal oxide stays 0.5 ppm/K (bulk value, public rows 0.48 to 0.57). The old index and conductivity stay as `malitson_bulk` and `bulk_corning`. Deposited oxide: no file and no default. The effective conductivity 1.27 is only an input of the derivation.

**Boundary resistance.** `FORMAT.md` has interface records, but writing them was outside this task. Proposed rows for `interfaces/` (all Kading 1994, checked with the table checker in a copy):

| Pair | Process | R_th_boundary, m2 K/W | Page |
|---|---|---|---|
| silicon / thermal oxide | oxidation at 850 C | 0..8e-9 (upper limit) | 1631 |
| gold / thermal oxide, chromium between | evaporated | 8e-9 | 1630 |
| gold / thermal oxide | sputtered, no chromium | 4.3e-8 | 1630 |

The two gold values are intercepts of resistance against thickness; they include the silicon side.

## 3. Effect

Changes above 0.1 % (optics) or 1 % (others), and all changed verdicts:

| Case (simulation) | Result | Present | Draft | Change | Verdict |
|---|---|---|---|---|---|
| WO-89 (sin-strip) | group index | 1.94981 | 1.94762 | -0.11 % | not gated |
| MEAS-001, TM, 1250 / 1300 / 1350 nm | group index | 5.0334 / 5.0482 / 5.0079 | 5.0260 / 5.0391 / 4.9971 | -0.15 / -0.18 / -0.22 % | pass, unchanged |
| MEAS-001, TM, 1480 / 1510 nm | group index | 4.4660 / 4.2397 | 4.4548 / 4.2299 | -0.25 / -0.23 % | not gated |
| PK-09 (hybrid-bond-pad) | rim height, wide pad | -0.2901 | -0.2962 | +2.1 % | **pass to fail** |
| PK-09 | rim height | -0.2917 | -0.2971 | +1.9 % | not gated |
| PK-10 (waveguide-heater-3d) | heater rise, K | 23.50 | 23.84 | +1.4 % | pass, unchanged |
| PK-10 | phase shift | 0.2161 | 0.2192 | +1.4 % | not gated |
| WO-82, WO-83 (tfln-rib-air, -oxide) | group index, fine mesh | 2.290849, 2.265028 | 2.290853, 2.265036 | below 0.001 % | **pass to fail** (limit 3e-6) |
| CP-43 (tfln-mzm-eo, 1.957 um) | whole case | pass | stops | N/A | **pass to error** |

- WO-82, WO-83, CP-43: they take the index slope from the library. The draft index ends at 1.65 um, where the film data end. With `alternative: malitson_bulk` named in the simulation, all three give the present results exactly.
- PK-09: the reference was computed with E 73 and nu 0.16; it must be computed again with the draft values.
- Below the limits: MEAS-002 (capacitance -0.5 %), MEAS-004 and WO-86 (no change; WO-86 types its own values).

**Numbers typed into the simulation, so the draft has no effect:** mmi-1x2-splitter (WO-72), ring-resonator-bus (WO-73), bragg-mirror-ports (WO-71), si-dc-supermodes (WO-84), waveguide-heater-to (PK-11), si-microheater-to; MEAS-003 uses its paper's conductivity. With the draft index and conductivity typed in, two of them give: WO-84 coupling length 38.08 to 37.77 um (-0.8 %, pass); PK-11 heater rise 25.60 to 25.97 K (+1.5 %, **pass to fail**, reference made with 1.38) and power for a pi shift 14.51 to 14.32 mW (-1.3 %). Not run this way: WO-71, WO-72, WO-73 and si-microheater-to (near-duplicate of waveguide-heater-to).

All runs stayed below 1.8 GB and 135 s. On activation also check the tests that read the oxide index at 1.957 um (`prepare-materials.test.ts`, `photonic-tfln.ts`); they were not run with the drafts.

## 4. Open

- Herzinger 1998 in full: decides whether the index default should move at all.
- Rights: Kading (AIP) and Goodson (IEEE) points, numbers only; Heraeus, Corning and Korth sheet terms not checked. Naftaly is CC BY.
- Two buried oxides (SIMOX) in Goodson Fig. 2 are still not in a table.
