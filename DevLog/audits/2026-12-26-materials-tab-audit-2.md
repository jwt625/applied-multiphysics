# Second audit: Materials tab, release (2026-12-26)

Independent; nothing of the tab was built by the auditor. Written 2026-12-26 16:01 PST. Base: commit 0c67f41 plus the release files. The build looked at first was the served one; the corrected release tree was then built and checked in the same way.

**Verdict: the working copy is not ready, the corrected release tree is.** It differs from the working copy in six files (next section). No private value was found.

## Corrections in the release tree, to copy to the working copy
1. `materials/observations/library-sources.yaml`: 7 new entries. **Blocker:** 12 simulation values were still called measured.
   - `ito-xy15s` n and kappa: numbers from the refractiveindex.info file; the material file says "primary not read" (its uncertainty line, not the reading note, so the test does not see it). Now quoted.
   - `fused-silica` n (leviton_frey_corning7980), `linbo3-congruent` dndT and dndT (moretti_632nm): fits of the authors. `linbo3-congruent` k and `litao3` k: from diffusivity, density and a literature heat capacity. Now calculated, as the collected rows of the same papers already are (no such rows for litao3).
2. `apps/web/src/lib/atlas/PropertySection.svelte` line 117 and `AtlasPlot.svelte` line 131. **Blocker:** the value used in simulations always got the filled mark, which the legend explains as measured, whatever its status. Most of these values are quoted or calculated. The mark now follows the status; the white line in the plot stays solid.
3. `PropertySection.svelte` line 173: `min-width: 130px` to `96px` for the last column. The lithium niobate index table no longer scrolls at 1440 px (was 19 px). With a wider tree a few tables still scroll.
4. `apps/web/src/lib/atlas/words.ts`: internal text still visible in 6 places: a script path (air, 2), "(row 001)" and "(row 002)" (copper), "audit:" (underfill FP4526), "from the an earlier transcription" (silicon permittivity).
5. `apps/web/scripts/base-check.ts` line 29: creates `logs/`, absent in a clean checkout. The working copy got `mkdirSync` at line 133 during this audit without an import; that version stops with an error.
6. `apps/web/src/lib/landing/Landing.svelte`: committed version plus the Materials link only.

## Faults of the first audit
| Fault | State | Evidence |
|---|---|---|
| Simulation values wrongly measured (59) | fixed; 12 more found, see above | page data: 321 values, now 28 measured, 32 calculated, 261 quoted |
| Private values in one research note | fixed | value search: none; the note is ignored only by the local exclude file of this clone |
| No release build | fixed | release tree |
| 66 quoted rows shown as calculated; 24 from abstracts shown as measured | fixed | label follows the read status first: 666 secondary and 46 abstract rows are all quoted |
| Air to vacuum remark, silicon and germanium | fixed | present on n and dn/dT |
| Internal wording | fixed after correction 4 | search of all page data and the sources page |
| Decision on the sources page, "not checked" | decision gone; "arXiv licence not checked" stays, a true statement | page text |
| 53 sources missing in the licence list | fixed | 76 listed, test |
| Licence links and change note in downloads | fixed | CSV and YAML |
| Two photoelastic rows from a search extract | removed | 1943 rows |
| Private check misses curves as CSV lines | open, small | the JSON file of the same material covers it |
| `measured` script builds without the check | open, small | `apps/web/package.json` |

## Checks
- **Labels.** All 40 simulation values shown as measured were compared with their source notes, 25 others drawn at random, 45 collected rows drawn at random, and every measured collected row whose text mentions a fit, quotation, abstract or database. Only the 12 values above were wrong.
- **Numbers.** 30 rows (seed 909090): value, unit, temperature, wavelength, frequency, all curve points and citation equal in page data, CSV and YAML; 0 differences, before and after the corrections. 15 values against 12 cached papers (Martins 2008, Kanellopulos 2024, Xu 2023, Bashir 2024, Ftouni 2015, Urban 2021, Granata 2020, Vaziri 2025, Nagakubo 2019, Beliaev 2022, Cheng 2020, Moretti 2005): agree. The minus sign of the oxynitride coefficient is again missing in the text layer. Three draws (Bigl 2017, Hidnert 1924, a molybdenum figure reading) could not be confirmed from the text layer.
- **Private data.** By script, yes or no only: ids, curve points, values near the name of the source, and distinctive numbers, in all committable files and the build: none. Build check with the private folder: 33 texts, none found; without it: passes.
- **Behaviour**, 1440 and 390 px: tree, groups, material, jump, selected row in sight, hide, splitter, saved state, filters, search, address round trip, unknown filter values, back, wrong name, plot hover, log axes, eight downloads, keyboard: work. 40 pages, no page error. At 390 px many tables scroll sideways inside their own frame; the page does not.
- **Release tree.** Type check of 10 packages and the web app clean. Tests: materials 70, web 173, spec 65, eval 111, all pass. Tables: 0 errors, 309 warnings. Base path and content policy: 30 of 30. Landing smoke: pass. Landing: 85 requests, 23 cache entries, none for Materials.
- **Build** without the private folder: 953 files, 27 MB, largest file 1.76 MB (silicon dioxide films, CSV). Limits as known to the auditor, not looked up: 20,000 files and 25 MiB a file.

## Curated files and engine code
`linbo3-congruent.yaml`, `litao3.yaml` and `packages/materials/src` belong to the release: the tables need the eV unit, and the material tests need the new values. No existing result changes: 129,990 evaluations of all properties against the committed version differ only where the old library had no value (lithium niobate k and dn/dT, lithium tantalate k) and in error texts. The seven committed models with these materials do not solve heat. Three cases with such models (CP-43, WO-82, WO-83) pass with both versions.

## Smaller, left as is
- The notes DevLog-080 (line 124) and the rights lane (line 9) mention the storage set-up of the machine. The rights lane also quotes terms of publishers that forbid reuse. Both would be public: the owner should decide.
- Five sources show "abstract only" in the licence column; this is not a term.
- The CSV has no column for the origin of an uncertainty ("reading of the plot"); the YAML has it.
- One Li 1980 silicon permittivity is quoted as simulation value and calculated as collected row.

## After deploy
Pages must serve the nearest `404.html` above an unknown address. Open `/applied-multiphysics/materials/no-such-name` and `/applied-multiphysics/materials/silicon/no-such-name`, on the public address and on the pages.dev address: status 404 and "No material at this address". Status 200, or the landing page, means the rule does not apply. Also: `/materials/silicon/` redirects to the address without the slash; `/data/materials/silicon.json` is 200; `/data/materials/no-such.json` and `/play/no-such-name` behave as wrong addresses did before the release.

## Not checked
The hosted site; licence terms at the publishers; full texts of DevLog-080 and the research notes (searched by script only); private values after unit conversion; values beyond the draws; browsers other than headless Chromium; the full model smoke.
