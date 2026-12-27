# Viewer: selecting, hiding and highlighting entities; mesh view; radiation pattern

Lane `viewer-entities`, started 2026-12-27 13:50 PST. Plan: `DevLog/DevLog-086-viewer-entities.md`.

## Gap list: kinds of pictures and what the viewer does with them
| Kind of picture | Today | Missing |
|---|---|---|
| Geometry, some faces coloured, the rest as thin outline (3D) | exterior surface, one colour per domain; a tree selection colours whole domains; a selected face is not shown in 3D | faces, edges and points as things of their own; outline-only and faint display; a colour for chosen faces; look inside |
| Open region drawn as circles or arcs around a small device | the outer body covers what is inside | hide by level, outline of the hidden part |
| Mesh of a ball or box cut open: inside, layers, fine plate | exterior elements only, coloured by quality; Section cuts through elements with a flat plane | hide bodies and see the faces behind them; keep or drop whole elements by a condition; plain or per-domain colour; counts of what is shown |
| Mesh close-up, 2D | drawn, by quality, pan and zoom | plain and per-domain colour; hidden domains; a view kept with the model |
| Radiation pattern | polar plot of 2D scattering | surface with radius and colour from direction, dB floor, axes |
| Several slices with outlines (3D fields) | one slice of the quick view, with x, y or z normal; slice, isosurface and arrow items of a 3D plot group are refused with a note | the items drawn, several at once, outline of the model around them |
| Field in one body, the rest hidden | whole exterior only; cells without a solution are left out | hidden domains and faces in results |
| Deformed and coloured shape with the undeformed outline | shape and colour yes | undeformed outline |
| Arrows | 2D plot groups | 3D |
| Field on a log scale, signed field on a diverging map | yes | nothing |
| Line plots with markers over frequency, several curves | yes | nothing found |
| Camera of a picture | presets, and an exact camera in the link only | saved with the model for each picture; parallel projection; grid with ticks in 3D |

Not part of this lane: copies of cells, animation and GIF files (`plot-array-animate`), driven 3D waves (`em3d-driven`), settings panel.

## Progress
- 2026-12-27 14:26 PST. All tasks built on the copies and animation branch. Hiding, outlines, highlights and picking also work on copies of a cell; outlines and highlights follow a moving complex field; isosurfaces and arrows of copies at a phase are made per copy.
- Two faults found on the way: a notice made the whole model invalid (now only issues that are not notices do), and the element condition refused 2D meshes.
- Largest library mesh (134,424 tetrahedra, `germanium-heater-length`), headless Chromium on the development machine: 16.7 ms per frame (median) while turning the view, moving the cursor and sliding the cut, no main-thread task over 50 ms; worker answers: hidden body 19 ms, element condition 16 to 19 ms, cursor ray 6 to 9 ms.
- Saved views on five models (interposer, niobate block, Helmholtz coil, rib waveguide, beam with blocks); their previews remade. The pattern was checked on the analytic short dipole (directivity 1.5) and in the browser with a table of 19 x 24 directions.
- Checks: spec 71, agent 79, web 320 tests pass; all packages type check; previews 0 out of date; daily regression 11 of 11 the same.
