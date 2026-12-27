# M4: planar lines, superconducting lines, reference inductor, MEMS, resonator

Date: 2026-12-26. Ten papers, eleven records and one small film-data table. No simulation was run. "Now" and "chunk4" come from reading the engine code and the plan in DevLog-068.

## Result

| Paper | Record | Grade | Readiness | A formula already passes? | Main missing input |
|---|---|---|---|---|---|
| Taub 1993 | taub1993-cpw-silicon | C | now (permittivity, substrate loss); total loss needs conductor loss | yes, permittivity: 5.90 against 5.92 | what lies under the wafer; which wafer belongs to which curve |
| Simons 1993 | simons1993-slotline-ring | B | now (permittivity) | no quasi-static one; a dispersion fit does within about 8 % | cause of the 5 to 8 % scatter; an engine value was seen in the check |
| Tolpygo 2014 | tolpygo2014-nb-microstrip-inductance | B | chunk4, planar London | no | real line width; Fig. 5 and Table II differ by up to 11 % |
| Tolpygo 2021 | tolpygo2021-nb-line-inductance | B | chunk4, planar London | three of four microstrips; none for striplines | real width on the measured wafers; layer thicknesses of the asymmetric lines (report only) |
| Tolpygo 2021 | tolpygo2021-ground-slot-inductance | B | chunk4, planar London | no | real slot width and offset |
| Wang 2019 | wang2019-thin-film-microstrip | C | chunk4, plus a line model with dielectric loss | phase within 5 %, loss no | film loss free of the conductor model |
| Zhang 2024 | zhang2024-nbn-cpw-resonators | B | chunk4, planar London | yes, 1.9 % high, but it leaves out the ground film | list of lengths; error of the DC kinetic inductance |
| Curtis 1938 | curtis1938-solenoid-inductance | A | now | yes, 0.12 % | none |
| Marshall 2010 | marshall2010-oxide-cantilever-length | C | now | rigid clamp no (6 %); with one added length yes | undercut of the support |
| Moldover 1988 | moldover1988-argon-sphere-modes | A | now (frequencies); half widths need a wall-loss condition | yes, 0.02 % | none |
| Moldover 1988 | moldover1988-steel-shell | B | now | compliance yes; resonances no (3 % high, one mode instead of three or more) | modulus of this bar; bolted joint |
| Cassard 2013 | none | rejected | N/A | N/A | an independent target; see below |

Count of the record files after the corrections of 2026-12-26: 11 records; grade A 2, B 6, C 3; readiness now 6, chunk4 5. Each changed record ends with a dated line under `changes`.

Film data: `hd4110-polyimide.csv` and `hd4110-polyimide.sources.csv` (permittivity and loss of polyimide HD-4110, 10-60 GHz, Wang 2019), in the format of `materials/observations/FORMAT.md`. The four loss rows are not usable as film loss.

## Penetration depth

| Paper | Value | Origin | Fitted to the same data |
|---|---|---|---|
| Tolpygo 2014 | 90 nm, all Nb layers | assumed | no, stated by the authors |
| Tolpygo 2021 | 90 nm at 4.2 K | earlier inductance and microwave measurements of the group on its own films | no. The 85, 96 and 105 to 110 nm in the discussion are after-the-fact and not inputs |
| Zhang 2024 | not given; sheet kinetic inductance 19.3 pH/sq (about 680 nm at 30 nm, derived) | DC sheet resistance and transition temperature | no. The other value, 20.9 pH/sq, is fitted to the resonances |

## Rejected or left out

- Cassard 2013: the modulus round robin repeats Marshall 2010. Residual strain and strain gradient are computed from the same deflections they would predict. The worked example (300 um beam, 24.64 kHz, 2.585 um thick) uses one frequency to get one modulus. Certified values are in the report of each unit, not in the guide. No polysilicon frequency was found. To reopen: a unit report plus undercut and layer data.
- Marshall 2010, step height round robin: a metrology comparison, nothing to simulate.
- Tolpygo 2021, via inductances (Table III): good targets, need 3D London magnetics, which is not planned. Also left out: offset slots, coupled lines, lines below 200 nm.
- Tolpygo 2014: inverted microstrips and striplines have full nominal dimensions (Table I) and could extend the record.
- Zhang 2024: the filter has no stated dimensions; resonators in other film thicknesses have no stated lengths.
- Moldover 1988: 13 more pressures of the same modes; splitting of non-radial modes.
- Taub 1993: the file also holds other papers of the group; not extracted.

## Conflicts found in the papers

- Wang 2019, Fig. 8: the left axis is labelled as a ratio, its values fit the square of it.
- Taub 1993: sizes carry no unit (mil, from Simons 1993); one figure has five curves and four captions; loss at 10 GHz is 0.505 in Fig. 2, 0.60 in Fig. 1 and 0.62 dB/cm where Simons quotes it.
- Tolpygo 2014: 0.59 in Fig. 5 against 0.666 pH/um in Table II at 0.5 um; both sets are now targets.
- Tolpygo 2021: one microstrip value of Table III disagrees with Fig. 8b.

## Engine additions, by records unlocked

1. Planar 2D magnetics with conductivity and a London term, several conductors, a net current per conductor or group: four superconducting records, and with conductivity the loss parts of Taub and Wang. The plan does not say clearly that the planar form and the return-current condition are included.
2. A few lines that combine R, L, G and C per length into a complex propagation constant: Wang, Taub loss.
3. Thermal boundary-layer wall condition and complex eigenfrequencies in acoustics: Moldover half widths.
4. Sheet with kinetic inductance: Zhang without meshing 30 nm.

## Licences

CC0: Marshall. US government work: Moldover (public domain in the index), Curtis and Cassard (licence N/A in the index; Cassard includes standards text and figures of other owners). NASA public use: Simons. IEEE notice: Taub, single values only. arXiv copies with licence N/A: both Tolpygo papers, Wang, Zhang. No text and data mining reservation was noticed.

## Time

About 16 minutes by the clock for all ten papers, about 2 per paper (13:23 start). Single papers were not timed because they were read in parallel.

## Not checked

- No solver was run; "now" is from code reading. Sheet conductors in the mode solver at GHz were never tried.
- Final journal versions of the two Tolpygo papers and of Zhang were not compared with the arXiv copies.
- Plot readings were made by eye by one person, without digitising.
- Curtis: sections on winding and bridge details were read in part. Cassard: contents list, the modulus, strain, gradient, step height and thickness parts and the sample sheets were read, the rest was skipped.
- References cited for the 90 nm penetration depth, and the origin of the handbook modulus of the steel, were not opened.
- Values marked "estimate" are hand estimates.
