# DevLog-109: a stable model format for 1.0.0

Owner, 2027-01-01: "Once all rebuild works without workaround, we should mark this as a milestone and release 1.0.0", and "yes, start the format review and plan the updates for 1.0.0".

## Promise (proposed)
Every model saved with 1.0 or later opens in every later version. It covers the model file and the models kept in the browser; not run logs, evaluation cases or internal code. Numbers may change when a solver fault is repaired or a material value is corrected; the changelog says so.

## State at 0.3.20
- `amp-spec/0`, strict: an unknown field or another version number is refused. No converter in the app (`packages/spec/scripts/migrate-results.ts` was run once on the files of the repo).
- The results section was restructured under the same version number.
- Files of 0.2.0, 0.2.10, 0.2.25, 0.3.0, 0.3.10 and 0.3.16 (190 to 297 each) all pass the format check of 0.3.20. They were not solved again.
- A file does not record the version of the site, the defaults it relied on or the material values.

## Plan
- [x] 1 Review of every field, type, unit and name; list of renames and removals. Changes nothing.
- [x] 2 Review of hidden defaults: what the engine fills in when a file leaves it out, and which of it the file should state. Changes nothing.
- [x] 3 Decisions of the owner on both lists, in one short table.
- [x] 4 Fixed set of old files (from the releases above) as a test: every release opens all of them and solves a sample to the same numbers. First, so that it guards steps 5 to 7.
- [ ] 5 `amp-spec/1` with a chain of converters, 0 to 1 first: files, links, models kept in the browser. The original stays as it is until the visitor saves; comments in the file stay.
- [ ] 6 A saved file records the version of the site and the library values it used; a note when the library has changed since.
- [ ] 7 Plain message for a file from a newer version.
- [ ] 8 Short public description of the format and its rules, JSON Schema published with it.
- [ ] 9 All examples converted; then the last rebuild of all 297 models on that build.
Steps 4 to 8 start after the repairs of DevLog-108, and after the solver changes of DevLog-107 as far as they touch settings.

## Decisions (owner, 2027-01-01: "yes to all five")
1. A library value corrected after a model was saved: the model uses the new value, with a note that names what changed and one click back to the old one.
2. A crystal in a solid without directions: the page asks for them or for "isotropic" as an explicit choice, the same with and without a piezoelectric coupling. The converter writes into old files what they do today, so their results stay.
3. Crystal orientation has one place and one form, on the material entry (62 files, one needs a rule).
4. The page writes physics choices (directions, conductivity at the local temperature, dispersion, which permittivity) into new files.
5. Results may differ between computers by less than 1e-4 in main results; stated on the site. The tolerance of the iterative solver of 3D waves is tightened to hold it.

Announced to the owner, no objection: S-parameter names that cannot meet; rules for face and edge names and default mesh settings frozen within format 1; old result names readable for good; settings that nothing reads removed; sign and unit conventions written into the format; version of the site and a checksum of each library material saved with the file.

## Step 5: design of `amp-spec/1` (2027-01-02)
Numbers M, S: review of the names; D: decisions of the owner above. "Files": of the 297 examples. A converter never changes a result; what it cannot know stops with a message.

### Changes
| From | Today | In format 1 | Converter 0 to 1 | Files |
|---|---|---|---|---|
| M1 | `S21_111`: modes 1 and 11, or 11 and 1 | separators as soon as one number has two digits: `S21_1_11`, `S_12_1`; else as today | rewrites a name in a formula when one reading is possible; with two, the one that 0.3.21 gives (the later one written) | 0 (2 ask for 12 modes) |
| M2 | an id may make a fixed name (`P_in`, `P_loss`) or one name twice | refused, the message names both | gives the entry a new id, `in` to `in_2`, with everything that refers to it; formulas keep the value they read today | 0 |
| M3 | `-` in ids | letters, digits, `_` | `-` to `_`, with all references | 0 |
| M3 | `rotation: 30` is radians | unit required but for 0; angle fields are marked in the schema | writes `30 rad` | 0 |
| M4 | names of faces and edges (`bnd:a/e3`, `a&b`, `#2`) follow from the code | rule written down; a stored list of the names with positions of all examples is a test | none | 0 |
| M4 | default mesh settings, strengths of absorbing layers and the other numbers of 2.2 and 2.3 in the review of the defaults | frozen within format 1, listed in the text of the format | none | 0 |
| M5 | no place for other data | `extensions: {<program>: ...}`, up to 100 kB, kept, never read | none | 0 |
| M5, D1 | nothing says who wrote the file | `saved: {site, date, library: {silicon: <checksum>}}`, written on save, download and link; absent is allowed | none: the page writes it with the next save | 0 |
| M6 | entries that nothing reads (list in the review) | not in the schema | removed with their origins; `generalized-alpha`, `complex` and `dim: 1` never ran: a message names them | 0 |
| S1, D3 | crystal directions in 7 places and 3 forms | `orientation` on the material entry: directions of the crystal axes in model axes, or `isotropic` | `cut`, `propagation` and `euler` become directions; the values are compared to 1e-12 with what each physics uses today; one material with two orientations becomes two entries | 62, one by the rule for two |
| D2 | crystal without directions in a solid: average, or full crystal beside a piezoelectric coupling | the check asks for `orientation` | writes what the file does today; the list of crystals is frozen in the converter | up to 82 |
| S3 | elastic port `mode`, `P` | `excitedMode`, `power` as in the other ports; both count from 0 | `mode` less 1 | 1 |
| S5 | `thickness`, `length`, `outOfPlane` | `thickness` | renamed | 1 |
| S6 | `model: 3d`, `axisym` | only plane stress or plane strain | dropped where the geometry says the same | 70 |
| S7 | `physics` of a sweep repeats that of its study | stays; a difference is refused | writes the physics of the study | 0 |
| S8 | `amg-pcg`, `ams` | `auto`, `direct`, `iterative` | renamed | 2 |
| S9, S10, S15 | `T_amb`; `photoelastic` in a coupling; `tension.T` | `T_ext`; `p_pe` of the material; `tension.force` | renamed, moved | 3 |
| S11 | result `normU` | `normu` | renamed in formulas | 11 |
| S12 | `mesh.refine` has no id; origins point to it by number | optional id, usable in paths | ids `r1`, `r2`, ... where an origin points to an entry | 76 |
| S13 | `direction` is an angle, a vector or a letter; `vector` | `angle`, `direction`, `axis` | renamed by what the value is | counted in part 2 |
| S14 | colour range `p1-99` | `robust` | renamed | 0 |
| S16, S17 | 287 settings without a text; order of periodic pairs; signs, peak values and counting base stand in code headers only | texts in the schema, conventions in the format text | none | 0 |
| 0.3.21 | `.norm`, length of a vector | part of the format | none | 0 |

**Left for later:** S2, a number on each port: an addition, possible at any time; until then the order in the list counts, and the format says so. S4, absorbing layer of a mode study as a condition: its strength has no certain counterpart, so old results would move; it stays a setting.

**Old result names** (`normU`, `_re`, `_im`, `ExIm`, joined S-parameter names with one reading) stay readable in formulas for good, as a closed list in the format text. New results do not get them.

**D4:** the page writes the physics choices into new files only. Old ones keep the defaults, which are frozen. **D5:** stated on the site; the tolerance belongs to the solver work.

### Frame
- `packages/spec/src/format.ts`: `SPEC_VERSION` (what the site opens and writes), one list of rules per version. A rule turns the data into a JSON patch; the frame makes the same change in the text, so comments and spelling stay. Versions follow one another. A released converter is never changed and uses nothing of the code of today.
- Converted when read: examples, files, links with a whole model, models kept in the browser, a whole model typed or pasted in the YAML tab. The record in the browser or the file on disk stays as it is until the next save. The operations for Undo are converted with it, each text they pass through; if one does not fit, the model opens and Undo starts there.
- A newer format: a plain message, and the text can be saved as a file.
- **Switch:** `SPEC_VERSION` stays 0 until part 2 is complete. A release in between would otherwise save files that say 1 and do not follow the final rules. The check accepts both numbers until then; the tests bring the old files to format 1 already.

### Links
- New: `{format, base, edits}`. Entries by id, with the type of the entry; lists without ids only when they are as they were; `base` is the start of the checksum of the example. When the example has changed since, the edits go to the same entries and the page says that it has changed. When one of them cannot be placed, none is made and the page says so.
- Old: numbers, without the version they were made on. `link-history.json` holds the ids of the entries in all 596 versions of the 297 examples up to 0.3.21 (462 kB, 52 kB packed, loaded only for an old link). A number counts when every version that the link fits gives the same entry; otherwise the message.
- At the change to format 1 the last examples of format 0 stay on the site for links (2.4 MB, 0.5 MB packed, one file per example, loaded only for such a link): the edits are made there, both sides are converted, the difference goes onto the example of today.

### Part 2, in this order
1. New schema and conventions; engine names with the old ones readable. 2. Rules of the converter, each with a made-up file, as no example uses many of them. 3. Crystal orientation. 4. Examples converted, last examples of format 0 kept, names of faces stored. 5. `saved`, note on library values, old libraries on the site. 6. `SPEC_VERSION` 1, released as one.

## Log
- 2027-01-01 22:21 PST Plan written, reviews 1 and 2 started side by side.
- 2027-01-01 22:29 PST Review 1 done: 6 must, 17 should, 10 leave (audits/2027-01-01-model-format-names-and-structure.md). Coordinator confirmed in the code that S-parameter names of modes 1 and 11 collide (wave2d/index.ts:431, em3d/driven.ts:214). Review 2 is running; the owner gets one table of decisions after it.
- 2027-01-01 22:34 PST Review 2 done: hidden defaults, measured on small models (audits/2027-01-01-model-format-hidden-defaults.md). Decisions go to the owner in one table.
- 2027-01-01 22:43 PST Owner decided all five points as recommended. Step 4 starts once 0.3.21 (repairs of DevLog-108) is live.
- 2027-01-01 23:31 PST Step 4 started. Plan: (1) read the model files of seven releases, write every file as a list of what it uses (types, settings, form of a value, choice among words) and take the smallest set that covers all of it, files that were changed later first; (2) keep them unchanged in `packages/spec/test/old-files/` with a list of checksums, and add links and browser records made by the code of the old releases; (3) a quick test opens all of them, a slow test solves a sample and compares the evaluations in the file with stored numbers; (4) solve some of them with the code of the old release as well; (5) break something on purpose in a copy and note which test fails.
- 2027-01-02 00:12 PST Step 4 done, details below.

## Step 4: the fixed set (2027-01-02)
Place: `packages/spec/test/old-files/` (README there: rules, how to add a release). 172 model files (1.46 MB; git holds their content already, so the repo does not grow by them) of 417 different ones in seven releases, and 4 files with links and browser records (0.26 MB).

**Coverage**, measured by `uses.ts` and `add.ts`: all 2391 uses in the seven releases: 1393 fields by form of value, 269 words, 136 units, 213 names of results, 89 forms of names of parts, every physics, condition, coupling and kind of study by dimension, 28 pairs of geometry feature and dimension, 20 library materials. 0.3.16 and 0.3.21 brought nothing that earlier files do not hold. What no example ever used is not covered: the review of the names counted about 478 of 1382 settings that no file uses.

**Links and browser records** were made by the code of 0.2.0, 0.2.10, 0.3.0 and 0.3.21 (the code that writes them is the same between 0.2.10 and 0.3.21, but for the operations kept for Undo). 0.2.0 had no own models.

**Solved sample**: 101 studies of the files, 387 stored values, solved by 0.3.21. Solved again with the code of 0.2.0, 0.2.10, 0.3.0 or 0.3.10 (the release of the file, 0.3.0 for 0.2.25): same mesh in every one, and the values agree to 1e-6 or better, except

| File | Value | Release, then 0.3.21 | Moved by | Cause |
|---|---|---|---|---|
| membrane-air (0.2.10) | lowest frequency | 66.385090, 66.384961 Hz | 1.9e-6 | the mode search changed from Arnoldi to Lanczos between 0.2.10 and 0.3.0; another 2.2e-7 after 0.3.10 with the same method, most likely rounding, large for so thin a membrane (not proven) |
| tapered-slot-antenna (0.3.0) | reactance of 0.213 ohm beside 28.4 ohm | 0.2129351, 0.2129283 ohm | 3.2e-5 (2.4e-7 of the impedance) | 0.3.0 and 0.3.10 solve it iteratively (residual 9.8e-7), 0.3.21 directly (residual 2.9e-13); the choice by size and memory changed in between |
| the same | reflection | -11.209706, -11.209721 dB | 1.3e-6 | the same |
| complex-potential-levels, coax-to-round-flat-guide | growth of modes, power balance | below 1e-9, zero but for rounding | N/A | rounding |

Limits (`numbers.json`): 1e-6 of the value; 1e-10 of the largest value with the same unit for zeros; five values with a limit of their own. Measured behind it: two runs of the same code are equal to the last digit, 64 instead of 32 bit moves at most 1e-11. Another computer was not measured.

**Finding, not repaired (src):** a link over a library model (`#d=`) names entries by number and is laid over the library model of today. Of the 82 models of 0.2.0 that changed since, 47 have another entry at some such number (53 of 84 for 0.2.10, 2 of 15 for 0.2.25). Of 20 sample links of 0.2.0, two put the edit on another entry without a message: the label of the cooling condition of `heat-plate-fin` lands on the insulation of the bottom edge, which is the third condition today, the label of a plot of `acoustic-duct` on the other plot. The same for 0.2.10. They are listed in `ASTRAY` in `old-links.test.ts`. Repair, for step 5: links name entries by id, and carry the release (or a checksum) of the model they were made on; an old link without one gets a note when the model has changed since.

**Breaks made on purpose** in a copy:

| Break | Files open (quick) | Links, records (quick) | Solved sample (slow) |
|---|---|---|---|
| setting of a condition renamed (`T_ext` of convection) | 3 of 31 tests | 10 of 14 | not run |
| word renamed (solver `amg-pcg`) | 1 | 0 | not run |
| library material renamed (`sac305`) | 1 | not run | not run |
| format number raised without a converter | 15 | 10 | not run |
| a file of the set edited | 1 (checksum) | 0 | not run |
| prefix of the browser records changed | 0 | 3 | not run |
| result name renamed (`normU` in periodic cells) | 0 | 0 | 1 of 101 |
| default growth of the mesh 0.3 to 0.2 | 0 | 0 | 18 |
| default strength of absorbing layers in 2D waves 1e-6 to 1e-3 | 0 | 0 | 5 |
| conductivity of silicon in the library +5 % | 0 | 0 | 3 |

So a changed default, a changed library value and a renamed result are seen only by solving; solves of less than half a second also run in the quick tests.

**On another kind of computer** (the CI is one) the sample is held to 1e-4, the owner's limit, not to 1e-6.

**Run time**: quick tests 15 s more, divided over the jobs (3 s files, 1 s links, 11 s the 51 short solves; 27 s of processor time); slow tests 117 s more, spread over the seven days; the whole sample 115 s in one process, 2.4 GB at most.

- 2027-01-02 00:23 PST Step 4 ended: `pnpm check` exit 0; quick tests 370 of 370 files, 2339 run, 0 failed, 306 slow ones left out (51 of them new). `packages/eval/scripts/slow-tests.json` has the new times.
- 2027-01-02 00:24 PST Step 5, part 1 started: design, frame of the converter, links. No example, engine name or physics code is changed in this part.
- 2027-01-02 00:41 PST Part 1 built. Design above. Frame: `packages/spec/src/format.ts`, `convertLog` in `oplog.ts`; used in `apps/web/src/lib/sims.ts`, `own/files.ts`, `state/model.svelte.ts`, `state/own-models.ts`. Links: `state/link.ts`, `own/open-link.ts`, `scripts/link-history.ts`.
  - **Every old link tried:** for each of the 596 versions of the 297 examples, one edit at every entry and one entry more or less in every list, as an old and as a new link over the example of today: no edit landed on another entry. Old links: 33,536 tried, 1,625 refused with the message (452 of them made on the version of today, which an old link does not tell). New links: 33,536 tried, 222 refused, none of them made on the version of today. The script was not kept; `link.test.ts` and `old-links.test.ts` hold the cases.
  - Time to bring a model up to date: 79 ms for the longest example (30 kB), 6 ms for a middle one; with 100 operations for Undo 5.0 s and 1.1 s (1.7 s and 0.5 s without a new format). To be made faster in part 2, when there are more rules: most of it is reading the text again after each splice.
  - Found on the way: a saved model lost its Undo as soon as a new version said something else about one of its steps, since the stored check was compared. The operations are now checked by the texts they lead to, and stay.
  - Looked at in a browser at 1440 and 390 px: old, new, damaged and newer links in the workbench and in Play, records of 0.3.0 with Undo, a newer file, the YAML tab. The same in a copy with `SPEC_VERSION` 1, in which the quick tests of the web app and of the format pass as well (3 that read folders left out of the copy apart). A record stays as it was until the first edit.
- 2027-01-02 01:01 PST All web tests, slow ones included: 134 of 134 files, 976 run, 0 failed. Quick tests: the time budget of the CI was at its limit, since two new test files had no recorded time (5 s is assumed); their times and those of the new files are in `slow-tests.json`.
- 2027-01-02 01:31 PST Part 1b: changes of an example that do not fit it after an update are kept in the browser (`state/left-changes.ts`) until the visitor opens them as an own model or throws them away (asked once more before); they stay through edits, reloads and a second such update. The bar above the model says so, with the buttons. `scripts/keep-check.ts` goes through it in a browser: passed. Pictures at 1440 and 390 px looked at; on a narrow screen the buttons now stand under the text. Production build exit 0. `pnpm check` exit 0; quick tests 373 of 373 files, 2356 run, 0 failed.
