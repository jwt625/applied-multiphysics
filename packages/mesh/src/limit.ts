// SPDX-License-Identifier: GPL-3.0-or-later
// A mesh that the mesher cannot build: thrown by the code that holds the limit, in words for the one who chose the size.
const words = (n: number): string => (n < 1e9 ? Math.round(n).toLocaleString('en-US') : `1e${Math.round(Math.log10(n))}`);
/** An estimate is rounded to two digits, away from the limit when it would read as the limit. */
const about = (n: number, max: number): string => { const r = Number(n.toPrecision(2)); return r > max ? `about ${words(r)}` : `more than ${words(max)}`; };

export class MeshLimit extends Error {
  readonly count: number;
  readonly max: number;
  /** `exact`: the count is no estimate; `what`: what is counted, in the plural; `where`: of which kind of body */
  constructor(count: number, max: number, what: string, where: string, exact = true) {
    super(`mesh: this element size needs ${exact ? words(count) : about(count, max)} ${what}, and at most ${words(max)} can be built ${where}; use a larger element size`);
    this.name = 'MeshLimit';
    this.count = count;
    this.max = max;
  }
}
