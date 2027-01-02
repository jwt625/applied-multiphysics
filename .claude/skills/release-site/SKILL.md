---
name: release-site
description: Release this repo's web site - independent audit on a clean tree, commit of exactly the audited files, release by a version bump (which deploys), live check and CI. Use when the owner asked to publish finished work, or when you are asked to audit a release candidate. Not for unfinished work of other agents, and not for a plain local build to show something.
---

# Release the site

A push to the branch `release` deploys https://outside5sigma.com/applied-multiphysics/ (Cloudflare, see `deploy/README.md`); a push to `main` does not. `merge-pr.sh` moves `release` when a merge raises the version. Several agents write in the working copy at the same time, so a release is built from a **list of files on a clean tree**, never from the working copy.

Roles: the **builder** gives a file list and a lane log; an independent **auditor**, who built none of it, makes the clean tree and the final list; the **coordinator** commits, pushes and checks the live site. Only the coordinator runs git commands that write.

Scripts here, in `scripts/`: `content-scan.sh`, `private-numbers.py`, `check-measured.py`, `sw-update.mts`, `stage-list.sh`, `merge-pr.sh`, `live-check.mts`.

## ASAP release (owner, 2026-12-28)
When the owner asks for something as soon as possible, this replaces steps 1 to 3. Goal: live about 15 minutes after the change is ready.
1. Pause other development, agents and heavy runs that slow it down. No other merge until it is live. Tell the owner the time in minutes at once.
2. Release that change alone. If `main` already holds unreleased engine work that needs long checks, make the release from the last released commit plus the change, and tell the owner.
3. Before the merge only: CI green, `git diff` read for private data, product names and local paths, the build with its private check, and one look at the changed page.
4. Merge, watch the live version, open the changed page on the site, tell the owner.
5. Afterwards: full suite, regression, all models in the browser, work log, tables. A fault found then is repaired in the next release at once.

On 2026-12-28 a correction of labels waited 28 minutes for the full checks after CI was green, and was live 43 minutes after the request.

## 0. Before
- The owner said to publish this. An explicit hold wins.
- A local build was shown first and its address given.
- The release has a purpose in one sentence; everything else stays out and is named.

## 1. Clean tree (auditor)
From the repo root, with `A=<scratch>/audit` and `T=$A/tree`:
```
mkdir -p "$T" && git archive HEAD | tar -x -C "$T"
# copy each listed file from the working copy into $T, keeping its path:
while IFS= read -r f; do mkdir -p "$T/$(dirname "$f")" && cp -p "$f" "$T/$f"; done < "$A/files.txt"
(cd "$T" && pnpm install --frozen-lockfile --offline && mkdir -p logs)
```
The offline install takes seconds and almost no disk. Do not link `node_modules` folders of the packages from the working copy: `@amp/*` would then point to the unaudited sources.

Build the list from the builder's list plus `git status --short`, and follow the imports. **Mixed files** (a file with lines of this release and of another job): put a release version into the tree with only the lines that belong, and say so. New binary previews count as files. The audit report is on the list too; hash it last.

Copying an existing tree instead: anchor every exclude (`--exclude '/apps/web/build'`; a bare `build*` also drops `src/.../build.ts`), then `diff -rq` against the source.

**Two fixes at once.** Two repairs that each pass alone are put together in one tree and tested together before the first push: on 2026-12-27 each of two passed its own tests, and a web test failed as soon as both were in.

**Moving base.** If the release before this one is not committed yet, start from its audited tree and compare with HEAD once it is. If HEAD moves during the audit, make the final tree from the new HEAD plus the listed files, run types, web tests, tests of the packages that changed and the build there again, and make list and hashes from that tree.

## 2. Gates, in the clean tree
| Gate | Command | Seen |
|---|---|---|
| types | `pnpm check`, judged by its exit code, never with `-s` | 29 s |
| tests | `pnpm --filter ./apps/web test`; all packages: `pnpm test` | 29 s; 259 s |
| build | `BASE_PATH=/applied-multiphysics pnpm --filter ./apps/web build` (ends with the private check) | 8 s |
| base path, headers, content policy | the same build with `VITE_AMP_HOOKS=1`, then in `apps/web`: `BASE_PATH=/applied-multiphysics node scripts/base-check.ts <shots folder> <free port>` | under 1 min |
| models | in `apps/web`: `node --max-old-space-size=1536 scripts/e2e-smoke.ts --only <ids> --skip-play --port <free port> --tag audit` | minutes |
| every plot and table of every model, at every step | when models, fields or steps changed: `nice -n 10 node --no-warnings apps/web/scripts/plot-check.ts [ids]` from the root; no browser, coarse meshes; exit 0 = none ends in an error | all models: 5 min |
| landing, header and Compute controls, Play | the same script with `--skip-sims --port <free port> --tag audit2`; `--only` leaves out landing and controls | 40 s |
| landing previews | part of the web tests; in `apps/web`: `node scripts/preview-inputs.ts` lists pictures whose model file or material values changed; make them again with the printed command (needs the build with hooks) and look at each | 1 s |
| large pictures of the examples page | every release, in `apps/web`: `nice -n 10 node --max-old-space-size=1536 scripts/landing-links.ts --part 1/4 --port <free port> --out <shots folder>`, then 2/4, 3/4, 4/4 (two at a time; `--only <ids>` for single models; `--base <address>` for the live site). It opens the link of each picture, presses Compute once and compares study, plot, colour range, movement and the drawing with the picture. Look at the pairs it writes. A picture is a saved plot of its model file: after a change of the model or the view make it again with `scripts/banner-media.ts --only <id>` (build with hooks) and look at the frames, never edit a picture | about 1 min a part |
| comparisons with calculations | the models smoke fails when a value outside its limit is new, has moved or passes now; after a wanted change: `node scripts/compared-models.ts <smoke log>` in `apps/web`, then the result in the catalog | 1 s |
| fast evaluation set | EM-01 EM-04 HT-01 HT-02 HT-03 SM-01 SM-02 WO-01 RF-21 AC-02, each `node --max-old-space-size=1536 packages/eval/src/cli.ts --case <id> --fields ts` | about 1 min |
| contents | `sh .claude/skills/release-site/scripts/content-scan.sh "$T" "$A/files.txt" .` | 1 s |

Use `nice -n 10` and `NODE_OPTIONS=--max-old-space-size=1536`. The type check, the site build, the models smoke and some pictures of `landing-links.ts` need more than 2 GB for the whole process tree (2026-12-31); allow 4 GB. Move the plain build aside before the one with hooks; the site is built without hooks.

## 3. What gates do not see
1. **Numbers:** measured cases against the frozen runs (values, limits, verdicts, number of misses) with `check-measured.py`. Solve a sample again, one case after the other: `node --max-old-space-size=1536 packages/eval/src/cli.ts --case MEAS-NNN --json > <folder>/MEAS-NNN.json` (exit 2 = a graded value misses, not a crash), then give the folder to the same script; for data pages a random draw with a stated seed, page and download against the table. When an engine package or a library value changed since the last release, repeat all of them against the stored records first: `node --no-warnings packages/eval/src/regress/cli.ts merge` (exit 2 = values moved). Records that move are made again with `measured-record.ts` in the commit that moves them, together with the sentences of the case file that name a pass or a miss.
2. **Labels:** nothing called measured that is quoted or calculated; blind results are the published ones; later findings dated and marked not blind. Whatever `RESULT.md` says was remembered or seen before the run (the script prints it) must stand in the case's `known_issue`, which is always in the open; a row note or a later finding is only a tooltip.
3. **Rights:** no sentences or figures of papers (compare runs of seven words with the local text), licences and attribution shown, no private value or name. Private values: `uv run --no-project python .claude/skills/release-site/scripts/private-numbers.py . --root "$T" --list "$A/files.txt"` from the repo root compares the release with the private tables in the git-ignored `materials-private/` and prints places, never values (exit 1: look at each place; exit 2: nothing was compared, which is not a pass). Run it on `apps/web/build/data/materials` of the clean tree as well.
4. **Text a visitor sees:** no case numbers in prose, batch letters, file names, DevLog words, local paths, emoji.
5. **Pages:** screenshots at 1440 and 390 px of everything that changed. Look at each at full size. Overlap, cut columns, sideways scroll, empty default views, filter counts that do not add up.
6. **Side effects:** an engine or material change in the list: does any other result move? If so, it leaves the release or gets its own.
7. Selectors of `apps/web/scripts/e2e-smoke.ts` still match what they mean.
8. **Returning visitors:** `node .claude/skills/release-site/scripts/sw-update.mts <old build> <new build> <free port> "<text only the new version shows>"`. Pages come from the network since 0.3.16, so the first visit after a deploy must show the new page and it must work, also for somebody who was here only once. Visitors whose last visit was before 0.3.16 see the old page once more, and it may not work until they load it again.

Report in `DevLog/audits/<date>-<name>.md` (no scratch paths, no private values): ready or not, blockers with exact fixes, smaller faults, checks with counts, what was not checked. Beside the tree: `files.txt` (one path per line) and `sha256.txt`:
```
(cd "$T" && xargs shasum -a 256 < ../files.txt > ../sha256.txt)      # when files.txt lies beside the tree
```
A fix after the audit means: new file in the tree, gates that touch it again, new hash list, and the auditor's word.

## 4. Commit and push (coordinator)
```
git fetch origin && git status -sb | head -1          # not behind
sh .claude/skills/release-site/scripts/stage-list.sh "$T" "$A/files.txt" "$A/sha256.txt"
git diff --cached --stat | tail -1                    # read the list; nothing staged that is not listed
git commit -q -m "<one line: what a visitor gets, with counts>"     # plus the attribution line your session asks for
git push -q origin main                               # merged, not deployed
git push -q origin HEAD:release                       # release: only with a raised version
```
The script writes the audited content straight into the index and leaves the working copy alone, so afterwards `git status` still shows other agents' work, and mixed files as changed. Files corrected in the tree only must also be copied to the working copy, **except mixed ones**; keep the earlier version in scratch. To undo a wrong staging before the commit: `git reset -q` (index only).

### By pull request (the usual way since 2026-12-27)
Merging and releasing are two steps, to keep the load on GitHub and Cloudflare low (owner, 2026-12-27):
- **A change:** its pull request leaves the version alone and adds its lines under `## Unreleased` on top of `CHANGELOG.md`: what a visitor gets, in plain words. Push a branch once it is finished and checked locally, not for every commit: each push to an open pull request runs CI. Checked locally means the command of CI itself, before every push and also for a change of text only (owner, 2027-01-01): `pnpm check` and `node packages/eval/scripts/tests.ts --quick --jobs 2`, both to the end (4 jobs need over 3 GB). The README is the source of the About page and has tests; a new test file needs its recorded time (`--all --only <file>`, then `--write-slow`). On 2027-01-01 CI failed twice on faults that this command shows in about a minute. Finished branches that belong together go into one pull request.
- **What is new** (owner, 2027-01-01): a release with something for visitors brings its page, newest first in `apps/web/src/lib/news/entries.ts` (the box shows the pages from old to new, page 1 is the oldest one missed). A small update, such as a single repair, gets no page: its version goes into `WITHOUT` in `apps/web/test/news.test.ts`, and its line is left out or joins the page of the next larger release. At most four pages: a fifth takes the oldest entry out, with the films no other page uses (owner, 2027-01-01). The About page shows the same pages. An entry has a title, a short line, one to three items in plain words, each tied to a line of its changelog section. Up to three films (`apps/web/static/previews/new/<name>.mp4` with the first frame as `<name>.webp`, 640 x 480, no sound, under 250 kB, one thing large, readable at a third of the box, end meets start, solved fields only), made with the real page, where there is something to see. The entry may be prepared while its lines stand under "Unreleased"; correct version and date with the release. `news.test.ts` checks it, `apps/web/scripts/news-check.ts` the box and `apps/web/scripts/version-check.ts` the question to refresh.
- **A release** bundles the changes of a finished stretch of work, not one or two examples. Release earlier only when the owner asks, or to repair a fault on the live site. Its pull request, on the newest `main`, raises `version` in `package.json` and `apps/web/package.json` (both the same) and turns `## Unreleased` into `## <version> - <date>`, shortened to what matters, with one to three sentences of summary above the list: what a visitor can do now that was not possible before, in plain words, new features first (owner, 2026-12-27); it may carry the last change of the bundle. Third number for small features, new example models and corrections (the usual case); second number only for large additions, such as a new kind of physics or study (owner, 2026-12-27). 1.0.0 only on the owner's word. The packages in `packages/` keep their own numbers. It brings its page of "What is new", as described above, with this version and date, unless it is a small update; pages and films of earlier versions stay. Update the progress table of `DevLog/DevLog-085-owner-model-rebuilds.md` in it when a rebuilt model is added or compared.
- `sh .claude/skills/release-site/scripts/merge-pr.sh <pr>` from the worktree of the pull request, in the background: it stops if a check failed or the head differs. With the version of `main` it merges and nothing is deployed. With a raised version it also makes the tag and the GitHub release from the changelog entry and moves the branch `release`, which deploys. Do steps 1 to 3 on the bundle and step 5 after it.
- Clean up after every merge (owner, 2026-12-27): `merge-pr.sh` deletes the branch on GitHub. When nobody needs the worktree any more, run `sh .claude/skills/release-site/scripts/clean-merged.sh` (lists), then with `--go`: it removes GitHub branches, worktrees and local branches whose tip is the head of a merged pull request or is contained in one (branches joined into a batch). A release is not done, and is not reported as done, before this has run and `git branch -a` shows only open work (owner, 2026-12-28). Branches that were rebased or squashed under another name have no pull request: check that their work is merged, then `git worktree remove` and `git branch -D` by name.
- `version.test.ts` checks that package files and changelog agree.

## 5. Live check and CI, both in the background
Only after a release. CI runs on pull requests, not again on `main`.
```
nice -n 10 node .claude/skills/release-site/scripts/live-check.mts https://outside5sigma.com/applied-multiphysics/ <scratch>/live <model id>,<model id> "<text only the new version shows>"
gh run list --limit 1 --json databaseId,headSha,status
gh run watch <id> --interval 30 --exit-status; gh run view <id> --json jobs --jq '.jobs[]|"\(.name) \(.conclusion)"'
```
Start `live-check.mts` about a minute after the live page shows the new version: pages and files do not all change at the same moment. A 404 in the first minutes is repeated before it is judged.

Look at the screenshots. For new routes also fetch a direct address, a wrong name and a download with `curl -s -o /dev/null -w "%{http_code}"`. CI has two short jobs (5 minutes in total, the owner's limit): types with the fast unit tests, and a small browser check. The slow tests, all models and the evaluation cases run only in step 2, so they are not skipped there. `gh run view <id> --log-failed` shows why it failed. A site you broke is repaired first, before anything else.

Then one dated line in the DevLog with the commit, what was checked live, and what waits for the next release. Tell the builders that their files are free again.

## Known failures
| What happened | Guard |
|---|---|
| CI smoke read a new result tag as the "failed to open" banner; seven models were not solved | step 3.7 |
| live check reported a hang because it waited for a button that is always there | `live-check.mts` waits for "solved in" |
| `base-check.ts` stopped in a fresh tree: no `logs/` | create it (step 1) |
| a page linked to a part that was not in the release | release version of the mixed file |
| two misses missing in a case; dozens of values falsely called measured | steps 3.1 and 3.2 |
| `.gitignore` itself named a private record | content scan covers every listed file |
| a test process stood still for 11 min with 1.5 s of CPU time (JIT compiler of Node 23.7); the file alone passed in 1 s | write test output to a log, not through a filter; compare CPU with wall time (`ps -o etime,time`); stop it, run that file alone, then run the package tests in separate commands |
| the old version came from the service worker | the live check blocks service workers; returning visitors: step 3.8 |
| a release was merged although CI had cancelled its browser job at the time limit: `gh pr checks` exits 0 then | `checks-passed.sh`, called by `merge-pr.sh`: at least one check, and every one ended with success |
| a remembered value that was graded stood only in a tooltip | step 3.2 |

## Brief for the auditor
> Use the skill release-site, steps 1 to 3. You built none of this; do not trust the builder. Release: `<purpose>`. Builder's list: `<file>`; lane log: `<file>`. Not in this release: `<items>`: confirm that they are out. Points to look at closely: `<list>`. Own folder `<scratch>/audit-<name>/`. Fix nothing in the repo; corrections go into the tree and into your report. Rules: `.claude/skills/run-agents/brief-rules.md`. Report under 400 words: ready or not; blockers with file, line and fix; smaller faults; paths of tree, list and hashes; what you ran with counts; what you did not check.

## Done
Audit says ready; the commit holds exactly the list; the live check prints `ok`; every CI job passed, or a failure is explained and logged.

Time (2026-12-26, three releases of 154, 60 and 332 files): audit 12 to 36 min, commit to live a few minutes, CI under 10 min (limited to 5 min in total since 2026-12-27). Memory: the full test run peaked at 2.9 GB.

Checked while writing: clean tree, install, types, web tests, both builds, base check; the scripts, `check-measured.py` on 18 cases and on a spoiled record, `sw-update.mts` with two builds and with a stale one, staging in a scratch clone, live check against a local build. Not run: commit, push, `gh`, the live address.
