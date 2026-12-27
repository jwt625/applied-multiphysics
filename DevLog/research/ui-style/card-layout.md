# Physics icons on cards: build notes

Proposal, 2026-12-26. Icons: `icons/*.svg` (`core-icons.mjs` computes them). Names and labels: `core-map.json`.

| Item | Value |
|---|---|
| Icon | 16 x 16 px, `currentColor`, stroke 1.4, colour `var(--ink)` |
| Arrow | 10 x 16 px (`couple-to`) or 12 x 16 px (`couple-both`), colour `var(--ink-3)`, 3 px gap on each side |
| Order | `physicsChain(entry)`; without couplings the physics stand side by side without an arrow |
| Two-way arrow | piezoelectric and acoustic-structure |
| Short label | only when the model has one physics; 11 px, `var(--ink-2)`, 3 px after the icon; ellipsis; hidden at 640 px and below |
| Row (`Card.svelte` `.meta`) | physics left, free space, result tag, dimension; padding 3 px 6 px 5 px and gap 3 px as now; `flex-wrap: nowrap` |
| Result tag | replaces `.st`; the style of `.mt`: 10/14 px mono, padding 1 px 4 px |
| Result words | pass: passed; fail: missed; info: not graded; pending: pending; error: run error; not-run: not compared. Green fill for pass, red for fail and error, grey for the rest; the present `STATUS` text on hover |
| Measured tag | `measured 4/4`; the pending count moves to the hover text |
| Picker row (`LibraryPicker.svelte` `.it`) | columns `168px minmax(0,1fr) 84px 44px 96px 22px`; at 640 px and below `minmax(0,1fr) 84px 40px 96px`; `.st` removed |
| Accessibility | each icon `role="img"` with the full name as `aria-label`; arrows `aria-hidden` |
