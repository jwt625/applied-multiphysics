# L1: random draw of laser, amplifier and detector papers

Rule written 2026-12-26 13:04 PST, before any candidate was listed. Source: papers with full text already held in the photonics-atlas reference folder; no download.

## Selection rule (applied by `select.py`)

1. Held locally: metadata, PDF and a readable text layer.
2. Topic from the title. Laser or amplifier: laser, lasing, VCSEL, semiconductor optical amplifier, SOA, optical amplifier, waveguide amplifier. Detector: photodetector, photodiode, photoreceiver, avalanche, APD, detector, SPAD. A title that matches both goes to the group matched first in the title.
3. Not a review, tutorial, roadmap, theory, design or simulation paper by its title, and not a history, talk or thesis item (4 to 25 pages, 1980 or later).
4. Abstract region (title to the introduction heading, at most 3000 characters) contains all of:
   - a measured-property word: threshold, current-voltage or I-V, thermal resistance or impedance, bandwidth, dark current, responsivity, absorption, breakdown, capacitance, series resistance, saturation power, small-signal gain, output power, slope or wall-plug efficiency, characteristic temperature;
   - an experiment word: measured, demonstrate, experimental, fabricated, exhibit, achieved, obtained, report;
   - a device-structure word: layer, quantum well or dot, mesa, junction, p-i-n, cavity, ridge, waveguide, diameter, width, thickness, membrane, aperture.
5. Not in the paper pool: DOI, or the first author and year, absent from every pool record and from RIGHTS.md.
6. Sort each group by paper id; draw 3 per group with Python `random.Random(20261226).sample`, lasers first, then detectors, from one generator. No replacement: a paper that turns out to be unsuitable stays drawn and is graded as such. Only a paper whose local file is unreadable would be replaced, by the next draw, and listed.

## Candidates and draw

Run on 2026-12-26 against 4025 reference folders, 3630 of them readable.

| Step | Lasers and amplifiers | Detectors |
|---|---|---|
| Title matches the topic | 584 | 235 |
| Candidates after steps 3 to 5 | 203 | 107 |
| Drawn | 3 | 3 |

Dropped over both groups: 248 by paper type, 226 by the abstract test, 35 already in the pool. Seed 20261226. The draw repeats only while the reference folder and the pool are unchanged; SHA-256 of the ordered list (group and paper id per line): `ae2987e81daad6d14aa1bef0fc89224e635d00d5f03f1adbc7e0e30bb01ae780`. No paper was replaced, and the rule was not changed after the draw.

Draw order: fan2025a, verdier2017, xiang2021a; yuan2021, zhen2026, chen2009.

## Result

| Record | Group | Grade | Engine | Main missing input | Does a one-line formula already pass? |
|---|---|---|---|---|---|
| xiang2021a-sin-post-grating-laser | laser | B | now | index of the deuterated oxide cladding | yes: an input test, not a solver test |
| fan2025a-sin-vernier-external-cavity-laser | laser | rejected | gap | ring circumference; gain chip stack | only repeats design values |
| verdier2017-c-l-band-external-cavity-laser | laser | rejected | gap | gain chip layer stack | N/A |
| chen2009-ge-msm-detector-impulse | detector | C | gap | impulse response of the instruments | yes, within 25 % |
| yuan2021-ge-si-apd-loop-reflector | detector | C | gap | real boron dose of the charge layer | responsivity ratio within 10 %; breakdown 30 % low |
| zhen2026-lateral-ge-si-apd-inductive-peaking | detector | rejected | gap | doping of every region | cannot be tested |

Yield: 1 of 6 at grade B, none at A. The B covers only the lasing wavelength, which is set by a passive grating; no threshold, light-current curve or gain in these three laser papers can be simulated from what is printed. Counted as laser or detector physics, the yield is 0 of 6. Six papers are too few for a rate.

What the draw shows about the filter: abstract words do not predict usable inputs. Two of the three lasers use a gain chip whose layers are not given, and "bandwidth" matched a mirror and a tuning range. A better prefilter would ask the full text for a layer table or doping values with units.

## Engine additions that would unlock the most

| Addition | Records here that need it |
|---|---|
| Light as a carrier source, with transient or small-signal carrier transport | chen2009, yuan2021, zhen2026 |
| Ge/Si band offsets and impact ionisation | yuan2021, zhen2026 |
| Quantum-well gain with a laser rate model | fan2025a, verdier2017 |

None of these turns a record into a usable case alone: each also lacks an input from the paper.

## Material properties

No paper states a property with form, method and locator together, so nothing here is ready for the materials library. Nearest statements:

| Paper | Property | Value | Form | Method | Locator | Why it falls short |
|---|---|---|---|---|---|---|
| chen2009 | Ge resistivity | above 40 ohm cm | bulk wafer, layer transferred to silicon | wafer specification | p.7903 | a bound, before transfer |
| chen2009 | Ge saturated drift velocity | 6e4 m/s, electrons and holes | bulk | cited from a handbook | p.7902, ref. 17 | secondary |
| yuan2021 | ionisation ratio of Si | about 0.02 | 100 nm epitaxial layer | assumed by the authors | p.1 and p.5 | not measured |

## Time

Reading, hand estimates and records for the six papers took about 7 minutes together (13:05 to 13:12 PST, 2026-12-26), a little over 1 minute per paper. Papers were read in parallel, so there is no separate time for each.

## Rights and limits

- xiang2021a is CC BY 4.0. chen2009 and fan2025a are free to read with a copyright notice only. verdier2017, yuan2021 and zhen2026 are IEEE copies with a restricted-use mark.
- No notice reserving text and data mining was found in the six held copies (text search, plus the page images opened). The publishers' web pages were not checked.
- A second reader checked all six records on 2026-12-26 (AUDIT.md) and the corrections are applied. Supplements (xiang2021a) and companion papers were not held or not read in full. No simulation was run; estimates are by hand formulas.
