// SPDX-License-Identifier: GPL-3.0-or-later
// Descriptions of the banner's models from their files, read at prerender: the page carries the words, not the files.
import { parseYaml } from '@amp/spec';
import { loadSimText } from '../sims';
import { BANNER_MODELS } from './banner-models';

export async function loadBannerTexts(): Promise<Record<string, string>> {
	return Object.fromEntries(await Promise.all(BANNER_MODELS.map(async ({ id }) => [id, String((parseYaml(await loadSimText(id)).data as { description?: unknown } | null)?.description ?? '')])));
}
