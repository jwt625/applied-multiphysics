---
name: scout-papers
description: Find published experiments that this engine could reproduce, filter them by title and abstract before any download, and cache the open copies under rate limits. Use when the pool needs more papers, a thin physics topic needs candidates, or papers downloaded by hand must be filed. Not for reading a paper into a record (prepare-blind) and not for material values (collect-material).
---

# Scout papers

Goal: a queue of papers with a measured result and stated geometry, materials and conditions; the open ones cached and checked.

Read first: `DevLog/research/paper-pool/BRIEF.md` (what makes a paper usable), `DevLog/research/source-scouting/next-set.md` (method and counts of the last wave), `DevLog/DevLog-081-multiphysics-atlas-literature-plan.md`.
Tools: `tools/literature/` (`scout.py`, `fetch.py`, `hosts.py`; settings in `scout.toml`, people and labs in `scout-people.csv`).
Cache: `references/multiphysics/<paper_id>/` with `paper.pdf` and `text.txt`, `manifest.jsonl`, `use.csv`; ignored by git.

## Steps
1. **Coverage.** Table of physics and boundary conditions in `packages/physics/src` against usable papers held. Aim at the thin topics, and set the topics in `scout.toml`.
2. **Harvest and score**, metadata only (network: harvest, refs):
   ```
   uv run tools/literature/scout.py harvest        # free APIs, answers cached, can be resumed
   uv run tools/literature/scout.py refs           # papers cited by our usable papers
   uv run tools/literature/scout.py people
   uv run tools/literature/scout.py score
   uv run tools/literature/scout.py test           # the filter on papers already graded
   uv run tools/literature/scout.py dropped 20     # random sample of what the filter dropped: read it
   ```
3. **Read title and abstract** of everything above the cut: `scout.py show TOPIC [N]`. Write a verdict per paper (keep, reject, unsure; reason; what was read) into `scout-verdicts.csv`. For unsure ones `scout.py look ID` fetches the open copy and lists lines with dimensions.
4. **Queue and fetch** (network):
   ```
   uv run tools/literature/scout.py queue 60
   uv run tools/literature/fetch.py --queue next-queue.csv --only <id> <id> <id>    # test with three, open them
   uv run tools/literature/fetch.py --queue next-queue.csv                          # then the rest, in the background
   uv run tools/literature/fetch.py --list                                          # done, waiting, refused
   ```
   `tools/literature/run.sh` runs the default queue in the tmux session `literature`.
5. **Check** that title, authors and year on page 1 are the paper asked for. A wrong file goes to quarantine, never into the pool.
6. `uv run tools/literature/scout.py listing`, then update `next-set.md`: counts per stage, refusals per site, gaps left, order of extraction. Closed papers go in a ranked list with full DOI links for a download by hand; read their abstract before you ask for that.

Papers downloaded by hand: copy (never move) into `references/multiphysics/<paper_id>/`, make `text.txt`, append the manifest line in the format of the others, check title and pages.

## Hard rules
- One shared limiter: every request goes through `hosts.py` (30 s per site, longer where it says so). A site that answers 403, 429 or with a bot check is closed for the day. The limit counts the final site after redirects.
- Sites in `LEAVE_ALONE` of `hosts.py` are never contacted. No OpenAlex search calls: its small daily budget is shared with another project. Crossref: one agent, one request at a time.
- No logins, no shadow libraries, no paywall workarounds, no e-mail or project name in a request.
- Nothing is downloaded before a verdict on title and abstract.
- Never delete, move or overwrite a cached paper, also a rejected one: note "kept for later" and the reason in `use.csv`.
- Copy `manifest.jsonl` and `use.csv` to scratch before a change, append only, compare row counts after. `use.csv` once lost 48 rows; it has mixed line endings, so do not rewrite it with a CSV library.
- PDFs, text and abstracts stay local. The downloader stops below 10 GB of free disk.
- COMSOL deposits: only the measured columns are used.

## What the counts say (2026-12-26)
- Selection by hand with evidence beats drawing at random: about 32 of 57 usable against 2 of 32.
- Abstracts promise too much: of six papers that looked usable, one was. In the last two groups 12 of 23 and 16 of 48 were usable after reading.
- Usable types: theses, NBS and NIST and NASA reports, benchmark problems, papers on design and characterisation of one device.
- The filter wrongly drops old reports without an abstract: read NIST and NBS titles by hand (13 recovered from 525).
- Words with two meanings bring in other fields ("microchannel", "flip-chip", "residual stress"): ask for a second word of the field and drop whole arXiv classes and journals.
- The filter test uses papers its word list came from, so its numbers are optimistic.

## Brief for an agent
> Use the skill scout-papers. Topics: `<list>`. At least `<n>` candidates with DOI, evidence of dimensions and measured values and what was read (title, abstract, full text), then cache the best `<n>` open ones. You own the data files of `tools/literature/`, new folders in `references/multiphysics/` and `DevLog/research/source-scouting/next-set.*`. Rules: `.claude/skills/run-agents/brief-rules.md`. Report under 300 words: candidates by topic and priority, cached and refused per site, gaps left, closed papers worth a download with full DOI links, order of extraction.

## Done
Every kept paper has a verdict with a reason; every cached one is in the manifest with a checked title; the counts add up; no site was asked after a refusal.

Time: about 75 min for 309 candidates and 62 cached papers with one agent; the download goes on in the background.

Checked while writing: `show`, `dropped`, `--list`. Not run, because they use the network or write: `harvest`, `refs`, `people`, `score`, `test`, `look`, `queue`, `listing`, a fetch.
