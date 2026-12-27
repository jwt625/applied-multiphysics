# Briefs for the three agents

Add `.claude/skills/run-agents/brief-rules.md` to each and fill in the angle brackets.

## Reader
> Use the skill prepare-blind, part 1. Papers: `<ids or list>`, local copies in `references/multiphysics/<id>/`, about `<n>`. Leave out papers already in the pool. Write records to `DevLog/research/paper-pool/<folder>/` with a README table (record, topic, grade, readiness, formula passes, main missing input, filter stage that would have caught the problem). No lower bar to raise the count; a rejection that names the missing input is a full result. No simulations, no network. You own that folder and new lines in `use.csv`.
> Report under 250 words: papers looked at, stopped at the pre-check, records by grade and topic; physics new for the pool; most common missing item; which to run first; what you did not check.

## Second reader
> Use the skill prepare-blind, part 2. You did not write these records: `<folder>`. An error in a record becomes a false miss or a false pass. An earlier record misread one figure and the run failed 21 of 23 values. Order: `<papers a formula does not reproduce first>`. A record whose targets a formula reproduces needs a short check only. Then make the blind pairs of the best `<n>`, `runs/NEXT-<n>.md` and `runs/LEAKS-NEXT-<n>.md`. Do not touch blind files that exist.
> Report: table of paper, verdict, errors corrected, open judgement calls; run order; what you did not check. No measured values in the report.

## Leak checker
> Use the skill prepare-blind, part 3, with leaks.md. You wrote none of these files: `<stems>`, listed in `runs/NEXT-<n>.md`. The last check found hints in `<x>` of `<y>` files that the preparer had missed. Try to break them. Known points to judge: `<list>`. Originals to your scratch folder first. You own these blind files and keys, `NEXT-<n>.md` and `LEAKS-NEXT-<n>.md`. Do not edit `make_blind.py`: list its weak points. No simulations.
> Report: per paper ready or not, kind of leak found and fixed, wrong inputs found with page, what remains uncertain, what a runner must be told. No measured values in the report.
