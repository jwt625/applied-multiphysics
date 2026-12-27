# Egg in water of changing temperature, 2026-12-27

Goal: a model of an egg (yolk in white) in water whose temperature changes periodically, with material values that hold up. Uses the frequency study of heat (lane `2026-12-27-study-check-and-periodic-heating.md`); no change in `packages/physics`.

## Plan
1. Check every drafted value of egg white and egg yolk against the text of its source; calculate the heat capacity from composition again, on its own code. What does not hold goes to N/A or is narrowed.
2. Library files `materials/egg-white.yaml`, `materials/egg-yolk.yaml`; observation tables with their sources; source records and licence lines.
3. Model `sims/egg-in-changing-water.yaml`: axisymmetric, long axis on the symmetry axis, white and yolk, surface at the water temperature, one frequency study about a constant mean. No study over time: it would show nothing that the frequency study does not.
4. Mesh from the thermal depth at the highest frequency; error by halving the mesh. Checks: uniform sphere and two concentric spheres in closed form through the same path (geometry, library values, frequency study).
5. Catalog, previews, README counts, tests, regression, look in a browser.

## Progress
- 2026-12-27 12:20 PST: inputs, drafts and sources read; plan written.
- 2026-12-27 12:34 PST: built and checked; details below.

## Material values at 40 degC
| | white | yolk | status |
|---|---|---|---|
| k, W/(m K) | 0.5645 | 0.427 | fit of a closed 2014 paper, quoted from an open 2016 paper of the same group; not read in the original |
| rho, kg/m^3 | 1026.9 | 1015.6 | measured, original read (Atilgan and Unluturk 2008) |
| cp, J/(kg K) | 3910 | 3074 | calculated from composition (Szafner 2012) with the equations printed by Onita and Ivan 2005 |

Spread of values with a stated origin: k of white 0.52 to 0.602, of yolk 0.337 to 0.427 (the value used is the highest of all found; a needle probe gives 0.369 at 20 degC, 10 % below the fit there); cp of white 3560 to 3936, of yolk 2600 to 3560. Density: 1036 and 1048 for white, 1028 and 1035 for yolk.

Left out of the ranges and named in the notes: inputs of a simulation with no clear origin (Sanchez-Garcia et al. 2024, Table 6: white k 0.48, rho 1134, cp 3800; yolk k 0.31, rho 1100, cp 3700). Coimbra et al. 2006 (measured, not read) is quoted in conflict: white 1143 and yolk 1023 on one page, white 1027 and yolk 1134 in another paper; white and yolk are probably exchanged in one of them.
Effusivity measured by Szafner 2012 supports the calculated heat capacities (white 4020 to 4060, yolk 2960 to 3320).

Corrected against the drafts:
- Conductivity: the range 5 to 60 degC came from a search summary, not from a source. Now 20 to 60 degC, the range in which the paper read uses the fit.
- Density: cut to the range of the points shown in the figure, white 10 to 45 degC, yolk 23 to 45 degC (the fit table states 4 to 55.6 and 4 to 60). The fits agree with the figure.
- Spread of k and cp stated; for cp of white it left out the lowest and highest value found.
- "Used in two open models" for the constant heat capacity: only one could be confirmed.
- Authors of two sources completed.
Heat capacity, density and conductivity from composition were calculated again with separate code: same digits. The printed temperature coefficient of the conductivity of fat (-2.7604e-3) is probably a misprint; it touches one alternative of the yolk only.

## Model
- `sims/egg-in-changing-water.yaml`: axisymmetric, 9 frequencies from 0.01 to 4 mHz (28 h to 4 min). Above that the centre moves by less than 0.5 K and the lag passes one period, which the results cannot count. No second study over time.
- Amplitude at the centre for 20 K in the water: 19.5 K at 0.1 mHz, 13.2 at 0.5, 7.1 at 1, 2.5 at 2, 0.52 at 4 mHz; lag 0.055, 0.24, 0.39, 0.60 and 0.89 periods.
- Mesh and checks against closed forms: numbers in the header of the model, largest difference at points every 0.1 mm (the first version sampled every 1 mm and gave numbers two to three times too small); test `apps/web/test/egg-model.test.ts`.

## Interface, seen on the way
- A line plot with a list of steps (`steps: [3, 5]` in the group or `steps: [3]` in the item) draws the last step without a word: five lines named after five frequencies all showed 4 mHz. Cause: `stepOf` in `apps/web/src/lib/results/plot-data.ts` drops lists. The daily plot check does not see it. The model uses `steps: 3` per line.
- Open, for another change: the strip of values under the map shows the last step of a study, whatever step the map shows, and names no step. This model avoids it: its values are fixed at 1 mHz like the maps and say so in their names. Values at the other frequencies are in the two plots against frequency.
- A map does not say which frequency it shows; the title of the plot says it here.
- Frequencies are shown in Hz only, and a plot cannot be stored with a logarithmic axis.
- No name for the frequency in result expressions and no lag beyond one period, as in the lane before.

## Checks, 2026-12-27 12:35 PST
Tests: materials 71, web 279, eval 151, spec 66, all pass. `pnpm check` exit 0. Materials validator 39 of 39; observation tables 0 errors. Quick daily regression: 11 of 11 the same, difference 0. Model and material page looked at in a browser at 1440 and 390 px.

## Corrections after an audit, 2026-12-27 12:47 PST
- Pinned values and maps now both at 1 mHz (7.10 K at the centre; before, the 4 mHz value 0.52 K stood under the 1 mHz map). New plot of the lag against frequency.
- Titles of the plots against frequency shortened: at 390 px the long one pushed the plot off the screen.
- Error numbers sampled again every 0.1 mm; spreads and density notes corrected as above.
