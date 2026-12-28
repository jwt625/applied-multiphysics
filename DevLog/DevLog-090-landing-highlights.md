# DevLog-090: banner of the examples page and icons of its sections

Date: 2026-12-27. Branch `landing-highlights`, from a snapshot of `visual-language`. Scope: examples page only (`apps/web`). No engine change.

## Requirements (owner, 2026-12-27)
1. A part at the top of the page shows about three of the most coupled models large, with the information of the hover card always visible and one or two pictures or animations each, cycling by themselves.
2. Layout (chosen by the owner): one very large card, picture left, information right, cycling over the three models; the other two as small cards beside it that can be selected. Called the banner.
3. Behind the banner a faint layer of pictures or animations of our models. Variants to choose from.
4. Each section title of the library gets a large icon of its physics.
5. The same for every category: one model per section shown large between title and cards, picked by complexity and visual effect. Multiphysics has the banner. About half as wide as the banner, at the left; the other examples of the section fill the rest of its height (`src/lib/landing/hero-layout.ts`).
6. The mesh behind the banner moves evenly: 24 pictures/s, 12 s per swing.

## Rules
- Models: `ln-block-two-strips`, `hot-arm-actuator`, `gaas-microdisk-om`. A model is swapped by one entry in `src/lib/landing/banner-models.ts` and a run of `scripts/banner-media.ts`.
- No fact is typed for the banner: texts and references come from the catalog and the model file, numbers from the run that made the pictures (`banner.json`). A missing value is left out.
- Pictures come from our solved models drawn by the workbench view; what is exaggerated is said in the text of the picture.
- Loops are whole periods. Loaded after the page is usable; the still holds the place. Stops for the pointer, the focus, a hidden tab, out of view, the pause button. Reduced motion: stills, changed by hand.
- Background: opacity and transform only, never a colour bar or numbers, text contrast at least 4.5:1 at every moment. At 1440 x 900 the start of the library stays in view.
- One icon per section, from one map (`SECTION_ICONS` in `lib/icons/map.ts`); a section without one fails a test.

## Checklist
- [x] Script for the media, look at the frames at 0, 90, 180, 270 degrees
- [x] Banner: front, facts, small cards, cycling, pause, keys
- [x] Background variants, switch on the local build only
- [x] Icons of the sections, title and tree
- [x] Contrast, frame rate, load before and after, widths 1440, 1024, 760, 390
- [x] After the choice of the owner: remove the switch and the media of the variants not taken

## Progress
- 2026-12-27 16:15 Plan written.
- 2026-12-27 17:16 Built, on top of `visual-language`. Potential of the block drawn on the solid cut open, with a relative scale (first version showed the air around it: unreadable). Facts closer together on a phone.

- 2026-12-27 18:47 Owner: "mesh. Use actual 3d mesh from various examples." Field, mosaic and the switch removed. Behind the banner stand the solved meshes of six 3D models, one after the other, 16 s each, the camera swinging: `beam-with-blocks-bands` (unit cell with blocks), `cylinder-cavity`, `interposer-thermal-3d` (dies on an interposer), `nafems-le10` (thick elliptic plate), `clustered-hole-resonator` (wedge of a cavity), `tsv-stress-3d` (quarter cell of a via). None is a model of the banner; a test holds that. Looked at and left out: `waveguide-heater-3d` (file too large), `copper-via-array-surface-stress` and `microactuator-legs-in-gas` (too dense). Merged with main 498ad55; the front loops came out byte for byte the same with the new automatic bend, because their scale is written in `banner-models.ts`.
- 2026-12-27 19:21 Owner: "i like this landing page. Can we do the same for every category?" One model per section, list in `src/lib/landing/hero-models.ts`, media and numbers by the same script. `beam-with-blocks-bands` and `interposer-thermal-3d` moved from behind the banner into their sections; `die-warpage-3d` and `waveguide-heater-3d` took their places.
- 2026-12-27 19:21 The mesh behind the banner vanished in a tab open since an earlier build: its files were gone and the banner changed to them all the same. A mesh or a picture that cannot be loaded no longer replaces the shown one; check `gone` in `scripts/e2e-smoke.ts`.
- 2026-12-27 19:35 Owner: section models "smaller e.g. half of the size of the top hero cards, aligned to left, and then fill the remaining space on the right with other examples in that section". Done; with few examples the model is one row high or up to two thirds wide, below four columns it stands above the cards. Owner on the mesh: looks good, but "glitchy": it had 8 pictures/s.
- 2026-12-27 20:18 Owner: "the model currently in showcase should have the multiphysics config svg shown at the bottom right, consistent with the other cards", colour bar bottom left. Same plate as on the cards; the bar gets shorter, then takes the line above, when the line is too short. 20 pictures at 1920, 1440, 1000 and 390 px: no overlap (boxes compared by script).
- 2026-12-27 20:18 Owner: "details/description panel above the viewer/plot/animation panel". Section models: text above the picture. Only a model one row high (five examples, seven or more columns) has it at the left, because above it would leave about 130 px. Banner: text above where the two are stacked.
- 2026-12-27 20:18 Owner on the mesh: "too low res. Cant you make it svg?" The films are gone. `scripts/banner-media.ts --part mesh` writes the outer surface of each solved mesh (`mesh-<id>.bin`, 16 bit, gzip, curved edges in four parts, format in `src/lib/landing/mesh-lines.ts`) and a still with the hidden parts of every line cut out (`mesh-<id>.svg`, `scripts/mesh-svg.ts`). The page draws lines of one CSS px with WebGL 2 (`mesh-draw.ts`, `MeshBack.svelte`): depth of the triangles first, then the lines. Without a graphics card, on phones, with reduced motion or data saver: the still.
- 2026-12-27 20:27 Interface checks: back from a model landed a row of cards too high at 900 and 820 px with the list of examples open, because the page was scrolled before the rows were counted for the narrower page. The rows are now counted first.
- 2026-12-27 20:31 Owner: the colour "should becomes zero as the deformation animate to neutral position". Two loops kept the colours of the largest amplitude while the shape moved: `ln-block-two-strips-mode` (expression evaluated once per run; each frame now counts as a run) and `gaas-microdisk-om-breathing` (only the points were moved; now the phase of the view with a deformation item). Recorded again. The script stops when a quarter of a period after the largest value the body of a real mode has more than one colour. The recorded frames of all other loops are right: signed fields turn to their opposite after half a period (correlation -0.96 to -0.98).

## Model of each section
Looked at the pictures of all candidates. Cells before the solve or elements and unknowns of the solved model.

| Section | Chosen | Why | Not chosen |
|---|---|---|---|
| Advanced packaging | `interposer-thermal-3d` | 3D, 43,716 unknowns, dies, bumps and interposer; steady, so the view turns | `copper-via-array-surface-stress` (thin tall cell, result is a line), `tsv-stress-3d` (behind the banner) |
| Heat transfer | `egg-in-changing-water` | heat waves at nine frequencies, really oscillates, whole body | `chip-heater-maps-full-face-cooling`, `chip-hot-spots-jet-cooled` (3D, but steady) |
| Structural mechanics | `beam-with-blocks-bands` | 3D elastic waves in a periodic beam with a band diagram, moves | `layered-cantilever-bending` (33k unknowns, thin strip), `undercut-ring-modulator-disk-vibration` |
| Electrostatics / magnetostatics | `coil-current-crowding` | 33,033 unknowns, alternating current, frequency sweep, whole coil | `helmholtz-coil` (steady, small spots), `octagon-spiral-rings` |
| Semiconductor devices | `silicon-rib-junction-capacitance` | 26,587 cells, carriers and field solved together at five voltages, measured | `silicon-diode` (5,884 cells) |
| RF / microwave | `dielectric-disk-cavity` | modes of two orders around the axis, measured, whole body | `pec-post-scattering` (2D wave), `cylinder-cavity` (behind the banner) |
| Wave optics / photonics | `silicon-splitter-both-ways` | 98,874 unknowns, three ways of feeding, moving wave | `nitride-grating-antenna`, `glass-disc-two-wires` |
| Acoustics | `cylinder-array-channel-pocket` | 199,903 unknowns, measured, moving wave | `sound-barrier-cylinder-rows`, `clustered-hole-resonator` (behind the banner) |

## Findings
- Two `<video>` elements that play at once make Chromium run the whole page at their frame rate (31 instead of 60 frames/s, processor idle). While the mesh behind the banner was a film, it was therefore painted into a canvas from a video outside the page.
- First version, mesh lines behind text: peak grey limited to 90 before encoding, because encoding and scaling overshoot (to about 140); opacity 0.28 then gives 4.9:1 for the weakest text. Opacity alone would hide the sparse meshes.
- The view divides a mode by its largest value in every frame, and shows no movement on a revolved cross-section: `scripts/banner-media.ts` gives it the scaled solution and moves the vertices itself.
- Measured, headless Chromium, 1440 x 900: 60 frames/s with every background. Processor with graphics card: 5 % without, 8 % with mesh or field; drawn without graphics card: 16 to 22 % without, 89 to 96 % with mesh or field, 23 % with the mosaic.
- First meshes: painted with a hard upper limit per pixel (`--mesh-line`), so the weakest text keeps 4.74:1 at every moment, measured on all six at 1440 and 390 px. 8 pictures/s; processor 7 % with graphics card, 42 to 46 % without (the first version took 89 %).
- First version: weakest text contrast over 10 s per model: mesh 4.9, field 5.1, mosaic 5.0.
- Content policy: `media-src 'self' blob:` added for the loops.
- Lines instead of films, headless Chromium, 1440 x 900, twice the pixels: 1.5 to 51 kB per mesh, 116 kB for all six (films 79 to 116 kB each). 30 pictures/s, longest gap in 20 s 50 ms; processor with graphics card 8 %, 5 % without the mesh. Without graphics card a still, 32 % (films 42 to 46 %; the loop in front alone 22 %). No pictures drawn while paused, out of view or in a hidden tab; the graphics context is given back when the banner gets narrow or the page is left. Brightest value of the background 48 of 255, equal to `--mesh-line`.
- Page weight, uncompressed server: 1.6 MB until the page is loaded, of the banner 14 kB; 0.38 MB of the banner in the 10 s after that.
- Open: `previews.json` counts cells before the solve (3150 and 2176), the banner the solved mesh (18900 and 13056).
