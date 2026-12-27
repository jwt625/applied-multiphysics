# Lane: Materials tab

Request: the materials atlas online as its own tab (DevLog-080, entry of 2026-12-26 14:57). Owns `apps/web/src/lib/atlas/`, `apps/web/src/routes/materials/`, `apps/web/src/routes/data/`, `apps/web/test/atlas*.test.ts`, `apps/web/scripts/atlas-*.ts` and this file. Existing files stay untouched until the dashboard release is committed.

## Plan
- [x] Data: prerendered files `/data/materials/<id>.json|csv|yaml`, read from `materials/` at build time and fetched per material. No data in the script bundle. Stored values and units are kept; display units are a factor beside them.
- [x] One page per material: a library entry and the observation tables of the same material are joined (silicon with its optical table, copper with plated copper, silicon dioxide films of every process on one page). Form and process are tags, filters and plot colours. A new table without a rule gets its own page.
- [x] Status: measured (basis measured, read in the original); calculated (calculated, derived, fitted); quoted (taken from another publication or database, datasheet, handbook, evaluated compilation). Filled, hollow and crossed marks; solid, dashed and dotted lines.
- [x] Plot per property: axis = temperature, wavelength, frequency or thickness, whichever the rows state; one series per row, never merged; ranges as bars; the library value on top in white, "used in simulations". Fewer than three different x positions: table only.
- [x] Coefficients of model parameter sets (mobility, Sellmeier, Prony) are listed per set, not mixed into the property plots.
- [x] List page: search, group, property, form or process; counts of values, sources, properties; links to models (library catalog only).
- [x] Private check: every file must resolve inside `materials/`; a value whose id is in `materials-private/` stops the build; a script scans the finished build.
- [x] Tests, base-path build from a copy of the tree, screenshots, ten values against their rows.
- [x] After the release is committed: navigation, link from the workbench tree, `_headers`, no precache of these files in the service worker, build scan in the build command, attribution from LICENSES.md.

## Log
- 2026-12-26 15:01 PST: plan written.
- 2026-12-26 15:22 PST: first version complete and served locally from a copy of the tree. 40 materials, 2,263 values, 59,832 curve points. Base check 30/30 and 18 plotted values equal to their source rows (both on the build before the last two layout fixes); type check and web tests repeated after them.
  - Found by the check of the service worker cache: its page paths have no leading slash, so the first exclusion matched nothing and a first visit would have stored about 13.6 MB of materials files. Fixed; `base-check.ts` now fails if any Materials file is cached on the first load.
  - CSV: the long texts of a curve stand on its first line only (40 MB -> 7 MB for all materials). Rows are numbered; internal row ids, file names and project names are replaced in remarks (`words.ts`).
  - A fit in two variables is drawn along both, listed and counted once. Default axis: the one the simulation curve runs along.
  - Open: model blocks and interface records are not shown (no data yet); on narrow tables the Sample column needs a sideways scroll; a few sources have a title or no year as their short name.
- 2026-12-26 15:43 PST: tree panel in place of the filter and property panels, after the component tree of the photonics atlas (all, groups, materials, properties of the open material); process and property filters are dropdowns of the shared `FilterBar.svelte`; group, search and filters are in the URL. The frame is `routes/materials/+layout.svelte`.
  - Audit (`DevLog/audits/2026-12-26-materials-tab-audit.md`), code side: labels of simulation values come from `materials/observations/library-sources.yaml` (no record = "quoted, source type not recorded"); second-hand and abstract-only rows are quoted whatever their basis; remark on the air to vacuum conversion; licence links and a note on changes in the downloads; row ids replaced by numbers, in remarks by the source; `private-check.ts` also fails on internal wording in the built Materials pages; `/materials/404.html` for unknown addresses, local server follows the Pages rule.
  - Not verified: the not-found page on the hosted site.
- 2026-12-26 15:46 PST: rebuilt with the final tables (1943 rows) and source records; the sources page takes its section on simulation values from LICENSES.md.
- 2026-12-26 16:22 Licence of our own tables: CC0 1.0 (official text in materials/LICENSE; scope in LICENSES.md, README.md, sources page, head of CSV and YAML). Code stays GPL-3.0-or-later, source terms unchanged; a test checks that only numbers from the refractiveindex.info database are marked CC0. Icons on the property group labels of the material tree (map in lib/atlas/labels.ts). Web tests 179/179, base check 30/30, private scan clean, type check 0 errors.
