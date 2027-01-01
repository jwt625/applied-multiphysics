// SPDX-License-Identifier: GPL-3.0-or-later
// The one list of what can be made under a row of the model tree (DevLog-098): the types of the row and the tools that
// make one of its entries. The right-click menu, "+" and "Add to ..." of the settings all show it. A tool with a button
// elsewhere (toolbar of the picture, table of the probes) stands here too; test/tool-entries.test.ts keeps that so.
import type { IconName } from '../icons/map';
import { addMenu, type MenuEntry, type PlotCtx } from '../results/plot-ops.ts';
import { ADD_PARENTS, modelAddMenu, type ModelMenuEntry } from './edit-ops.ts';
import { noteBlockOf } from './note-ops.ts';
import { RESULT_FOLDERS, type TreeNode } from './tree.ts';

/** tools that work in the picture or on what it shows */
export const PICTURE_TOOLS = ['draw-line', 'draw-rect', 'draw-circle', 'cut-line', 'cut-point', 'array', 'revolve', 'mirror', 'save-plot', 'save-view'] as const;
export type PictureTool = (typeof PICTURE_TOOLS)[number];
export type ToolId = PictureTool | 'plot-and-table' | 'import-outline' | 'pin-probes' | 'sweep' | 'source' | 'assumption' | 'open-point';
export interface ToolEntry { tool: ToolId; label: string; tip: string; icon: IconName; head?: string; disabled?: string; /** the row it was asked at */ row?: string }
export type NodeEntry = MenuEntry | ModelMenuEntry | ToolEntry;

const DRAW = 'Draw in the picture', PICTURE = 'From the picture';
/** `at`: the row where the result appears, `also`: a second one; `as`: the type it makes, whose reason not to work holds for the tool too */
export const TOOLS: Readonly<Record<ToolId, { at: string; also?: string; label: string; tip: string; icon: IconName; head: string; as?: string }>> = {
	'draw-line': { at: '/geometry', label: 'Outline', tip: 'corner by corner, an area or a line', icon: 'polyline', head: DRAW, as: 'polygon' },
	'draw-rect': { at: '/geometry', label: 'Rectangle', tip: 'from corner to corner', icon: 'rect', head: DRAW, as: 'rect' },
	'draw-circle': { at: '/geometry', label: 'Circle', tip: 'from the centre', icon: 'circle', head: DRAW, as: 'circle' },
	'import-outline': { at: '/geometry', label: 'Import outline', tip: 'points as text, SVG or DXF, as polygons', icon: 'polygon', head: 'From elsewhere', as: 'polygon' },
	sweep: { at: '/studies', label: 'parametric', tip: 'a study repeated over values of parameters; fill in the sweep form', icon: 'parametric', head: '' },
	'cut-line': { at: '/results/datasets', label: 'Draw a cut line', tip: 'drag on the picture; a graph along it comes too', icon: 'cutline', head: PICTURE, as: 'cutline' },
	'cut-point': { at: '/results/datasets', label: 'Click a cut point', tip: 'click on the picture', icon: 'cutpoint', head: PICTURE, as: 'cutpoint' },
	array: { at: '/results/datasets', label: 'Repeat cells', tip: 'copies of the periodic cell, and the shown plot on them', icon: 'copies', head: PICTURE },
	revolve: { at: '/results/datasets', label: 'Revolve', tip: 'the section turned about the axis, and a plot of it', icon: 'dim-axisym', head: PICTURE },
	mirror: { at: '/results/datasets', label: 'Mirror to the full body', tip: 'the other halves, and the shown plot on them', icon: 'mirror', head: PICTURE },
	'plot-and-table': { at: '/results/plots', also: '/results/evaluations', label: 'Keep as plot and table', tip: 'the shown picture, a plot of each other physics, and the main numbers; one Undo takes all back', icon: 'save-plot', head: PICTURE },
	'pin-probes': { at: '/results/evaluations', label: 'Pin the clicked points', tip: 'the probe points of the table, as evaluations', icon: 'evaluate', head: PICTURE },
	'save-plot': { at: '/results/plots', label: 'Save the quick view', tip: 'what the picture shows now, as a plot group', icon: 'save-plot', head: PICTURE },
	'save-view': { at: '/geometry', also: '/mesh', label: 'Save the camera', tip: 'the picture opens with the direction and zoom it has now', icon: 'camera', head: PICTURE },
	// the last row of their forms: written once it is filled in
	source: { at: '/provenance', label: 'Source', tip: 'where a value of the model comes from', icon: 'link', head: '' },
	assumption: { at: '/assumptions', label: 'Assumption', tip: 'what the model takes for granted or leaves out', icon: 'rename', head: '' },
	'open-point': { at: '/missing', label: 'Open point', tip: 'what is not known yet, and what it is needed for', icon: 'attention', head: '' }
};
/** a tool whose place is the form of the notes, not the picture */
export const isNoteTool = (t: ToolId): t is 'source' | 'assumption' | 'open-point' => noteBlockOf(TOOLS[t].at) !== null;
const IDS = Object.keys(TOOLS) as ToolId[];
/** heading above the types of a row that has tools */
const TYPES: Readonly<Record<string, string>> = { '/geometry': 'By numbers', '/results/datasets': 'By numbers', '/results/evaluations': 'By type', '/results/plots': 'By type' };

/** those that come after the types of their row */
const LAST: readonly ToolId[] = ['import-outline', 'save-view'];
export type ToolNo = (t: ToolId, row: string) => string;

/** `no`: why a tool cannot work now, asked of the part that runs it */
function withTools(at: string, types: ReadonlyArray<MenuEntry | ModelMenuEntry>, no: ToolNo): NodeEntry[] {
	const own = (first: boolean) => IDS.filter((t) => (TOOLS[t].at === at || TOOLS[t].also === at) && !LAST.includes(t) === first).map((t, i, L): ToolEntry => {
		const { label, tip, icon, head, as } = TOOLS[t], why = (as && types.find((e) => e.type === as)?.disabled) || no(t, at);
		return { tool: t, row: at, label, tip, icon, ...(head && TOOLS[L[i - 1]!]?.head !== head ? { head } : {}), ...(why ? { disabled: why } : {}) };
	});
	if (at === '/studies') { const [sweep] = own(true); return types.map((e) => (e.type === 'parametric' ? sweep! : e)); }
	const head = TYPES[at];
	return [...own(true), ...types.map((e, i) => { const h = 'head' in e ? e.head : ''; return head && (h || !i) ? { ...e, head: h ? `${h}, by numbers` : head } : e; }), ...own(false)];
}

/** Everything that can be made under this row; what cannot now is listed with the reason. */
export function nodeEntries(n: TreeNode, ctx: PlotCtx, reg: Parameters<typeof modelAddMenu>[1], no: ToolNo): NodeEntry[] {
	if ((ADD_PARENTS as readonly string[]).includes(n.kind)) return withTools(n.pointer, modelAddMenu(ctx.data, reg, n.pointer), no);
	if (noteBlockOf(n.pointer)) return withTools(n.pointer, [], no);
	if (n.kind === 'rfolder' && n.section) return withTools(n.pointer, addMenu(ctx, n.section), no);
	// Results: all of its folders, each under its name
	if (n.kind === 'results') return RESULT_FOLDERS.flatMap(([sec, label]) => withTools(`/results/${sec}`, addMenu(ctx, sec), no).filter((e) => !('tool' in e) || TOOLS[e.tool].at === `/results/${sec}`).map((e, i) => { const { head: _h, ...own } = e as ToolEntry; return (i ? own : { ...own, head: label }) as NodeEntry; }));
	if (n.kind !== 'result' || !n.section) return [];
	if (n.section === 'datasets') return addMenu(ctx, 'datasets', undefined, n.rid);
	const types = addMenu(ctx, n.section, n.rid), T = TOOLS['save-view'];
	// a 2D or 3D plot has a camera of its own
	if (n.section !== 'plots' || n.group || !['plot2d', 'plot3d'].includes(n.sub ?? '')) return types;
	const why = no('save-view', n.pointer);
	return [...types, { tool: 'save-view', row: n.pointer, label: T.label, tip: T.tip, icon: T.icon, head: T.head, ...(why ? { disabled: why } : {}) }];
}
