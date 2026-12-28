# DevLog-090: banner of the examples page and icons of its sections

Date: 2026-12-27. Branch `landing-highlights`, from a snapshot of `visual-language`. Scope: examples page only (`apps/web`). No engine change.

## Requirements (owner, 2026-12-27)
1. A part at the top of the page shows about three of the most coupled models large, with the information of the hover card always visible and one or two pictures or animations each, cycling by themselves.
2. Layout (chosen by the owner): one very large card, picture left, information right, cycling over the three models; the other two as small cards beside it that can be selected. Called the banner.
3. Behind the banner a faint layer of pictures or animations of our models. Variants to choose from.
4. Each section title of the library gets a large icon of its physics.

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

## Findings
- Two `<video>` elements that play at once make Chromium run the whole page at their frame rate (31 instead of 60 frames/s, processor idle). The loop behind the banner is therefore painted into a canvas from a video outside the page.
- First version, mesh lines behind text: peak grey limited to 90 before encoding, because encoding and scaling overshoot (to about 140); opacity 0.28 then gives 4.9:1 for the weakest text. Opacity alone would hide the sparse meshes.
- The view divides a mode by its largest value in every frame, and shows no movement on a revolved cross-section: `scripts/banner-media.ts` gives it the scaled solution and moves the vertices itself.
- Measured, headless Chromium, 1440 x 900: 60 frames/s with every background. Processor with graphics card: 5 % without, 8 % with mesh or field; drawn without graphics card: 16 to 22 % without, 89 to 96 % with mesh or field, 23 % with the mosaic.
- Meshes of the final version: painted with a hard upper limit per pixel (`--mesh-line`), so the weakest text keeps 4.74:1 at every moment, measured on all six at 1440 and 390 px. 8 pictures/s; processor 7 % with graphics card, 42 to 46 % without (the first version took 89 %).
- First version: weakest text contrast over 10 s per model: mesh 4.9, field 5.1, mosaic 5.0.
- Content policy: `media-src 'self' blob:` added for the loops.
- Open: `previews.json` counts cells before the solve (3150 and 2176), the banner the solved mesh (18900 and 13056).
