# Frozen results, stage 1 (steady state)

Frozen 2026-12-30 21:02:42 -0800. Key, paper and its text not opened; no comparison made. Setup and choices: SETUP.md. All numbers: RESULTS.json, SUMMARY.txt, results/. Model as run: model-frozen.yaml (sha256 as in HASHES-before.txt).
Both runs have equal weight. Sensor mean 92 mK, bath 20 mK, uniform heat flux on the free face of the sensor.

| Target | Main run, joint 5.3 W/(m2 K) | Second run, ideal joint | Numerical spread main / second |
|---|---|---|---|
| n 1 heat into the sensor, CSPEC06, pW | 1652.7 | 3681.2 | 1.4 / 4.8 |
| n 2 square pad minus sensor, cutout, mK | -17.73 (74.27) | -3.37 (88.63) | 0.01 / 0.03 |
| n 3 absorber minus sensor, cutout, mK | -16.13 (75.87) | -0.26 (91.74) | 0.01 / 0.01 |

In brackets: the temperature itself. n 4, silicon surface, mK, numerical spread at most 0.05:

| Place x, y (mm) | CSPEC06 main | CSPEC06 second | cutout main | cutout second |
|---|---|---|---|---|
| 0.12, 4.78 | 48.22 | 56.26 | 44.16 | 50.91 |
| 0.12, 2.45 | 49.53 | 57.46 | 48.34 | 55.55 |
| 0.12, 0.12 | 52.12 | 60.72 | 53.34 | 61.79 |
| 1.1, 2.6 | 52.03 | 60.87 | 49.52 | 57.16 |
| 2.0, 0.9 | 58.96 | 70.08 | 61.04 | 72.12 |
| 2.45, 4.78 | 51.95 | 61.35 | opening | opening |

Heat into the sensor of the cutout (not a target): 1599.2 pW and 3457.3 pW.
Numerical spread: largest change over three meshes (third mesh of CSPEC06 main 0.22 mm, of the others 0.18 mm) and stand-in layers of 5, 10 and 20 um, taken with the sensor face held at 92 mK. It does not contain errors of the inputs.

## Checks
- Energy: heat into the sensor and into the bath agree within 3e-7 in all four main solves; the separately integrated paths add up to the same.
- Sensor mean 92 mK within 1e-8 K. Holding the free face at 92 mK instead changes n 1 by +0.2 % (main) and +1.1 % (second), n 2 by +0.07 and +0.21 mK, n 3 by +0.08 and +0.22 mK.
- Iteration: 8 to 9 steps with the sensor face held; same result from 20 mK and from 92 mK as start. Conductivity of silicon spans a factor of about 100 between 20 and 92 mK. With a uniform flux the start at 20 mK fails (SETUP.md, amendment 1).
- Stand-in layers against the exact formula: within 2.4e-5.
- Hand estimate with six nodes: 1769 pW (main), 4550 pW (second) for CSPEC06, that is +7 % and +24 %.

## Largest influence of the open inputs (coarse mesh, change of n 1 main / second)
- Joint of 5.3 W/(m2 K) also under the ribbons on the square pad and the attachment pads: -619 / -2374 pW.
- Electron-phonon constant 1.4e9 to 3.8e9 W/(m3 K5): -246 to +500 / -810 to +1757 pW.
- Contact area 0.012 to 0.020 mm2: -199 to +165 / -30 to +31 pW. Larger sensor 0.26 x 0.24 mm: +241 / +72 pW.
- Attachment pads 0.1 to 0.3 mm: -53 to +74 / -288 to +439 pW. All large pads 0.03 mm per side: -69 to +64 / -323 to +316 pW.
- Absorber thickness 30 to 60 um: below 0.1 pW.

## Not modelled
Electrical circuit, resistance of the sensor and power inside it; leads; boundary resistance at places the sheet does not name; heat transport without scattering (ballistic phonons); anything on time.
