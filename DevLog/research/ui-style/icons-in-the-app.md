# Loading the icons in the app

Proposal, 2026-12-26. Nothing in `apps/` was changed.

- One component, `Icon.svelte`: props `name: IconName`, `size = 16`, `label?: string`. It draws one inline `<svg>` from a table of path strings, so there are no requests and no flash.
- The table is generated from `icons/*.svg` into one `icons.ts` with `as const`; `IconName = keyof typeof ICONS`, so a wrong name fails the type check.
- With `label`: `role="img"` and `aria-label`. Without: `aria-hidden="true"`, for an icon beside its own text.
- `icon-map.json` maps the types of a model file to names; `*` is the fallback of a group. `core-map.json` holds the physics, their short labels and full names.
- Physics without an icon: `physics`. The full id stays in the hover text.
- Size of the table for all 101 icons: 11.5 kB as JSON, 4.4 kB with gzip.

Types without an own icon: `pmc`, `scattering`, `normal-velocity` (not used, or used once, in the models of 2026-12-26), datasets `mirror` and `join`, evaluation `measure`, plot items `line`, `point`, `height`. They use the fallback.

## Where they go

Lines as of 2026-12-26, under `apps/web/src/lib/`.

| Place | File, line | Icon | Use |
|---|---|---|---|
| Dashboard card | `landing/Card.svelte`, `.meta` | physics chain | see `card-layout.md` |
| Hover card | new component in place of the `data-tip` text of `entryTip` | physics, coupling, dimension | strong |
| Picker row | `library/LibraryPicker.svelte` 113 | physics chain | strong |
| Model tree | `workbench/Tree.svelte` 111, before `.lab`, 14 px, `var(--ink-2)` | physics, boundary, coupling, study, geometry, result | strong; none on material and mesh rows |
| Settings heading | `workbench/Settings.svelte` 105, before the name, 16 px | the icon of the selected tree row | useful |
| Filter rows | `library/FilterBar.svelte` 75, after the checkbox, 14 px | category, dimension, example type, result | useful |
| Materials groups | group headings of the tree in `atlas/`, 14 px | property group | useful; not on every property |
| Measured view | `measured/MeasuredTab.svelte` 83 | none | the pass and miss tags already say it |
| Toolbars | undo, redo, fit, hide panel | actions | only beside or in place of these four; the other buttons keep text |
