// SPDX-License-Identifier: GPL-3.0-or-later
// Declarations of la/wasm/grid-sums.mjs. Arguments are byte offsets; a grid point holds 12 numbers (two complex vectors).
export function wasmGridSumsSupported(): boolean;
export function gridSums(n: number, kind?: 'wasm' | 'js'): {
  kind: 'wasm' | 'js'; H: Float64Array;
  ex: {
    /** G[i sx + j sy + m] += w[8 i + j] row[m] for i, j < 8 and m < 96 (8 grid points along a line); sx, sy in bytes */
    spread(grid: number, row: number, weights: number, sx: number, sy: number): void;
    /** out = sum of e[l] G[l] over n grid points that follow each other; e: re and im in turn */
    line(grid: number, e: number, n: number, out: number): void;
  };
};
