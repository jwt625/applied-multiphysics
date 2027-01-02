# DevLog-104: prompt for a new version, and notes for every version

Owner, 2027-01-01:
1. "can we detect if the user is partially on old version, and prompt them to deep refresh with a confirm button, similar to google drive and various google apps?"
2. "each version update should have similar summary and 3x gif showcase, and show all version updates the user have not seen yet, and offer buttons to click forward/backward, as well as jump to the newest"

## State before
- `shell/NewVersion.svelte` says that a new version is out only when a part of the page could not be loaded (`vite:preloadError`, a worker whose script is gone). Nobody asks the server before that.
- `loadAgain()` renews the service worker and loads the page again. A changed model is kept; results are not.
- "What is new" shows the newest version in full, older missed ones by their titles only, and the test forbids films of older entries.

## Plan
- [x] Ask the server for its version: when the page comes back to the front, when the connection comes back, and at a slow interval while it is in front (no requests from a hidden page).
- [x] Partly old: the running code, the service worker and its stored files are compared with the server; a mixture counts as old.
- [x] Prompt "A new version is out" with "Refresh" and "Later". Refresh renews the worker, drops the stored files of older versions and loads the page again. Models, settings and what was seen stay. During a run it says that the run is lost, or waits for its end. Later: quiet until the next version or the next visit.
- [x] Notes: one page per version, each with its summary and up to three films; opens at the newest missed one; back, forward, "Newest", place ("2 of 3").
- [x] Entries for 0.3.14, 0.3.15 and 0.3.17, with three films each where there are three things to see; 0.3.16 has a summary without a film (a repair, nothing to see).
- [x] Films of a version load when its page is opened.
- [x] Release skill: every release brings its entry.

## Mixtures of versions, and what is done
| Mixture | When | What is done |
|---|---|---|
| Page old, server new | a tab stays open over a release | asked when the page comes back to the front, when the connection comes back, and every 15 min while it is in front (on coming back at most once a minute); prompt |
| Page old, opened from the stored files | opened without a connection, or the network failed | prompt when the browser reports the connection, otherwise at the next question |
| Page old, service worker new | another tab took the new version | prompt at once, when the worker changes |
| Page new, service worker old | first load after a release | the browser looks for the new worker by itself; a question that still finds the old one renews it without a prompt; code files carry their content in their names, so only pictures could be old until then |
| Part of an old page is gone from the server | a part is loaded late, after the release | prompt at once, as before |
| Worker cannot be renewed within 20 s | script blocked or broken | Refresh takes the worker away with its stored files; the page comes from the server |
| Page still old after Refresh | a file kept between server and browser | said once, with what to do; no second reload by itself |
| Stored files of older versions | every release | deleted at Refresh, only those with the app's own prefix; without Refresh the worker keeps one older store |

- With a connection an opened page is always the one on the server: pages come from the network first and the browser must ask again (`_headers`). So there is no question on opening.
- The question goes to `_app/version.json` with `cache: 'no-store'`, and the service worker does not store or answer that file. An answer that is older than the page is no reason for a prompt.
- SvelteKit's own hourly question also ran in hidden pages; it is switched off.
- Refresh leaves localStorage and IndexedDB alone. Computed results are not kept, and the prompt says so; it waits for the end of a run.
- "Later": quiet until an even newer version or the next visit. "What is new" waits for the prompt; after the reload it shows the notes.

## Log
- 2027-01-01 19:17 PST Plan written; branch made from the released state of 0.3.17.
- 2027-01-01 19:20 PST Start, builder. ETA: prompt and paging to look at 20:10 PST, all films and checks 21:30 PST.
- 2027-01-01 19:35 PST Owner: the box starts with 1 of 4. Page 1 is the newest; the right button, the right arrow key and a swipe to the left go on to older versions, "Newest" goes back to page 1.
- 2027-01-01 19:59 PST Done: prompt, pages, entries 0.3.14 to 0.3.18 with ten films (14 to 226 kB). Looked at every second frame of the new films and at the box at 2x at 1440 and 390 px. `news-check.ts`: 75 of 75 at 1440 px, 68 of 68 at 390 px. On turning to a page for the first time its films are empty until the first picture has come, as they are fetched only then.
- The quick tests were at their time limit: with one more test file one file would have been left out. `loadAgain` left its 15 s timer running, which kept `code-gone.test.ts` alive for 15 s; the timer is now cleared (0.2 s), times of both files recorded.
- 2027-01-01 20:03 PST Final state: `version-check.ts` 35 of 35 on two builds, `pnpm check` passed, quick tests 2226 run, 0 failed (255 slow ones left out). Not checked: Safari, Firefox, real phones, screen readers, the slow tests.
- 2027-01-01 20:07 PST Coordinator: code read, all ten films and all five pages looked at at 1440 and 390 px, buttons and arrow keys right at both widths, type check passed. In the release runbook an older rule (remove the films of the entry before, no entry for corrections) contradicted the new one; taken out. Next: independent review, with the update from the released 0.3.17.
- 2027-01-01 20:36 PST After the review, five repairs:
  - With more than one page the left and right arrow keys always turn the pages, also with pointer and focus outside the box, and do nothing at both ends. Before, they closed the box from there and all versions counted as seen. What uses these keys itself keeps them (fields, sliders, tabs, menus, trees; `data-side-keys` for the tree of examples and the folded groups of the settings, which have no such role).
  - `getRegistration()` also answers with a service worker of wider scope, which can belong to another app of the same origin. Only the registration with exactly this app's scope is renewed or taken away (`version.ts`, `code-gone.ts`, `NewVersion.svelte`).
  - An answer to the question about a new version counted as a press elsewhere for the guide and moved it on a step, at the welcome, step 2 and the last step; Escape in the question ended the guide at its welcome. Both no longer.
  - Text of 0.3.18 for updates missed: no word of buttons, which a visitor with one missed update does not get.
  - Owner: "If it is a small update then skip or consolidate its whats new". 0.3.16 has no page any more; 4 pages. A release without a page is named in `WITHOUT` in `news.test.ts`. What counts as seen is the newest entry, not the version of the site, so nothing repeats and nothing is lost. Film `pages` recorded again with four pages.
  - Each new check failed on the code before, except those for what already was right and had to stay (text field, tree, one version, Enter and Space in the question).
- 2027-01-01 20:47 PST Final state: `pnpm check` passed, quick tests 2229 run, 0 failed (255 slow ones left out), `news-check.ts` 83 of 83 at 1440 px and 76 of 76 at 390 px, `version-check.ts` 50 of 50. Page 1 looked at at 1440, 390 and 360 px. A real worker of another app with a wider scope was not tried in the browser, only in unit tests.
- 2027-01-01 20:47 PST Owner: release 0.3.18 once checks and review pass; a small update such as 0.3.16 gets no page. Independent review of the first state: not ready, four faults (arrow keys outside the box, worker of another app, a press on the question moved the guide, a sentence on paging), all repaired by the builder. Coordinator read the repairs. Version raised; release checks and the review of the repaired state started.
- 2027-01-01 21:00 PST Owner: "the whats new is still weird, 1 to 4 should be old to new." The order of the pages was understood wrongly before (see 19:35 and the plan). Now page 1 is the oldest update that was missed and the last page the newest; the box opens at page 1; the right button, the right arrow key and a swipe to the left go to newer ones; "Newest" goes to the last page and is not shown there. The focus then goes to "Older version". `entries.ts` stays newest first, `pagesOf` in `seen.ts` turns the order. Film `pages` recorded again.
- 2027-01-01 21:00 PST Owner: "add the whats new panel to the about page as well, above the pages section. Keep at most 4 updates that has a wats new". `news/Pages.svelte` holds pages, films and buttons for the box (`News.svelte`) and the About page (`Panel.svelte`). The panel takes keys only with the focus in it, marks nothing as seen and fetches films only near the window; the box does not come on the About page but on the next other page, and the help leads to the panel there. At most four entries, checked in `news.test.ts`.
- 2027-01-01 21:04 PST Checks: `pnpm check` passed, unit tests of the files touched 45 of 45, `news-check.ts` 101 of 101 at 1440 px and 95 of 95 at 390 px. About page looked at at 2x at 1440, 390 and 360 px, all four pages. Not run on this state: `version-check.ts`, `guide-check.ts`, quick and slow tests.
- 2027-01-01 21:04 PST Coordinator: new order (1 = oldest missed), About panel and film looked at; the review of the state before found no fault in the prompt and the repairs. Full release checks and a short review of this state started.
