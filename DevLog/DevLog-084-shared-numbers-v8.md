# DevLog-084: two records with the same numbers (fault in the JavaScript engine V8)

Written: 2026-12-27 01:45 PST. Scope: why one result did not repeat, which code can be hit, and the protection.

## 1. Seen
- One coil resistance came out as 0.00038314 instead of 0.028736 ohm/m in 10 of 55 fresh processes (Node 23.7.0). Same input, same mesh.
- DevLog-054 section 7 (2026-11-18, Chrome 151): the box of the non-absorbing cells came back as the box of all cells. Same symptom; the explanation given there (callback of the other call evaluated) is replaced by this one.

## 2. Cause
A fault in V8's optimised code (mid tier Maglev, entered inside a running loop), not in our arithmetic. Two objects made by two calls of one function then share the storage of their non-integer numbers, so the earlier object shows the numbers of the later one. Arrays, strings and small integers stay right.

All of these are needed:
- a loop statement in the function, and behind it, in the same function, an object literal that starts with plain keys and holds a computed number that is not a small integer;
- at least two earlier calls of the function (measured setup: one short, one long), and garbage collections after them;
- two more calls, the first object still being used after the second call.

That two objects share the storage is measured; what happens inside V8 is inferred from its trace output, not read in its source.

| Form (Node 23.7.0) | wrong pairs |
|---|---|
| literal behind a loop, returned or kept, nested, in an array, as argument, in `try` | 101 to 120 of 120 |
| literal in a helper or callback without a loop; before or inside the loop; numbers assigned after it; class; typed array | 0 of 120 |
| literal that starts with a spread: `{ ...FRESH, a, b }` | 0 of 120 |

| Engine | result |
|---|---|
| Node 23.7.0 (V8 12.9), Chromium 130 (V8 13.0) | wrong |
| Chromium 151 (V8 15.1) | wrong: 47 of 48 function copies with the old box function (callback); 0 with `--no-maglev` |
| Node 24.24.0 (V8 13.6), WebKit 26.6 | not seen; the setup is tuned to the engines above, so this is no proof |

A warning by browser version is therefore no use.

## 3. Protection
- `FRESH` in `packages/spec/src/fresh.ts`: a frozen empty object. A record behind a loop starts with `...FRESH`; a nested record needs its own.
- Repaired: 118 records in 59 files that keep two records alive in normal use: optical modes, eigenfrequencies, integrals, averages, maxima, cut lines, boxes, coil areas, mode masses, mesh quality and offsets, material values, parameters, evaluation metrics.
- `tools/shared-numbers.ts` finds the form on the syntax tree. `tools/shared-numbers-open.json` lists the 456 places left, with the reason.
- `apps/web/test/shared-numbers.test.ts` fails when a repaired file gets a new unprotected record.
- `apps/web/scripts/fresh-check.ts` runs after every web build and fails when a minifier drops a leading spread. It compares each built file with what went into it before minification (list written by a plugin in `vite.config.ts`, pages and workers).

## 4. Checked
Built files (minified worker chunks), setup: one short call, one long call, garbage collections, then two calls that are compared. Wrong runs of 20 fresh workers, Node 23.7.0, two mesh sizes (3000 and 11028 cells):

| Function in the build | spread removed | as built |
|---|---|---|
| box of cells (absorbing layer) | 8, 18 | 0, 0 |
| triangle mesh quality | 13, 19 | 0, 0 |
| coil load and area | 7, 0 | 0, 0 |
| mass of a mechanical mode | 3, 0 | 0, 0 |
| length or area of a region | 0, 0 (not triggered) | 0, 0 |

- Chromium 151 with the built files: mass of a mechanical mode wrong in 4 of 360 runs with the spread removed, 0 of 240 as built (a weak control, the rate is about 1 %). The other functions were not triggered there. The strong proof in Chromium 151 is the old box function on its own (section 2).
- Node 24.24.0, all 161 models of the library, before against after: all equal. Compared: every field bit by bit, scalars, statistics, steps, notes, mesh hash and quality, integral, maximum and minimum of up to four fields. Left out: run times, and the memory note, which depends on the memory in use.
- MEAS-063 to MEAS-069: every value equal except times.
- Speed over the library: 354.8 s before, 355.0 s after (prepare and solve, one run each on a loaded machine).

### Second part, 2026-12-27 02:00 PST
16 records in the new code: conductors of a coil (the seen fault), heat balance and end state, error of growing steps, crystal laws, reference moisture, semiconductor scales, recombination, Newton state and capacitance. The other new places hold integers, are read at once, or exist once per run; the reason stands in `tools/shared-numbers-open.json`.

### Third part, 2026-12-27 02:10 PST
The 156 places marked "to read" were read one by one: 21 repaired, 135 left with a reason. Two records can be alive in the repaired ones:
- Box of the window, the interior and each absorbing layer of optical modes (`modes/transform.ts`). It is in the released version. A mixed box would stop the model with a false message about the stretch direction; seen for the function on its own (Node 23.7.0, 26 of 192 pairs wrong, 0 of 192 with the spread), not in a full solve.
- Reference temperature of a thermal expansion, tolerance of a geometry, mesh size factor of the last mesh, edits of the model text.
- Residuals and times of eigenvalue solves, checked intervals of the eigenvalue count, solver record of 3D cavities.
- Evaluation: time to reach the tolerance (cold and warm), median, minimum and maximum of timed runs.

### Fourth part, 2026-12-27 02:21 PST
- Build check per file. The build holds 178 copies of such records in 10 files; the counts before and after minification agree. Each copy without its spread is reported (178 of 178, by count); one copy changed in a real worker file stops the check. A record that is not shipped while a plain one with the same keys is no longer stops a good build.
- Named constants in expressions (`params.mjs`) and the axis limits of the polar plot are protected. The only named constant is pi, so no wrong value was possible there; the page shows one polar plot at a time.

## 5. Open
- [x] Read the places marked "to read" (2026-12-27, section 4, third part).
- [ ] The check programs of the realtime kernels (`packages/rt/src/gates.ts`, `bench.ts`) keep rows of several runs and are not protected: use Node 24 for the next report.
- [ ] Stored results made in Node 23.7.0 with two or more modes, coils or integrals: repeat in Node 24 and compare.
- [ ] Report the fault to V8 with the stand-alone reproduction.
