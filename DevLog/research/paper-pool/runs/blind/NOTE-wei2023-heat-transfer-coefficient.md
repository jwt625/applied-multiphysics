# Wrong heat transfer coefficient in the blind copy of wei2023, heater maps

2026-12-26 15:51 PST. The frozen file `wei2023-hot-spot-maps-array-cooler.yaml` stays as it is, because the first blind run used it. Do not use it for a new run without this correction:

- The copy applies 5.7e4 W/(m2 K) to the whole back face of the chip, 8 x 8 mm = 64 mm2.
- The thesis defines the coefficient as heat over the heater area, 8 x 8 mm x 75 % = 48 mm2 (eqs. 2.8 to 2.10, p.51). Over the whole back face this is 5.7e4 x 48/64 = 4.28e4 W/(m2 K).
- Chapter 7 does not repeat the definition. Keep 5.7e4 as a separate sensitivity run.

`wei2023-hot-spot-chip-conduction.yaml` is not covered by this note: its coefficient was derived by us from a thermal resistance and the full 64 mm2.

Source: the corrected record `M5/wei2023-hot-spot-maps-array-cooler.yaml` and `GEOMETRY-RECHECK.md`. Both hold results: a blind runner must not open them. A new run of this paper is not blind. This note holds no measured or simulated values.
