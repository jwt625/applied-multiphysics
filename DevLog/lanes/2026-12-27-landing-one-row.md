# Landing page: one row of examples per section, 2026-12-27

Task: each section shows at most one row of examples, with an "Expand" option that shows all.

- One row = as many cards as fit beside each other (read from the grid, so it follows window and panel width; two on a phone). Below it: "Expand (N more)", then "Collapse". No button when everything fits in the row.
- Expanded sections are kept between visits, like folded ones. Collapse leads back to the title of the section.
- A search or filter shows all matches, as folded sections do. Decision of the agent, not of the owner.
- A click in the tree, or a link to an example beyond the row, expands its section.
- All cards stay in the page (hidden ones load no picture); before the script runs, the style alone cuts the grid to one row.
- Checks: `e2e-smoke.ts` (menus): rows, button, Expand, reload, Collapse; the `compared` check opens the card by its link.
