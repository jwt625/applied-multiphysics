# Lane: sources, assumptions and open points are edited in forms

Gap 30 of DevLog-089, third part of DevLog-099. Branch notes-editing, from 0.3.3.

## What the blocks hold (296 files in sims/, counted 2026-12-31 18:52 PST)
- Sources, `provenance.values`: in 295 files, 3426 entries, at most 33 in one file. Each is a map under the path of a value. Keys: basis and date in all, note 2201, source 1313, locator 115; the schema also has status and verified_on, used by none. Paths: params 2608, materials 418, mesh 224, physics 74, couplings 53, studies 30, geometry 15, results 4. 13 of the 19 kinds of origin of the schema occur; paper_exact (87) and template (3) are not in the list the form offers.
- Assumptions, a list: in 218 files with entries, one empty list, 77 without the block. 645 are {text, paths}, 16 plain texts; the optional id is used by none.
- Open points, `missing`: 46 files with entries, 71 empty lists, 179 without the block. 65 are {what, needed_for}, 2 {path, what}; source and note are used by none, plain texts neither.
- Each of the three takes a text or a map in the schema, except sources (map only). 30 sources hold a DOI, none a web address.

## Plan
1. `state/note-ops.ts`: add, set, delete, duplicate, rename, move for entries of the three blocks, one patch each, called first by `treeOpPatch`. New operation `set` (fields of an entry; empty takes a field away). Every new path must resolve; a text stays a text until it gets a second field; the last source takes its block along, as for parameters. Rename of a source is the value it belongs to.
2. `state/notes.ts`: plain name of a path, list of places, links in a text (http, https and DOI only), words of the kinds of origin that the form does not offer.
3. `workbench/NotesForm.svelte`: one row per entry, a click opens its fields; `OriginFields` reused. A new entry is typed in the last row, like a parameter, and is written once it is complete, so no half entry gets into the file.
4. Order: assumptions and open points can be moved, because the Measured tab lists the assumptions in the order of the file. Sources are a map and stay as they are.
5. Menus: three entries in `state/tool-entries.ts` that lead to the last row; the three rows of the tree are always there. Tree labels Sources, Assumptions, Open points.
6. Agent: `set` in edit_tree, texts shortened to stay under 17,200 B (17,196 B before).
7. Tests, then a look at 1440 and 390 px.

## Progress
- 2026-12-31 19:08 PST: done as planned. The form of an origin never empties an entry: choosing no origin is refused with the reason, Delete does that.
- Origins outside the list of the form have plain names now, also in the forms of parameters and materials ("Paper, exact value" instead of paper_exact).
- Tool definitions of the agent: 17,191 B of 17,200 B; four descriptions of `evaluate`, `quick_view` and `list_entities` shortened.
- The change of a date: an edit of origin, source or page sets "stated" to the day of the edit, as for parameters; an edit of the note does not.
- Checks: `pnpm check` exit 0 (web: 0 errors, 3 warnings, none in files of this lane); web 623 of 623, spec 77 of 77, agent 79 of 79. The new test file takes about 1.2 s. Browser script at 1440 and 390 px on chip-warpage-2d (20 sources) and on an empty model: all steps pass.
- Not checked: screen readers, a real phone, the built site, Play.
- Known: the source of an origin is a field of one line; its full text stands below it when it is long or has a link. An open point whose N/A value is still in the model can be deleted; the check of the model then names the value.
