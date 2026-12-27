# Brief: extracting pilot papers

Date: 2026-12-26. For agents that read the downloaded pilot papers. The record format, grades and rules are in `BRIEF.md`; rights are in `RIGHTS.md`. This file adds only what differs.

- Papers: `references/multiphysics/<paper_id>/paper.pdf` with `text.txt`; list in `references/multiphysics/manifest.jsonl`. Read only the papers named in your task. Do not download anything.
- The title check of the download was automatic: confirm title, authors and year on page 1 first. A wrong paper is reported, not extracted.
- Look at page images for every table, figure or drawing a number is taken from. Theses: use the contents list, then read the chapters with the experiment and its setup in full.
- One paper can give several records (different experiments) or none. One record per experiment, at most three per paper; list the rest in the README.
- Do not lower the bar to raise the yield. A rejection that names the missing input is a full result. Yield is the purpose of this pilot.
- Say for each record: what can run now, whether a one-line formula already passes, and which engine addition would unlock it if it cannot run.
- Material property papers (topic "material data") are graded as data: usable if value, material form, method and locator are all stated. Write observation rows in the format of `materials/observations/FORMAT.md` into your own folder, not into `materials/`.
- Records hold citations and extracted numbers only, no copied figures or passages. Take the few values a test needs, not whole tables, unless the licence is open (CC BY, CC0, public domain); state the licence. If a notice reserves text and data mining, say so in the record.
- Never use COMSOL-computed values as a reference.
- Write a README.md in your folder: result table (paper, block, grade, readiness, main missing input, minutes), then what was not checked.
- Page images go to a scratch folder outside the repo and are removed file by file at the end.
