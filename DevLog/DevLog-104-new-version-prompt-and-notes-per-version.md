# DevLog-104: prompt for a new version, and notes for every version

Owner, 2027-01-01:
1. "can we detect if the user is partially on old version, and prompt them to deep refresh with a confirm button, similar to google drive and various google apps?"
2. "each version update should have similar summary and 3x gif showcase, and show all version updates the user have not seen yet, and offer buttons to click forward/backward, as well as jump to the newest"

## State before
- `shell/NewVersion.svelte` says that a new version is out only when a part of the page could not be loaded (`vite:preloadError`, a worker whose script is gone). Nobody asks the server before that.
- `loadAgain()` renews the service worker and loads the page again. A changed model is kept; results are not.
- "What is new" shows the newest version in full, older missed ones by their titles only, and the test forbids films of older entries.

## Plan
- [ ] Ask the server for its version: when the page comes back to the front, when the connection comes back, and at a slow interval while it is in front (no requests from a hidden page).
- [ ] Partly old: the running code, the service worker and its stored files are compared with the server; a mixture counts as old.
- [ ] Prompt "A new version is out" with "Refresh" and "Later". Refresh renews the worker, drops the stored files of older versions and loads the page again. Models, settings and what was seen stay. During a run it says that the run is lost, or waits for its end. Later: quiet until the next version or the next visit.
- [ ] Notes: one page per version, each with its summary and up to three films; opens at the newest missed one; back, forward, "Newest", place ("2 of 3").
- [ ] Entries for 0.3.14, 0.3.15 and 0.3.17, with three films each where there are three things to see; 0.3.16 has a summary without a film (a repair, nothing to see).
- [ ] Films of a version load when its page is opened.
- [ ] Release skill: every release brings its entry.

## Log
- 2027-01-01 19:17 PST Plan written; branch made from the released state of 0.3.17.
