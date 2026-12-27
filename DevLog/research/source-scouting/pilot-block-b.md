# Pilot block B: 34 papers nobody has opened

Date: 2026-12-26. Purpose: measure how many papers from the ranked sources of `MERGED.md` are usable, without hand-picking. Lasers and detectors (6 papers) are drawn elsewhere from papers already held.
Candidates, reasons for rejection and the draw: `pilot-block-b.csv`. Program: `tools/literature/draw_block_b.py`.

## Rule (written 2026-12-26 before the first query)

1. **Quota.** Package mechanics 10, thermal 8, electrical 8, material data 8.
2. **Sources.** Open repository copies and theses through HAL (row 1 of the ranked list), arXiv (row 2), five MDPI journals through DOAJ (row 3: Materials, Micromachines, Polymers, Sensors, Energies), OSTI (row 4), NIST and NBS reports through Crossref (row 5), NASA NTRS (row 6), Zenodo data sets (row 13). Row 10 (Optica) is left out: its files need a browser with a window.
3. **Query.** Per topic, a fixed list of phrases that must stand in the title. No year limit. No whole journals.
4. **Prefilter by program on title and abstract.** Keep a paper only if all of these hold:
   - a topic phrase is in the title; for material data, one property and one needed material;
   - a word for a measurement (measured, experiment, test vehicle, specimen, ...) is in the title or abstract;
   - for case papers, the abstract names a dimension, a unit of length or a physical structure;
   - none of the excluded words is in the title (review, neural network, first-principles, nanofluid, boiling, food packaging, power grid, ...);
   - the language is English, and the source itself gives a link to an open file on a host we may use.
   NIST and NBS records carry no abstract, so only the title is tested there; the column `judged_on` says so.
5. **Leave out** papers in `MERGED-seeds.csv`, in the paper pool, and in photonics-atlas, eo-modulator-atlas and advanced-packaging-atlas, by DOI or by title.
6. **Draw.** Inside each topic and source, shuffle with random seed 20261226. Then take papers in turn from the sources in this fixed cycle, skipping empty ones: HAL, arXiv, MDPI, OSTI, HAL, arXiv, NIST, MDPI, NTRS, Zenodo. The first papers up to the quota are drawn; the rest keep their rank as reserves.
7. **Replacement.** If a drawn paper has no open copy that can be fetched, the next rank of the same topic takes its place. Nobody looks at the papers between draw and download.

## Changes to the rule before the draw

Made on 2026-12-26 after the first answers had come in and been counted by source and reason, with one sample title per source and topic seen. No paper had been drawn.

- OSTI, NIST and NTRS: the phrases of their own queries ("thermal contact", "thermal resistance", "residual stress", "inductance", "transmission line", ...) count as topic phrases. Without this, no NIST or NASA case paper could pass.
- The drop words listed by the scouts in S1 to S5 (for example converter, amplifier, injection molding, film cooling) were added to the excluded words.

## Result of the draw (2026-12-26)

Each cell: records returned / passed the prefilter / drawn.

| Topic | HAL | arXiv | MDPI | OSTI | NIST | NTRS | Zenodo |
|---|---|---|---|---|---|---|---|
| package mechanics | 36 / 21 / 3 | 34 / 19 / 2 | 21 / 13 / 2 | 231 / 62 / 1 | 200 / 5 / 1 | 6 / 0 / 0 | 10 / 2 / 1 |
| thermal | 121 / 35 / 2 | 191 / 91 / 2 | 100 / 44 / 2 | 290 / 29 / 1 | 200 / 11 / 1 | 11 / 0 / 0 | 25 / 2 / 0 |
| electrical | 61 / 31 / 2 | 300 / 77 / 2 | 43 / 21 / 2 | 209 / 13 / 1 | 231 / 46 / 1 | 114 / 12 / 0 | 25 / 1 / 0 |
| material data | 69 / 64 / 2 | 180 / 100 / 2 | 16 / 13 / 2 | 0 / 0 / 0 | 400 / 39 / 1 | 182 / 4 / 1 | 25 / 0 / 0 |

Limits, all known at the time of the draw:

- **The prefilter is loose.** It is a program working on words. From the titles, several drawn papers are off topic, for example microchannel plates (a particle detector), a roof system, and current-source inverters. The rule was not tightened after the draw, because that would be hand-picking. A low yield in block B therefore says as much about this filter as about the sources; count papers rejected as off topic apart from papers that lack inputs.
- OSTI: the queries took too long at one request a minute. The electrical query "interconnects" and all four material queries were dropped, so no material paper comes from OSTI.
- arXiv answers were cut at the 300 newest of 468 for the electrical topic; for MDPI thermal only 100 of 126 hits were read, because DOAJ returned 50 a page.
- NTRS had no case paper left after the filter in package mechanics and thermal.
- Data sets: the program cannot tell measured from computed columns. Files are limited to tables and readme files.
- A paper whose host refuses is replaced by the next rank as well, not only one without an open copy. Replacements are listed in `references/multiphysics/failures.jsonl` (local file).
- NIST papers of block B were judged on the title only.
