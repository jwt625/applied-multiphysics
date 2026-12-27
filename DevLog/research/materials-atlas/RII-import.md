# Import from refractiveindex.info (2026-12-26)

Source: GitHub repository `polyanskiy/refractiveindex.info-database`, commit `e6d15e364f70de1cad8a96a20f75689f2fba8b21` (2026-11-07), one archive of 12.6 MB, sha256 `fcfe11b5e12a7e6a9c82566027c6e4cc2b8011c1c06cf66959f8b4c5154b5c3d`. The website was not crawled. No primary paper was read.

Rerun: unpack the archive outside the repo, then `pnpm --filter @amp/materials import-rii <folder>`. Entries and our additions: `packages/materials/scripts/rii-entries.yaml` (append only). A second run gave identical files.

## What was imported
Files `materials/observations/optical-*`. Wavelengths 0.2 to 12 um; a row says when the entry spans more. Formula entries are evaluated only inside their stated range, at up to 127 wavelengths; the coefficients are in `conditions`.

| Table | Data sets | Curves | Points | Already in our tables |
|---|---|---|---|---|
| optical-silicon | 17 | 31 | 15850 | Green 1995 and 2008, Schinke (part); Salzberg |
| optical-silicon-amorphous | 2 | 4 | 2436 | none |
| optical-fused-silica | 5 | 7 | 4127 | Malitson, Arosa, Popova; Franta plate (part) |
| optical-sio2-film | 6 | 12 | 12256 | Kischkat; the other five in part |
| optical-linbo3 (congruent and MgO-doped) | 7 | 7 | 889 | Zelmon, undoped |
| optical-litao3 | 2 | 2 | 44 | Bond (the present default) |
| optical-copper | 7 | 14 | 2096 | none |
| optical-si3n4 | 7 | 12 | 5356 | Luke (the present default) |
| optical-germanium | 8 | 14 | 6804 | none |

Duplicate rows start their note with `DUPLICATE`. All duplicates except Salzberg, Bond and Luke were compared number by number: equal to 1e-6, and to 1e-4 for lithium niobate, where the difference is interpolation.

## Rights
CC0 covers the database, not automatically tables copied from other compilations.
- Not imported: Li 1980 for silicon and germanium (J. Phys. Chem. Ref. Data), Pierce amorphous silicon (numbers from the Palik handbook), Werner copper (J. Phys. Chem. Ref. Data 2009; the authors' own data, but in that journal).
- Imported and flagged: Green 2008 (his evaluation of earlier sets, origin of the parts not checked); Franta fused-silica plate (Palik only guides the model below 0.2 um).
- Not checked: how much of Babar, Hagemann and Ordal (copper) is the authors' own measurement. Rakic copper left out: a fit to several sources.
- `materials/germanium.yaml` also uses a Li 1980 table as default. Burnett 2016 (2 to 14 um, stated 2e-5 to 8e-5) could replace it from 2 um.

## Damage found in the database
- Franta silicon at 25 C: `temperature: 25` where kelvin is used. DOI prefix missing in all Franta silicon files. Li 1980 is dated 1993.
- Querry copper: 5.1020 um listed twice; the second line fits the missing 5.0505 um and is left out.
- Gayer, 1 % MgO: the comment calls the crystal both congruent and SLN (stoichiometric).
- No entry used here says whether its index is relative to air or vacuum.
- Read with care: Nyakuchena silica (1.420 at 1.55 um), Shkondin silicon (3.470 at 5 um), Amotchkina germanium below its band edge. k = 0 is not a measured loss. Copper n at 1.55 um runs from 0.19 to 0.76 between sets.

## Silicon index, 1.2 to 1.7 um (vacuum, 293 K)
Difference from Frey 2006 in 1e-4. Other sets are moved to 293 K with the Frey slope and used as printed, because air or vacuum is not stated; if they are air values, add 10.

| um | Frey | Default (Li) | Schinke | Green 2008 | Green 1995 | Salzberg | Franta 20 C |
|---|---|---|---|---|---|---|---|
| 1.21 | 3.5203 | -43 | -7 | -36 | +64 | N/A | 0 |
| 1.25 | 3.5135 | -37 | -8 | -37 | -37 | N/A | -1 |
| 1.31 | 3.5044 | -31 | -17 | -36 | -26 | N/A | -1 |
| 1.40 | 3.4930 | -24 | -4 | -43 | -33 | -18 | -2 |
| 1.55 | 3.4784 | -17 | N/A | N/A | N/A | -18 | -1 |
| 1.70 | 3.4677 | -14 | N/A | N/A | N/A | -17 | -1 |

The 224 nm film of Wang 2025 is 57 to 63 below Frey (1.21 to 1.30 um).

**Proposal, not applied:** Frey 2006 as default for 1.1 to 5.6 um and up to 300 K: measured in vacuum, stated about 1e-4, primary read, no rights problem. It is not in this database; it is in `silicon.csv`. Franta is not a second witness, because it was fitted to Frey, but it reproduces Frey within 2e-4 and extends to 400 K. Between Frey and Salzberg 8 or 18 remain unexplained, depending on air or vacuum. This agrees with AUDIT-silicon.md.

## Format: what to copy, what they lack
1. One file per published data set, never merged; the file path is a stable name.
2. A separate, machine-readable conditions block (temperature, film thickness, substrate, direction).
3. A small numbered list of formulas, each with its range; coefficients stay as printed.
4. n and k together in one table when they were measured together.
5. Who supplied the numbers (author, thesis, digitized) is stated.
6. They lack: uncertainty as a field; air or vacuum; method; process and anneal; crystal composition as a field.
7. They lack: measured, fitted or compiled as a field, and links between sets that share data.
8. They lack: rights per entry, checksums, and unit or range checks strong enough to catch the errors above.
