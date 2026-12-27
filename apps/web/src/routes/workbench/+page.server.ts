// SPDX-License-Identifier: GPL-3.0-or-later
import { loadStudies } from '../../lib/library/studies.server';
import { loadSummaries } from '../../lib/measured/files';
import { preloadFor } from '../../lib/shell/preload.server';
export const load = async () => ({ preload: preloadFor('src/lib/workbench/Workbench.svelte'), measured: await loadSummaries(), studies: await loadStudies() });
