# Sensor chip at 20 mK (Carlson et al. 2026): steady state on the site

Branch `tes-publish`, on top of `tes-steady` (model and results frozen before the comparison). Example type "Published simulation".

## Plan
1. Case with the limits of the blind run, values of the frozen run, both joints.
2. Catalog entry, picture, texts; the page opens on the printed joint.
3. Browser at 1440 and 390 px, tests, pull request.

## What was done, 2026-12-30
- Case `HT-71`: 28 graded values, 14 per case. Printed joint: 1 within its limit (heat). Perfect joint: 12 within; misses are the heat and the square pad (1.075 mK off, limit 1.0). Verdicts equal the comparison made after the freeze.
- The graded runs heat the sensor with a uniform flux on the 0.25 mm mesh. The model of the site holds the face of the sensor at 92 mK on its 0.4 mm mesh: 1657 and 3726 pW (graded 1653 and 3681); the square pad of the perfect joint would be 0.87 mK off. So the harness cannot repeat the graded values. The case names the frozen file (`x-frozen`), `apps/web/scripts/compared-models.ts --frozen HT-71` takes the values, `--check` and a test compare them with the file. The browser smoke does not ask for such rows.
- Accuracy: temperatures in mK now count from the coldest surroundings like those in K (here 20 mK); below 77 K these are called "cold side", not "air".
- Tab Compared: an "i" with more text (`more` in `EXAMPLE_NOTES`).
- Model file: text, two assumptions and the list of missing inputs; physics, mesh and parameters unchanged, the view a little wider so that a phone shows the whole chip. The text said that pad and silicon differ by 10 to 30 mK; solved again with both joints and both chips: 10 to 13 mK at the square pad, 24 to 45 mK at the long pads. Now "10 to 45 mK".
- Observation, checked in the page image: Table II (p.3) prints 5.3 W/(m2 K), Fig. 5b (p.3) prints 5.3 uW/K between absorber and sensor. Published as our observation, without a cause.
- Frozen folder `runs/blind-frozen/carlson2026/` goes in unchanged, as other finished runs do under `DevLog/research/paper-pool/runs/`. The blind sheet and the answer key stay local: the part on pulses is still blind.

## Temperature differences on tags and in tables (owner, 2026-12-30)
- Only a difference of two temperatures (metric `dT_...` in K, mK or degC) with an absolute limit shows its error in its unit; every other value stays in percent (`diffOf`, `errorText`). A first version did this for every absolute limit; the owner limited it.
- The tag of the group worse than 10 % then names the worst value of each kind ("off 110 %, 15.8 mK"); hover and card say which value each is.
- Display only: level, filter group, order on the card and verdicts still follow from the percentage. It applies to four rows of the sensor chip and to no other model.
- Measured records are not covered: none has such a value, and their ids do not tell a difference from a temperature.

## Open
- Pulses: other branch, not compared.
- The final edited version of the paper may differ; only the accepted version was read.

## Checks, 2026-12-30 21:33 -0800
- `pnpm check` 0; web tests 538, spec tests 76, eval tests 158, none failed; browser smoke of the model passes; both chips with both joints solved in the browser (12 to 14 s each) with the values of the frozen coarse runs; looked at 1440 and 390 px.
