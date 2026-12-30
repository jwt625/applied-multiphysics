# Browser smoke looks at every plot; missing library values say why

Branch `gaps-6` from release 0.2.22.

## Plan
- [x] The browser smoke opens every plot after the solve (`apps/web/scripts/e2e-plots.ts`). A plot of the solved study with an expression, a step or a curve that cannot be evaluated fails; the first plot (the picture on the card) and the others alike. What reads a study that was not solved may stay empty, except the first plot. An item that the view does not draw is a warning.
- [x] Shown on models broken on purpose, then a sample of the library.
- [x] A solver that misses a library value says why the library gave none (`packages/physics/src/common/missing.ts`).

## Log
- 18:49 PST. Two temporary models, not kept: an unknown name in the first plot; an unknown name, a step that does not exist and an unknown name in a curve in later plots. All four are found, each with its reason.
- Sample of 27 models over all kinds of physics: no plot without values. 72 plots of the solved studies are drawn; 21 wait for a study that was not solved. Two warnings: `pn-junction`, a reference value on one mesh, as before; `strips-on-sapphire-normal-drive`, a false alarm (two plots of the mode study, which was not solved), removed from the rule and run again without it.
- The smoke solves one study per model, so plots of the other studies are not checked by it; `apps/web/scripts/plot-check.ts` solves every study without a browser.
- Library values that need a number the model does not state: temperature, wavelength or frequency, counted over the whole library in `packages/physics/test/missing-values.test.ts`. The frequency case holds for `bt-hl832nx`: no study hands a frequency to the library, so its permittivity has to be stated in the model.
