# Wrong geometry in the blind copy of mueller2019

2026-12-26 15:51 PST. The frozen file `mueller2019-pdms-cavity-shrinkage.yaml` stays as it is, because the first blind run used it. Do not use it for a new run without these corrections:

| The copy says | The paper shows |
|---|---|
| "spacer thickness beside the cavities", 0.5 mm; silicone in the wells only | The 0.5 mm is a layer of silicone over the wells and over the metal between them (Fig. 1 p.780, Fig. 2 p.781). There is no metal at the silicone surface |
| cavity depth without a reference plane | Depth is measured from the metal top, which lies 0.5 mm below the silicone surface |
| dip "below the levelled rim" | Dip of the free silicone surface over the well. The reference is the silicone surface beside the well, not metal |
| no distance between wells | Wells are 5 mm apart, centre to centre (Fig. 2 p.781) |

Source: the corrected record `K4/mueller2019-pdms-cavity-shrinkage.yaml` and `GEOMETRY-RECHECK.md`. Both hold results: a blind runner must not open them. A new run of this paper is not blind. This note holds no measured or simulated values.
