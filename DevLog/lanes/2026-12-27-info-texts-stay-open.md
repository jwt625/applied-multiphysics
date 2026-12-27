# Texts behind the "i" icons stay open on a phone, 2026-12-27

Report from a phone: the text behind an "i" icon shows up only briefly and disappears. Wanted: it stays until a tap elsewhere or on the icon again.

## Cause

`InfoPop.svelte` closes the text 200 ms after the pointer leaves the icon, so that a mouse can cross the gap to the text. A finger "leaves" the icon at the end of every tap: the browser sends pointerdown, pointerup, pointerleave, then click. The leave handler started the timer also for a finger, and the click that pins the text did not stop it. Traced in Chromium and WebKit with real touch events: shown at 58 ms, gone at 258 ms (Chromium), 43 and 239 ms (WebKit). The state stayed "pinned", so the next tap only reset it and showed nothing.

## Which places

| Place | Before, with a finger | Now |
|---|---|---|
| "i" icons: materials (about, models that use it), measured values in the workbench | gone after 0.2 s | stays |
| Tips on plain text (tags, column heads, status words, result lines) on all pages | never shown | a tap shows it, and it stays |
| Values under the finger in line and polar plots | gone when the finger is lifted | stay |
| Plots of the materials pages | stayed already | unchanged |
| Tips on buttons, links and rows that act on a press | not shown, the press acts | unchanged |

## Repair

`src/lib/ui/popover.ts` holds the rules for all of them: no timer; a tap or click elsewhere closes, Escape closes, opening another one closes the first. A finger that scrolls does not close. The text follows its icon, stays whole on the screen, and scrolls inside when it is long. `data-acts` marks table rows that act on a click without having a role, so a tap on them opens no tip.

## Check

`node scripts/e2e-tips.ts <origin of a dev server> [chromium|webkit]`: finger at 390 px, mouse and keyboard at 1440 px. It is not yet part of `e2e-smoke.ts`.

## Progress
- 2026-12-27 11:36 PST: Without the repair the check finds 7 faults in Chromium, with it none in Chromium and WebKit. Type check, 277 web tests, build, and the interface and Play checks of `e2e-smoke.ts` pass.
