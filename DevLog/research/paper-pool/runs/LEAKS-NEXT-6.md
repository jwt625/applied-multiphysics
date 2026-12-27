WARNING: this file contains answers. Do not read it before the run of the paper is finished and frozen.

# Sixth round: notes of the preparer for the leak checker

Written 2026-12-27 00:33 PST. The leak check was done on 2026-12-27 by a reader who wrote none of these files; result at the end.

Files to check: blind and key of hickman1922-single-layer-coils, peron2020-flax-laminate-curvature, yoo2022-pn-junction-capacitance-resistance and yoo2022-pn-junction-phase-loss (one file until the split of 2026-12-27), tolpygo2021-nb-line-inductance, tolpygo2021-ground-slot-inductance; also `NEXT-6.md`.

## Points to judge
- DevLog-083 (s.2.3 and the table of lanes) prints answers: three ratios of hickman1922 and the end curvature of the second laminate of peron2020 with the authors' calculated value. The plan of lane 8 names yoo2022 without values.
- yoo2022: 0.37 (width of P) is an input that equals a graded value of the electrical part by chance; allowed by hand. The sign of the loss change is asked, not given.
- yoo2022: the paper does not say if one or both arms were biased. A run with both arms gives another factor; the main run is fixed to one.
- peron2020: the absolute limit of 0.004 1/mm shows the order of the smallest curvatures at most. The convention "straight at 50 %" is needed as a reference state.
- hickman1922: 3 allowed by hand (frequency, ranges). The largest coil is report only because the paper gives no accuracy.
- tolpygo2021 line: 5 and 6 are layer numbers. Limit of 6 % for all four heights; the old record singled out the last one, which was a hint.
- tolpygo2021 slot: the old limit also named the size of the rise, from which the graded values follow; removed.
- The limits of peron2020 rest on two measured values (0.0701 and 0.0795 1/mm) and on the curvature at 50 %; the hand estimate in the record was made after the limits could be read off the paper but by the same person. Judge whether 15 % is fair.

## Read from figures, please read again
peron2020 Figs. 2 and 3; soref1987 Figs. 10, 12, 13 (carrier law for yoo2022); tolpygo2021 Figs. 7 and 14.

## Result of the leak check, 2026-12-27
- `make_blind.py --check` and `--compare`: all six pairs clean and equal to their records. Every blind file was also read line by line: no measured value, trend, size or remark on agreement found.
- Guesses a blind file allows: tolpygo2021 slot, a ratio above 1; peron2020, a curvature near zero at 50 % humidity (reference state, not graded). Both are needed as definitions.
- Files in the repo that hold answers: DevLog-083 (s. 2.3 and table of lanes); M4/AUDIT.md; M4/README.md (which simple formula passes); both tolpygo2021 records in M4; P6/AUDIT.md (yoo2022 with hand estimates); the yoo2022 record in P6; from this round N3 and the keys.
- NEXT-6.md pointed to the closed folder N3 and said what DevLog-083 holds; both removed. M4 and P6 with their audits are now closed by name.
- Limits: one changed before any simulation, the loss change of yoo2022 from 30 % to report only (one or both arms biased, factor of about two). All others unchanged.
- yoo2022 after the split: each blind file scanned against the answers of the other. Hits are chance matches with inputs only, among them 0.37 (width of P).
- Open: secant or tangent definition of the voltage-length product in yoo2022.
