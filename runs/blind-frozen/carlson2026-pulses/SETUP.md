# Blind run, stage 2 (pulses): transition edge sensor chip CSPEC06

Source: the inputs sheet (doi 10.1109/tasc.2026.3766672) and one released number. Key, paper, its text and any comparison of stage 1 were not opened, and the runner was not told how stage 1 compared. Stage 1 stays as frozen in `../carlson2026/`; on this code it gives the same values in all seven printed digits (`check-stage1.log`).
Code: branch tes-pulses at 57c74696ffa27ca68e9e85b30bb142906b9576da (stage 1 plus the branch heat-cp-of-t). Model: `model.yaml`. Scripts: `lib.ts`, `run.ts`.

## Calibration
Released: the absorber event on CSPEC06 falls from its peak to 1/e in 8.2 ms, read from a plot, +-1.0 ms. Input, not graded.
Free number: the conductance G of the feedback layer (whole free face of the sensor, 0.028 mm2), found separately for the joint of 5.3 W/(m2 K) and for the ideal joint, equal weight, to 0.01 ms. The source temperature follows from the steady state with this layer: volume mean of the sensor film 92 mK within 1e-7 K.
If a joint decays faster than 8.2 ms even with G = 1e-10 W/K, nothing is graded for that joint.

## Events
- Energy 1 pJ each. Power as t exp(-t / 5 us) / (5 us)^2: smooth start and end, peak after 5 us, mean time 10 us, about a thousandth of the decay time. The sheet gives no duration ("momentary"); 1 us and 50 us are run as variations, because the peak of the chip hit can depend on it.
- Absorber event: evenly in a column 0.1 x 0.1 mm through the whole absorber (45 um), centre x 2.45, y 3.20 mm.
- Chip hit: evenly in a cube of side 0.1 mm, volume 1e-3 mm3, centre x 1.65, y 1.54 mm, 190 um below the silicon surface (z -0.24 to -0.14 mm), under the centre of the sensor.
- Start: steady state with the layer, time 0 = start of the event (0.04 s in the figure).

## Quantities
- Signal: heat from the feedback layer into the sensor, G (source temperature - mean temperature of the free face). Its change is taken from the value at time 0; peak = largest absolute change at any time step.
- n 5 (graded, limit 35 %): peak of the chip hit over peak of the absorber event, both with the same layer, energy and event length.
- n 10 (report only): peak of the absorber event in pW. n 6 is the calibration.
- 1/e time: from the time step of the peak to the time at which the change has fallen to peak / e, straight line in the logarithm between two steps.

## Material data
Silicon c = 2.5e-4 T^3 J/(kg K), 2329 kg/m3; gold c = 0.0037 T J/(kg K), 19300 kg/m3, also for the films (0.5 um drawn 10 um thick, heat capacity times 0.05). Stand-in layers for coupling and joints: 1e-3 of the heat capacity of a film. The laws are used outside 20 to 100 mK as well: silicon near the hit gets hotter.

## Numerics
Quadratic tetrahedra: 0.4 mm, 0.08 mm at the sensor, 0.1 mm at the event volumes. BDF2, first step 1 us, growth 1.15, longest step 1 ms, end 20 ms.

## Checks before freezing
Energy: solver balance, and event energy = extra heat to the bath + missing heat from the layer + rise of the stored heat. Finer steps (0.5 us, 1.07, 0.5 ms). Finer mesh (0.25 mm, 0.05 mm at the sensor and the event volumes). Stand-in layers of 20 um. No event over 160 ms: the start state stays still.

## Beside the main runs (never replacing them)
Calibration at 7.2 and 9.2 ms and its effect on n 5. With the frozen conductance, source temperature adjusted where the steady state changes: energy 0.5 and 1.5 pJ; event 1 and 50 us; absorber 30 and 60 um; attachment pads 0.1 and 0.3 mm; long and square pads 0.03 mm smaller and larger per side; ribbon to absorber at both ends; joint also on the other pads; electron-phonon constant 1.4e9 and 3.8e9 W/(m3 K5).

## Before the hashes were taken
Trial solves used other sizes and temperatures (sensor 70 mK, bath 35 mK, silicon 300 um, absorber 35 um, 2 pJ, G = 1e-7 W/K). They led to the smooth event shape: a sine squared of 20 us stopped the chip hit, because the two-step time formula overshot when the power ended. `estimate.py` is a lumped estimate of the decay time, made before the first graded solve.
