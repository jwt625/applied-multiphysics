# DevLog-088: one visual language for the workbench

Date: 2026-12-27. Branch `visual-language`, from `viewer-fixes`. Scope: colours, icons, toolbar above the view, tooltips, model tree and its menu. No engine change.

## Requirements (owner, 2026-12-27)
1. Own colours: solder mat blue, pull tab green of a 100G QSFP, red of a 200G pluggable; later also the light yellow-brown pull tab and the fiber jackets aqua and yellow.
2. Consistent controls: always at the same place, grey when not applicable; icons in place of words; a tooltip after 1 s, name or name plus a few words.
3. The add button of the model tree is not under the scroll bar; it stands after the text. A real right-click menu, with a way to it that is found without knowing it.
4. Play: a list of all its views in the header, like the model library of the workbench.

## Rules
- Colour has a meaning and is rare; grey carries the rest. Colour maps of fields are not touched. Axes x red, y green, z blue.
- Never by colour alone: tick, cross, triangle and ring beside passed, failed, partly done and running.
- What is picked in the view is yellow between dark lines (2D: a dark line under it; 3D: the same line in dark, moved by one and two pixels). Yellow alone vanishes at the upper end of viridis.

| Colour | Base | Meaning |
|---|---|---|
| blue | `#0087cf` | selected in the interface, focus, link |
| green | `#67ae34` | compute, solved, good |
| red | `#cb3760` | error, delete, stop |
| beige | `#e6c096` (text `#fcbc75`) | attention: warning, out of date, not exact |
| aqua | `#50dfe3` | running, information |
| yellow | `#f8d624` | picked or measured in the view |

Origin: measured from photos of the parts (solder mat, module pull tabs, fiber jackets), well-lit areas, white-balanced where the photo has a white area. The base values are our choice within the measured range; the shades beside them in `app.css` are set for contrast (text and icons at least 4.5:1 on the greys, white on filled buttons at least 4.5:1). Approved by the owner on 2026-12-27.

- Every colour of the interface is a token in `apps/web/src/app.css`; `lib/ui/palette.ts` gives the same tokens to canvas and WebGL code.
- One button: `ui/Tool.svelte` (icon, name, state, reason why not). One button with options: `ui/PopTool.svelte` (press switches, the small arrow opens the options). One group: `ui/ToolGroup.svelte` (folds into one button in a narrow view).
- A control that does not apply is grey and its tooltip says why. It never goes away.
- Icons: 16 px grid, 1.4 px line, square caps, mitred joins, `currentColor`, files in `lib/icons/svg/`.
- Text stays for names of plots, fields, components, steps, datasets, values and units.

## Toolbar above the view
Order by how often a control is used and by what it acts on. Row 1 acts on the picture, row 2 says what is drawn.

| Row | Group | Controls | Folds below (px of the bar) |
|---|---|---|---|
| 1 | Mode | geometry, mesh, results | never |
| 1 | View | fit, camera (menu), wireframe | never |
| 1 | Select | body, face, edge, point, hide, show only, show all, selection (menu), cut mesh open | 680 |
| 1 | Shape | contours, field lines, section, slice, isosurfaces, deformation | 480 |
| 1 | Copies | repeat cells, revolve, mirror | 746 |
| 1 | Add | cut line, cut point | 770 |
| 1 | More | axes, grid, projection, undeformed outline, band | never |
| 2 | Plot | plot, save as plot, field, component, part, colours (menu) | third row below 570 |
| 2 | Data | step, dataset, animate, curves (menu) | third row below 570 |

The animation bar lies under the rows, over the picture, so it moves nothing. In the workbench the three buttons of the Copies group write datasets of the model (DevLog-087); on geometry and mesh, and in Play, they change the view only. A plot on such a dataset leaves every control in its place: what works on the solved body alone is grey.

## Tree
- "+" (20 px) right after the text on rows that accept children; "..." after it on the row under the pointer or selected; 16 px free at the right edge for the scroll bar; names are cut before the buttons.
- Rule (owner, 2026-12-31): everything that can be created, by type or by tool, stands directly in the right-click menu and in "+" of the row where it appears (`state/tool-entries.ts`, kept by `test/tool-entries.test.ts`, list in DevLog-098); this replaces the "Add" step of the menu below.
- Menu: right click (Shift+right click: the browser's own), "...", menu key, Shift+F10, 500 ms press on touch. Entries in one order: Add, Show, Rename, Duplicate, Enable or Disable, Move up, Move down, Copy as YAML, Delete. One list for the menu and the buttons of the Settings panel: `state/node-actions.ts`.
- Double click renames where a name can be changed (features, materials, physics, conditions), else it opens or closes the row.
- Not possible yet, therefore grey: moving or disabling features and conditions, renaming results nodes (their id is a field in Settings).

## Play
`play/PlayPicker.svelte` lists the models (`HEROES`) and the real-time panels (`RT_KERNELS`) from `play/views.ts`; without WebGPU the panels are grey. The link of the open model with its changes goes into the address before the page changes, so Back finds them.

## Text kept
Compute (icon and word), names of plots, fields, components, steps and units, options in the boxes of the toolbar, the add entries in Settings, buttons of the Table, Timeline, Agent and sweep forms.

## Checklist
- [x] Tokens, typed colours replaced, palette for canvas code
- [x] Icons
- [x] Tooltip rules
- [x] Toolbar
- [x] Top bar, panel heads, action row
- [x] Tree: add button, menu, keys, touch
- [x] Checks: positions of the toolbar controls, add button and scroll bar (`scripts/e2e-smoke.ts`, part "toolbar", also in the quick run); `test/tree-menu.test.ts`; typed colours outside `app.css` (`test/style.test.ts`)
- [x] Play dropdown
- [x] Together with the datasets branch: Copies group, tree rows, one way of revolving a section (the dataset; Play applies it to a copy of the model), position check on plots of derived datasets
- [x] Play, Materials, library, About
- [x] Measured colours

## Progress
- 2026-12-27 15:47 Plan written; pictures of the state before taken.
- 2026-12-27 16:12 Toolbar, top bar, tree, menus and Play dropdown work on the dev server; measured colours in; 39 toolbar controls at the same place over 3 models, 3 modes, before and after a solve.
- 2026-12-27 16:27 Unit tests (337), type check, build, the interface parts of the browser smoke and the tooltip checks pass. Workbench, Play, Materials, library and About looked at in the new colours.
- 2026-12-27 17:44 Repairs after an independent audit, on top of main 0.2.7 and the viewer fixes (merged). Lists in the toolbar wait a second for their tooltip; the grey reason of Mirror is true for each model; full explanations are behind the "i" of More, Colours, Part, Section, Slice and Revolve; the hidden "..." takes no tap; the Del key and the active card tab are white on their fill. Revolve works again in the Play view of the cylindrical cavity (its field has values at all nodes of the second-order mesh, so the check for the always-turned view does not apply). A pane lower than 260 px gets the toolbar in one line that scrolls sideways; the curve panel has one line for its header and one for its legend; panel and picture start below the measured animation bar.
- 2026-12-27 17:44 Quick browser smoke: three checks at a time, one page start per route and per visitor, a lower window for the toolbar check, and runs held open by the page instead of timed. Same machine, load average 13 before and 22 to 28 after: 50 s before, 29 to 36 s after. No check left out.
- 2026-12-27 18:12 Full browser smoke after the merges, in four parts (27 minutes): 210 checks, none failed, 17 with a warning, one miss that was recorded before. Quick smoke again: 24 and 27 s at load average 8.
