# Why simulated half-wave voltages of thin-film lithium niobate modulators exceed measured ones (2026-12-26)

**Result.** The excess is real on average but not universal, and most of what separates papers is not a common error. On one basis (r33 = 28.4 pm/V, permittivity 85.2/28.7) the median over 29 papers is **+18 %** (95 % interval of the median +7 to +21 %), the range -27 to +63 %, the standard deviation between papers 21 %; 23 of 29 are positive. With r33 = 30.8 pm/V the median is +8 % (-1 to +13 %) and 19 of 29 are positive, which is no longer a clear offset. Our calculation chain is excluded as the cause. The data cannot decide between the causes that remain.

The devices looked at first (Mao, Renaud, Arab Juneghani, Yang, Xu) have a median of +21 %, the other 24 papers +11 %. Part of the impression of a general excess may come from that choice; the groups are too small to prove it.

## 1. Comparison

`devices.csv`: 44 comparisons from 31 papers, all x-cut; measured and simulated values, geometry, drive frequency, constant sets and conversion factors. 43 rows are push-pull (signal-to-ground voltage between adjacent extremes, length of one arm); Churaev is one arm in both columns. Vanackere is solved as one arm and halved.

- Simulated values: engine of `../eo-modulator-atlas`, run on copies in memory (`run.mjs`). The sibling has its own setups for all but Xu, Wang 2018 and Chen 2023a, built here. This repository has simulated three of these devices itself (Pan, Arab Juneghani gap 10, Xu); its values differ from the sibling by at most 0.7 %.
- Basis: the unclamped set above for drives below 100 MHz; clamped 28.0, 44.3/27.9 for the one 1 GHz row. Going from 30.8 to the basis multiplies the voltage by 1.06 to 1.10.
- Quality A (16 papers): continuous electrodes, main dimensions printed; median +15 % (-1 to +22 %). B (13 papers): segmented electrodes, or a dimension assumed. C (2 papers, not in the statistics): Boynton (bond voids, tapers inside the length), Xue 2026 (electrode symbols unclear).
- Largest excess, A: Mao +54 %, Xue 2023 +54 % (median of +1, +54, +85 % at 630, 520, 450 nm). Simulated too low: Nelan -27 %, Li 2022b -14 %, Wang 2022a -12 %, Wang 2018 -7 %.

## 2. Second method, Xu 2020

`second_method.py` shares no code with either engine: finite volumes for the static field, full-vector finite differences for the mode, and no overlap integral (the mode is solved again with the changed permittivity).

| VpiL (V cm) | This repository | Sibling | Second method, finest grid |
|---|---|---|---|
| r33 28.4, 85.2/28.7 | 2.903 | 2.895 | 2.907 |
| r33 28.0, 44.3/27.9 | 2.993 | 2.985 | 2.997 |

Agreement 0.4 % or better; grid change of the last step 0.04 %. All three use the same geometry, indices and constants, so this tests the calculation, not the inputs. Other sections (gaps 3 to 8 um, guide off centre) were checked earlier by the sibling against a separate finite-element code, within 0.4 %.

## 3. Causes

Sizes are changes of the simulated voltage unless stated; minus reduces the excess. One point per paper throughout.

| Cause | Size | Seen over devices? | Verdict |
|---|---|---|---|
| Factor, overlap, index definition | below 0.5 % | a factor error would shift all devices alike; the spread is 21 % | **excluded** |
| r33 set and wavelength | 30.8 to 28.4 raises by 6 to 10 %; r33 rising towards short wavelength lowers by 5 % at 738 nm, 11 % at 532 nm; clamped instead of unclamped set raises by 0 to 4 % | Li 2026, one device, 1310 to 2000 nm: +10 to +17 %, no trend | correct values make the excess larger. To remove the median, r33 would have to be 33 pm/V, outside the audited 27 to 29 |
| Gap smaller than designed | 0.2 um: -3 to -9 % | no significant trend with gap (rho 0.34, p 0.20). Renaud's four gaps: simulated slope 46 % steeper than measured, which a constant offset cannot give | **remains** per device; as the only cause it needs about 0.6 to 1 um at gaps of 5 to 7 um |
| Deposited oxide permittivity 5.5, not 3.9 | -1 to -8 % | no: oxide-covered +12 %, air +21 % (difference not significant) | not the common cause; remains for covered devices |
| Resist or moisture in open gaps | Xu, 0.8 um oxide: -4.9 % | direction fits (air higher), not significant. Chen 2023a: glycerol lowers the simulated voltage by 22 %, the measured by 14 % | remains, small |
| Charge movement at low frequency | conducting-film limit: -17 to +24 % with metal on the film, many times higher with oxide under the metal. Measured elsewhere (Holzgrafe): voltage 25 % lower near 5 kHz, unchanged from 100 kHz to 1 MHz | the reverse: +18 % at 100 kHz to 5 MHz (18 papers), +4 % at 20 kHz or below (7 papers) | **excluded as common cause**; possible for Qi (5 kHz), Mao (10 kHz), Zhang 2024 (kHz) |
| Same device, two frequencies | measured voltage: Zhang 2022, DC to 1 GHz, +16 %; Kharel, 1 MHz to 1 GHz, -4 %; Valdez 2022, 0.1 to 10 MHz, within 5 % | contradictory | undecided |
| Extra effective length | needs 1.2 to 1.4 mm in Xu, He and one Valdez pair | zero within 0.4 mm in the other 6 of 9 length pairs | not common |
| Resistive drop along the electrode | if 50 ohm terminated, measured voltage is 10 to 15 % too high for Xu. The two lengths would then agree (2.12 and 2.14 V cm) and the excess would grow to about +36 % | termination during the voltage test not stated | wrong sign |
| Rounding, reading | up to 3 % (Xu), 6 % (Wang 2018) | random sign | small |
| Heating, optical power | no data | N/A | not tested |
| Best devices published | N/A | cannot be tested: papers rarely give yield | **remains** |

Not explained: Mao needs an overlap of 0.87 against 0.57 simulated, and a conducting silicon strip would raise the voltage by 144 %. Xue 2023 falls by a factor 2.9 from 630 to 450 nm, the section gives 1.6, and the 450 nm value needs an overlap above 1 with r33 28.4.

## 4. Conclusion

- **Excluded:** our calculation chain; low-frequency charge as the common cause; extra length and resistive drop as common causes; the constant sets as an explanation (they act the other way).
- **Remaining:** (a) unprinted or wrong dimensions and covers, typically 3 to 9 % each, enough for much of the spread; they give an offset only if fabrication errs one way; (b) an effective r33 in films at low frequency above the bulk value; the film values in `AUDIT-linbo3.md` (26.1 to 27.3 pm/V) speak against it but rest on simulated overlaps; (c) selection of good devices. No share can be assigned to (b) and (c).
- The 10 % tolerance on VpiL is tighter than the 21 % spread between papers, so a 20 % miss on one device says little about the engine. No limit was changed.

**What would settle it**
1. A gap series on one chip with gaps, walls and film measured in section, driven at 100 kHz and 1 GHz. The slope of voltage against gap gives the scale (r33), the intercept the gap error, the two frequencies the charge effect.
2. With what we hold: run the Didier 2026 record (six gaps, two films, 4 um wavelength), not simulated so far. It repeats the slope test on a second chip.

## Not checked

Supplements; original figures (values come from the records and the sibling's tables); 3D effect of electrode segments (a length average of two sections was used); film strain between the two constant sets; Didier, Lee, Holzgrafe and Tan records (no simulation); lithium tantalate. The sibling's dimensions were taken as they are. The glycerol permittivity (42) is from general knowledge.

Repeat from the repo root: `nice -n 10 node --max-old-space-size=1536 <this folder>/run.mjs` (skips devices already in its result file), then `tests.mjs`; `uv run --offline --project validation python <this folder>/second_method.py`; `analyze.py` (its header gives the command) writes `devices.csv` and `stats.json`.
