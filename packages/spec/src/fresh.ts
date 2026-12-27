// SPDX-License-Identifier: GPL-3.0-or-later
// Start of a record that a function returns or stores behind a loop: { ...FRESH, value, area }.
// Why: V8 (seen in Node 23.7 and Chrome 151) can build two such records with shared storage for their numbers; the first
// record then shows the numbers of the second. A leading spread makes the engine build the record property by property,
// which never failed. Not needed for integers, or when the record is read before the function runs again.
// tools/shared-numbers.ts finds the places; DevLog-084 has the measurements. The object stays the result of a
// call, so that a minifier cannot see that the spread adds nothing; the web build checks this (scripts/fresh-check.ts).
export const FRESH: Readonly<{}> = Object.freeze({});
