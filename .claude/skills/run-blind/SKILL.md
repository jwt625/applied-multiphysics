---
name: run-blind
description: Simulate a published measurement from its blind file, freeze the setup, and only then compare with the measured values. Use when you are the agent that runs one or more papers of the pool (a NEXT-n batch), or repeats a finished one as a new attempt. Not for making blind files (prepare-blind) and not for the dashboard case afterwards (publish-measured).
---

# Run a paper blind

Goal: a prediction made without knowledge of the answer, with a frozen setup, a mesh study, input variations, and an honest result, pass or miss.

## Read, in this order, and nothing else about the paper
1. `CLAUDE.md`
2. `DevLog/research/paper-pool/runs/BRIEF-runner.md` (rules and report)
3. `DevLog/research/paper-pool/HOWTO-reproduce.md` (the command, setup format, worked example)
4. `DevLog/research/paper-pool/runs/NEXT-<n>.md` named in your task: general rules, engine facts and your batch. It must say that the leak check is finished. If not, stop.
5. `runs/blind/<stem>.yaml` of your papers

**Never open:** `*.key.yaml` (the command does it), any file with LEAKS in its name, the pool records in the letter folders, `references/`, `RIGHTS.md`, `SECOND-READER.md`, `GEOMETRY-RECHECK.md`, `ENGINE-FEEDBACK.md`, DevLog-079 to 083, the web. No wildcard and no `grep -r` over `DevLog/research/paper-pool/`: one search prints keys. Finished run folders are readable only as examples of the format, and not those of the same device or material.

If you remember a published value, write it under `assumptions` before the first solve and do not use it.

## Steps
All commands from the repo root: `nice -n 10 node --max-old-space-size=1536 packages/eval/src/repro/cli.ts <setup.yaml> <step>`; without a step it prints what is done and what is next.

1. **Model.** Look for a close one in `sims/`. New file `sims/<short-plain-id>.yaml`: parametric, header with citation, DOI and one "Assumed: ..." sentence, default view on the graded quantity. No YAML anchors: they break the spec and materials tests.
2. **Setup** `DevLog/research/paper-pool/runs/<paper>/setup.yaml`: targets, limits from the blind file, mode rule, mesh levels, variations of every assumed input over its stated range, one `known` case with an exact answer, the simple estimate for each target.
3. **Geometry.** Before any solve:
   ```
   node .claude/skills/run-blind/scripts/geometry.ts DevLog/research/paper-pool/runs/<paper>/setup.yaml --unit um --level 1,0.5
   ```
   Compare bounds, layer coverage, boundaries and conditions with the geometry paragraph of the blind file, sentence by sentence. In 3D the node levels along z must grow with the mesh level; an extrusion with a fixed number of slices does not refine, so use levels that are powers of 1/2 and check.
4. **`check`**, until it passes. It must also have worked out every simple estimate once: an estimate that fails for the first time in `compare` stops after the key is open. A search, transfer matrix or propagation script is first tested on an exact case.
5. **`freeze`**, before the first solve of a graded quantity. Trial solves before that use other sizes.
6. **`run`**, **`converge`**, **`vary`**. Then look into `attempt-<n>/`: `run.json`, `converge.json`, `vary.json` must exist and be complete. A crashed step is not a finished one.
7. **`compare`** opens the key. Nothing changes after it.
8. **`report`**, then fill in the TODO lines of `RESULT.md`.

## Hard rules
- No tuning of inputs, limits, mesh or mode choice after a graded result is seen. A miss is a result; it says what the evidence shows, otherwise "cause open".
- Never open `validation/paper-regression/`: it holds the measured answers of papers that were already compared.
- Another attempt while the key is closed: `freeze --reason "..."`, attempt kept, still blind. After the key is open: marked not blind, the first result stays the published one.
- Key places that are wrong or unclear: `compare --key-map <file.yaml>`; the setup stays. Which row belongs to which target follows from your frozen mode identification.
- If a simple formula passes as well, say that the paper tests inputs more than the solver.
- No edits in `packages/`, `materials/`, `eval/`, `apps/` or existing `sims/`: other runs check them by hash. A missing feature goes into a small hook and is named as a gap in your report (HOWTO asks for a row in `ENGINE-FEEDBACK.md`: the coordinator adds it, because that file names results).
- No values computed with COMSOL.
- Memory: 2 GB for the whole process. The command stops a larger solve; your own scripts do not, so estimate first and try the coarsest mesh. One heavy process at a time.

## Traps of this engine, seen in runs
Check each against the code, some may be fixed: `ENGINE-FEEDBACK.md` is closed to runners, so the coordinator lists open ones in `NEXT-<n>.md`.
- The library permittivity is a low-frequency value. At optical frequencies give the index yourself.
- An absorbing layer too near or too thin adds false loss: repeat with it moved and thicker.
- Modes are picked by shape, never by number; test the rule on a case with two equal frequencies. Free bodies have motions at 0 Hz.
- A hook gets parameters in the unit they are written in.
- A function of time given to the heat solver without `time: true` is taken as constant.
- Points of `probe` and `reduce` are plain numbers: they do not follow a changed thickness.

## Brief for an agent
> Use the skill run-blind. Round `<n>`, batch `<letter>`: `<papers in order>`. Known points: `<engine facts, no hint about the result>`. Rules: `.claude/skills/run-agents/brief-rules.md`; you own your run folders and your new `sims/` files. If a paper cannot be run as specified, say why and go on to the next. Report under 300 words: table of target, measured, simulated, error, limit, verdict, simple estimate; how blind; which inputs matter; gaps in engine or command; time and peak memory; what was not checked.

## Done
All seven steps show `done`; `RESULT.md` has no TODO left; misses, remembered values and departures from the rules are named; the report is given. One batch is 1 to 4 papers.

Time (32 batches, 2026-12-26): median 17 min, longest 83 min of wall time per batch, solves included. Peak memory 1.1 to 1.9 GB in batches that kept the rule; trial meshes went over it, up to 8.5 GB, in four early runs with their own scripts.
