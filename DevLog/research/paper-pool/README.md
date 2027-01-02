# Paper pool: published measurements to test a simulator against

A simulation is only worth trusting if it reproduces something that was measured. This folder collects published papers that report a measurement together with enough detail (dimensions, materials, loads) to set up the same case in a simulator. Each paper has one short text file, called a record. A record holds facts and numbers in our own words and cites the paper; it contains no text, figures or PDF files from it.

Date of the counts: 2026-12-26.

| | Records |
|---|---|
| Public records in this folder | 159 |
| of these usable as a test (grade A or B) | 97 |
| of these runnable with this project's solver today | 65 |

Further cases are held privately until their sources can be cited openly. They are not counted in the table.

## Folders

| Folder | Topic |
|---|---|
| `P1` | passive optical waveguides, bends, crossings |
| `P2` | optical couplers and gratings |
| `P3` | optical resonators, wave mixing, acoustic waves |
| `P4` | tuning light by heat, force or phase change |
| `P5` | electro-optic modulators and their radio-frequency lines |
| `P6` | devices that work with electrons and holes: modulators, photodetectors |
| `K1` | cooling of chip packages |
| `K2` | bending and stress of chip packages |
| `K3` | electrical behaviour of chip packages |
| `K4` | manufacturing processes and less common physics |
| `X1`, `X2` | later additions |
| `F1` | laminar flow and cooling by flow, read 2027-01-02: 11 records, 6 of them grade A or B, none runnable yet; not in the counts above |
| `runs` | simulations done so far, with their inputs and results |

In most topic folders, `SCREENING.md` tells how papers were chosen and `AUDIT.md` lists what an independent second reader found. Corrections were applied to the records afterwards, so an audit can describe an older version. `RIGHTS.md` lists the licence and access of every paper. `BRIEF.md` is the instruction the records were written to.

## How to read a record

Records are YAML files: plain text, `name: value`. The main entries are:

- `paper`: the citation and DOI. `summary`: one sentence on what is simulated and compared.
- `geometry`, `materials`, `boundary_conditions`: what goes into the model, each with the page, table or figure it came from (`locator`). `figure_read` means read by eye from a plot. `N/A` means the paper does not say.
- `targets`: what to compare with. `basis: measured` is a measurement; `paper_sim` is the authors' own simulation; `derived` is calculated from other values. `suggested_tolerance` is how close a simulation should come, and `tolerance_reason` says why.
- `fitted_by_authors`: inputs the authors adjusted to match their own data. A fitted input cannot be used to test the quantity it was fitted to.
- `missing`: inputs the paper leaves out, what we assume instead, and how far that could move the result.
- `sanity_check`: a hand estimate, to catch gross errors.
- `engine.readiness`: `now` (this project's solver can run it), `chunk4` (needs physics that is planned), `gap` (needs physics that is not planned yet).
- `publication`: whether the record is public and why. Some records leave out table values the test does not need and point to the table in the paper.

## Grades

| Grade | Meaning |
|---|---|
| A | Complete: no assumption that matters |
| B | Usable: some inputs are assumed, within stated limits and with their effect stated |
| C | Not usable yet: one important input is missing, and the record names it |
| rejected, duplicate, lead | Kept so that nobody repeats the work |

## Reproduce a run

You need Node.js and pnpm. From the top folder of the repository:

```
pnpm install
node --max-old-space-size=1536 DevLog/research/paper-pool/runs/ingerly2019/run.ts
```

This computes the resistance and capacitance of a copper connection through a silicon chip. It overwrites `results.json` and `results.csv` in that folder; `RESULT.md` there explains the outcome, including the misses. Each run folder has its own script, and the first lines of the script give the command. Inputs and pass limits are fixed before the first run and are not adjusted afterwards. Files in `runs/blind` are records with the answers removed; the answers are in the matching `.key.yaml` file. Some runs store a checksum of the record they used; the `publication` line was added later, so remove that line before comparing.

## Propose a paper

Open an issue in this repository with the DOI and say:

1. what was measured, and in which figure or table;
2. where the paper gives the dimensions, materials and operating conditions;
3. what is missing, if you know.

A good candidate has a measured result with an error estimate, dimensions stated in the text or in a drawing, and no input adjusted to fit the result. Please do not attach the PDF. Corrections to existing records are just as welcome: name the record and the page.
