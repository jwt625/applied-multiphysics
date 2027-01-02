# Old model files

Model files as earlier releases had them. Every later release has to open all of them and to solve a sample of them to the same numbers. This is how the promise is kept that a saved model opens in every later version (DevLog-109, step 4).

**The files are never edited, renamed or removed.** When one of them no longer opens, the program is wrong, not the file: add a converter or put the old name back. `checksums.txt` holds the checksum of each file, and a test fails when a file is changed or missing. New files may be added.

## What is here
| Place | Content |
|---|---|
| `v0.2.0/` ... | model files, in the folder of the release in which this content came up first among the releases that were read. All of them are examples of the library (`sims/`) as that release had them |
| `stored/<release>.json` | made by the code of that release: links over a library model (`#d=`), what a link says about the picture (`v=`), links that carry a whole model (`#m=`), records of models kept in the browser with their operations for Undo |
| `checksums.txt` | SHA-256 and path of every file above |
| `numbers.json` | stored results of the sample that is solved, with the version that gave them, the limits and their reasons (`limit`, `zero`, and `apart` for single values), and what is not solved (`not_solved`). Not frozen: see below |
| `uses.ts` | what a file uses: fields, types, words, units, forms of names of parts and results |
| `set.ts`, `add.ts`, `add-stored.ts` | the list; scripts that add a release |

## Tests
| Test | What it checks | Run |
|---|---|---|
| `packages/spec/test/old-files.test.ts` | nothing is changed or missing; every file passes the check of the format with the library of materials; every study can start | quick |
| `apps/web/test/old-links.test.ts` | links and browser records open: same text, edits at the entries they were made on, Undo back to the start | quick |
| `apps/web/test/old-files-solve.test.ts` | the sample solves, the evaluations in the files give the stored numbers, and the formula of every plot gives values | the 50 or so that take less than half a second: quick; the others slow: part of them each day, all with `pnpm test` |

## Add a release
1. `node --no-warnings packages/spec/test/old-files/add.ts --dry <tag>` prints which files hold something that the set does not have yet; without `--dry` they are added. A release that brings nothing new adds nothing.
2. Links and browser records, when the code that writes them has changed: unpack the release into a folder of its own (`git archive <tag> packages apps/web materials eval sims package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json`), `pnpm install --offline --frozen-lockfile --ignore-scripts` there, then `node --no-warnings packages/spec/test/old-files/add-stored.ts <tag> <folder>`.
3. New physics, coupling or kind of study: add a cheap file for it to the sample (`numbers.json`, `solves`, with empty `values`) and run `node --no-warnings apps/web/test/old-files-store.ts`, which fills in what is empty.

## When the format gets a new version
The tests open the files the way the site does, converters included (`packages/spec/src/format.ts`), and go to the newest format that has a converter, also while the site still writes the one before. Three places do it: `open` in `old-files.test.ts`, `solveOld` in `apps/web/test/old-files-solve.ts`, `faults` and the operations for Undo in `old-links.test.ts`. A rule goes into the converter, never into the files.

Links over a library model (`#d=`) up to 0.3.21 name entries by number. Each of the set either reaches the entry it was made on or is listed in `SAID` in `old-links.test.ts`: none of its edits is made then, and the page says so.

## When a number moves
The narrow limits hold on the kind of computer that made the numbers (`made.computer`); any other kind is held to `elsewhere`.

First find the cause. A repaired solver fault or a corrected material value may move numbers; a change of the format, a converter or another default may not. With a reason: put the file, the date and the reason into `changes` in `numbers.json`, empty the `values` of that solve and run `old-files-store.ts`. The changelog names it too.
