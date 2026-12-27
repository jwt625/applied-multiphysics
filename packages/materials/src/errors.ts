// SPDX-License-Identifier: GPL-3.0-or-later
// Errors and the range test shared by property and model evaluation.

export class MaterialNAError extends Error {
  readonly missing: string;
  constructor(material: string, property: string, missing: string) {
    super(`${material}.${property} is N/A: ${missing}`);
    this.name = 'MaterialNAError';
    this.missing = missing;
  }
}

export class MaterialRangeError extends Error {
  constructor(message: string) { super(message); this.name = 'MaterialRangeError'; }
}

/** Range test with a relative tolerance, so unit round trips (5e-6 m -> 5.000000000000001 um) do not fail. */
export const inRange = (x: number, lo: number, hi: number): boolean => {
  const tol = 1e-9 * Math.max(Math.abs(lo), Math.abs(hi), 1e-300);
  return x >= lo - tol && x <= hi + tol;
};
