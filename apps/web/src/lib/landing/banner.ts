// SPDX-License-Identifier: GPL-3.0-or-later
// Data of the banner and of the models shown large in the sections (DevLog-090): the lists of banner-models.ts and
// hero-models.ts joined with what scripts/banner-media.ts wrote about its
// pictures and runs (banner.json).
import { asset, resolve } from '$app/paths';
import { BACK_MESHES, BANNER_MODELS, pictureView, type BackMesh, type BannerMedia, type BannerModel } from './banner-models';
import manifest from './banner.json';
import { HERO_MODELS } from './hero-models';

export interface Loop { /** names of equal parts of the loop */ marks?: string[]; /** still, also the first frame */ poster: string; video?: string; seconds?: number; scale?: { label: string; unit: string; min: number; max: number; stops: string } }
interface Run { date: string; run: { study: string; cells: number; unknowns: number; ms: number }; values: Array<{ label: string; value: number; unit: string }>; media: Record<string, Loop> }
const M = manifest as unknown as { models: Record<string, Run>; back: Record<string, { poster: string; lines: string }> };

export type BannerPicture = BannerMedia & { file: Loop };
export interface BannerItem extends Run { model: BannerModel; pictures: BannerPicture[] }
/** models with at least one picture, in their order */
const join = (list: readonly BannerModel[]): BannerItem[] => list.flatMap((model) => {
	const r = M.models[model.id];
	const pictures = r ? model.media.flatMap((m) => (r.media[m.key] ? [{ ...m, file: r.media[m.key]! }] : [])) : [];
	return r && pictures.length ? [{ ...r, model, pictures }] : [];
});
export const BANNER: readonly BannerItem[] = join(BANNER_MODELS);
/** models shown large in the sections, by id */
export const HEROES: ReadonlyMap<string, BannerItem> = new Map(join(HERO_MODELS).map((x) => [x.model.id, x]));
/** meshes behind the banner, in their order */
export const BACKS: ReadonlyArray<BackMesh & { /** still */ poster: string; /** outer surface, see mesh-lines.ts */ lines: string }> = BACK_MESHES.flatMap((b) => (M.back[b.id] ? [{ ...b, ...M.back[b.id]! }] : []));
export const bannerUrl = (file: string): string => asset(`previews/banner/${file}` as Parameters<typeof asset>[0]);
/** a model in the workbench with the picture's plot, moving as the picture does */
export const modelHref = (id: string, x: BannerMedia): string => `${resolve('/workbench')}?sim=${encodeURIComponent(id)}#v=${pictureView(x)}`;
