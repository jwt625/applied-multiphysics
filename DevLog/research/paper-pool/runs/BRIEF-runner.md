# Brief for a blind run (all batches)

Goal: predict what a published paper measured, from its stated inputs alone, before seeing the measured values.

1. Read `CLAUDE.md`, `runs/NEXT.md` (rules, your batch), `../HOWTO-reproduce.md`, and your blind files `runs/blind/<id>.yaml`. Nothing else about the paper: not `*.key.yaml`, `LEAKS-NEXT.md`, `SECOND-READER.md`, the pool records, `references/`, the DevLogs or the web. No wildcards in commands that touch `runs/blind/`. If you remember published values, write that down before the first solve and do not use them.
2. Per paper: one parametric model `sims/<short-plain-id>.yaml` (clear title, named params with units, header with citation, DOI and an "Assumed: ..." sentence, default view shows the graded quantity) and one setup in `runs/<paper>/setup.yaml`. Use the shared command for every step: check, freeze, run, converge, vary, compare, report. No own run script. A hook only where the engine or command lacks a feature; name it as a gap.
3. Known-answer test first. Freeze setup, mesh, mode rule and limits before the first solve of the real case. Write the simple estimate, if the blind file asks for one, before `compare`.
4. `compare` opens the key. After that nothing changes: no tuning, no limit change, no second choice of mode. A setup error found later is a new numbered attempt, marked not blind, with the first result kept.
5. A miss is a result. Say what the evidence shows about its cause and otherwise "cause open". If the simple estimate also passes, say that the paper checks inputs more than the solver.
6. Do not write in `eval/`, `apps/`, `packages/`, `materials/` or existing `sims/` files; others are using them. Engine faults and missing features go in your report with file and line.

Machine: `nice -n 10`, Node `--max-old-space-size=1536`, process under 2 GB, one heavy process at a time, logs in `logs/` with a timestamp in the name. Do not sleep-wait. No git, no `rm -rf`, no NAS or /Volumes, never search from /, no macOS open, no agents of your own. No emoji, ISO dates, timestamps from `date`. No invented numbers, no COMSOL values, no absolute paths or personal details in repo files. Scratch: your own named folder in the session scratch folder.

Report, under 300 words for the batch: table of target, measured, simulated, error, limit, verdict, simple estimate; converged or not; inputs that matter; what was assumed; anything remembered; gaps in engine or command; time and peak memory; what was not checked.
