// SPDX-License-Identifier: GPL-3.0-or-later
// Data of the banner (DevLog-090): the list of banner-models.ts joined with what scripts/banner-media.ts wrote about its
// pictures and runs (banner.json).
import { asset } from '$app/paths';
import { BACK_MESHES, BANNER_MODELS, type BannerMedia, type BannerModel } from './banner-models';
import manifest from './banner.json';

export interface Loop { /** still, also the first frame */ poster: string; video?: string; seconds?: number; scale?: { label: string; unit: string; min: number; max: number; stops: string } }
interface Run { date: string; run: { study: string; cells: number; unknowns: number; ms: number }; values: Array<{ label: string; value: number; unit: string }>; media: Record<string, Loop> }
const M = manifest as unknown as { models: Record<string, Run>; back: Record<string, Loop> };

export interface BannerItem extends Run { model: BannerModel; pictures: Array<BannerMedia & { file: Loop }> }
/** models with at least one picture, in their order */
export const BANNER: readonly BannerItem[] = BANNER_MODELS.flatMap((model) => {
	const r = M.models[model.id];
	const pictures = r ? model.media.flatMap((m) => (r.media[m.key] ? [{ ...m, file: r.media[m.key]! }] : [])) : [];
	return r && pictures.length ? [{ ...r, model, pictures }] : [];
});
/** meshes behind the banner, in their order */
export const BACKS: readonly Loop[] = BACK_MESHES.flatMap((b) => M.back[b.id] ?? []);
export const bannerUrl = (file: string): string => asset(`previews/banner/${file}` as Parameters<typeof asset>[0]);
