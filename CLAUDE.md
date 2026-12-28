# applied-multiphysics: agent guide

Browser-native, agent-native multiphysics simulation (GPL-3.0-or-later). Plan and decisions: `DevLog/DevLog-001-plan-poc-and-eval.md`. Interfaces between packages: `DevLog/contracts/CONTRACTS-v0.md`. Research: `DevLog/research/`.

## Layout
- `packages/*`: engine packages (`@amp/core`, `geom`, `mesh`, `spec`, `physics`, `post`, `rt`, `eval`, `agent`). Pure ES modules that run in a Web Worker and in Node.
- `apps/web`: SvelteKit static workbench + Play views.
- `eval/cases/{a,b,c}`: evaluation cases (`amp-eval/0`). `eval/expected/`: generated reference values.
- `validation/`: uv Python project with open reference solvers and generators.
- `materials/`: one YAML per material; each value has unit, basis, source, ISO date.
- `DevLog/`: `DevLog-NNN-title.md` per workstream; `lanes/`, `audits/`, `research/`, `contracts/`.

## Rules
- No emoji anywhere. ISO dates (`YYYY-MM-DD`).
- Never invent numbers. Every physical value is sourced or `N/A`; estimates are labelled.
- Write your plan into your DevLog before coding; log progress with timestamps; edit only the paths your lane owns.
- New code: TypeScript, erasable syntax only. Ported atlas code: `.mjs` + `.d.mts` with a port header (contracts C1).
- Python: `uv` only (never pip). Node: pnpm.
- The owner's own COMSOL models and results may be used locally as benchmarks. Never put their files, configs or values in tracked files, commits, PRs, the site or outside services. Publish only the rebuilt models. (Replaces DevLog-001 Q5 for local use, 2026-12-27.)
- Rights check per file before porting or citing; keep Apache-2.0 NOTICE files intact.
- Machine etiquette: `nice -n 10` for heavy runs, Node `--max-old-space-size=1536`, Python BLAS threads <= 2, one heavy process per lane. Check a port is free before binding; use uncommon ports. Logs go to `logs/` with a timestamp in the filename.
- Do not run git (the coordinator commits). Never write absolute local paths or session scratch paths into tracked files; write `<scratch>/...` or a repo-relative path. Do not edit sibling repos (eo-modulator-atlas, advanced-packaging-atlas): read only.
- Skills in `.claude/skills/`: use the matching one for papers, blind runs, measured cases, materials and releases. Every subagent brief names `.claude/skills/run-agents/brief-rules.md`.
- While blind runs are active: no edits in `materials/*.yaml` or `packages/{core,geom,materials,mesh,physics,post,spec}/src`; the runs check these files by hash.
- Blind runners never open `*.key.yaml`, files with `LEAKS` in the name, paper-pool records or `references/`: they hold the measured answers.
- Blind runners never open `validation/paper-regression/`.
- When the owner asks for something ASAP, it comes before all other work until it is live: see "ASAP release" in `.claude/skills/release-site/SKILL.md`.
- UI: dark by default, sharp corners, dense, minimal text with details in tooltips; plots show data only, in absolute units.
