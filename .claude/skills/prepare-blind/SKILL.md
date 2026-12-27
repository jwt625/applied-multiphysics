---
name: prepare-blind
description: Turn cached papers into records, have them read a second time, and make the blind files and answer keys that a simulation agent gets, including the independent leak check. Use to extract a paper for the pool, to check or correct pool records, or to prepare the next round of blind runs. Not for running a simulation - a runner must not read the files this skill writes about answers (use run-blind).
---

# Prepare papers for blind runs

Goal: for each paper a record whose numbers are right, and a pair `<id>.yaml` (what a runner may know) and `<id>.key.yaml` (measured values) that gives nothing away and leaves no choice open.

Three agents, one after the other, never the same one twice: **reader**, **second reader** (also makes the blind pairs), **leak checker**. Their briefs are in `briefs.md`; kinds of leaks in `leaks.md`.

Read first: `DevLog/research/paper-pool/BRIEF.md` (record format, grades), `BRIEF-pilot.md`, `RIGHTS.md`, and in `runs/` the newest `NEXT-<n>.md` as a model.

## 1. Reader: paper to record
1. Leave out papers already in the pool: `grep -rl "<doi>" DevLog/research/paper-pool`.
2. **Pre-check in the full text, a few minutes per paper.** Is every controlling length stated? Is the place of the measurement stated? Are the inputs independent of the target? If not: one line in `references/multiphysics/use.csv`, next paper. This stopped 29 of 48 papers in the last group.
3. Look at every figure with geometry **as an image** (`pdftoppm -r 150 -f <p> -l <p> -png paper.pdf <scratch>/<id>`), then write one paragraph: which layer covers what, what is bonded or free, where and from which reference plane the quantity is measured.
4. Write the record by `BRIEF.md`. Each number has unit and page, table or figure. Graded targets are measured values only. Limits come from the stated uncertainty and are fixed now.
5. Work out one hand estimate per main target. It finds impossible inputs, and it tells whether a simple formula already passes. Then the case tests inputs, not the solver: note it in the field a blind copy leaves out.
6. For a target with more than two columns state `input_columns: N`, or `make_blind.py` refuses it.

## 2. Second reader
Starts from the paper, not from the record, and writes the geometry down alone before comparing. Checks every input, unit and target again, reads plotted values again, looks for **inputs the paper gives and the record leaves out**, for inputs fitted to the target, and for calculated curves taken as measured. Corrects plain mistakes with a dated line, lists judgement calls, gives a verdict and a run order.

Order of a round: physics or boundary conditions not covered yet, simple formula fails, clear geometry, small memory, data that may be published. **Never by expected agreement.** Check "runnable now" in `packages/physics`, not from memory.

Blind pairs, from `DevLog/research/paper-pool/runs/`:
```
uv run --no-project --with pyyaml python make_blind.py <id> ...            # writes blind/<stem>.yaml and .key.yaml, never overwrites
uv run --no-project --with pyyaml python make_blind.py --check <stem> ...  # scans existing pairs, writes nothing
uv run --no-project --with pyyaml --with pytest python -m pytest -q test_make_blind.py
```
`--allow NUMBER=REASON` accepts one number that is an input or a chance match. The script catches printed numbers and common conversions, not ratios, words or windows: read every blind file line by line against `leaks.md`.

Then write `runs/NEXT-<n>.md` (runners read it: rules, ranking, batches of 2 to 4 papers with one shared setup, engine facts read in the code, what to do first; no measured value, nothing on which formula passes) and `runs/LEAKS-NEXT-<n>.md` (starts with "WARNING: this file contains answers").

## 3. Leak checker
Reads each blind file **before** the key and writes down every guess it allows; opens the key; notes which guesses came true. Then checks that the file is complete, that limits rest on the paper, and compares inputs and graded values with page images. Fixes only blind files and keys of papers not yet run, and logs each change. Writes in `NEXT-<n>.md` that the check is finished, with date. **No run starts before that line exists.**

## Hard rules
- A limit, target or grade never changes because of a simulation result, also not when an auditor proposes it. A grade falls only for a reason on the page.
- A material value is chosen by the quality of its source or by a stated physical reason (for example the drive frequency decides between clamped and unclamped constants), never by which one agrees better.
- A missing input gets a bounded assumption with range and effect, marked as assumed. If the range moves the target by more than the limit: grade C, not run.
- Never write an answer into a file a runner reads: blind file, `NEXT-<n>.md`, `materials/`, DevLog, a brief or a message. If `materials/` holds the paper's own measured value, tell the runner which file to leave closed.
- Files of papers that are running or finished are not edited.
- Facts and citations only, no sentences or figures of the paper. Rights class by `RIGHTS.md`; a record goes to the private set only with a concrete reason.
- `make_blind.py` is extended with a test for every new kind of leak it could catch.

## Known failures
| Fault | Effect | Guard |
|---|---|---|
| layer drawn over the whole part, recorded as sitting only in the wells | 21 of 23 values missed | geometry paragraph from the image, by two readers |
| inputs in the paper but not in the record (film heat capacity, strip thickness) | a miss that looked like an engine fault | second reader looks for omissions |
| an answer inside a locator text ("also given in the text as ...") | run not fully blind | locators name page, figure or table only |
| search window centred on the answer | run marked not strictly blind afterwards | `leaks.md`, windows |
| extraction at one minute per paper | 9 major and 12 minor errors in 10 records | second reader for every record |
| paper rejected by text search alone | a usable paper lost | say what was read; such rejects count as unverified |

## Done
Every pair passes `--check`, was read by eye by someone who did not write it, and holds inputs, definition, limit and mode rule for each graded target. `NEXT-<n>.md` carries the finished leak check. `use.csv` has one line per paper looked at.

Time (2026-12-26, one agent each, wall time): 23 papers read into records in 15 min, 48 papers pre-checked and 19 recorded in 18 min; second reading of 12 records about 15 min; preparing a round of 16 to 24 papers 10 to 17 min; leak check of 7 to 24 files 4 to 12 min. No solves, little memory. Reading this fast makes errors, which is why the second reader is not optional.

Checked while writing: `make_blind.py --check` on a finished pair, the tests, `pdftoppm` options. Writing a new pair was not run.
