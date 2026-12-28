# DevLog-093: no order for a value whose change grows with the mesh

Started 2026-12-27 21:16. Branch `order-fix`. Found while planning the mesh convergence view (DevLog-092, section 8).

## 1. The fault
`observedOrder` (packages/eval/src/metrics.ts) follows eqs. 3a to 3c of Celik et al. 2008, which take the absolute value of the logarithm of the ratio of the last two changes. Changes of 1, 2, 4 therefore got the same order as 4, 2, 1, and an extrapolated value, although the value has no limit.

## 2. The rule added
For f = f0 + C h^p the ratio of the changes (coarse over fine) rises with p. At p = 0, the limit case f = f0 + C ln h, it is ln r32 / ln r21, with r the ratios of the element sizes. At or below that ratio there is no positive order: `observedOrder` gives none, reason `growing`. The formula of the paper is unchanged for all other sequences. `richardson` does not extrapolate such a sequence, not even with an assumed order. The shared rule, the Play views, and the record and report of a paper run say why in words.

Not changed: at some size ratios, for example 2, 1, 0.75, the iteration of the paper does not settle and gives no order for a clean sequence either.

## 3. Stored mesh checks of finished papers
Note of 2026-12-27: in the 44 targets below (of 605 with three or more meshes, in 77 files `converge.json`) the change grows from mesh to mesh. **Their order and extrapolated value do not count.** The files and the RESULT.md of these runs are frozen and stay as they are. Whether such a target was accepted was decided by its last change, not by its order, so no verdict of a paper depends on it. Many of the changes are far below the accepted limit and may be round-off or meshes that do not nest; a growing change is not by itself a sign of a wrong value.

| run | target | unit | element sizes | values | order stored | extrapolated value stored |
|---|---|---|---|---|---|---|
| burgess1923/attempt-1 | sE_straight | 1 | 2 / 1 / 0.5 | 71889.3 / 71820.5 / 71712.4 | 0.65 | 71523.1 |
| burgess1923/attempt-2 | sE_straight | 1 | 2 / 1 / 0.5 | 70240.1 / 70168.0 / 70058.9 | 0.60 | 69846.7 |
| curtis1938/attempt-1 | L_bridge | mH | 2 / 1 / 0.5 | 103.315 / 103.315 / 103.315 | 3.45 | 103.315 |
| curtis1938/attempt-1 | L_dimensions | mH | 2 / 1 / 0.5 | 103.315 / 103.315 / 103.315 | 3.45 | 103.315 |
| curtis1938/attempt-1 | L_bridge_round | mH | 2 / 1 / 0.5 | 103.356 / 103.356 / 103.356 | 3.45 | 103.356 |
| curtis1938/attempt-1 | L_dimensions_round | mH | 2 / 1 / 0.5 | 103.356 / 103.356 / 103.356 | 3.45 | 103.356 |
| densmore2009/attempt-1 | time_spiral | us | 2 / 1 / 0.5 | 14.7785 / 14.7790 / 14.7833 | 3.16 | 14.7838 |
| guha2013/attempt-1 | drift_te_150 | nm/K | 2 / 1.4 / 1 | -0.0306276 / -0.0306326 / -0.0306395 | 1.15 | -0.0306539 |
| guha2013/attempt-1 | drift_tm_150 | nm/K | 2 / 1.4 / 1 | -0.0103104 / -0.0103132 / -0.0103207 | 3.15 | -0.0103247 |
| guha2013/attempt-3 | drift_te_150 | nm/K | 2 / 1.4 / 1 | -0.0306276 / -0.0306326 / -0.0306395 | 1.15 | -0.0306539 |
| guha2013/attempt-3 | drift_tm_150 | nm/K | 2 / 1.4 / 1 | -0.0103104 / -0.0103132 / -0.0103207 | 3.15 | -0.0103247 |
| guha2013/attempt-4 | drift_te_150 | nm/K | 2 / 1.4 / 1 | -0.0306276 / -0.0306326 / -0.0306395 | 1.15 | -0.0306539 |
| guha2013/attempt-4 | drift_tm_150 | nm/K | 2 / 1.4 / 1 | -0.0103104 / -0.0103132 / -0.0103207 | 3.15 | -0.0103247 |
| heldenfels1952/attempt-1 | sx_x7p2_y5p75 | 1 | 1 / 0.5 / 0.25 | -0.0408137 / -0.0406480 / -0.0403342 | 0.92 | -0.0399827 |
| heldenfels1952/attempt-1 | txy_x16p2_y9p5 | 1 | 1 / 0.5 / 0.25 | -0.783691 / -0.783727 / -0.783963 | 2.71 | -0.784005 |
| hickman1922/attempt-1 | Rmid_15_77_3 | 1 | 2 / 1 / 0.75 | 3.15561 / 3.15447 / 3.15398 | 0.18 | 3.14516 |
| levy1949/attempt-1 | below_m3p95 | 1 | 2 / 1 / 0.5 | 0.00136613 / 0.00136619 / 0.00136638 | 1.83 | 0.00136646 |
| loi2018/attempt-1 | bcb1200 | K/W | 2 / 1 / 0.5 | 228.181 / 228.386 / 228.665 | 0.45 | 229.435 |
| loi2018/setup-3d-attempt-1 | bare_3d | K/W | 2 / 1.4 / 1 | 35.8071 / 35.8177 / 35.8513 | 3.77 | 35.8645 |
| mueller2019/attempt-2 | dip_S182_60_1p0 | um | 1 / 0.5 / 0.25 | 42.0938 / 42.1001 / 42.1066 | 0.05 | 42.3094 |
| mueller2019/attempt-2 | dip_S182_75_1p0 | um | 1 / 0.5 / 0.25 | 58.8351 / 58.8421 / 58.8505 | 0.25 | 58.8944 |
| mueller2019/attempt-2 | dip_S182_90_1p0 | um | 1 / 0.5 / 0.25 | 73.8435 / 73.8533 / 73.8641 | 0.16 | 73.9559 |
| mueller2019/attempt-2 | dip_S182_135_1p0 | um | 1 / 0.5 / 0.25 | 112.663 / 112.680 / 112.697 | 0.05 | 113.239 |
| mueller2019/attempt-2 | dip_S184_90_1p0 | um | 1 / 0.5 / 0.25 | 76.8006 / 76.8085 / 76.8190 | 0.39 | 76.8524 |
| mueller2019/attempt-2 | dip_S184_105_1p0 | um | 1 / 0.5 / 0.25 | 93.9873 / 93.9974 / 94.0104 | 0.36 | 94.0563 |
| mueller2019/attempt-2 | dip_S184_135_1p0 | um | 1 / 0.5 / 0.25 | 115.427 / 115.445 / 115.463 | 0.00 | 131.093 |
| peron2020/attempt-1 | k30 | 1/mm | 2 / 1 / 0.5 | -0.0171202 / -0.0171202 / -0.0171202 | 0.76 | -0.0171202 |
| peron2020/attempt-1 | kw_part | 1/mm | 2 / 1 / 0.5 | 0.0755686 / 0.0755686 / 0.0755686 | 1.47 | 0.0755686 |
| phinney2009/attempt-1 | position | um | 2 / 1 / 0.5 | 193.586 / 193.884 / 197.834 | 3.73 | 198.156 |
| renaud2023/attempt-1 | VpiL_3um_738nm_clamped | V*cm | 2 / 1.4 / 1 | 0.614370 / 0.614572 / 0.615372 | 4.43 | 0.615605 |
| renaud2023/attempt-1 | VpiL_3um_738nm_unclamped | V*cm | 2 / 1.4 / 1 | 0.585430 / 0.585678 / 0.586462 | 3.72 | 0.586775 |
| renaud2023/attempt-1 | VpiL_2p5um_738nm_clamped | V*cm | 2 / 1.4 / 1 | 0.498764 / 0.499105 / 0.499794 | 2.34 | 0.500369 |
| romerogarcia2011/attempt-1 | B1 | 1 | 2 / 1.4 / 1 | 0.488143 / 0.488124 / 0.488104 | 0.25 | 0.487878 |
| sacher2014/attempt-1 | balance | 1 | 1.5 / 1 / 0.7 | 1.00098 / 1.00004 / 0.998959 | 0.82 | 0.995746 |
| sanchezdehesa2010/attempt-1 | R_upper_2 | 1 | 2 / 1.5 / 1 | 0.0856441 / 0.0856664 / 0.0857754 | 2.63 | 0.0858324 |
| sanchezdehesa2010/attempt-1 | T_lower_2 | 1 | 2 / 1.5 / 1 | 0.999432 / 0.999430 / 0.999419 | 3.40 | 0.999416 |
| schall2016/attempt-2 | shift | nm | 2 / 1 / 0.5 | 0.197173 / 0.197172 / 0.197169 | 0.82 | 0.197166 |
| schall2016/attempt-3 | shift | nm | 2 / 1 / 0.5 | 0.197173 / 0.197172 / 0.197169 | 0.82 | 0.197166 |
| stang1943/attempt-1 | C_54_4 | 1 | 2 / 1 / 0.5 | -1.42158 / -1.42158 / -1.42159 | 3.66 | -1.42159 |
| stang1943/attempt-1 | A_54_4 | 1 | 2 / 1 / 0.5 | 1.14059 / 1.14060 / 1.14108 | 5.30 | 1.14110 |
| sun2025/attempt-1 | rate_36 | pm | 2 / 1 / 0.5 | 10.9680 / 10.9711 / 10.9746 | 0.13 | 11.0104 |
| wei2023/setup-maps-attempt-1 | m1_c7 | K | 2 / 1 / 0.5 | 3.08320 / 3.08700 / 3.10249 | 2.03 | 3.10752 |
| wood1989/attempt-1 | ey_brass_0 | 1 | 2 / 1 / 0.5 | -0.000495280 / -0.000541678 / -0.000840389 | 2.69 | -0.000895319 |
| xu2021/attempt-1 | balance_588 | 1 | 1.5 / 1 / 0.7 | 1.00617 / 1.00362 / 1.00006 | 1.39 | 0.994501 |

## 4. Evaluation cases before and after
All 214 cases with 1844 targets, on commit b602064f, 2026-12-27. 1838 targets are the same in every digit; these six are not:

| target | verdict | order | value compared | error of the finest mesh against its limit |
|---|---|---|---|---|
| AC-01 p_over_rho_c | pass, now a miss | 1.84, now none | 0.999994842, now 1.00000032 | 3.2e-7, limit 1e-3 |
| WO-05 Q1 | pass, now a miss | 2.76, now none | 77.254464, now 77.253143 | 2.3e-3, limit 0.77 |
| TR-01 danckwerts.C_0_over_C0_Pe1 | pass | 1.70, now none | 0.65345393414 both, change in the 12th digit | round-off |
| CP-03 T_center | pass | 2.18, now none | 488.671945321 both, change in the 12th digit | round-off |
| RF-62 C_per_length | miss | 1.51, now none | 2.1373993e-10, now 2.1384069e-10 | 1.14e-13, limit 2.14e-14 |
| RF-62 Z0 | miss | 1.36, now none | 39.329082, now 39.307750 | 0.0207, limit 0.0039 |

Cases: 96 passed before, 94 now; 42 missed before, 44 now. Nothing was adjusted to keep a verdict.

The two new misses are far inside their limits. They miss because the harness asks for changes that shrink when there is no order, and theirs grow. The six targets belong to five cases (RF-62 has two). None of the five states element sizes; they run on the default 1, 2/3 and 4/9, for which each mesh is made anew. The meshes do not nest, so a small change can grow by chance. Nested sizes 1, 1/2, 1/4 would test this; that changes the cases and is left open.

The values that the library pages show for these cases come from the mesh of the model, not from an extrapolation, and do not change.

## 5. Checks
2026-12-27 22:52, on f4ff4d37 (merged with main 66425904): pnpm check exit 0; unit tests of all packages and the site 1688 passed, none failed; daily regression 8 the same, 3 within the allowed difference (at most 2.6e-8, mode values), 0 moved. The evaluation cases of section 4 were run before that merge and not again after it.

## 6. Next, on a branch of its own after the mesh convergence view (decided 2026-12-27 22:53, before any run of it)
1. **Rule for the sizes:** every case that has a target with the reason `growing` and that states no element sizes gets 1, 1/2, 1/4. The choice does not depend on the verdict. These are AC-01, CP-03, RF-62, TR-01 and WO-05. One run before, one run after; the result is reported also when it stays a miss; nothing else in these cases changes. If 1/4 does not fit in memory or takes more than a few minutes, the coordinator is told and no other sizes are picked.
2. **Sizes at which the iteration of the paper does not settle** (2, 1, 0.75): solve the same equation with a bracketed root finder. The root is unique for r21, r32 > 1: the logarithm of (r32^p - 1) / (1 - r21^-p) has the derivative ln r32 / (1 - r32^-p) - ln r21 / (r21^p - 1), whose first term is at least 1/p and whose second is at most 1/p, so the ratio of the changes rises with p, from ln r32 / ln r21 at p = 0. Tested against the iteration where that one settles, with the list of changes over all cases.

## 7. Built: both points of section 6 (2026-12-28 00:26)
**Sizes 1, 1/2, 1/4** in the five cases, before that 1, 2/3, 4/9. One run before, one after; nothing else in the cases changed, no limit either.

| case, value | before | after | difference from the reference, before and after |
|---|---|---|---|
| AC-01 p_over_rho_c | miss, no order (growing) | pass, order 3.03 | 3.2e-7, 1.0e-7 |
| WO-05 Q1 | miss, no order (growing) | pass, order 2.91 | 2.9e-5, 5.7e-7 |
| RF-62 C_per_length | miss, no order (growing) | miss, order 1.06 | 5.3e-4; finest mesh 2.7e-4, extrapolated 9.9e-6 |
| RF-62 Z0 | miss, no order (growing) | miss, order 1.06 | 5.3e-4; finest mesh 2.7e-4, extrapolated 1.1e-5 |
| CP-03, 3 values | pass | pass | all at round-off, below 4e-12 |
| TR-01, 7 values | pass | pass | all below 1e-10 |

- The verdicts of AC-01 and WO-05 change because of the finer meshes, not because of a limit. Their values were within the limit before too; they were misses because the three meshes gave no order, which these limits need.
- RF-62 stays a miss: its finest mesh is outside the limit of 1e-4. The extrapolated value would be inside, but the case states no theoretical order, so the observed one cannot be checked and the rule falls back to the finest mesh.
- WO-05 takes 124 s instead of 51 s. RF-62 needs 1690 MB in Node instead of 758 MB. In the page the same three meshes of its model (cpw-halfspace, Mesh view, finest 496850 unknowns) take 1621 MB in the largest process, below the limit of 2 GB.

**Bisection where the iteration of the paper does not settle** (`observedOrder`). The iteration stays the first way, so every order found before is the same number.

- 1440 made-up sequences over 9 sets of sizes: the 925 orders found before are unchanged; the 515 without one now get it, with a relative difference of at most 7.2e-12 from the true order. Where both work, bisection and iteration agree to 7e-12.
- All cases with three or more meshes (161 values in 38 cases, stored level values of the runs of 2026-12-27 21:13 and of the five cases above): no order and no extrapolated value changes. None of them uses sizes at which the iteration fails.
