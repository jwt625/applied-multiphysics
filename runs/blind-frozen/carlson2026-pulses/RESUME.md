# Paused 2026-12-31 00:27 -0800: unfinished, NOT frozen

The owner paused all work. No solve was interrupted: every line in results/*.jsonl is a finished solve. Nothing is frozen and nothing was compared. SETUP.md, model.yaml, lib.ts, run.ts are unchanged since HASHES-before.txt (checked before the first solve and at the pause). The runner of this stage stayed blind apart from the remark in NOTE-blindness.md.

## Steps: 7 of 17 done
| Step | State | Where |
|---|---|---|
| Calibration, printed joint and ideal joint (2) | finished; printed reached, ideal cannot be reached, so nothing is graded for it | results/layer.jsonl, trials.jsonl |
| Main runs, absorber event and chip hit (1) | finished for the printed joint | results/main.jsonl |
| Checks: finer steps, finer mesh, stand-in layers of 20 um, no event (4) | solves finished, not yet evaluated | results/checks.jsonl |
| Freeze of the main results: summary, hashes, commit (1) | not started | |
| Variations: event 1 and 50 us, energy 0.5 and 1.5 pJ, absorber 30 and 60 um, calibration 7.2 and 9.2 ms (8) | not started | |
| Visitor model sims/tes-chip-pulses.yaml (1) | draft scripts only, visitor-draft/ | |

Not to be done (dropped by the coordinator, to be listed as such): attachment pads, long and square pads, ribbon sizes, joint on the other pads, electron-phonon constant.

## Continue
First evaluate the checks and freeze, commit, and only then run the variations. From the repo root, Node 24, at most two at a time; finished solves are skipped:

    grep -v '^#' runs/blind-frozen/carlson2026-pulses/HASHES-before.txt | (cd runs/blind-frozen/carlson2026-pulses && shasum -a 256 -c)
    N="nice -n 10 node --max-old-space-size=1536 runs/blind-frozen/carlson2026-pulses/run.ts"      # zsh: use ${=N}
    # line 1, after the freeze
    $N vary "event 1 us"; $N vary "event 50 us"; $N vary "energy 0.5 pJ"; $N vary "energy 1.5 pJ"
    # line 2, after the freeze
    $N vary "absorber 30 um"; $N vary "absorber 60 um"; $N calibrate "printed 7.2 ms"; $N calibrate "printed 9.2 ms"; $N range

Send the output to logs/ with a timestamp in the name. Never run `vary` without a name: it would start the dropped variations too.
Visitor draft: `python3 -I visitor-draft/draft.py <G W/K> <T_src mK> "<steps>" <hmax> <grading> <h sensor> <out.yaml> [file with the description]`, then `node visitor-draft/visit.ts <out.yaml> absorber|chip 1`. The last 1 sets linear elements; the yaml itself still needs `order: 1` in the heat settings. Steps with first step 0.4 us and growth 1.1 should keep the missed event energy near or below 1 % (0.5 us gives 1.01 %; 0.4 us not computed). Trials used a preliminary conductance.

## Measured time per solve, two at a time
| Solve | Minutes | Peak memory, MB |
|---|---|---|
| source temperature (3 steady solves) | 1 to 2, fine mesh about 2.5 | 1345 on the fine mesh |
| absorber event, 25917 nodes, 63 steps | 10 to 12 | 1408 |
| chip hit, same | 14 to 16 | 1270 |
| finer steps, absorber / chip | 24 / 29 | 1266 |
| finer mesh, 50849 nodes, absorber / chip | 26 / 29 | 1368 |
| no event, 160 ms | 7 | 1085 |
| visitor draft, 3903 nodes, linear elements, 41 steps | 0.5 | 506 |

## Remains, estimated
Variations: 12 event solves plus two calibrations of 2 to 4 trials each and 4 event solves, about 4 to 5 hours of solving, 2 to 2.5 hours with two at a time. Evaluation, freeze and visitor model: about 0.5 to 1 hour. Together about 3 hours.

# Closed 2026-12-31 16:26 -0800
All steps are done: see RESULT.md. The text above is the state at the pause.
