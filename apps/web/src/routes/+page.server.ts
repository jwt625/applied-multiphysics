// SPDX-License-Identifier: GPL-3.0-or-later
import { loadSummaries } from '../lib/measured/files';
export const load = async () => ({ measured: await loadSummaries() });
