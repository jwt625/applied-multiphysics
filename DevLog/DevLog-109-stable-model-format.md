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
