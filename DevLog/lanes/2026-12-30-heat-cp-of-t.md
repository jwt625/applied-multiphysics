# Heat capacity against temperature, and a time study that starts from a steady one

For transient heat at very low temperature (20 to 100 mK), where the heat capacity goes as T or T^3 and the conductivity as T or T^3, and for every material whose cp changes strongly with T.

Plan (2026-12-30 19:30 PST, before the code)
- [x] Settings of the heat physics like those of the conductivity: `heatCapacityOfT: true` (library table or fit at the local temperature) and `heatCapacity: [{select, cp}]` (value or expression in T). Density stays a constant (mass does not change).
- [x] Stored heat H(T) = int cp dT in the residual of the time step, S_a(T) = int N_a rho H(T) dV; BDF1 and BDF2 act on S, not on T. Tangent int N_a rho cp N_b. Because the shape functions add up to 1, the sum of the step equations is the energy balance, whatever cp does inside a step. Crank-Nicolson stays limited to linear problems.
- [x] H from cp by Chebyshev series on pieces of T that are halved until they follow cp; kinks of tables are ends of pieces. cp in the tangent is the derivative of the same series.
- [x] Steady studies do not read cp(T). A frequency study reads it at the mean temperature of every point (small amplitude), so it needs a mean state.
- [x] A flow carries cp(T) too, also in a steady study: refused in the domain of the flow.
- [x] Study `time`: `startFrom: <stationary study>`. The heat physics solves that study first, on the same mesh and with the same coupled input, and starts from its nodal field. Nothing is read from an earlier run, so a missing or old solution cannot occur; a study that is not stationary, does not hold the heat physics or does not exist is refused.
- [x] Bit-identical results of all published models with heat or moisture, before and after.

Tests before the code: `packages/physics/test/heat-capacity.test.ts`, `packages/physics/test/heat-start.test.ts`.

Log
- 2026-12-30 19:49 PST: code, tests and workbench choice done; suites running (results below).

In a model file

```yaml
physics:
  - id: h
    type: heat
    settings:
      heatCapacityOfT: true                                            # library cp at the local temperature
      heatCapacity: [{select: ["dom:p"], cp: "3[J/(kg*K)]*(T/1[K])^3"}]   # or a value or expression in T, per domain
studies:
  - {id: steady, type: stationary, physics: [h]}
  - {id: run, type: time, physics: [h], settings: {start: "0 s", stop: "20 ms", dt: "0.2 ms", method: bdf2, startFrom: steady}}
```

Errors against exact results (relative; several values = successive refinement of mesh and step)

| case | error |
|---|---|
| closed block, constant power, C as T and as T^3, 1 and 7 steps, cp up to 125 times in one step | at most 6.7e-16 |
| the same, cp a million times in one step | below 1e-10, 5 iterations |
| loss as T^4 - Tb^4, C as T^3 | 9.5e-4, 2.5e-4, 6.4e-5 |
| loss as T^4 - Tb^4, C as T | 2.0e-3, 5.9e-4, 1.6e-4 |
| weak link with k as T^(n-1), n = 2 | 1.2e-3, 3.1e-4 |
| weak link, n = 4 | 6.2e-4, 1.6e-4 |
| k and C as T, decaying mode of T^2, slab | 4.4e-5, 7.9e-6, 1.5e-6 |
| the same, square | 2.0e-3, 2.4e-4 |
| the same, rod (axisymmetric) | 3.2e-5, 7.1e-6, 1.2e-6 |
| the same, cube | 3.3e-2, 7.6e-3 |
| k and C as T, half-space, constant flux | 2.9e-5 |
| the same, jump of the surface temperature | 4.3e-5 |
| energy balance of these runs | at most 2.2e-14 |
| frequency study about a sloped mean temperature | 1.4e-7, 3.1e-8 |
| start from the steady study without a change, 2D, axisymmetric, 3D: largest change of T | at most 5.6e-16 |
| start from the steady study, then a step of flux: distance to the new steady state at the end | 4.4e-16 |

Found on the way
- Where conduction is faster than storing by more than about 1e9 per step, Newton stopped short: the linear solve hardly sees a uniform change. Gradients are now taken from differences within a cell, the uniform part is corrected from the sum of the equations, and the residual has a round-off floor. It holds to about 1e12; beyond that the run stops with a message.
- A step of BDF2 can ask for less heat than is left, and a sudden surface temperature on a coarse mesh makes the cells beside it swing low. Both ended in a message about a negative conductivity; now the message says that the temperature runs towards 0 K and what to change.

Limits
- The density is constant. A flow in a domain with cp(T), and Crank-Nicolson, are refused.
- Time steps are prescribed, not controlled by an error estimate. A note says when cp changes by more than a factor 2 within a step.
- A peak of cp much narrower than about 1 % of T can be missed by the sampling of the curve.
- Library values are not extrapolated. The slope of a conductivity given as an expression uses a step of 1e-5 K, so k(T) below about 0.1 mK is not reliable.
- Frequency study: small amplitude about the mean temperature.
- `startFrom` is read by heat only. The stationary study is solved again in every run, with loads at t = 0, and has to have the same coupled physics.

Existing models, before and after (all 73 studies of the published models that solve heat or moisture; fields, scalars and notes compared as bits)

| studies | result |
|---|---|
| 72 | same bits |
| 1, `germanium-heater-length/steady` | same bits when it runs in a fresh process. In a process that ran other models before, the bits can differ, and they do so with the code before this change as well: the same two values occur with both. It is the study with 192074 unknowns and the iterative solver; hottest point 416.1811935134749 K in both. Cause not looked into |

Checks (2026-12-30 20:20 PST): spec 76, materials 71, physics 771, web 533 tests, none failed; `pnpm check` clean; daily regression 11 repeated: 8 the same, 3 within the allowed difference, none moved.

By hand in the browser, own small model: `startFrom` is a list with the stationary study and "(T0)"; the run starts at the steady state; without `startFrom` and T0 the message names both. The fields of the heat capacity are visible; editing them in the form was not tried.
