# Film elastic drafts: checks and effect (2026-12-26)

Drafts: `drafts/molybdenum.yaml`, `drafts/aln-film.yaml` (new ids), `drafts/si3n4-lpcvd.yaml` (changed copy). `materials/` is unchanged. The drafts pass `packages/materials/scripts/validate.ts`, alone and together with a copy of the library. No simulation was run.

**Result: no existing simulation or evaluation case changes.** The drafts add values that were missing. The one simulation that uses these films mechanically holds its own numbers.

## Defaults in the drafts
| Draft | Default | Left N/A or out |
|---|---|---|
| Molybdenum, bulk | C 464.8, 161.6, 108.9 GPa; E 322.2 GPa, nu 0.296; 10200 kg/m3; alpha table 100 to 300 K; k 138 W/(m K) | sputtered film |
| AlN film | Tsubouchi set: C, e, eps_r (clamped), density | alpha, k, temperature coefficients; AlN crystal |
| Nitride, LPCVD stoichiometric | Xu 0.21 um: E 265 GPa, nu 0.214, 3024 kg/m3; stress +1080 MPa in a remark only (no such property in the schema) | alpha, k, eps_r; low-stress LPCVD and PECVD nitride |

PECVD oxide has no draft here. The active `sio2-thermal-oxide.yaml` is not affected.

## Simulations and cases
| Simulation | Case | Nitride, AlN or Mo data | Effect |
|---|---|---|---|
| `sin-strip` | WO-89 | library `si3n4-lpcvd`, index only | none: index identical at 1.31, 1.55 and 1.555 um |
| `bragg-mirror-ports` | WO-71 | own index 1.9963, rounded from the library | none: index unchanged |
| `sin-ring-thermal-noise` | MEAS-005 | own k 30, density 3290, cp 800 from its paper | none. The draft density is 8 % lower; the draft has no k or cp |
| `aln-stack-overtones` | MEAS-008 | own Mo and AlN constants, see below | none |
| `tin-heater-si-strip` | MEAS-003 | titanium nitride, other material | none |

No simulation refers to `materials/aln.yaml`.

## MEAS-008 against the drafts
| Quantity | Simulation (from its paper) | Draft |
|---|---|---|
| Mo C11, density | 449.172 GPa, 10200 kg/m3 | 464.8 GPa, 10200 kg/m3 |
| Mo velocity along [100] | 6636 m/s | 6750 m/s (+1.7 %) |
| AlN C33, e33, eps33, density | 376.747 GPa, 1.55 C/m2, 10.36, 3300 kg/m3 | 395 GPa, 1.55 C/m2, 10.73, 3260 kg/m3 |
| AlN stiffened velocity | 11050 m/s | 11354 m/s (+2.8 %) |
| AlN coupling kt2 | 6.5 % | 6.0 % |

- Swapping in the drafts would shorten the one-way travel time through the stack by 0.0095 %, about 1.7 kHz on a mean mode spacing of 17.67 MHz. This is an estimate from velocities; the shift of the ripple maxima was not computed.
- Keep the simulation as it is. Its AlN velocity equals the measured 11052 +- 10 m/s of a sputtered film, so the draft would be the worse choice here. Its other Mo and AlN constants are fillers and must not be copied to another model.
- The known miss of this case comes from the oxide velocity, 5944 against 5640 m/s, which these drafts do not touch.

## To do with activation
- `packages/materials/test/photonics-packaging.test.ts` line 122 expects that E of `si3n4-lpcvd` is N/A and will fail. Found by reading, not by running.
- Settle the rights for Mo k (NSRDS-NBS 16) and the licence of the Tsubouchi copy.
- The nitride set was fitted to resonators: a string, membrane or cantilever case must not use it as evidence. The alternative `bulge_martins2008` (212 +- 14 GPa) is independent of resonators.
- The library has no basis `fitted` or `evaluated`. The drafts store `derived` or `handbook` and say so in `derivation` or `note`.

## Not checked
Originals of the Mo single-crystal sets. Whether other agents add users of these materials after this scan (2026-12-26 14:09).
