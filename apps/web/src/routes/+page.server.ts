// SPDX-License-Identifier: GPL-3.0-or-later
import { loadBannerTexts } from '../lib/landing/banner.server';
import { loadStudies } from '../lib/library/studies.server';
import { loadSummaries } from '../lib/measured/files';
export const load = async () => ({ measured: await loadSummaries(), studies: await loadStudies(), banner: await loadBannerTexts() });
