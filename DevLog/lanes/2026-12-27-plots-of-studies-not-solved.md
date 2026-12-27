# Plots of a study that is not solved, 2026-12-27

Task: a plot could draw the field of another study under its own name. When two studies have a field of the same name and one is solved, the 2D and 3D view took it by name. Expressions, line plots, tables and markers already refused such data.

## Cause

`fieldRef` finds a plain field by its name; fields without a physics name fit any physics. `Graphics.svelte` drew that field directly and never asked which study the dataset of the plot belongs to. The results adapter does ask, but plain fields do not go through it.

## Which places

| Place | Before | Now |
|---|---|---|
| 2D and 3D map of a plain field (surface, contour, volume), with its legend, pointer, deformation | field of the solved study | nothing is drawn, message and a button that solves the study |
| 3D view, deformation | shape of the other study, also when the plot itself is refused (pzt4-cube) | undeformed |
| Map of an expression, markers, arrows, coloured boundary lines | message, small | same message, large |
| Line plot, point plot, table plot | message | message and the button |
| Tables, evaluations | message | unchanged |
| Quick view (no plot chosen) | field and step of the first plot whose name fits, also of another study | first plot of the solved study; without one, the quantity of the first plot, not its step |
| Cut line, cut point, saved quick view, entries of the "+" menu | first solution dataset of the model, also of another study | dataset of the solved study; line, point and saved view add it when the model has none |
| `show_plot` of the agent | ok | ok, with `notDrawn` and the study |
| Default run of a sweep over a study that is not the first | counted as the first study (no shipped model) | counted as the study of the sweep |

One function decides (`baseField` in plot-data.ts), for the view and for the check.

## Pictures and numbers already published

None was made from the wrong study.

- Card pictures: made after the default Compute. In all 36 models with two or more studies the picture opens on a plot of the study solved then; the three made from a chosen plot (chip-heater-maps-full-face-cooling, pzt4-cube, steel-bar-rectangular) use the first study, which is the one solved. Pictures of thin models are line plots, which refuse other studies.
- Numbers: 246 of 249 references of evaluation cases to such models name their study, and each study is solved on its own. Two others are notes without a graded value; MEAS-074 takes the study of its declared type.
- Headlines and tables use the results adapter.

## Plots concerned

41 plots in 31 models, found by solving each study alone on a coarse mesh and applying the earlier rule:

| Model | Plot (drawn wrongly while this study was solved) |
|---|---|
| acoustic-duct | p_field (s3) |
| aln-on-soi-surface-waves | u_mode (short), u_mode (open) |
| aln-plate-resonator-six-fingers | u_mode (all) |
| cu-tsv-rc | V_liner (std_r), V_map (std_c) |
| cylinder-array-channel-pocket | p_field (band) |
| cylinder-array-straight-channel | p_field (band), p_field (tops) |
| doped-si-heater-rib | T_step (mode), T_map (step) |
| folded-channel-acoustic-cell | p_field (band) |
| folded-spiral-heater-switch | T_map (mode) |
| graphene-heater-ring | T_map (step) |
| graphene-heater-ring-step | T_map (steady) |
| inp-ridge-metal-clad | E_tm (te_modes), E_te (tm_modes) |
| membrane-air | u_mode (eig_vac) |
| microactuator-legs-in-gas | T_gas_map (no_gas) |
| nitride-loaded-ln-leakage | E_tm (te_modes), E_te (tm_modes) |
| nitride-loaded-ln-mzm | V_map (line) |
| nitride-loaded-ln-mzm-unclamped | V_map (line) |
| plastic-pipe-stack-microwaves | e_map (band_along), e_map (full_along) |
| si-nanowire-scattering | Ez_total (spec3), Ez_scattered (spec3) |
| si-strip-ng-dispersion | E_tm (te), E_te (tm) |
| si-wire-bend | E_map_tm (modes_te), E_map_te (modes_tm) |
| sic-microdisk-breathing | u_mode (modes) |
| sic-ring-heater | T_map (step) |
| sic-ring-heater-step | T_map (steady) |
| silica-offset-bend | E_tm (te_bend), E_te (tm_bend) |
| silicon-hot-strip | T_map (on) |
| silicon-spiral-heater-switch | T_map (mode) |
| silicon-strip-titania-coating | E_tm (te_modes), E_te (tm_modes) |
| single-layer-coil-round-wire | current (dc) |
| sound-barrier-cylinder-rows | p_field (band) |
| steel-bar-lengthwise | u_long_even (long_odd), u_long_odd (long_even) |

## Check

`plot-check.ts` solves each study alone and now also looks at every plot and table of the other studies: each must say that its study is not solved, none may show a value.

## Progress
- 2026-12-27 08:08 PST: Repair, tests and survey done. Local build looked at, at 1440 and 390 px: the plot says that its study is not solved, the button solves it and the plot stays open (cu-tsv-rc in 2D and as a line, silicon-strip-titania-coating, steel-bar-lengthwise, pzt4-cube in 3D); a cut line drawn in membrane-air without air belongs to that study.
- 2026-12-27 08:12 PST: Type check, web and agent tests pass. Plot check of 183 models: 298 plots and 208 tables of solved studies, 193 of studies that are not solved, 0 errors.
