# Model format before 1.0: names, structure, conventions, growth (2027-01-01)

Independent review, read only, of `amp-spec/0` before it becomes `amp-spec/1`. Hidden defaults and reproducibility are covered by another review.

**Verdict: not ready to be declared stable; 6 points must be settled first. None of them forces a change in the meaning of an existing example, and most touch 0 of the 297 files.**

## How it was checked

- Schema built with `specJsonSchema` over the full registry: **2050 field positions** (each place where a field can be written, with id, label, type and enabled; condition settings shared by several physics count once per physics), 1382 without those four. 16 geometry features, 15 physics, 75 conditions, 9 couplings (1 only planned), 7 studies, 33 material properties.
- All 297 model files were parsed and every field counted. About 478 of the 1382 positions are used by no file (approximate: entries of a list with a type are counted together).
- "Tested" below: a small model was given to the validator. "Read": found in the code, not run. No model was solved.
- "Files" means how many of the 297 files use the thing. "Conversion" is the cost to change files automatically.
- Ranks. Must: after 1.0 it could not be converted with certainty, or a value or meaning goes wrong without a message, or older copies of the site could not be helped any more. Should: better now, but a converter could do it later. Leave: taste, or can be added later without breaking a file.

## Must before 1.0

| No. | Path | What is wrong | Files; engine places | Proposed change | Conversion |
|---|---|---|---|---|---|
| M1 | Result names of S-parameters: `S<out><in>_<mode out><mode in>` | Numbers are joined without a separator. With 12 or more propagating modes (1,11) and (11,1) are both `_111`, and (1,10) and (11,0) are both `_110`; with 11 or more ports `S111` is (1,11) and (11,1). The later value replaces the earlier one without a message. Read, not run. The format allows 32 modes per 2D port and 16 per 3D port. | 2 files ask for 12 modes (`mmi-1x2-splitter`, `ring-resonator-bus`); whether all 12 propagate was not checked. No formula uses such a name; S by number is used in 28 files. `wave2d/index.ts:431`, `em3d/driven.ts` (`putS`) | Keep `S21` and `S21_11` where all numbers have one digit. As soon as one number has two digits, write separators (`S_12_1`, `S21_1_11`). Write the rule in the format | Certain; nothing to convert |
| M2 | Result names made from ids: `P_<id>`, `C_<id>_<id>`, `Q_<id>`, `R<x>_total` | Names made from an id share one space with fixed names. In driven piezoelectric bodies `P_in` and `P_loss` are written first, then `P_<id>` of each layer or open side: a layer called `in` or `loss` replaces the power. Ids may contain `_`, so `C_a_b_c` can be read two ways. Read, not run | Ids with `_` in 94 files; absorbing layer called `in` or `loss`: 0 files. `coupled/piezo-driven.ts:330-332`, circuit `P_<element>` | Refuse, when the model is checked, an id that makes a name twice or makes a fixed name. The message names both | Nothing to convert |
| M3 | All ids; angles as bare numbers | Two things can be refused only now. (a) `-` is allowed in ids, but a formula reads it as minus, so results of such a physics cannot be named. (b) `rotation: 30` is accepted as 30 radians without a message (tested); the schema cannot tell an angle from a ratio | `-` in an id: 0 files. Bare non-zero angle: 0 files | (a) Letters, digits and `_` only. (b) Mark angle fields in the schema; a non-zero bare number is refused with "write deg or rad" | (a) Certain for visitors' files: rename. (b) Certain: a bare number is rad today |
| M4 | Names of generated bodies, faces and edges (`bnd:a/e3`, `a&b`, `#2`) | These names are the references of every condition and material. They depend on rules that are only in code and partly in the contracts: number of the polygon edge, order of `#k` along the source, order of features for overlaps, and which source names a shared face. A change in the geometry code could move a condition to another face without a message | Edges by number 47 files, `&` 17, `#k` 11, points by number 12. `geom/src` | Write the rule as part of the format. Add a test that compares the list of names of all 297 files, with a position for each, against a stored list. Later rules only under a new format word | Not possible afterwards |
| M5 | Top level; every object is closed | There is no way to grow without trouble on older copies: a field added later in `amp-spec/1` gives "unknown key" (tested), the same message as a typing error. The file does not say which site version wrote it. There is no place for data of other programs (`extensions` refused, tested) | 0 files; `spec/src/schema`, `spec/src/validate`, web `own/files.ts` | (a) Optional field with the format revision or the site version that wrote the file; if it is newer than the site, unknown fields are reported as "made with a newer version". (b) One open place, for example `extensions: {<name>: ...}`, limited in size, kept on saving, never interpreted. (c) Written rule: a later function or symbol never takes a name away from a parameter of a file (`sinh`, `theta`, `T` are allowed parameter names today) | Nothing to convert. An older site cannot be taught afterwards |
| M6 | Entries that nothing reads (list below) | They validate, but do nothing or stop later. At 1.0 they become promises; `mesh.mesher` and `mesh.budget.maxDof` are ignored without a message | 0 files for every entry in the list | Take them out of the schema; add them again when they work (an addition) | Nothing to convert; visitors' files: drop the field, certain |

Entries for M6:

- Tested, validate today: `mesh.mesher` (any word), `mesh.budget.maxDof` (`maxNodes` is read), time method `generalized-alpha`, `complex` of the eigen study, `geometry.dim: 1` (refused later with a reason).
- Planned only: coupling `carriers-to-index`, `section` of the thermo-optic coupling.
- Not drawn: plot `height`, plot `streamline`, markers `line` and `maxmin` in 3D.
- `provenance.values.*.status`: only the notes form shows it; 0 of 3459 entries.
- Material overrides for which no reader in the physics was found: `p_pe`, `tcr`, `Tg`, `mu`, `G`. `rho_e` is used only through the library: in a model override it has no effect.
- 2D wave settings shared by types that refuse them: `angle` on an acoustic port; on electromagnetic 2D waves the plane wave `vector`, the scattering `order`, and `center` with three values.

The conventions listed further down must be written into the format text in the same release, because nobody can rely on a stable file whose sign or amplitude is not stated. Writing them changes no file.

## Should

| No. | Path | What is wrong | Files; engine places | Proposed change | Conversion |
|---|---|---|---|---|---|
| S1 | Crystal orientation: `settings.crystals` of elastic, electrostatics, em-modes, emw; couplings piezoelectric, electro-optic, thermo-optic | One fact in seven places and three forms: directions x/y/z; `cut` with `propagation`; `euler`. `euler` turns every material not listed elsewhere. `cut` means the crystal axis along model y also in 3D, where the film normal is usually z. Merge rules differ by physics, in `electrostatics/aniso.ts`, `couplings/twoway.ts`, `modes/coupled.ts` | 62 files; 25 with `euler`, 5 state one material in several places. 18 source files name `crystals` | `orientation` on the material entry, one form (directions of the crystal axes in model axes); the other forms stay input help in the forms | To directions: certain. To one place: certain except `poled-ln-beam-cell`, which gives one material two orientations in two couplings on purpose; it needs a rule (for example a second material) |
| S2 | Port numbers in results | Port 1 is the first port in the list. Reordering or disabling a port changes what `S21` means in every formula, without a message. Elastic ports already use ids | 28 files use S by number, 23 use other names with a port number | Add an optional number on the port; the site writes it when the file is saved. Without it the order counts, as now | Certain: write the present order |
| S3 | Elastic port `mode`, `P`, `phase` against electromagnetic port `mode`, `excitedMode`, `power` | `mode` is the number of a wave (from 1) in one and the kind of port in the other; `excitedMode` counts from 0. Two names for power | Elastic port 1 file; kind of port 19 files | Elastic: `excitedMode` and `power`. Decide the counting base with it | Certain |
| S4 | `em-modes.settings.pml` | The absorbing layer is a setting here and a condition in the other wave physics, with other field names (strength, power; R0, order) | 8 files; as a condition: 35 uses in four physics | Condition `pml` here too | Needs a rule: strength to R0 depends on thickness; or keep both parameters in the condition |
| S5 | Length out of plane: `thickness` (elastic, hyperelastic, currents), `length` (piezoelectric coupling), `outOfPlane` (currents) | Same thing, three names | 1 file | One name, `thickness` | Certain |
| S6 | `elastic.settings.model`, `magnetostatics.settings.model` | `3d` and `axisym` repeat what the geometry says; only plane stress or plane strain is a choice | `3d` or `axisym` on elastic in 70 files | Optional; keep only the real choice | Certain: drop |
| S7 | `studies[parametric].physics` | Required, but it always repeats the swept study. Another physics than that of the study passes the check (tested) | 70 files, all equal | Drop, or refuse a difference | Certain |
| S8 | Solver words: `amg-pcg`, `ams`, `iterative` | Three lists of words for one choice; two are names of methods | 13 files stationary (2 with `amg-pcg`), eigen 0, waves 1 | `auto`, `direct`, `iterative` everywhere | Certain |
| S9 | `T_amb` against `T_ext` | Same quantity, two names | 1 against 16 files | `T_ext` | Certain |
| S10 | `photoelastic` in the optomechanical coupling | Material values in a coupling, while the property `p_pe` exists and is not read | 1 file (`gaas-microdisk-om`) | Read `p_pe` of the material | Certain |
| S11 | Result `normU` against `normu` | Same quantity; only eigen results of periodic cells say `normU` | 11 against 28 files; `elastic/bloch.ts:311`, `gfx/motion.ts` | `normu`; keep reading `normU` | Certain |
| S12 | `mesh.refine[]` has no id | Notes and sources refer to an entry by its number (`mesh.refine.0.h`). The editor moves the numbers, an edit by hand does not | 103 of 140 references by number, 76 files hold such references | Optional id, usable in paths | Certain |
| S13 | Direction of a wave: `direction` (angle), `direction` (vector), `direction` (axis letter), `vector` | One name with three meanings; 3D acoustics uses another name for the vector | `vector` 2 files | `direction` for a vector, `angle` for an angle, `axis` for a letter | Certain by type of entry |
| S14 | Colour range rule `p1-99` | Code word; the page calls it robust | 0 files | `robust` | Certain |
| S15 | `tension.T` | A force per length is called T, which is the temperature elsewhere | 1 file | `tension` or `force` | Certain |
| S16 | Settings without a text | 287 of 507 settings of geometry, mesh, physics, couplings and studies have no description in the schema, among them V, Q and I of a terminal, sizes of basic shapes, plane wave amplitude, `R0` and `order` of absorbing layers | No file changes | One line each: meaning, unit, sign, peak value or not | None |
| S17 | Order that carries meaning | The order of periodic pairs defines b1, b2, b3 of `kPath` and the array copies; the file does not say so | 6 files with two or more pairs, 4 of them with bands | State it in the schema text | None |

## Leave

| No. | What | Why |
|---|---|---|
| L1 | Short type words (`emw`, `pec`, `pmc`, `pml`, `bcs`) and the mix of `camelCase` and `snake_case` | Taste; used in almost every file |
| L2 | Modes, bands, k points and steps counted from 0; ports, outputs and elastic waves from 1 | 117 to 119 files use mode numbers in formulas. Changing the base would change the meaning of valid text. State it |
| L3 | Limits. Largest used against allowed: title 82 of 200, label 161 of 200, description 1132 of 20000, notes 717 of 2000, sources 425 of 2000, expression 1149 of 2000, file about 60000 of 2000000 characters | All can be raised later without breaking a file. Labels and expressions are closest |
| L4 | Units without mole and candela | Such text is refused today, so adding them later is safe |
| L5 | `dim` with `axisym` as a separate switch | Can be extended |
| L6 | `h` per area and per volume; `order` for element degree, absorbing layer and scattering order | Clear from the entry they stand in; say it in the text |
| L7 | `farfield` and `spacings` inside a line plot; `tablegraph` drawn as a pattern; one table per evaluation group | Odd but not ambiguous |
| L8 | Closed list of colour maps, element types, distributions | Additions are safe once M5 is done |
| L9 | `Tref` against `w_ref` | Different quantities; only the spelling differs |
| L10 | Diffraction orders in names (`R_p1`, `T_m1`) | No collision found |

## Conventions to write into the format

The engine is consistent, but most of this stands only in code headers:

- Time factor exp(+j omega t); amplitudes are peak values, not rms. Peak is not stated for the plane wave amplitude, the incoming beam, acoustic pressure and velocity, loads on boundaries, and the 2D port amplitude.
- **Contradiction in the text:** the description of the material property `kappa` says exp(-i omega t). The values are not affected (`kappa` is zero or positive for loss); correct the text. The letters i and j are mixed.
- Periodic phase exp(-j k a); `k` of a periodic pair is k a / (2 pi), that is a fraction, not a wavenumber.
- 2D results are per metre out of plane, unless a thickness is given.
- Axisymmetric models: x is r, y is z; `ux` is radial and `uz` axial.
- Mode solver: the stored `EzIm` and `HzIm` are a quarter period ahead of the transverse fields.
- Zero line and sense of rotation of every angle (arc start and end, azimuthal number, rotation of a crystal).
- Port power normalisation, and where the reference plane lies for a positive shift.
- Counting base of every number in a result name (L2).

## Old result names

`<field>_re`, `_im`, `_abs`, `_phase` and the older forms `ExIm`, `fIm`, `eps_r_im` still work. They are used in 96 to 100 files and named in 42 source files. They are not only an old spelling: the solver stores the parts under these names, and in moving pictures a part name counts as the field in motion while `real()` gives a still value. So:

- Keep them readable for ever, in the reading code only (`post/src/pairs.ts`, `post/src/expr.ts`, and the page's plot, adapter and motion files). No new result gets such a name.
- Convert the examples to `real()`, `imag()`, `abs()`, `arg()` only where no picture moves; otherwise a rule is needed.
- List the accepted old names in the format text, so that they stay a closed list.

## Decisions for the owner

1. Crystal orientation on the material entry (S1). Recommended: yes, before 1.0; it is the largest change here (62 files).
2. Counting: modes from 0 and ports from 1. Recommended: keep and state it.
3. Old part names. Recommended: readable for ever, never refused.
4. Port names. Recommended: keep numbers, add the optional number on the port (S2).
5. An open place for data of other programs (M5b). Recommended: yes, kept but not interpreted.

## Not checked

- No model was solved: M1 and M2 come from reading the code.
- Forms of the page and the instructions of the assistant, field by field.
- Evaluation cases, models kept in browsers, models inside links.
- All result names of the semiconductor, circuit, equation and rubber physics beyond the registered lists.
- The file format of the material library itself.
- "No reader found" in M6 rests on text search.
