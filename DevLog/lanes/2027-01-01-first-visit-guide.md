# Guide of a first visit, help, settings of the whole app (lane)

Base: branch `first-visit-guide`, release 0.3.12. Owns `apps/web/src/lib/guide`, `lib/ui/reset.ts`, `lib/play/labels.svelte.ts`, `apps/web/test/guide.test.ts`, `apps/web/scripts/guide-check.ts`. Hooks in `routes/+layout.svelte`, `lib/ui/{TopBar,Brand}.svelte`, `lib/ui/{panes,folds}.svelte.ts`, `lib/workbench/{Workbench.svelte,setting-folds.svelte.ts}`, `lib/landing/Landing.svelte`, `lib/play/Play.svelte`, `lib/icons`. Not touched: `packages`, `lib/state/options.ts`, `ParamTable.svelte`, `SavedView.svelte`.

## Plan
1. Steps as pure rules (`steps.ts`): welcome, open, compute, result, change, own. Events: the visitor did it, clicked elsewhere, a solution arrived, Skip.
2. `GuideHost` in the layout decides with a few lines of code; `Guide.svelte` is fetched only when there is a step to show, after the page is idle.
3. The bubble never takes focus, keys or clicks. On the examples page it lies inside the scrolled element, so it moves with its card without script.
4. Help and settings: two buttons in the header, both boxes fetched on the first click.

## Decisions
- A click elsewhere on the examples page or at Compute: the next step needs another page or a solution, so the guide goes silent and comes back with the model page or the solution. No mark stays behind, because it would have no Skip.
- Step "change", a click in the Model Builder: silent until the next solution, then the last step. A click elsewhere goes to the last step at once.
- Picked example: `sapphire-lens-in-water`, first card, 2D, one study, 1.1 s in the record of its preview. Where the card is not in the first view (phone, low window) step "open" points to the title of the large example, a link as well.
- First visit: no key with "amp" at its start in localStorage. Refused storage: the state goes in `window.name`.
- Start page for a new model, Play, Materials, About: no guide; the state is not touched, so the examples page still shows it later.
- Key "?" only: H hides the selection in the workbench.
- Scripts: `navigator.webdriver` is true in their browsers, so a first visit has no guide there. To switch it on: set `amp-guide` in localStorage to `{"at":"welcome"}` (or another step), or override `navigator.webdriver` as `scripts/guide-check.ts` does.
- Place of the bubble: `room.ts` reads the texts and controls of the page and takes the place that hides the fewest. Farther away a line leads to the element, but only where it crosses no text or control; else the moving pointer marks it alone.
- Welcome: box of 700 px in the middle of the window (owner's wish), lighter than every card, in a wide dark shadow that takes no clicks; the page stays in use. On a phone two films and the wide one below. The bubbles have the same surface, border and a smaller shadow.
- Pointer, click ring and the yellow frame of the text box (owner's wishes: like the ring, same rate and same timing) repeat every 1.8 s as long as the step is shown. Ring and frame share line, color, start, duration and fade (`--ring-line`, `--ring-time`, `ring-fade` in `Guide.svelte`), and `oneClock` sets the start of every animation of the guide to the same zero. The frame (`Pulse.svelte`) is one element with a border whose inset grows by 10 px: the corners stay closed and the line keeps its width. Four separate pieces were tried and looked broken while moving. With reduced motion the frame stands still. In the step about the picture the ring is hidden and the pointer swings once per two pulses.
- Bubbles keep 13 px from the edges of the window, so that the frame is not cut off. On a phone the last one is then as wide as the room, and `findRoom` moves it in.
- Foot of a folded section (owner's wish): the lowest 84 px of each card of the last row, about a third, melt into the page, with a soft start in the picture; names, tags, color scale and pause button lie below the layer, names about half dimmed. Hover or keyboard focus brings that card back in 0.18 s. Tried before: a layer under the names and tags, which hid the purpose.
- From the audit: the welcome lies over the sticky bar (it hid the title in low windows); Skip in one tab ends the guide in the others; after the end nothing of it stays on the page; Escape at the welcome is Skip unless something open or a field takes the key. No width leaves a step without a bubble: `findRoom` returns null only for a bubble larger than the room.
- The welcome says nothing about models staying on the computer, because the optional agent sends text to a provider.
- Films: parts of the demo video of the README, cropped, no sound: mesh from 83.0 s (2.4 s), solve from 59.3 s (5 s, faster; lines thickened to be seen when small), turn from 28.3 s (1.8 s, forward and back). 0.5 MB together (640 x 480), fetched only when the welcome is shown; stills with reduced motion or a data saver.
- Hover texts: one switch, `hover.quiet` in `lib/ui/hover.svelte.ts`, set only by the guide, while its bubble is in sight. Scrolled past or ended, they are back. What a click opens, labels for screen readers, focus outlines and the readout line below the picture stay.

## Row "Memory for solving" (for the coordinator)
In `lib/guide/AppSettings.svelte`, script:
```ts
import { MEMORY_CHOICES, autoLimit, gbText, memoryChoice, onMemoryLimit, setMemoryChoice, type MemoryChoice } from '../state/memory-limit';
let mem = $state(memoryChoice());
onMount(() => onMemoryLimit(() => (mem = memoryChoice())));
```
Markup, at the comment "first row":
```svelte
{#snippet memory()}<select aria-label="Memory for solving" value={String(mem)} onchange={(e) => { const v = e.currentTarget.value; setMemoryChoice((v === 'auto' ? v : Number(v)) as MemoryChoice); }}>{#each MEMORY_CHOICES as c (c)}<option value={String(c)}>{c === 'auto' ? `Automatic (${gbText(autoLimit())})` : `${c} GB`}</option>{/each}</select>{/snippet}
{@render row('Memory for solving', 'The most one run may take. Counts from the next run on.', memory)}
```

## Progress
