# Proposal: transport, viscoelastic, creep and plastic data in the curated material files

| Field | Value |
|---|---|
| Date | 2026-12-26 |
| Status | approved by Wentao 2026-12-26; data format and evaluation implemented the same day (s.10). No solver uses it and no curated file holds a model yet |
| Read | DevLog-080, DevLog-068 (s.3, 5, 6, 7), `packages/materials/src`, eo-modulator-atlas `engine/src/semi/{models,optics,config}.mjs`, advanced-packaging-atlas `engine/data/materials/{metals,solders,encapsulants}.yaml` |

Numbers in the examples are copied from the two sibling projects' files to show the shape. They were not re-read in the primary papers here.

## 1. Recommendation

Add one optional top-level block, `models`, next to `properties`. Leave `properties` as it is.

Why not more `properties`: a property is one number, table or fit in T, wavelength or frequency. These data are sets of coefficients that only mean something together and with their equation, and they depend on doping, field, stress, strain or time. Two examples:
- Nine Anand constants from one fit cannot be mixed with constants from another fit.
- A mobility fit takes total doping as its input, which `getProperty` cannot pass.

Why it is safe: the document schema is strict, so a new optional key leaves the 37 files valid and unchanged. Files that use `models` fail in older code, which is the wanted behaviour. The name `amp-material/0` can stay.

## 2. The common shape

```yaml
models:
  intrinsic_density:                      # kind: what the solver asks for
    law: ni-power-exp                     # equation id; the equation is in code, its coefficients are only here
    vars: {T: {unit: K, range: [275, 375]}}
    out: {n_i: 1/cm^3}
    params: {A: 9.15e19, B: 2, Tb: 6880}  # n_i = A (T/300)^B exp(-Tb/T)
    basis: measured
    source: sproul1991
    locator: "eq. (14), p. 852"
    accessed: ...
    uncertainty: {...}
    conditions: {...}
    fitted_to: "their own 275-375 K measurements"
    alternatives: []
```

Rules:
1. **Units belong to the law's inputs and outputs, not to each coefficient.** `a N^1.167` has no usable unit for `a`. `vars` and `out` name the units the source printed; code converts at the edges. This is how `fit.vars` works today.
2. **Coefficients travel as a set.** An alternative replaces the whole set. A spec may choose an alternative by id or override the evaluated quantity (for example `n_i`), not one coefficient.
3. **Every input has a range.** Outside it the evaluation throws unless `extrapolate` is given, as `getProperty` does.
4. **Missing is `N/A` with a reason**, for a whole model or for one named parameter.
5. **`fitted_to` is required for fitted sets**, so a set fitted to a paper is not used to validate that paper (DevLog-080 s.6 rule 4).
6. **A solver never ignores a model silently.** An elastic run on a material that holds creep data adds a note that it is not used.

Code needed: `laws.ts` (equations only, like `formulas.ts`), the zod block, validator checks, and `getModel(material, kind, {alternative})` returning the law id, coefficients, units, ranges and source.

Unit parser gaps found: `mol` and `eV` do not parse. Creep activation energies are therefore stored as Q/R in K, with the printed kJ/mol in `derivation`. `eV` should be added to `units.ts` as an exact extension unit: the plated-copper table already holds diffusion activation energies in eV.

## 3. Semiconductor transport

| Kind | Laws to start with | Inputs | Notes |
|---|---|---|---|
| `intrinsic_density` | `ni-power-exp` | T | Sproul and Green 1991, 275-375 K |
| `mobility_low_field` | `masetti`, `caughey-thomas-doping` | N_D + N_A | one set per carrier and dopant species; both are 300 K fits, so another T is outside the range |
| `mobility_field` | `caughey-thomas-field` | driving field | saturation velocity and beta per carrier; takes the low-field value as input |
| `srh` | `srh-lifetimes` | n, p | `tau_n`, `tau_p` = `N/A` in the library: lifetime depends on the wafer and process. Published lifetimes are alternatives with a named process |
| `plasma_dispersion` | `power-law-rows` | N_e, N_h, wavelength | rows at the printed wavelengths only, never interpolated; row validity limits on N_h and N_e are kept |

```yaml
  plasma_dispersion:
    law: power-law-rows     # d_alpha = a Ne^b + c Nh^d ; -d_n = p Ne^q + r Nh^s
    vars: {Ne: {unit: 1/cm^3}, Nh: {unit: 1/cm^3}, lambda: {unit: um, rows: true}}
    out: {d_alpha: 1/cm, d_n: "1"}
    rows:
      1.55: {a: 8.88e-21, b: 1.167, c: 5.84e-20, d: 1.109, p: 5.40e-22, q: 1.011, r: 1.53e-18, s: 0.838}
```

A run at 1.31 um uses the 1.3 um row. The sibling project accepts a mismatch up to 0.05 um and reports an estimate of its effect; keep both, as a setting of the coupling and not of the material.

Static permittivity stays the property `eps_r`. Band gap, electron affinity and densities of states wait until a model needs them (heterojunctions, MOS work functions).

### Agreement with the chunk 4 plan (DevLog-068)

| DevLog-068 says | This proposal |
|---|---|
| coefficients live in `materials/`, no physical constant in code (s.6) | same. The sibling code holds them in `models.mjs`; the port must move them to `silicon.yaml` and keep only equations |
| models are chosen in the physics settings (s.6) | settings name the kind and an alternative id; the material holds the set |
| no default lifetime (s.6) | `N/A` in the library; a run without a lifetime is refused, or recombination is switched off explicitly |
| intrinsic density or an override; SC-01 and SC-02 state their own (s.6) | the spec overrides the evaluated `n_i` |
| Boltzmann, no Auger, no band-gap narrowing, no incomplete ionisation (s.6) | no kinds for these yet; adding one later changes no file |
| doping in 1/m^3 (s.6) | `vars` holds 1/cm^3 as printed; conversion happens in `getModel` |

Two points to settle in DevLog-068:
- J9 (phase shifter) needs the plasma-dispersion rows but does not own `materials/**`; J1 does. J1 should enter them.
- J1 owns `packages/materials/**`, so the `models` block is either added before J1 starts or is J1's first step.

## 4. Viscoelastic data

```yaml
  viscoelastic:
    law: prony
    modulus: E                    # E, G or K: which modulus relaxes
    form: relative_to_unrelaxed   # or absolute
    M0: {value: ..., unit: Pa}
    terms: [{tau: ..., g: ...}, ...]    # M(t) = M0 [1 - sum g_i (1 - exp(-t/tau_i))]; tau in s at T_ref
    bulk: constant_nu             # or constant_K, or a second prony set
    shift: {law: wlf, T_ref: ..., C1: ..., C2: ..., log_base: 10, range_K: [..., ...]}
    window: {time_s: [..., ...], T_K: [..., ...]}
```

- Shift laws: `wlf`, `arrhenius` (Q/R in K), `table` (T against log a_T), and `piecewise` (one law on each side of a stated temperature).
- `log_base` is required: mixing log10 and ln changes the shift by a factor 2.303.
- `bulk` is required: a uniaxial E(t) alone does not define a 3D law, and the choice changes confined underfill and mold stress.
- Checks: `tau` increasing, `g > 0`, sum of `g` at most 1 for the relative form.
- `window` is the range actually measured. The master curve outside it is extrapolation and is flagged.
- `E` in `properties` stays the elastic default. The validator prints the relaxed modulus at the stated test rate beside it; it does not force them to agree.
- Not covered: dependence on cure and on moisture. A set belongs to one cure state, named in `conditions`.
- First data: underfills in 10.2172/1213488 (three shift fits, one Prony fit; scouting S5).

## 5. Creep and viscoplasticity

| Law | Equation (uniaxial, von Mises equivalent) | Parameters |
|---|---|---|
| `norton` | rate = A s^n exp(-(Q/R)/T) | A, n, Q_over_R |
| `garofalo` | rate = A [sinh(alpha s)]^n exp(-(Q/R)/T) | A, alpha, n, Q_over_R |
| `anand` | rate = A exp(-(Q/R)/T) [sinh(xi s / s_i)]^(1/m), with s_i evolving through h0, s_hat, n, a from s0 | nine |

```yaml
  creep:
    law: anand
    vars: {stress: {unit: MPa, range: [..., ...]}, T: {unit: K, range: [298.15, 398.15]}}
    out: {rate: 1/s}
    params: {s0: 21.00, Q_over_R: 9320, A: 3501, xi: 4.0, m: 0.25, h0: 180000, s_hat: 30.2, n: 0.01, a: 1.78}
    fitted_to: "tensile stress-strain curves only"
```

- `vars` needs the stress and strain-rate range: extrapolating a power law in stress is the usual error.
- A set is checked by evaluating it, not by comparing constants. The paper-pool check of this source found that its second set, fitted to creep, gives 4 to 8 times the paper's own measured rates. Only an evaluated rate shows that.
- Ageing and joint size go in `conditions`; sets for different states are alternatives.

## 6. Rate-independent plasticity

```yaml
  plasticity:
    law: bilinear                 # or table, voce
    hardening: isotropic          # or kinematic; required, it decides the result under thermal cycling
    measure: true_stress          # or engineering
    sets:
      - {T: 298.15, sigma_y: ..., H: ...}   # H = plastic modulus, not the tangent modulus
```

- The stored slope is the plastic modulus H. Papers often print the tangent modulus E_t; H = E E_t / (E - E_t), recorded in `derivation` with the E used.
- `table` holds stress against equivalent plastic strain, one table per temperature, starting at zero plastic strain. Engineering curves are stored as printed with `measure: engineering` and converted in code.
- The yield definition (0.2 % offset, proportional limit) is required, or stated as not given.
- Film thickness, grain size and anneal go in `conditions`. The sibling library shows the size of the question for plated copper: 172 MPa as a paper's model input against 233 MPa measured on a 2.6 um film.
- `creep` and `plasticity` may both be present for a metal. `anand` already contains hardening, so the validator refuses `anand` together with `plasticity`.

## 7. Observations of coefficient sets

The observation table has one value per row, which splits a set. The optional last column `set_id` (added to FORMAT.md 2026-12-26) keeps it together: rows with the same `set_id` form one set, `property` is the law kind (`creep`), `component` is the coefficient name (`xi`). The spread report skips these rows and prints how many. Comparing the evaluated laws at stated conditions is not done yet.

Scalar results stay ordinary rows and are directly comparable: `sigma_y`, `n_i` at one T, `mu_n` at one doping, creep rate at one stress and temperature.

## 8. Order of work

1. `models` block, `laws.ts` and `getModel` with the four semiconductor kinds and plasma dispersion; `silicon.yaml` filled after its audit. Gates: 37 files load unchanged, and the ported laws equal the sibling functions at the same inputs.
2. Prony and shift. Gate: E(t, T) reproduces the source's printed points.
3. Creep and plasticity, with the same kind of gate.

Steps 2 and 3 store data only. The elastic solver has no time stepping or local material update, so no run can use them until an engine lane adds that.

## 9. Decisions

1. One `models` block in the existing files, not a file per model.
2. Added before chunk 4 starts.

## 10. As implemented: differences from the text above

- `ni-power-exp` has a fourth coefficient `T0` (300 K in Sproul and Green), so that no number sits in code.
- Mobility kinds hold `sets`, each with a `carrier`; the caller names a set, or a carrier when that is enough.
- `srh` has a third coefficient, `Et_minus_Ei` (eV), because the trap level enters the equation.
- Row validity limits are `row_limits: [{lambda_min, out, var, max}]`.
- Creep `vars` includes `rate`: the range of the output.
- Prony `absolute` form: `M_inf` and terms `{tau, M}`. `log_base` is 10 or e, and is not asked for `arrhenius`, which is defined with exp.
- Viscoelastic evaluation throws when the reduced time leaves the span that the measured window covers, unless `extrapolate` is given.
- `hardening` also accepts `unstated`: a single tensile curve does not show whether hardening is isotropic or kinematic.
- Only a `table` may be `engineering`, and it then needs the modulus `E` used for the conversion. Its strain column is engineering plastic strain (total minus stress/E).
- Between two temperatures, flow stress is interpolated linearly.
- Rule 6 of s.2 (a solver says when it ignores a model) is solver work and is not done.
