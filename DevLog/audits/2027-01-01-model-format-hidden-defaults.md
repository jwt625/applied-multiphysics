# What a model file does not say, although the result depends on it

Independent review, 2027-01-01, of format `amp-spec/0` at site version 0.3.20 (commit ccfcfede), for step 2 of `DevLog-109-stable-model-format.md`. Read only; names and structure of the format are the subject of another review.

How to read this:
- **Files** = how many of the 297 files in `sims/` leave the value out and have a physics, study or mesh it applies to. Counted by a script over the parsed files. N/A = not counted.
- **Effect** = relative change of a reported number. "Measured" = solved on one small model with Node 24. "Code" = judged from reading the code, not run.
- **Kind**: fixed (a number in the code), derived (from the model), machine (computer, browser or memory), Settings (the visitor's own choice on the page).
- **Proposal**: *write* = the page writes it into the file when the physics, study or material is made, and the converter from `amp-spec/0` adds it to old files; *freeze* = stays out of the file, the number belongs to the format version and never changes within it; *free* = numerics, may change as long as the stated error stays below the tolerance.

## 1. Summary

1. The largest silent risk is not a number in the solver but the material library: a file holds a name, the library holds the value. With the conductivity of silicon raised by 5 %, the two studies of one model moved by -1.8 % and -3.5 %, **no note appeared and the run record was the same except for its start time** (measured).
2. Physics choices with a large effect are left out of many files: crystal directions, conductivity at the local temperature, dispersion, and which permittivity an optical eigen study reads. Each is stated in a run note at most, never in the file.
3. Mesh rules (growth 0.3, smallest element, 10 degrees per arc segment) are used by nearly all files. Averages move by 1e-4 or less; peak stress at a sharp corner moves by 7 to 10 %.
4. The computer changes digits, not physics: at most 5e-4 in what was measured, and that only for driven 3D waves, where the memory limit selects the solver.
5. Many gaps already stop with a message (section 5). That is the right behaviour and should be kept as part of the format.

## 2. Defaults that change a result

### 2.1 Physics: write into the file

| Left out | What the engine does | Place | Kind | Files | Effect | Proposal |
|---|---|---|---|---|---|---|
| Value of a library material (`ref` only) | reads the library of the site that opens the file | `packages/materials/src/library.ts` | fixed per site version | 71 (at least one material with no value of its own); 111 use the library | measured: k of silicon +5 % gives T_max -1.8 % / -3.5 %, no note | section 4 |
| `alternative` of a library value | the default of the library | same | fixed per site version | 111 (one file names an alternative for one of its materials) | 124 numeric alternatives in materials used by `sims/`: 99 differ from the default by more than 1 %, 47 by more than 10 % | section 4 |
| `T` of a library material | value without temperature, at the library's own reference; a value that exists only with temperature stops | `packages/physics/src/prepare.ts` | fixed | 86 | code: depends on the property | write |
| `crystals` of an elastic physics, library crystal | solid alone: isotropic average E, nu, with a note | `prepare.ts`, `isotropicNotes` | fixed | 82 elastic files without `crystals`, most of them with no crystal | measured, `channel-guided-sound`: frequencies -2.5 to -4.8 % | write |
| the same in a solid with a piezoelectric coupling | full crystal stiffness, turned by the directions given **for the piezoelectric material** | `packages/physics/src/couplings/twoway.ts`, `elastic/crystal.ts` | derived | N/A | measured, `ln-transducer-cell-on-silicon`: -1.1 to +0.8 %; `ln-to-silicon-sound-guide`: scattering terms change by more than their own size | write; the same omission should not mean two things |
| directions of the piezoelectric crystal | crystal axes along the model axes | `couplings/` | fixed | 4 | code: large, the coefficients turn with the crystal | write |
| `permittivity` in wave studies | square of the refractive index from 3 THz, low-frequency permittivity below | `prepare.ts`, `OPTICAL_HZ` | derived from the search frequency | 38 in 3D and axisymmetric, 6 of them with a library material that needs the choice; 2 in 2D | measured: `silicon-nanobeam-breathing-cell` +1.6 to +1.75 %, `ln-beam-cavity` up to +1.8 % when the other one is read | write |
| `conductivityOfT` | one temperature per material | `prepare.ts`, `heat/library.ts` | fixed (off) | 12 with a library conductivity | measured, `silicon-hot-strip`: T_max 486.6 K, with it 601.0 K | write |
| `dispersion` in a mode study | off, group index without material dispersion; a note says so | `modes/index.ts` | fixed (off) | 40 | measured, `si-strip-ng-dispersion`: ng -3.4 % and -1.3 % | write |
| `loss` in a mode study | off | `modes/index.ts` | fixed (off) | 49 | measured on `hadley-rib`: none, no absorbing material there; code: the loss is simply not reported | write |
| absorption below 1 % of the index in a lossless eigen study | left out | `prepare.ts`, `MAX_KAPPA_RATIO` | fixed | N/A | code: Q is too high, frequency hardly changes | freeze |
| outer side without a condition | natural condition of the equation: free, insulated, hard wall, no charge, perfect magnetic wall; tangential magnetic field zero in magnetostatics | each solver; `modes/index.ts` for modes | fixed | 116 2D files have such a side; 3D not counted | measured, wall condition removed: `loop-gap-resonator` -4.9 to +31 %, `coil-pair-permeable-disc` 8.9e-4, `si-strip-te0` below 1e-6 (walls far away) | freeze; for waves and modes also write |
| which port is driven, its power | first port; 1 W (1 W per metre in 2D); elastic port 1, phase 0 | `em3d/spec.ts`, `em3d/driven.ts`, `wave2d/index.ts`, `coupled/piezo-driven.ts` | fixed; order in the file | 12; 31 | code: S-parameters do not depend on the power, fields and heat do; reordering the ports changes the driven one | write |
| thickness of a 2D model; length of a 2D piezoelectric body | forces, currents and charges per metre | `elastic/index.ts`, `couplings/` | fixed (1 m) | 29; 6 | code: proportional factor | write |
| time taken by a coupling | last stored step, with a note | `couplings/core.ts` | derived | 1 (`doped-si-heater-rib`) | code: follows the end time of the study | write |
| voltage of an electro-optic coupling | highest minus lowest potential | `couplings/` | derived | 8 | code: divides the result | write |
| study that is solved when none is named | first in the file | `physics/src/driver.ts` | order in the file | 138 have more than one | code: reordering changes what opens | freeze |

### 2.2 Mesh and elements: freeze per format version

| Left out | What the engine does | Place | Kind | Files | Effect |
|---|---|---|---|---|---|
| `hmax` in 2D | diagonal of the model / 20 (3D stops) | `mesh2d.ts` | derived | 0 | code: large |
| growth of element size | 0.3 (also boxes) | `mesh/src/mesh2d.ts`, `boxgrid.ts` | fixed | 112, 52 of them with local refinement | measured, 0.2 and 0.5: `hadley-rib` 2e-7; `microstrip-rdl` C -9.5e-5 and +3.9e-4; `nafems-le1` stress 1.5e-4 and -3.4e-3; `nafems-le11` peak stress -7.1 % and -10.2 % |
| smallest element | smallest requested size / 50 | `mesh2d.ts` | derived | 287 | code: matters for details smaller than that |
| arc per straight piece | 10 degrees; cannot be stated in a file | `mesh2d.ts` | fixed | 94 with curves | measured, 5 and 20 degrees: `micro-coax-lgeom` Z0 3e-5 and 9e-5; `meep-ring` Q 2e-4 and 3e-4; `pec-post-scattering` 1e-4 and none; `kirsch-plate` none (its local size is finer already) |
| smallest angle bound | 21.7 degrees | `mesh2d.ts` | fixed | all triangle meshes | code: small |
| neighbouring boxes | size ratio at most 1.3 | `boxgrid.ts` | fixed | N/A | code: small |
| layers and sectors | layer height = `hmax`; sectors at most 45 degrees and `hmax` | `mesh/src/spec.ts` | derived | 9 boxes without own height; 1 | code: moderate in thin layers |
| element order | 2; semiconductor 1; solids always 2 | `prepare.ts` | fixed | waves 34 (3D) and 23 (2D), heat 58, acoustics 22, modes 3, solids 96 | measured, 1 instead of 2: `box-acoustics` +9.8 %, `meep-ring` +10.8 %, `hadley-rib` -3.9e-5, `nafems-t4` -9.8e-5 |
| numbering of pieces cut from one body or side (`#1`, `#2`) | order found by the geometry code | `geom/src/stack.ts` | derived from the algorithm | 11 files name such a piece | code: a load or result would move to another piece without an error |

### 2.3 Solver settings of the physics: freeze per format version

| Left out | What the engine does | Place | Files | Effect |
|---|---|---|---|---|
| strength and order of absorbing layers | reflection 1e-6, order 2 | `wave2d/index.ts`, `em3d/driven.ts`, `coupled/layer.ts` | 2D waves 13, 3D waves 5, acoustics 8, solids 5 | measured, 1e-3 and 1e-8: `meep-ring` loss +1.6e-3 and -7.7e-4; `pec-post-scattering` -1.7e-3 and 2e-6; order 3: -5e-5 |
| absorbing layer of a mode study | strength 2, order 2 | `modes/index.ts`, `PML_DEFAULT` | 0 | code |
| search start of an eigen or mode study | lowest modes; highest index | `em3d/index.ts`, `modes/index.ts` | 49; 43 | code: selects which modes appear |
| number of port modes; decaying modes at an elastic port | 1; 12 | `wave2d/index.ts`, `em3d/driven.ts`, `coupled/section-modes.ts` | 21; 1 | code: power in modes that are not listed is missing from the balance |
| bands: number, points between | 8; 4 | `wave2d/bands.ts`, `elastic/bloch.ts`, `em3d/bloch.ts` | 0 | code |
| reduced frequency sweep: tolerance | 1e-4 | `em3d/driven.ts` | 4 | code: bound on the error |
| far field on, steps shown (all), time of a single picture (last), points of a line plot | as named | `em3d/driven.ts`, `packages/post` | 9; 181 without steps in a stepped study | code: what is shown, not what is solved |
| scale of eigenmodes, sign, order of equal modes | largest value 1, or unit power for modes; order as found | each solver | every eigen and mode study | measured, `ln-fbar-2d`, finer growth: voltages at the terminals per mode change factor and sign. Frequencies are safe, values per unit mode amplitude are not |

## 3. What depends on the computer, browser, memory or Settings

| Choice | Decided by | Files | Effect | Proposal |
|---|---|---|---|---|
| driven 3D waves: direct or iterative solver | more than 150000 unknowns, more than 0.75 GiB (fixed), **or the memory limit in the visitor's Settings** (automatic: half of what the browser reports, 1 to 4 GB; 2 GB where it reports none) | 19 | measured, `open-coax-end-with-pin`: with a small limit 2e-6 in the accepted power, -5e-4 in a small remainder; solver stated by hand 1.6e-4 and 2.9e-4 | free; tighten the iterative tolerance (1e-6) so that no shown digit changes |
| stationary studies with solver `auto` | cost estimate, or the memory limit | 11 | measured: below 1e-8 | free |
| stationary 3D solids on the graphics processor | WebGPU present, 10000 or more unknowns, Poisson ratio up to 0.45 | 10 by type, size not checked | measured with the graphics processor of this computer: `flexure-gripper` 1.5e-8 in displacement and stress, `folding-table-load` 3.4e-9 in the force; expected limit in the code 1e-6 | free; the run record names it |
| 32 or 64 bit factor | `precision` absent: size of the factor, and whether the browser has SIMD; the rule for eigenmodes is being changed by another agent, no proposal here | 290 | measured, automatic against 64 bit: 1e-14 or less on 4 models | N/A |
| reduced 3D sweep: number of fields kept | fixed limit of 400 MB, not the machine | 1 | code: which pictures exist | free |
| number of threads | only how many sweep points run at once | sweeps | code: within the tolerance of iterative solvers | free |
| refusal to run | memory limit; "Compute anyway" overrides | N/A | no result instead of another result | free |
| last digit of sine, exponential and similar functions | browser; the mesh uses functions of its own | all | not measured | free |

No decision based on elapsed time was found, except time limits that give up on the graphics processor and use the processor.

## 4. Library materials, geometry and mesh versions

What happens now:

| Change in the library | Saved model |
|---|---|
| value corrected, or another default chosen | other numbers, no note (measured) |
| material removed or renamed | the format check still passes and the study counts as ready; the run stops and names the material. Measured on 30 pairs of model and material: 29 stop. One (`coil-pair-permeable-disc`, copper) runs with the same result, because the value is not used |
| alternative renamed or removed | stops (code) |
| an optional property removed (absorption, loss factor, loss tangent) | counts as absent: runs without the loss (code; no case found in the 30 pairs) |

`verified_on` in the material files cannot serve as a version: silicon says 2026-12-26, its stiffness changed on 2026-12-29.

What the run record has and the model file does not (`packages/spec/src/run-record.ts`): engine version and commit, checksum of the model and of the mesh, start time, browser and processor, solver with tolerance and iterations, precision, notes with many of the choices above, text on the scale of modes. **The run record also lacks the library**: no version, no checksum, the values only in notes where a solver writes them. A model kept in the browser has the site version and dates; the downloaded file and the link lose them.

### Proposal

1. The page writes a short block on every save, download and link. A person may delete it; it never changes a result.

```yaml
saved:
  site: 1.0.0
  date: 2027-01-15
  library: {silicon: 3f9a1c2e, copper: 77b0d41a}
```

   The checksums are examples. Each covers the values, units and alternatives of one library entry, not its notes or sources.
2. Each release keeps its library as a file that stays on the site. On opening, different checksums lead to a comparison of the properties this model uses, and one note: "silicon: k at 300 K was 156, is now 148 W/(m K) (example). Keep the new value / use the old one". The old one is written as a value of the material in the file.
3. Names of materials, properties and alternatives are never removed. A renamed one keeps its old name as a second name. A new default keeps the old one as a named alternative.
4. The run record gets the same checksums.
5. Numbered pieces: the numbering order is frozen with the format version and covered by the fixed set of old files. If it must change, the converter finds the same piece again by its position.
6. Mesh: the algorithm may change inside a format version only when the fixed set of old files stays within a stated tolerance. Counts of elements may differ. Peak values at sharp corners need a wider tolerance or must be left out.

## 5. Gaps that already stop, to be kept

Number of modes; start values, method and step of a time study; `hmax` in 3D; crystal directions of a uniaxial material in waves, modes and electrostatics; missing dispersion data when dispersion is asked for; library material in a wave eigen study without a search frequency; electro-optic coefficients outside their wavelength; recombination and mobility in semiconductors; optical shift of an optomechanical study. Measured in addition: an electrostatic model without its ground stops; `cylinder-cavity-axisym` without its wall stops too, but with a message about a matrix, which does not help a visitor.

## 6. Decisions for the owner

| Question | Recommendation |
|---|---|
| A library value was corrected: which one does an old file use? | the new one, with a note and one click for the old one |
| Full values or checksums in the file? | checksums; the site keeps the old libraries |
| Are the numbers in 2.2 and 2.3 frozen for the life of `amp-spec/1`? | yes; a better default comes only with the next format version |
| Does the page write the choices in 2.1 into new files? | yes, only the ones that apply; about 1 to 5 lines per model (estimate) |
| Crystal without directions in a solid | stop, or write "isotropic" explicitly; same rule with and without a piezoelectric coupling |
| May digits differ between computers? | yes, below 1e-4 in the main results; state it on the page |

## 7. Not checked

- No browser: Settings, links, browsers without SIMD and their last digits are read from code only.
- One model per default, one or two other values each; the effect on the other files is not known.
- 3D outer sides without a condition are not counted. Time steps, the step a plot shows, port defaults and the thickness are judged from code.
- No case was found or built for an optional property that disappears. A change of the numbering of pieces was not tried.
- The graphics processor was tried on two models; a third exceeded the 2 GB allowed for this review and was stopped.
- Files of visitors: only the 297 files in `sims/` were counted.
