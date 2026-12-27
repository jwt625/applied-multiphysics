# About page, 2026-12-27

Task: an About page like those of gdsjam and photonics-atlas, with README-like information and the version number; the GitHub mark and link move there from the page header. First change delivered by pull request.

- Route `/about`, plain HTML without script. "About" replaces the GitHub mark in the header of every page.
- The text comes from `README.md` while the site is built (`apps/web/src/lib/about/readme.ts`), so text and counts have one source. The page uses the headings "Current state (date)", "Live", "Engine", "Measured examples, graded values only:", "Does not work yet", "Run" and "License"; the build stops when one is missing. Left out: the case classes, "Next" and "Where things are".
- Version: `version` in `apps/web/package.json`. Commit and date: `git log` at build time; left out in a copy without git.
- Checks: `test/controls.test.ts` and `test/readme.test.ts`; `e2e-smoke.ts` (controls) looks at the About link in the header at 1440, 390 and 360 px and at version and GitHub link on the page; `base-check.ts` knows the page has no script.
