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
- [ ] Script for the media, look at the frames at 0, 90, 180, 270 degrees
- [ ] Banner: front, facts, small cards, cycling, pause, keys
- [ ] Background variants, switch on the local build only
- [ ] Icons of the sections, title and tree
- [ ] Contrast, frame rate, load before and after, widths 1440, 1024, 760, 390
- [ ] After the choice of the owner: remove the switch and the media of the variants not taken

## Progress
- 2026-12-27 16:15 Plan written.
