---
name: run-agents
description: How to split work in this repo over subagents, brief them, track them and merge their results without them damaging each other's work. Use when you coordinate two or more subagents here, write a brief for one, or give a progress report on such work. Not for a task you can finish yourself in a few minutes, and not for the content of a job - the other skills in this folder hold that.
---

# Run agents

Goal: many jobs at once, each with one owner, no lost work, and a status that is true when it is given.

Files here: `brief-rules.md` (rules to paste or point to in every brief). First written from one session of 140 agents on 2026-12-26.

## Before you start one
1. Is it more than a few minutes, or does it need a reader who has not seen your view? If neither, do it yourself. The coordinator does small fixes only and does not build.
2. Count the agents that run now with the agent list, never from memory. At most 10 at once. A finished agent that waits for its own background solve wakes up again and counts.
3. Name the files the agent owns. Two agents never own one file. For a shared file the second agent sends the exact lines to the owner.
4. Check what is frozen: while blind runs are active nobody edits `materials/*.yaml` or `packages/{core,geom,materials,mesh,physics,post,spec}/src`, because the runs check these files by hash. Which runs are active: ask `node packages/eval/src/repro/cli.ts <setup.yaml>` for each run folder in question.

## Write the brief
Order that worked: repo and what to read first; goal and why; numbered steps; what it owns; what it must not touch; `brief-rules.md`; report format with a word limit and "what you did not check".

- Point to the runbook or skill instead of retyping it. When three or more agents get the same rules, write them once into a file and name it (for blind runs this cut the brief from about 3,000 characters to under 1,000).
- Give decisions already made, with the reason, so they are not made again.
- Say how the last job of this kind failed. The leak checker that was told "the last check still found hints in 7 of 17 files" found five more.
- Give one own scratch folder per agent. In a shared one an agent overwrote another's script.
- Any network access: the rate limits and the list of closed sites from `scout-papers` go in the brief. Once this was left out and an agent used up a daily request budget shared with another project.
- Do not state what you hope to find.

## While they run
- A new wish of the owner goes at once to the agent it concerns: "added to your task, the rest stands" or "replaces point 2". Quote the wish in the owner's words.
- A request marked ASAP comes first until it is live: pause agents and heavy runs that slow it, then follow "ASAP release" in the skill release-site.
- Never wait in the foreground. Answer questions of the owner before the next tool call.
- An agent that breaks its brief (memory, scope, count) is stopped or redirected at once, by its own process or task id.
- An agent that ended with "in progress" in its result: ask for state, last log time and ETA; do not start a second one on the same job.
- Reuse an agent that knows the material for the follow-up. Use a new one for any audit.

## When one reports
1. Read the result file, not only the message. Check one or two claims yourself (count files, run the check command).
2. Numbers in your log carry their source: "agent's printed tests: 163 of 163", not "tests pass".
3. Log one dated line in the DevLog of that work (`date '+%Y-%m-%d %H:%M %Z'`, never from memory): result, what is open, what was corrected.
4. Pass on what other agents need: a found leak, a changed path, a finished file.
5. Refuse proposals that fit the result: a limit widened because the simulation misses, a material value chosen because it agrees. Both were proposed and refused.
6. A correction that will apply again goes into the skill or runbook the same day.

## Progress report
Open with done or not, verified or not, and the ETA. One table for the whole effort: item, plan, done, running, left. Then what needs the owner: numbered, each with a recommendation. Plain titles, no agent ids, batch letters or case numbers. Keep an open list of what the owner must decide or supply, and repeat it at the end of each message until it is settled.

## Known failures
| What happened | Rule |
|---|---|
| "10 agents running" was said while fewer were active; two were paused for nothing | count from the live list before you say or do anything about it |
| 8 agents asked Crossref at once: HTTP 429 | one owner per site, shared limiter in `tools/literature/hosts.py` |
| The limit on the JavaScript heap did not limit the solver: 6 GB and more | bound the whole process, see `run-blind` |
| Result files were to be written to a git-ignored folder and would never have been published | `git check-ignore -v <path>` before you put an output path in a brief |
| A log held template marks because the numbers came later | search your DevLog for `@@` and `TODO` before you call it done |

## Done
Every agent has reported or been stopped, each result is in the DevLog, files without an owner are listed, scratch folders of finished agents are listed for clean-up (named files, never `rm -rf`).

## Cost
Wall time per agent on 2026-12-26, median (longest), follow-up work included: record audit 13 min (68), extraction 15 (60), blind run batch 17 (83), material collection 21 (28), release audit 15 (36), cases for the dashboard 55 (113), web features 70 to 160. Leak checks 4 to 12 min.
