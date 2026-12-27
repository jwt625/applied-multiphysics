---
name: collect-material
description: Collect published property values of a material into the observation tables, have every value checked against its source, correct the tables, sort rights, and draft a default. Use to add a material or property, import refractiveindex.info data, audit or correct a table, or prepare a new default value. Not for changing a default that simulations already use without the owner's word, and not for papers with an experiment to simulate (prepare-blind).
---

# Collect a material

Goal: one row per published value, with unit, form, conditions, place in the source and read status; then a default that rests on them.

Read first: `materials/observations/FORMAT.md` (binding), `DevLog/DevLog-080-materials-atlas-plan.md` section 6 (quality rules), `DevLog/research/source-scouting/S5.md` (sources), one earlier audit such as `DevLog/research/materials-atlas/AUDIT-copper-plated.md`.

Agents: **collector**, then an independent **auditor**, then a **corrector** (may be the collector). The auditor never collected the table.

## 1. Collect
1. New files only: `materials/observations/<id>.csv`, `<id>.sources.csv`, `curves/<obs_id>.csv`. A film, a plated or a doped form is its own form or id, never mixed with bulk.
2. State the order of need: which simulation or solver needs which value.
3. Read the original where it is open or in the local cache. Otherwise `secondary` or `primary_abstract`, and say so. At least two independent sources for a value that matters.
4. Per row say measured, derived, evaluated, fitted (to what), calculated or assumed. Rows of one parameter set share a `set_id`; never mix two sets.
5. Optical constants: `node packages/materials/scripts/import-rii.ts <unpacked database> <output folder>` with the entries listed in `packages/materials/scripts/rii-entries.yaml` (CC0). Write to a scratch folder first and compare: tables were edited after the last import.
6. Do not choose a default and do not touch `materials/*.yaml`. Recommend in the report.

Search by material and property with no lower year limit: whole journal volumes gave 0 to 6 useful papers in 20, and a ten-year window would have lost 19 of 30 good sources.

## 2. Audit
1. Compare **every** `primary_read` row with the page image: value, exponent, unit, sign, temperature, direction, form, method, place. For a few hundred rows this takes about ten minutes; no sampling needed.
2. Evaluate every complete parameter set at points the source prints. A set that does not reproduce its own source is marked not to be used.
3. Look for labels that promise too much: compilation or database called measured, model input called property, fit error given as uncertainty, reduced or biaxial modulus called Young's modulus, constant-field and constant-displacement values mixed.
4. Explain large disagreements, or say unresolved. Never average them away.
5. Name circular values: fitted to a device of the kind that a simulation will test.
6. Rights remarks per source, then recommended defaults with range and conditions.
Result: `DevLog/research/materials-atlas/AUDIT-<id>.md`, one page and an error table with exact corrections; calculations beside it. The table is not edited.

## 3. Correct
Copy the tables to scratch. Confirm each correction at the source; if you disagree, say so and leave it. Rejected values stay as rows, marked with the reason. Prove afterwards that the value, unit and curve columns changed only where the audit says so.

## 4. Rights
- Publish by default: numbers read from published papers and data sheets, in our own table, each with its original citation and place. No copied text, figure or layout.
- Local only with a concrete reason: a stated term about the data itself that the owner decided to respect, or a restricted document. Such rows go to the git-ignored folder `materials-private/`; the public sources file keeps a pointer with "values not published here". Split rows, not sources.
- State the terms as the source gives them in `LICENSES.md`, also when they are unknown. You are not a lawyer; unclear items go to the owner as a list.
- Notes, audits and drafts that quote a local value are local too. Search them before any commit.
- Move by copy, check row counts and checksums, then remove from the first place; keep a backup.

## 5. Draft a default
Draft in `DevLog/research/materials-atlas/drafts/<id>.yaml` in the format of `materials/*.yaml`, with range, conditions and the rows behind it; empty fields named with the reason. List which `sims/` and `eval/cases/` would change and by how much. Choose by the quality of the source, **never by which value makes a reproduction agree**; one plan argued that way and was sent back. A default becomes active only with the owner's word, with references made again, in its own commit, and not while blind runs are active.

For each value that simulations use, add an entry to `materials/observations/library-sources.yaml`, or the page label is wrong. Two audits found 59 and then 12 values falsely called measured.

## Commands
```
pnpm --filter @amp/materials observations             # all tables, 0 errors expected; warnings for new names are normal
pnpm --filter @amp/materials observations --public    # without the local set, as a visitor of the repo sees it
pnpm --filter @amp/materials spread                   # CSV: range over all rows beside the default
pnpm --filter @amp/materials validate                 # the curated files
pnpm --filter @amp/materials test
```

## Network
Open copies only, one request at a time, 30 s between requests to one site, through `tools/literature/hosts.py` where possible. Stop a site on 403, 429 or a bot check. Sites to leave alone and the rule against OpenAlex search: skill `scout-papers`. PDFs go to `references/<paper_id>/` (ignored by git), with `source.json` like the others. Closed papers worth buying: ranked list with full DOI links.

## Briefs
Collector:
> Use the skill collect-material, part 1. Material: `<name and forms>`. Order of need: `<properties, and what waits for them>`. Rows held already: `<files>`. Rules: `.claude/skills/run-agents/brief-rules.md`. Report under 300 words: rows by property and read status, disagreements, recommended defaults, present defaults that look wrong, closed papers with DOI links, what you did not check.

Auditor:
> Use the skill collect-material, part 2. You did not collect this: `materials/observations/<id>.csv`, `<n>` rows. Most important first: `<properties>`. Claims of the collector to test by your own calculation: `<list>`. Report under 300 words: rows checked, errors by severity, sets that fail, answers to the claims, defaults with range, rights, what you did not check.

## Done
Checker 0 errors with and without the local set; every primary row audited; corrections applied or refused with a reason; every source has a licence line; nothing local in public files.

Time (2026-12-26): collection 8 to 28 min for 75 to 460 rows, audit 6 to 12 min, correction 5 to 22 min.
Checked while writing: the four check commands except `test`. Not run: the import.
