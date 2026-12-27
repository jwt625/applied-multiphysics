# Material observations: table format (draft 1, 2026-12-26)

One row per published value. Nothing here is a default: the curated entries in `materials/*.yaml` stay the only files the solver reads.

Files per material, `<id>` being the id of the curated entry (or a new id for a new form of the material):
- `<id>.csv`: observations
- `<id>.sources.csv`: sources
- `curves/<obs_id>.csv`: a curve, two or more columns with units in the header, for example `T_K,k_W_mK`

## Observation columns

| Column | Content |
|---|---|
| obs_id | `<id>--<property>--NNN`, unique, never reused |
| material_id | `<id>` |
| form | bulk, film, plated, cured, wafer, laminate or N/A |
| process | deposition, growth, anneal, cure or grade as the source states it, else N/A |
| thickness_um | number or N/A |
| property | name used by the material schema where one exists; a new name is listed in the hand-back |
| component | tensor component, axis or orientation; `iso` if stated isotropic; else N/A |
| value | number, a range `low..high` when the source itself gives a range, or empty when `curve` is used |
| unit | SI as in the material schema |
| curve | path under `curves/`, or empty |
| T_K, wavelength_um, frequency_Hz | number, range `a..b`, or N/A |
| conditions | doping, humidity, strain rate, field condition (clamped or unclamped) and similar |
| method | measurement or calculation method |
| basis | measured, evaluated, datasheet, handbook, derived, fitted, calculated |
| fitted_to | what a fitted value was fitted to, else N/A |
| uncertainty | number in `unit` or percent with the sign %, else N/A |
| uncertainty_origin | stated, reading (of a plot), or N/A; never our guess without the word `estimate` |
| source_id | key in the sources file |
| locator | page, table, figure or equation |
| read_status | primary_read, primary_abstract, secondary |
| note | short remark, else empty |
| set_id | optional last column (added 2026-12-26): rows of one model parameter set (a mobility model, a Prony series, a Sellmeier fit) share the same text; empty or N/A otherwise. Tables without this column stay valid |

## Source columns
source_id, citation, doi_or_url, year, access, licence, read_status, read_date, note

## Rules
- Missing means `N/A`. Never invent, average or convert silently: a converted value names the original in `note`.
- A value quoted from another paper is `secondary` and names both sources.
- Text and figures are not copied; only numbers and citations.

## Interface records (added 2026-12-26)
Values that belong to two materials and the process that joined them. Same style and rules as above, in their own folder:
- `interfaces/<material_a>--<material_b>.csv`, ids in alphabetical order (`copper--copper.csv` for a direct bond)
- `interfaces/<material_a>--<material_b>.sources.csv`: source columns as above
- `interfaces/curves/<obs_id>.csv`

| Column | Content |
|---|---|
| obs_id | `<material_a>--<material_b>--<property>--NNN` |
| material_a, material_b | the two ids of the file name |
| interlayer | material between them (thermal-interface material, adhesion layer, native oxide) or N/A |
| interlayer_thickness_um | number or N/A |
| process | how the interface was made: which side was deposited on which, clean, bond, anneal, cure, surface roughness |
| property | see the next table |
| value, unit, curve | as above |
| pressure_Pa | contact or clamping pressure: number, range `a..b`, or N/A |
| T_K ... note | the same 13 columns as in the observation table, from `T_K` to `note` |

| Property | Unit | Meaning |
|---|---|---|
| R_th_boundary | m^2*K/W | thermal boundary resistance of an intimate (deposited or bonded) interface |
| R_th_contact | m^2*K/W | contact resistance of one pressed or wetted face, without the bulk of the filler |
| R_th_joint | m^2*K/W | total from a to b through the interlayer: its bulk plus both contacts |
| W_ad | J/m^2 | thermodynamic work of adhesion |
| G_c | J/m^2 | measured interface fracture energy; put mode mix, humidity and crack speed in `conditions` |
| rho_c | ohm*m^2 | specific electrical contact resistance; put doping and polarity in `conditions` |

A conductance or a contact resistance times another area unit is converted, with the original in `note`. A source that does not say whether the filler bulk is included gets `R_th_joint` with "bulk share not stated" in `note`.

## Checking the tables (added 2026-12-26)
- `pnpm --filter @amp/materials observations` checks all tables; `pnpm --filter @amp/materials spread` prints the spread report (CSV) of the observation tables.
- Errors: wrong or missing columns, duplicate or malformed ids, missing source, non-numeric field, empty field that should be `N/A`, unit of the wrong dimension, missing or non-numeric curve, absolute path, emoji. Warnings: new property name, new form, unit that is not SI, no locator, extra column, unused source or curve.
- Quote a cell that contains a comma. The values in a curve file are in the row's `unit`; its axis column is named `T_K`, `wavelength_um` or `frequency_Hz` so that the report can read it.
- Spread report: rows with a `set_id` are skipped and their number is printed, because single coefficients of different sets are not comparable.
- Spread report: a value range sets minimum and maximum, is left out of the median and is counted in `n_ranges`. For a form kept under its own id (`copper-plated`), `other_form_default` is the default of the base material named in `other_form`; it is not a default for this form. The pairs are listed in `packages/materials/src/spread.ts`.
- Any later column is added at the end and is optional.

## Values that are not published (added 2026-12-26)
- A source kept without values stays in the sources file as a pointer: its note contains "values not published here", and the rows are absent. The checker does not report such a source as unused.
- Licences and attribution per source: `LICENSES.md`.
- The checker also reads the local set when it is present; `pnpm --filter @amp/materials observations --public` leaves it out.

## Read status and labels (added 2026-12-26)
- The page label follows `read_status` before `basis`: `secondary` and `primary_abstract` are shown as quoted; then derived, fitted and calculated as calculated; only `measured` with `primary_read` as measured.
- A row taken from an abstract starts its note with "quoted from the abstract, paper not read".
- Remarks are shown to readers: no row numbers (`k--012`), no history of ids. A complete id of an existing row is allowed; the pages replace it.

## Sources of the simulation values: `library-sources.yaml` (added 2026-12-26)
Schema `amp-library-sources/0`. It holds the kind and the terms of the sources of `materials/<id>.yaml`. The label of a value stands in that file: `reading: {kind, status, note, checked}` next to `basis` (since 2026-12-26).
- `entries`: for values without `reading`; empty now. Fields `material`, `property`, `alternative` (id of the alternative; absent for the default), `kind`, `status` (measured, calculated, quoted), `note` (shown), `checked`.
- `sources`: one item per publication: `citation`, `link`, `used_in` (list of `<material>/<source key>`), `kind`, `licence` (shown), `checked`.
- `kind`: original, report (holds the measurement or fit itself), compilation, database (the original paper was not read), abstract, second_hand, datasheet, standard, correlation.
- An entry decides first. Without one, only `original` and `report` let the basis count as read; every other kind is quoted. A value whose source is not listed is shown as "source type not recorded".
