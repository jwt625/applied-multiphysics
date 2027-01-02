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
- [ ] 4 Fixed set of old files (from the releases above) as a test: every release opens all of them and solves a sample to the same numbers. First, so that it guards steps 5 to 7.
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
