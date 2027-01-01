# DevLog-103: what is new, shown once after an update

Opened 2027-01-01 14:47 PST.

Owner (2027-01-01): "whenever there is a new version update, and the user has not seen it, show a popup changelog thats very easy to dismiss to show the new features or models. Follow similar style and interactivity of the guide, i.e. high level description, plus max 3 gif."

## Decided (coordinator, where the owner left it open)
- Shown once per version that has something new to show, on the first page opened after the update. A release with corrections only shows nothing.
- Several missed versions: one popup, newest first, at most three films in all.
- First visitors too (owner, same day: "first user also get the 'whats new', concise version at the 1st step, and more detailed same as new ver release for prev user at the end"): one or two lines in the welcome of the guide, and the full popup after its last step. Who skips the guide does not get the popup then; Help opens it.
- Nothing is blocked: a click outside, Escape or X closes it and counts as seen, also in other tabs.
- Help menu: "What is new" opens it again.
- Each release with new features or models writes its entry; the release skill says so and a test checks it.
- Owner, same day: "easy to dismiss in the interactive sense." Going on working closes it, and that action does its work at the first try: click, tap, scroll, drag, key, change of page. Only what was under way in the first moment leaves it open.

## Log
- 2027-01-01 14:53 PST. Design, before coding.
  - **Data** `apps/web/src/lib/news/entries.ts`: newest first; `version`, `date`, `title`, `items` (at most three: `title`, `text`, `film`, `to`). `to` is a page of the site, the settings, or the guide.
  - **What was seen** `news/store.ts`: key `amp-news` holds the newest version seen. The entries are part of the page, so a page kept by the service worker knows only its own entries and never shows or lowers a newer one. No key and nothing else of the site stored: first visitor, the newest version is stored at once. No key, but settings, models or a guide state: 0.3.14. `isKnown` of the guide leaves the new key out, so a first visitor of another page still gets the guide.
  - **Shown**: newest missed entry in full with its films; older missed ones as one line each under it. Only the newest entry has films, so there are never more than three, and films of older entries can be removed from the site.
  - **Where**: examples, materials, about, and the workbench as long as nothing is solved there. Not in Play on any device: its picture runs from the start; it comes on the next other page. Not while the guide has a step for the page, a box is open, a field has the focus, the tab is hidden or the page is being left.
  - **Going on closes it**: pointer pressed outside, wheel outside, any key except Tab and the modifier keys, text typed, page left. All are only watched, nothing is prevented or stopped. Programmed scrolling does not close it. The first 400 ms and a wheel or a held key that began in them are ignored; X and Escape always work. While it fades (200 ms) it takes no clicks.
  - **Seen** is stored when it closes, also by leaving the page after the first 400 ms. Another tab hears that and closes. Where storing fails it is not shown by itself.
  - **Parts**: `guide/Card.svelte` (box, yellow frame) and `guide/Films.svelte` (stills and loops), taken out of the welcome and used by both.
  - **By hand**: Help, "What is new"; and any page with `#whats-new` in its address. Browsers driven by a script get it only with a stored version or that address.
- 2027-01-01 14:54 PST. Design changed for first visitors (see Decided). Nothing is stored for them until the guide ends: a skip stores the version; after the last step the version is still unseen, so the rule for returning visitors shows the popup, on the same page or, when the last click opened another one, there. It waits until nothing is solved and no key, press or wheel has come for two seconds. The line of step 1 is the field `short` of the newest entry.
- 2027-01-01 15:17 PST. Built and served locally for the owner. Films taken from the real site: the sweep film shows solved fields of the coax to round flat guide at 90, 100 and 110 GHz, one period each, and no solving time. Found while looking: the rule "nothing open" took the small option buttons of the picture (class `menu`) for an open menu, so the box never came in the workbench; repaired. Seen at 1440, 390 and 360 px and in low windows, and in motion at 2x. Still to do: the check script at all widths with every way to close, second tab, blocked storage, service worker; the guide script again.
- 2027-01-01 15:44 PST. The wheel and a swipe over the box close it too and go on to the page behind (`news/pass-on.ts`), also to a picture, which zooms; only where the box has more text that way it scrolls first. One item alone stands beside its film, not under a film as wide as the box. `scripts/news-check.ts`: 1440, 390 and 360 px all passed (51, 48, 48), with Compute solving after the click that closes the box. `guide-check.ts` again: 76, 105, 99, all passed. Update on one address, from 0.3.15 to this build with the service worker: the first visit still runs the old page without a box, the second shows it, a reload does not show it again. Seen there, and older than this work: after one single visit the old page is kept without its code files, so its first visit after an update has no scripts ("Failed to fetch dynamically imported module"); the next visit is right. Not repaired here.
- 2027-01-01 15:49 PST. Quick tests: 2196 run, one failed (a shared style copied in the welcome), repaired; that test file passes.
