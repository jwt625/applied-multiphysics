// SPDX-License-Identifier: GPL-3.0-or-later
// Preview images of the examples (DevLog-030): written by scripts/previews.ts to static/previews/<id>-<view>.<ext>,
// listed in ./previews.json (the manifest, bundled so the prerendered landing knows which images exist).
import { asset } from '$app/paths';
import manifest from './previews.json';

export type View = 'geom' | 'mesh' | 'result';
export const VIEWS: ReadonlyArray<{ id: View; label: string; tip: string }> = [
	{ id: 'geom', label: 'G', tip: 'Geometry' },
	{ id: 'mesh', label: 'M', tip: 'Mesh' },
	{ id: 'result', label: 'R', tip: 'Result (default plot of the solved model)' },
];

export interface PreviewEntry {
	/** sha256 of the sims file text + generator version */
	hash: string;
	/** engine and material values of the capture */
	engine?: string;
	materials?: string;
	/** ISO date of the capture */
	date: string;
	/** file names under static/previews; null = not captured */
	files: Record<View, string | null>;
	/** why a view is missing (e.g. 'solve: unavailable: ...') */
	missing?: Partial<Record<View, string>>;
	/** run facts from the capture: status, cells, solve time */
	status?: string;
	cells?: number;
	solveMs?: number;
	/** plot group of the result picture: the first of the model, which the first Compute opens */
	plot?: string;
	/** it is a line plot */
	line?: boolean;
}

export interface PreviewManifest {
	format: 'amp-previews/0';
	size: [number, number];
	sims: Record<string, PreviewEntry>;
}

const M = manifest as unknown as PreviewManifest;

export function previewOf(id: string): PreviewEntry | null {
	return M.sims?.[id] ?? null;
}

/** with the state of the model, engine and materials behind it, so that a browser may keep the picture until one of them changes */
export function previewUrl(file: string, p?: PreviewEntry | null): string {
	const at = p?.hash ? `?v=${p.hash.slice(0, 8)}${p.engine?.slice(0, 4) ?? ''}${p.materials?.slice(0, 4) ?? ''}` : '';
	return asset(`previews/${file}` as Parameters<typeof asset>[0]) + at;
}

/** default view of a card: the result, else the mesh, else the geometry; null without any image */
export function defaultView(p: PreviewEntry | null): View | null {
	if (!p) return null;
	return p.files.result ? 'result' : p.files.mesh ? 'mesh' : p.files.geom ? 'geom' : null;
}

/** models whose brightest part lies in the lower right corner of the picture, under the icon plate of the card */
const LOW_RIGHT = new Set(['hot-arm-actuator']);
/** drawn smaller, above the icon plate: line plots (axis labels along the lower edge) and the models of LOW_RIGHT */
export const abovePlate = (id: string, p: PreviewEntry | null, v: View | null): boolean => LOW_RIGHT.has(id) || (v === 'result' && !!p?.line);
