// SPDX-License-Identifier: GPL-3.0-or-later
// Spread report as CSV on stdout; what was left out, and the comparison windows, on stderr.
// Optional argument: another observations folder.
import { defaultLibrary } from '../src/node.ts';
import { readObservationFiles } from '../src/observations-node.ts';
import { spreadReport, spreadCsv, COMPARABLE } from '../src/spread.ts';

const r = spreadReport(readObservationFiles(process.argv[2]), defaultLibrary());
console.log(spreadCsv(r));
console.error(`comparable = within ${COMPARABLE.T_K} K, ${COMPARABLE.wavelength_rel * 100} % in wavelength, a factor ${COMPARABLE.frequency_factor} in frequency`);
console.error(`skipped: ${r.skippedSets.rows} coefficient rows in ${r.skippedSets.sets} parameter sets (set_id)`);
for (const s of r.notCompared) console.error(`left out: ${s.obs_id}: ${s.reason}`);
