<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Graphics panel: Geometry / Mesh / Results modes (keys G, M, R; W wireframe, F fit, Space animation), the 2D
	// WebGL2 field renderer or the 3D three.js viewer, colorbar in absolute units, exact hover probe (post worker),
	// slices / isosurfaces / section / deformation / animation (3D).
	// Honesty rules (audit B1, S1, S4, S8): a result is drawn only for the mesh it was computed on; a result whose spec
	// hash differs from the model's is drawn desaturated with a "stale" badge; a coarse drag result is badged; a pending
	// run is "computing", not "unavailable"; eigenmodes are drawn normalized (max |.| = 1, no unit: their amplitude is
	// arbitrary); only fields the viewer can draw exactly (H1P1, H1P2, DG0) get field controls.
	// Colour range rule (audit S5), stated in the colorbar tooltip: "full" = min..max, "robust" = area-weighted 1st-99th
	// percentile; both over the focus box when the view has one (Play), else over the whole mesh. A field is drawn with
	// the diverging map, symmetric about zero, when both signs carry at least 5 % of the range; else sequentially.
	// Heavy per-element work (refined lattice, values, ranges, element quality) runs in the workers (audit S6).
	// Workbench (DevLog-020): a click in Results adds a probe-table row (post/probe.ts) and marks the point; a sweep
	// shows its dataset selector here; probes, markers, colorbar and headlines follow the selected dataset.
	// Plot groups (DevLog-027): `plot` names a plot2d group to draw instead of the toolbar state (the quick view):
	// surface (a field reference keeps the exact FE basis; an expression is evaluated at the mesh nodes by R3's
	// ResultsClient and interpolated in the element basis), contour levels, line, max / min (method stated), point,
	// arrow, mesh, deformation (displaced lattice and outline); height / streamline are listed as not drawn. Quick view:
	// "Save as plot group" writes the toolbar state as one op. Draw tools create cut lines / cut points (one op each);
	// the selected cut line shows end handles, dragged as one coalesced op without a re-mesh.
	import { token } from '../ui/palette';
	import { resolveEntityIds } from '@amp/geom';
	import { onMount, tick, untrack } from 'svelte';
	import type { FieldData } from '@amp/spec/types';
	import type { Session } from '../workbench/session.svelte';
	import { displayScale } from '../workbench/session.svelte';
	import { perElement, withPerDomain, type RefinedDisplay, type Space } from '../post/field2d';
	import type { LatticeOut, RangeRule } from '../post/post.worker';
	import { bbox3, type CutField } from '../post/solid3d';
	import { revolvedValues, type RevolvedSurface } from '../post/revolve';
	import { headlines } from '../post/headline';
	import { headlineItems, resultUnits, surfaceItems } from '@amp/spec';
	import { friendlyIssues } from '../state/issues';
	import type { Layer2D, Move2D, ScaleMode, Strokes2D } from './renderer2d';
	import type { Drawable, Instant3D, Repeat3D } from './viewer3d';
	import { GoOn } from './go-on';
	import { lengthOf, standing, waveOfLength } from './dataset-picture';
	import { divideFaces } from './divide';
	import { COLORMAPS, type ColormapName } from './colormaps';
	import { domainColors, lengthUnit, unitLabel } from './units';
	import { fmt, fmtMs, niceTicks } from './ticks';
	import Canvas2D, { type Handle } from './Canvas2D.svelte';
	import type { EdgeTag } from '../play/conditions';
	import { probe2d, probe3d, probeExpr, rayHit, type ProbeRow } from '../post/probe';
	import type { ProbeTable } from '../state/probes.svelte';
	import Colorbar from './Colorbar.svelte';
	import { resolveQuantity, resultsOf } from '@amp/spec';
	import { scopeOf } from '../engine/spec-adapter';
	import { resultsClient, runOf, type CellPoints, type Moving } from '../results/api';
	import { storedName } from '@amp/post/pairs';
	import { unsolvedStudy } from '../state/study-results';
	import { atInstant, onCut } from './cut-values';
	import { baseField, enabledItems, fieldRef, openingItem, overlay2d, plotGroup, said, storedGroup, type Overlay2D } from '../results/plot-data';
	import DatasetView from './DatasetView.svelte';
	import { datasetShape, isPeriodic, physicsOf } from '../results/chains';
	import { applyPatch, type PlotGroup, type PlotItem } from '@amp/spec';
	import { SHORTCUTS, madeBy, shortcutNo, shortcutOffPatch, shortcutOn, shortcutPatch, type Made, type ShortcutId } from '../results/shortcuts';
	import { componentExpr, derived as derivedSet, drawnOn,
		cutLineEndPatch, cutLinePatch, cutPointPatch, nodeAt, quickViewPatch, type PlotCtx, type QuickView } from '../results/plot-ops';
	import { colormapLut, CYCLIC } from './colormaps';
	import { COMPLEX_PARTS, PART_LABEL, PART_TIP, complexPart, complexVectorValue, groupComplex, instNorm, partName, latticeStats, partLabel, peakAbs, peakAbsVector, wrapPhase, type ComplexPart } from './complex';
	import { notesOf, openModesOf, wave2dOf } from '../engine/protocol';
	import { beside } from './beside';
	import DrivenInset from './DrivenInset.svelte';
	import GfxToolbar from './GfxToolbar.svelte';
	import GfxStatus from './GfxStatus.svelte';
	import GfxNotes from './GfxNotes.svelte';
	import GfxFoot from './GfxFoot.svelte';
	import { facetNodePairs, facetSegments } from './outline2d';
	import { cellPeriods, copiesAt, turnZ, type CellCopy } from '@amp/post/array';
	import { arrayCells, followMode, phaseText, type ArrayPhase, type Cells } from './cells';
	import { drawnAs, driven, interleave, isComplex, vectorPeak, waveLabel, waveOf, waveOfFormula, waveOfPair, wavePeak, waveValue, type Wave } from './wave';
	import AnimBar, { type AnimKind } from './AnimBar.svelte';
	import { solvedCells } from '@amp/post/solved';
	import { applyCamera, cameraPose, currentPreset, presetDirection, type CameraPreset } from './camera';
	import { pickStep, plotStep, stepsIn } from './step-pick';
	import { exprSteps, keyIsTaken, itemNames, missingStep, newName, nextStep, saveStep, stepKey, stepValue, stepWord } from './step-list';
	import StepSaved from './StepSaved.svelte';
	import { displacement, drawnDeformed, largest, motionScale, vectorAt } from './motion';
	import { DIFFERS, NO_VALUE } from '../results/moving';
	import { boundComponent, componentProblem, decodeView, registerViewState, viewCodeOf, type AxesMode, type ViewState } from './view-link';
	import { fmtEng } from './ticks';
	import { ViewState as Entities3 } from './view-state.svelte';
	import { pictureAt } from './view-ops';
	import EntityList from './EntityList.svelte';
	import PaneSplitter from '../ui/PaneSplitter.svelte';
	import { Panes } from '../ui/panes.svelte';
	import { cameraLook } from './camera';
	import { arrowShape, spreadNodes } from './arrows3d';
	import type { View } from '@amp/spec';
	import type { Level } from '../post/entities';
	import type { Picking } from '../workbench/picking.svelte';
	import type { Drawing, DrawTool } from '../workbench/drawing.svelte';
	import type { PictureTool } from '../state/tool-entries';
	import type { RowLight } from '../workbench/row-light.svelte';
	import DrawGrid from './DrawGrid.svelte';
	import OverlapLayer from './OverlapLayer.svelte';
	import DrawLayer, { type Over } from './DrawLayer.svelte';
	import DrawBar from './DrawBar.svelte';
	import { snap } from '../state/draw';
	import { dragPatch, shapeHandles } from '../state/shape-handles';
	import type { SceneRequest } from '../post/scene';
	import type { Shape } from './layers3d';
	import { registerViewHooks, type QuickViewInfo, type QuickViewPatch } from '../state/nav.svelte';

	export type Mode = 'geometry' | 'mesh' | 'results';
	let {
		s,
		mode = $bindable('mesh'),
		step = $bindable(0),
		playing = $bindable(false),
		handles = [],
		onhandle,
		compact = false,
		fitKey = 0,
		focus = null,
		highlight = [],
		picking = null, onmissing, onshape,
		rangeDefault = 'full',
		contoursDefault = false,
		fieldLinesDefault = false,
		autoAnimate = false,
		revolve = false,
		mirror = null,
		band = null,
		padTop = 0,
		topH = $bindable(24), headH = $bindable(24),
		probes = null,
		onprobe,
		plot = null,
		stepPick = null,
		stepDrawn = $bindable(null),
		onstep, onsetting, stepKeys = true,
		onplot,
		editLine = null,
		oncreated, onshortcut,
		tools = false,
		ondragms,
		onentity,
		tags = [], bars = [], words = {},
		drawing = null, light = null, rows = null, shape = ''
	}: {
		/** drawing of shapes, and the flat view of the sketches of a 3D model (workbench) */
		drawing?: Drawing | null;
		/** the row of a table that is lit in the picture; `rows`: the table of the chosen shape, `of`: the shape */
		light?: RowLight | null; rows?: { pointer: string; kind: 'points' | 'layers'; of: string } | null;
		/** pointer of the chosen shape: it gets handles */
		shape?: string;
		/** plain names of the fields (Play) */
		words?: Readonly<Record<string, string>>;
		/** conditions written beside their edges (Play) */
		tags?: readonly EdgeTag[];
		/** boundaries drawn as a thick line, such as heaters (Play) */
		bars?: readonly string[];
		/** id of a plot2d group to draw (null: the quick view, the toolbar state) */
		plot?: string | null;
		/** solution step asked for from a table (mode of a measured row, Modes table): shown instead of the group's own step */
		stepPick?: number | null;
		/** step a plot group is drawn at (null: the quick view), for the marked line of the Modes table */
		stepDrawn?: number | null;
		/** another step was chosen for the view: `saved` while a plot of the model is drawn, null = back to its own */
		onstep?: (k: number | null, saved: boolean) => void;
		/** lead to a setting of the drawn plot: its node in the tree, and the field ('' = none, '+' = add an item) */
		onsetting?: (node: string, key: string) => void;
		/** "[" and "]" act on this picture */
		stepKeys?: boolean;
		/** a plot group was saved from the quick view (its id), or the view returns to the quick view (null) */
		onplot?: (id: string | null) => void;
		/** JSON Pointer of a cut-line dataset whose ends are shown as handles (selected in the tree) */
		editLine?: string | null;
		/** a cut line / cut point dataset was drawn (and the 1D group created with a line) */
		oncreated?: (r: { dataset: string; pointer: string; group: string | null }) => void;
		/** a shortcut made (or found) a dataset and the plot on it */
		onshortcut?: (r: { pointer: string; group: string | null }) => void;
		/** workbench: draw tools and Save as plot group */
		tools?: boolean;
		/** an entity was selected in the picture (the model tree follows) */
		onentity?: (id: string) => void;
		/** a selection field that clicks fill */
		picking?: Picking | null;
		/** opens the list of what is missing; leads to the menu of shapes */
		onmissing?: () => void; onshape?: () => void;
		/** time from a cut-line handle move to its op landing, ms */
		ondragms?: (ms: number) => void;
		/** probe table (workbench): clicks in Results add rows; null = no click probes (Play) */
		probes?: ProbeTable | null;
		onprobe?: (row: ProbeRow) => void;
		/** px kept free above the field on phones (Play headline overlay) */
		padTop?: number;
		/** height of the toolbar (it wraps), px */
		topH?: number; /** the toolbar and, below it, the bar of a running animation */ headH?: number;
		/** contour pair at a probe value times (1 -/+ rel), e.g. the 1 % uniformity region of a coil (play/heroes.ts BAND) */
		band?: { probe: string; field: string; rel: number; tip: string } | null;
		/** symmetry mirroring of a 2D view (play/heroes.ts MIRROR): planes and field parity; display only */
		mirror?: { planes: { x: boolean; y: boolean }; tip: string; parity(field: string, comp: number): [number, number] | null } | null;
		s: Session; mode?: Mode; step?: number; playing?: boolean; handles?: Handle[];
		onhandle?: (id: string, x: number, y: number, phase: 'move' | 'end') => void; compact?: boolean; fitKey?: number;
		focus?: [number, number, number, number] | null; highlight?: string[]; rangeDefault?: RangeRule; contoursDefault?: boolean;
		fieldLinesDefault?: boolean; autoAnimate?: boolean;
		/** axisymmetric electromagnetic modes: results drawn on the surface of revolution (post/revolve.ts) */
		revolve?: boolean;
	} = $props();

	let wireUser = $state(false);
	/** camera: region of interest (focus) or the whole model */
	let frameAll = $state(false);
	let mirrorOn = $state(true);
	let ruleUser = $state<RangeRule>(untrack(() => rangeDefault));
	let scalePick = $state<ScaleMode>('linear');
	let cmPick = $state<'auto' | ColormapName>('auto');
	/** reversed colormap (2D, 3D, colorbar) */
	let cmRev = $state(false);
	/** part of a complex (driven) field: Re, Im, |.|, phase, Re(u e^(j phi)) (gfx/complex.ts) */
	let part = $state<ComplexPart>('re');
	let partUser = false;
	/** frame axes, scale bar or none (2D) */
	let axes = $state<AxesMode>(untrack(() => (compact ? 'scale' : 'axes')));
	/** driven-solve inset: S-parameters or far field */
	let inset = $state<'none' | 'sparams' | 'farfield' | 'bands'>('none');
	/** preset the 3D camera looks along (null after a free orbit), read from the pose on every rendered frame */
	let camNow = $state<CameraPreset | null>('iso');
	/** height of the (wrapping) toolbar: the inset opens below it */
	let level = $state(3);
	let contoursUser = $state(untrack(() => contoursDefault));
	/** raw element view (DevLog-019, lane W1): no per-pixel basis evaluation, DG0 flat per cell */
	let rawField = $state(false);
	let fieldLines = $state(untrack(() => fieldLinesDefault));
	let fieldKey = $state('');
	let compUser = $state(-1);
	let deformUser = $state<number | null>(null);
	/** Deform chosen by hand, for the plot it was chosen on */
	let deformPick = $state.raw<{ of: string; on: boolean } | null>(null);
	let clipOn = $state(false);
	let clipAxis = $state<0 | 1 | 2>(0);
	let clipFrac = $state(0.5);
	let sliceOn = $state(false);
	let sliceAxis = $state<0 | 1 | 2>(2);
	let sliceFrac = $state(0.5);
	let isoOn = $state(false);
	let isoN = $state(5);
	let phase = $state(0);
	/** animation bar: open, what runs, its speed, one colour range for a sequence, and the position in it */
	let animOn = $state(false);
	let animPick = $state('');
	let animSpeed = $state(1);
	let animFixed = $state(true);
	let animFrame = $state(0);
	/** range of the frames read so far, and how many (-1: all) */
	/** one colour range, one frame and one deformation scale for a sequence: `box` the union of the drawn boxes, `scale` the smallest */
	let seqSpan = $state.raw<{ lo: number; hi: number; box: [number, number, number, number] | null; scale: number } | null>(null);
	let reading = $state(-1);
	let saving = $state(-1);
	/** step of the running sequence (a plot group names its own step; the animation goes over all) */
	let seqStep = $state<number | null>(null);
	/** instant of the shown frame of a formula that is computed frame by frame */
	let framePhase = $state<number | null>(null);
	/** the formula and result that an animation was started on */
	let frameOf = '';
	/** the step changes under a running period, which goes on */
	let carryOn = $state(false);
	/** copies of the periodic cell chosen on the plot; null = as the model's array dataset has it */
	let arrUser = $state.raw<{ on: boolean; counts: number[]; phase: ArrayPhase } | null>(null);
	let frameMs = $state(0);
	let fit = $state(0);
	let now = $state(0);
	let probe = $state<{ x: number; y: number; v: number | null; dom: string; off?: boolean } | null>(null);
	let Canvas3D = $state.raw<typeof import('./Canvas3D.svelte').default | null>(null);
	let ext = $state.raw<{ mesh: unknown; on: Uint8Array | null; view: Omit<SceneRequest, 'on'> | null; pos: Float32Array; node: Int32Array; pair: Int32Array; nrm: Float32Array; cell: Int32Array; edges: Int32Array; features: Int32Array; c0: [number, number, number] } | null>(null);
	/** revolved view: cut away a quarter and show the meridional section planes (DevLog-015) */
	let cutaway = $state(true);
	/** Play: the shown (r, z) result as a revolved body, in this view only */
	let revUser = $state(false);
	let cuts = $state.raw<Drawable[]>([]);
	let d1 = $state.raw<RefinedDisplay | null>(null);
	/** `cx`: the Re and Im lattices of a complex field (phase animation) and the largest |u| over them */
	let lat = $state.raw<{ key: string; d: RefinedDisplay; out: LatticeOut; cx?: { re: Float32Array; im: Float32Array; peak: number }; cxv?: { re: Float32Array[]; im: Float32Array[]; peak: number } } | null>(null);
	let psi = $state.raw<{ key: string; d: RefinedDisplay; out: LatticeOut } | null>(null);

	// ---------------------------------------------------------------- views of the picture (gfx/view-state.svelte.ts)
	const narrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
	/** the view tools: open for geometry and mesh, closed over results and on phones, until someone chooses */
	let barUser = $state<{ still: boolean | null; results: boolean | null }>({ still: null, results: null });
	const barOpen = $derived(tools && (mode === 'results' ? (barUser.results ?? false) : (barUser.still ?? !narrow())));
	const onlevel = (l: Level | 'off') => { if (picking?.on) { if (l !== 'off') picking.setLevel(l); return; } if (mode === 'results') setBar(l !== 'off'); else if (l !== 'off') setBar(true); if (vs.level !== l) vs.select([]); vs.level = l; };
	const setBar = (on: boolean) => { if (mode === 'results') barUser.results = on; else barUser.still = on; };
	const plain3 = $derived.by(() => !rev && !(m2 && cells));
	const vs = new Entities3({ s: untrack(() => s), mode: () => mode, plot: () => (mode === 'results' ? (g2?.id ?? null) : null), tools: () => barOpen, disp: () => (wave3On && motion ? motion.re : dispField), dispIm: () => (wave3On ? (motion?.im ?? null) : null), deform: () => deform, clip: () => clip3, plain: () => plain3, still: () => !liveOn, copies: () => copies3, tree: () => highlight, pick: () => picking });
	$effect(() => { if (picking) picking.view = vs; });
	vs.onselect = (ids) => { if (ids.length === 1) onentity?.(ids[0]!); };

	// ---------------------------------------------------------------- plot group (DevLog-027)
	const grp = $derived(plotGroup(s.model.data, plot));
	/** the drawn group: plot2d on a 2D mesh, plot3d on a 3D mesh (same item path; the 3D view draws the surface item) */
	const g0 = $derived((grp?.type === 'plot2d' || grp?.type === 'plot3d') && grp.enabled !== false ? grp : null);
	/** the group with the stored names of its fields: one name for a wave in the model, two parts in the solution */
	const g2 = $derived.by(() => (g0 && s.solution ? storedGroup(g0, s.solution.fields, typeof reqStep === 'number' ? reqStep : undefined) : g0));
	const g3 = $derived(g2?.type === 'plot3d');
	/** type of the group's dataset: only a solution dataset is drawn here (joins, mirrors, cut planes: stages R4 / R5) */
	const datasets = $derived(resultsOf(s.model.data).datasets);
	/** array dataset of the group: its solution is drawn, repeated (gfx/cells.ts) */
	const gArray = $derived(g2 ? (datasets.find((d) => d.id === g2.data && d.type === 'array' && !derivedSet(s.model.data, d as never)) ?? null) : null);
	const gData = $derived(gArray ? String(gArray.data) : g2?.data);
	const gDsType = $derived(g2 ? (datasets.find((d) => d.id === gData)?.type ?? null) : null);
	/** the group's dataset is a cut plane or a mirrored, revolved or chained body: drawn from its own points (DatasetView) */
	const aG = $derived.by((): { data: unknown; g: PlotGroup; base: PlotItem } | null => { if (turnView) return turnView; const d = g2 && mode === 'results' && s.solution && !gOther ? datasets.find((x) => x.id === g2.data) : null; return d && g2 && gBase && derivedSet(s.model.data, d as never) ? { data: s.model.data, g: g2, base: gBase } : null; });
	const alt = $derived(!!aG);
	const altShape = $derived(aG ? datasetShape(aG.data, aG.g.data) : null);
	const alt3 = $derived(altShape?.dim === 3);
	/** what the picture of such a dataset says about itself */
	let aCb = $state.raw<{ min: number; max: number; label: string; unit: string; cm: ColormapName; scale: ScaleMode; note: string; levels: number[] } | null>(null), aMap = $state.raw<ReturnType<typeof mapping> | null>(null), aUnit = $state(''), aNat = $state.raw<{ lo: number; hi: number } | null>(null);
	let aBox = $state.raw<{ id: string; c0: readonly number[]; half: readonly number[] } | null>(null);
	let aMoves = $state(false), aFrames = $state(false), aDiffers = $state(false), aWhy = $state(''), aReady = $state(''), aInfo = $state.raw<string[]>([]), aErrs = $state.raw<string[]>([]), aAuto = $state(0), aDisp = $state(false), aStill = $state<number | null>(null);
	/** the group as its solution dataset has it (overlays are evaluated on the solved cell) */
	const gFlat = $derived(g2 && gArray ? { ...g2, data: String(gData), items: g2.items.map((i) => (i.data === g2.data ? { ...i, data: String(gData) } : i)) } : g2);
	const gItems = $derived(enabledItems(g2));
	/** the item that sets the colour field: the first surface (in a 3D group also a volume: the 3D view colours its
	 * exterior), else the first contour */
	const baseOf = (L: readonly PlotItem[], in3: boolean) => L.find((i) => i.type === 'surface' || (in3 && i.type === 'volume')) ?? L.find((i) => i.type === 'contour' || (in3 && (i.type === 'slice' || i.type === 'isosurface'))) ?? null;
	const gBase = $derived(baseOf(gItems, g3));
	/** the same item as the model has it */
	const base0 = $derived(baseOf(enabledItems(g0), g0?.type === 'plot3d'));
	const physIds = $derived(((s.model.data as { physics?: Array<{ id?: unknown }> } | null)?.physics ?? []).map((p) => String(p.id ?? '')));
	const gField = $derived(baseField(s.model.data, g2, gBase?.expr, s.solution, s.answers, physIds, !!s.mesh?.axisym));
	const gRef = $derived(gField.ref);
	/** the study the group reads when it is not the solved one: nothing is drawn */
	const gOther = $derived(gField.other);
	/** expression (not a field reference) of the base item, evaluated at the mesh nodes in the post worker (R3 adapter) */
	let gNodal = $state.raw<{ key: string; /** of the picture as it stands: the frames of its period share it */ of: string; meshHash: string; f: FieldData; unit: string; continuous: boolean } | null>(null);
	/** how the formula moves with the phase, and its largest value as it stands (kept while the frames load) */
	let gMove = $state.raw<{ key: string; motion: Moving; label: string; top: number } | null>(null);
	/** frames of the running period that have been computed */
	let framesOf = '', frames = new Map<string, NonNullable<typeof gNodal>>();
	let gErr = $state('');
	let gOver = $state.raw<Overlay2D | null>(null);
	const gAsk = $derived(g0 && base0 && !(s.solution && unsolvedStudy(s.model.data, g0.data, s.answers)) ? plotStep(base0.steps ?? g0.steps, s.solution, step) : {});
	const gStep = $derived.by(() => (g0 && base0 ? seqStep ?? stepPick ?? gAsk.step : undefined));
	/** the step every group request uses: the group's single step, else the toolbar step (none for a stationary solution) */
	const reqStep = $derived(!s.solution?.steps ? undefined : gStep !== undefined ? gStep : step);
	/** resolved params (results-only param edits keep the solution fresh, so they must key the cached values) */
	const paramKey = $derived([...(s.activeParams ?? new Map())].map(([k, v]) => `${k}=${(v as { si?: number }).si}`).join(','));
	const gKey0 = $derived(gBase && g2 && s.solution ? `${s.solution.run.startedAt}:${s.solution.meshHash}:${gBase.expr}:${gBase.unit ?? ''}:${String(reqStep)}:${gData ?? ''}:${paramKey}` : '');
	/** the instant of a frame, once it is known how this formula moves */
	const gAt = $derived(framePhase !== null && !gRef && gMove?.key === gKey0 ? framePhase : null);
	const gKey = $derived(gKey0 && gAt !== null ? `${gKey0}:at ${gAt}` : gKey0);
	let gTok = 0;
	$effect(() => {
		const b = gBase, g = g2, so = s.solution, me = s.mesh, data = s.model.data, key = gKey, key0 = gKey0, at = gAt, st = reqStep, from = gData;
		if (!b || !g || gRef || gOther || gDsType !== 'solution' || !so || !me || so.meshHash !== me.hash) { gNodal = null; gErr = ''; return; }
		if (gNodal?.key === key) return;
		// the old values are dropped at once: an older expression, step or mesh is never drawn under the new label;
		// only the last instant of the same period stays until the next one is there
		if (gNodal?.of !== key0) gNodal = null;
		const t = ++gTok;
		if (framesOf !== key0) { framesOf = key0; frames = new Map(); }
		const had = frames.get(key);
		if (had) { gNodal = had; return; }
		void (async () => {
			const run = await runOf(s);
			if (!run || t !== gTok) return;
			const nv = await resultsClient(s.post).nodalValues(data, String(b.expr), run, { ...(b.unit ? { unit: b.unit } : {}), ...(st !== undefined ? { step: st } : {}), ...(from ? { dataset: from } : {}), ...(at === null ? { motion: true } : { phase: at }) });
			if (t !== gTok || s.solution !== so) return;
			// an instant without values ends the movement, with the reason at the button; the still picture comes back
			if ((nv.error || !nv.values) && at !== null && gMove?.key === key0) { gMove = { ...gMove, motion: { kind: 'none', why: NO_VALUE, still: gMove.motion.still } }; return; }
			if (nv.error || !nv.values) { gNodal = null; gErr = `${b.id}: ${nv.error ?? 'no values'}`; return; }
			gErr = '';
			const got = { key, of: key0, meshHash: nv.meshHash, unit: nv.unit, continuous: nv.continuous, f: { name: String(b.expr), unit: nv.unit, space: nv.space, components: 1, data: nv.values, step: nv.step } as FieldData }, V = nv.values;
			if (at === null) gMove = nv.motion ? { key: key0, motion: nv.motion, label: String(b.label ?? said(b)), top: largest(V.length, (i) => V[i]!) } : null;
			else if (V.length <= 2e5) frames.set(key, got);
			gNodal = got;
		})().catch((e: unknown) => { if (t === gTok) gErr = `${b.id}: ${e instanceof Error ? e.message : String(e)}`; });
	});
	const rangeOf = (it: typeof gBase) => (it && it.range && typeof it.range === 'object' ? (it.range as { rule?: string; min?: unknown; max?: unknown }) : null);
	/** group settings that replace the toolbar state */
	const gv = $derived.by(() => {
		if (!g2) return null;
		const b = gBase, r = rangeOf(b);
		const cont = gItems.find((i) => i.type === 'contour' && (b?.type === 'contour' ? i === b : i.expr === b?.expr)) ?? null;
		return {
			comp: gRef ? gRef.comp : 0,
			rule: (r?.rule === 'p1-99' ? 'robust' : 'full') as RangeRule,
			manual: r?.rule === 'manual' ? { min: r.min, max: r.max } : null,
			cm: (typeof b?.colormap === 'string' ? b.colormap : 'auto') as 'auto' | ColormapName,
			log: b?.log === true,
			contour: cont,
			surface: b?.type === 'surface' || b?.type === 'volume',
			wire: gItems.some((i) => i.type === 'mesh'),
			deform: gItems.find((i) => i.type === 'deformation') ?? null,
			notes: [
				...gItems.filter((i) => i.type === 'height').map((i) => `${i.id}: height is not drawn (the 2D renderer has no warp)`),
				...gItems.filter((i) => i.type === 'streamline').map((i) => `${i.id}: streamlines are not drawn yet (no tracer for general vector fields; the heat-flux and field-line views are in the quick view)`),
				...gItems.filter((i) => i.type === 'contour' && i !== cont).map((i) => `${i.id}: contour of ${said(i)} differs from the colour field ${said(b)}: not drawn (one colour field per group)`),
				...(g3 ? gItems.filter((i) => ['line', 'maxmin'].includes(i.type)).map((i) => `${i.id}: ${i.type === 'line' ? 'lines' : 'markers'} are not drawn in 3D yet`) : []),
				...gItems.filter((i) => (i.type === 'surface' || (g3 && i.type === 'volume')) && i !== b).map((i) => `${i.id}: a second ${i.type} is not drawn (the first one sets the colour field)`)
			]
		};
	});
	/** the phase of a complex vector is drawn per component (a phase of a vector is not defined: magnitude shows
	 *  component 0); |u| and Re(u e^(j phi)) of a vector at magnitude are the norms over the components */
	const comp = $derived.by(() => {
		const c = gv ? gv.comp : pair && pair.re.components > 1 && compUser < 0 && part === 'arg' ? 0 : compUser;
		// bounded by the drawn field's components: an out-of-range index (old link, agent, previous field) never reads
		// the next node's data; it shows the default view instead
		return field ? boundComponent(c, field.components) : c;
	});
	const rule = $derived(gv ? gv.rule : ruleUser);
	const cmUser = $derived(gv ? gv.cm : cmPick);
	const scaleUser = $derived<ScaleMode>(gv ? (gv.log ? 'log' : 'linear') : scalePick);
	const contours = $derived(gv ? !!gv.contour : contoursUser);
	const wire = $derived(mode === 'mesh' || wireUser || !!gv?.wire);
	const mesh = $derived(s.mesh);
	const noShape = $derived(!(s.model.data as { geometry?: { features?: unknown[] } } | null)?.geometry?.features?.length);
	const m2 = $derived(s.m2);
	// results of an axisymmetric mode solver drawn in 3D: E_rphiz revolved with its azimuthal order m (display only)
	// stable across remeshes during a drag (the canvas must not switch between 2D and 3D: a new WebGL context each time)
	const revMode = $derived(revolve && !!s.mesh?.axisym && mode === 'results' && !!s.solution && s.solution.fields.some((f) => f.name === 'E_rphiz' && f.space === 'H1P1' && f.components === 3));
	const rev = $derived(revMode);
	const is3d = $derived((!!mesh && mesh.dim === 3) || rev);
	/** the solution is drawn only on the mesh it was computed on */
	const sol = $derived(s.solution && mesh && s.solution.meshHash === mesh.hash ? s.solution : null);
	const stale = $derived(!!sol && s.staleSolution);
	/** the model text does not validate (audit S1): its reasons, params in "name = value unit outside range" form */
	const invalid = $derived(s.model.parsed && !s.model.parsed.ok ? friendlyIssues(s.blocking(mode !== 'results'), (s.model.data as { params?: Record<string, { unit?: string }> } | null)?.params) : []);
	const coarse = $derived(!!sol && !stale && s.solutionCoarse);
	const domains = $derived(mesh?.entities.domains ?? []);
	const hiSet = $derived(new Set(highlight));
	const plainColor = $derived.by(() => mode !== 'results' && vs.view?.color === 'plain');
	const regionColors = $derived.by(() => plainColor && !hiSet.size ? domains.map(() => token('--plain')) : hiSet.size && domains.some((d) => hiSet.has(d.id) || [...hiSet].some((h) => d.parent?.includes(h))) ? domains.map((d) => (hiSet.has(d.id) || [...hiSet].some((h) => d.parent?.includes(h)) ? token('--pick') : token('--track'))) : domainColors(domains.length));
	const edgeLines = (ids: ReadonlySet<string>) => {
		if (!mesh || mesh.dim !== 2 || !ids.size) return null;
		const bs = mesh.entities.boundaries.map((b) => ids.has(b.id) || !!b.parent?.some((x) => ids.has(x)));
		if (!bs.some(Boolean)) return null;
		// mirrored like the boundary outline (the copies of the displayed symmetric model); line3 through the mid node
		return facetSegments(mesh, { keep: (b) => !!bs[b], copies: copies(null) ?? [{ sx: 1, sy: 1, sign: 1 }] });
	};
	const hiLines = $derived(edgeLines(hiSet));
	const barLines = $derived(edgeLines(new Set(bars)));

	// ---------------------------------------------------------------- field choice
	const fieldList = $derived((sol ? [...sol.fields, ...driven(sol.fields)] : []).map((f, i) => ({ f, i })));
	/** field key: `<physics>.<name>` on merged multiphysics solutions (C11 FieldData.physics), else the name */
	const keyOf = (f: FieldData) => (f.physics ? `${f.physics}.${f.name}` : f.name);
	const names = $derived([...new Set(fieldList.map((x) => keyOf(x.f)))]);
	const exprIs = (expr: string | undefined, name: string | undefined) => !!expr && !!name && (expr === name || expr.endsWith(`.${name}`));
	/** the spec's results block (CONTRACTS C10) */
	const resultsSpec = $derived((s.model.data as { results?: unknown } | null)?.results ?? null);
	/** field key a plot expression names: the field itself (`ht.T`), a component of it (`solid.u.z`) or its length */
	const plotKeyOf = (expr: string | undefined): string | undefined => {
		if (!expr) return undefined;
		const n = names.find((x) => exprIs(lengthOf(expr)?.of ?? expr, x));
		if (n) return n;
		const r = sol ? fieldRef(expr, sol.fields, physIds, !!mesh?.axisym) : null;
		const k = r ? (r.physics ? `${r.physics}.${r.name}` : r.name) : '';
		return names.includes(k) ? k : undefined;
	};
	/** volume items of 3D plot groups (the 3D view colours their exterior; the spec's surfaceItems lists surfaces only) */
	const volumeItems = $derived(resultsOf(s.model.data).plots.filter((p) => p.type === 'plot3d' && p.enabled !== false)
		.flatMap((p) => enabledItems(p).filter((i) => i.type === 'volume' && typeof i.expr === 'string').map((i) => ({ group: p.id, expr: String(i.expr), ...plotStep(i.steps ?? p.steps, null), steps: i.steps ?? p.steps }))));
	/** the spec's own 2D / 3D surface or 3D volume plot names the field to open on (audit M6): a plot of the solved study,
	 *  else the quantity of another study's plot, without its step */
	const plotResult = $derived(openingItem(s.model.data, [...surfaceItems(resultsSpec), ...volumeItems].filter((r) => plotKeyOf(r.expr) !== undefined), s.answers));
	/** a field with one value everywhere (e.g. a prescribed uniform temperature driving a thermal-expansion load) */
	const constantField = (f: FieldData | undefined) => { if (!f) return true; const d = f.data; for (let i = 1; i < d.length; i++) if (d[i] !== d[0]) return false; return true; };
	const drawableSpace = (f: FieldData | null | undefined) => !!f && (f.space === 'H1P1' || f.space === 'H1P2' || f.space === 'DG0');
	// complex (driven) fields: one selector entry per `<u>_re` / `<u>_im` pair, shown as the chosen part (gfx/complex.ts)
	const cx = $derived(groupComplex(names));
	const memberOf = (k: string): string | null => { for (const g of cx.groups.values()) if (k === g.re || k === g.im || k === g.abs) return g.key; return null; };
	/** selector entry: a field key, or a complex group key */
	const entryKey = $derived.by(() => {
		if (!names.length) return '';
		if (fieldKey && cx.entries.includes(fieldKey)) return fieldKey;
		if (fieldKey && names.includes(fieldKey)) return memberOf(fieldKey) ?? fieldKey;
		// no plot in the spec: the first drawable field that varies over the mesh, else the first drawable one
		const fOf = (x: string) => fieldList.find((y) => keyOf(y.f) === x)?.f;
		const n = plotKeyOf(plotResult?.expr) ?? names.find((x) => drawableSpace(fOf(x)) && !constantField(fOf(x))) ?? names.find((x) => drawableSpace(fOf(x))) ?? names[0]!;
		return memberOf(n) ?? n;
	});
	const cxGroup = $derived(g2 ? null : (cx.groups.get(entryKey) ?? null));
	/** components of a selector entry (a field key or a complex group key; 0 when unknown) */
	const componentsOf = (key: string): number => {
		const g = cx.groups.get(key);
		const k = g ? g.re : key;
		return fieldList.find((x) => keyOf(x.f) === k)?.f.components ?? 0;
	};
	/** selector entry of a field key or entry key (as entryKey resolves fieldKey) */
	const entryOf = (k: string): string => (cx.entries.includes(k) ? k : (memberOf(k) ?? k));
	/** entry the user's component belongs to: the component resets to the default when another field is shown
	 * ('' = not bound yet: a component from the link waits for the first field) */
	let compEntry = '';
	$effect(() => {
		const k = entryKey;
		if (!k) return;
		untrack(() => {
			if (compEntry && compEntry !== k) {
				compUser = -1;
				// another field that does not have the shown step (mechanical after optical modes): its first one, named in the toolbar
				if (ownSteps.length && !ownSteps.includes(step)) step = ownSteps[0]!;
			}
			compEntry = k;
		});
	});
	const stepsOf = (key: string) => fieldList.filter((x) => keyOf(x.f) === key).map((x) => x.f);
	/** the Re / Im pair of the shown step */
	const pair = $derived.by(() => {
		if (!cxGroup) return null;
		const R = stepsOf(cxGroup.re), I = stepsOf(cxGroup.im);
		const re = pickStep(R, step).field, im = re ? I.find((f) => (f.step ?? 0) === (re.step ?? 0)) : undefined;
		return re && im && re.data.length === im.data.length ? { re, im, n: R.length, base: re.name.slice(0, -3) } : null;
	});
	/** parts drawn from two lattices (Re, Im) combined at the lattice points: exact there, linear in between */
	const cxLat = $derived(!!pair && (part === 'abs' || part === 'arg' || part === 'inst'));
	/** phase of the shown static field: during the phase animation the drawing combines the lattices per frame instead */
	const phaseStatic = $derived(part === 'inst' && animOn ? 0 : phase);
	/** the shown complex part as a field on the same basis (Re, Im: the solution's own; others: nodal combination) */
	const cxField = $derived.by((): FieldData | null => {
		const P = pair;
		if (!P) return null;
		if (part === 're') return P.re;
		if (part === 'im') return P.im;
		// a combination of Re and Im: Re's element values (elementNodal) do not describe it, so they are left out
		const { elementNodal: _el, ...re } = P.re;
		return { ...re, name: P.base, unit: part === 'arg' ? 'rad' : P.re.unit, data: complexPart(P.re.data, P.im.data, part, part === 'inst' ? phaseStatic : 0) };
	});
	/** entries of the shown field at all its steps: of the group's field, else of the chosen one */
	const shownList = $derived(gRef ? fieldList.filter((x) => x.f.name === gRef.name && (gRef.physics === undefined || x.f.physics === gRef.physics)).map((x) => x.f) : g2 ? [] : stepsOf(cxGroup?.re ?? entryKey));
	const picked = $derived(pickStep(shownList, g2 && gStep === 'last' ? 'last' : g2 && typeof gStep === 'number' ? gStep : step, shownList[0] ? keyOf(shownList[0]) : ''));
	/** the shown field has steps, but not the asked one: said in words, and nothing is drawn */
	const ownSteps = $derived(stepsIn(shownList));
	const word = $derived(stepWord(sol?.steps));
	const stepErr = $derived.by(() => {
		if (!sol || mode !== 'results' || (g2 && !(gRef && gDsType === 'solution'))) return '';
		if (gAsk.error && stepPick === null && seqStep === null) return gAsk.error;
		return picked.missing && shownList[0] ? missingStep(keyOf(shownList[0]), word, typeof gStep === 'number' ? gStep : step, ownSteps) : picked.missing;
	});
	/** steps the picture can show: those of the drawn field, or of all fields in the formula of the plot */
	const stepsHere = $derived(!g2 || (gRef && base0?.expr === gBase?.expr) ? ownSteps : sol && base0 && !gOther ? exprSteps(String(base0.expr ?? ''), sol) : []);
	/** the step on the screen, and the one the plot itself has (the step of the quick view when it names none) */
	const stepNow = $derived.by(() => (!(g2 && gBase) ? step : typeof reqStep === 'number' ? reqStep : (field?.step ?? stepsHere.at(-1) ?? 0)));
	const stepOwn = $derived(gAsk.step === 'last' ? (stepsHere.at(-1) ?? 0) : (gAsk.step ?? step));
	const stepsNamed = $derived(gAsk.step === undefined || gAsk.of ? [] : [stepOwn]);
	const stepMoved = $derived(!!(g2 && gBase && sol?.steps) && mode === 'results' && stepPick !== null && seqStep === null && stepNow !== stepOwn);
	/** first physics of the solved study */
	const firstPhysics = $derived(String(physicsOf(s.model.data, s.solvedStudy)[0]?.id ?? ''));
	/** physics of the shown values: of the field, of the names in a group's expression, or of a study of one physics */
	const shownPhysics = $derived.by((): string[] => {
		if (!field) return [];
		if (field.physics) return [field.physics];
		if (gBase) return physIds.filter((id) => typeof gBase.expr === 'string' && new RegExp(`(^|[^A-Za-z0-9_.])${id}\\.`).test(gBase.expr));
		const all = (s.model.data as { studies?: Array<{ id?: unknown; physics?: unknown; settings?: { study?: unknown } }> } | null)?.studies ?? [], own = s.solvedStudy ? all.find((x) => x.id === s.solvedStudy) : all[0];   // no name kept: the study solved without a choice
		// a sweep repeats another study
		const st = (all.find((x) => x.id === own?.settings?.study) ?? own)?.physics;
		return Array.isArray(st) && st.length === 1 ? st.map(String) : [];
	});
	let lastOn: Uint8Array | null = null;
	/** cells with values of the shown field (null: all). The drawing leaves out more: metal at a known potential is plain */
	const valueOn = $derived.by((): Uint8Array | null => {
		if (!field || !mesh || mode !== 'results') return null;
		const of = solvedCells(s.model.data, mesh, s.solvedStudy ?? undefined), sets = shownPhysics.flatMap((physics) => of({ ...field, physics })?.cells ?? []);
		const on = sets.length > 1 ? sets[0]!.map((x, i) => (sets.every((q) => q[i]) ? x : 0)) : (sets[0] ?? null);
		// the same cells keep their array: the 3D surface is built once, not for every step
		if (on && lastOn && lastOn.length === on.length && lastOn.every((x, i) => x === on[i])) return lastOn;
		return (lastOn = on);
	});
	const field = $derived.by((): FieldData | null => {
		if (!fieldList.length) return null;
		if (g2) {
			if (!gBase || gDsType !== 'solution') return null;
			if (!gRef) return gNodal && gNodal.of === gKey0 && gNodal.meshHash === mesh?.hash ? gNodal.f : null;
			return picked.field;
		}
		if (cxGroup) return cxField;
		return picked.field;
	});
	/** frequency steps of a driven solve are labelled with an engineering prefix */
	const stepLabel = (i: number) => {
		const st = sol?.steps;
		if (!st) return String(i);
		// band studies: the path point and band of the field step
		const fs = wave?.bands?.fieldSteps?.find((x) => x.step === i);
		const pre = fs ? `${fs.label} band ${fs.band + 1}: ` : '';
		return `${pre}${stepValue(st, i) || i + 1}`;
	};
	const wave = $derived(sol ? wave2dOf(sol) : null);
	const hasS = $derived(!!wave?.perFrequency.some((p) => p.S && p.S.keys.length));
	const hasFF = $derived(!!wave?.perFrequency.some((p) => p.farField && p.farField.phi.length));
	const hasBands = $derived(!!wave?.bands?.distance.length);
	const solverNotes = $derived(sol ? notesOf(sol) : []);
	const drawable = $derived(drawableSpace(field));
	const eigenSol = $derived(sol?.steps?.kind === 'eigen');
	/** a static field that comes with a mode solve (the temperature or voltage behind the modes) has one step and real values */
	const eigen = $derived(eigenSol && !(field && (sol?.steps?.values.length ?? 0) > 1 && field.step === undefined));
	/** the phase animation Re(u e^(i phase)) is meaningful for a signed component, not for a magnitude */
	const signedField = $derived.by(() => {
		if (!field || (field.components > 1 && comp < 0)) return false;
		const c = field.components > 1 ? comp : 0, n = field.data.length / field.components;
		for (let i = 0; i < n; i++) if (field.data[field.components * i + c]! < 0) return true;
		return false;
	});
	const scalarAt = (f: FieldData, n: number, c: number) => {
		if (f.components === 1) return f.data[n]!;
		if (c >= 0) return f.data[f.components * n + c]!;
		let q = 0;
		for (let k = 0; k < f.components; k++) q += f.data[f.components * n + k]! ** 2;
		return Math.sqrt(q);
	};
	/** a mode drawn with its largest value at 1; with a range stated in the plot it keeps the values of the solver, in their unit */
	const normed = $derived(eigen && !gv?.manual);
	const solNorm = $derived(((sol as unknown as { normalization?: string } | null)?.normalization) ?? '');
	/** display affine: spec unit, or normalization to max |.| = 1 for eigenmodes (audit S4) */
	const ownDisp = $derived.by(() => {
		if (field && normed) {
			// every frame of a period has the scale of the still picture
			const mx = framePhase !== null && !gRef && gMove?.key === gKey0 ? gMove.top : largest(field.data.length / field.components, (i) => scalarAt(field, i, field.components > 1 ? comp : 0));
			return { a: mx > 0 ? 1 / mx : 1, b: 0, unit: '', note: !(mx > 0) ? '' : `normalized eigenmode: max |${field.name}| = 1 (the amplitude of an eigenmode is arbitrary)${solNorm ? `. Solver normalization: ${solNorm}` : ''}` };
		}
		if (g2 && field && !gRef) return { a: 1, b: 0, unit: gNodal?.unit || '1', note: `${said(gBase)} evaluated at the mesh nodes (results adapter, @amp/post) and interpolated in the element basis${gNodal && !gNodal.continuous ? '; the expression jumps across elements: each node takes its first cell' : ''}` };
		if (g2 && field) return { ...displayScale(gBase?.unit ?? field.unit), note: '' };
		const u = resultUnits(resultsSpec).find((r) => exprIs(r.expr, field ? keyOf(field) : undefined))?.unit ?? field?.unit;
		return { ...displayScale(u), note: '' };
	});
	const disp = $derived(alt ? { a: 1, b: 0, unit: aUnit, note: '' } : ownDisp);

	const lu = $derived(drawing?.on ? drawing.unit : lengthUnit(m2 && focus && !frameAll ? Math.max(focus[2] - focus[0], focus[3] - focus[1]) : m2 ? Math.max(m2.bbox[2] - m2.bbox[0], m2.bbox[3] - m2.bbox[1]) : mesh ? bbox3(mesh.nodes).diag : 1));

	/** colour mapping from a value range: diverging when both signs carry >= 5 % of it */
	/** manual colour range of the group's base item, in the display unit (null when not manual or unresolved) */
	/** SI -> the unit of the drawn values (expression values arrive in the item's unit; field values are SI, scaled by disp) */
	const valueScale = $derived(alt ? displayScale(aUnit || undefined) : g2 && !gRef && gNodal ? displayScale(gNodal.unit || undefined) : disp);
	const manualRange = $derived.by(() => {
		const mr = gv?.manual;
		if (!mr) return null;
		try {
			const sc = scopeOf(s.activeParams ?? new Map());
			const lo = resolveQuantity(mr.min as never, sc), hi = resolveQuantity(mr.max as never, sc);
			if (lo.na || hi.na) return null;
			const c = valueScale;
			return { min: c.a * lo.si + c.b, max: c.a * hi.si + c.b };
		} catch { return null; }
	});
	function mapping(lo: number, hi: number) {
		if (manualRange && manualRange.max > manualRange.min) {
			const r = manualRange, both = r.min < 0 && r.max > 0;
			const logOk = !both && r.min > 0 && r.max / r.min >= 100 && !/degC/.test(disp.unit);
			return { range: { min: r.min, max: r.max }, both, logOk, scale: (logOk && scaleUser === 'log' ? 'log' : 'linear') as ScaleMode, cm: (cmUser !== 'auto' ? cmUser : both ? 'balance' : 'viridis') as ColormapName };
		}
		const m = Math.max(Math.abs(lo), Math.abs(hi));
		if (!(hi - lo > 1e-6 * m && hi > lo)) { const d = m > 0 ? 0.01 * m : 1; lo -= d; hi += d; }
		const both = lo < 0 && hi > 0 && Math.min(-lo, hi) / (hi - lo) >= 0.05;
		const range = both ? { min: -Math.max(-lo, hi), max: Math.max(-lo, hi) } : { min: lo, max: hi };
		// log only for ratio-scale quantities: not for affine units (degC) or zero-crossing data
		const logOk = !both && range.min > 0 && range.max / range.min >= 100 && !/degC/.test(disp.unit);
		const scale: ScaleMode = logOk && scaleUser === 'log' ? 'log' : 'linear';
		const cm: ColormapName = cmUser !== 'auto' ? cmUser : both ? 'balance' : 'viridis';
		return { range, both, logOk, scale, cm };
	}

	// ---------------------------------------------------------------- 2D (displays and lattices from the post worker)
	/** a field as the post worker takes it; the producer's element values at the element nodes (FieldData.elementNodal,
	 *  lane G2 DevLog-059 R3) ride along, so the worker shows per-domain values at material interfaces (field2d.ts
	 *  withPerDomain); a field without them is sent exactly as before */
	const postField = (g: FieldData, components = g.components) => ({ space: g.space as Space, data: g.data, components, ...(g.elementNodal ? { elementNodal: g.elementNodal } : {}), ...(g.cellGroup ? { cellGroup: g.cellGroup } : {}) });
	$effect(() => {
		const m = m2;
		if (!m) { d1 = null; return; }
		void s.post.display(1).then((d) => { if (s.m2 === m) d1 = d; });
	});
	/** per domain: 1 where the physics of the shown field is solved, 0 elsewhere (drawn as plain material, no value);
	 *  null = solved everywhere or not known */
	const solvedOn = $derived.by(() => {
		if (!m2 || !mesh || !field) return null;
		const ph = (s.model.data as { physics?: Array<{ id?: unknown; select?: unknown }> } | null)?.physics ?? [];
		// an expression of several physics: where all of them are solved
		const on = new Uint8Array(domains.length).fill(1);
		for (const id of shownPhysics) {
			const sel = ph.find((p) => p.id === id)?.select;
			if (!Array.isArray(sel) || !sel.length || !sel.every((x) => typeof x === 'string')) continue;
			const has = new Set(resolveEntityIds(mesh.entities, 'domains', sel as string[]).indices);
			for (let i = 0; i < on.length; i++) if (!has.has(i)) on[i] = 0;
		}
		// a stress has no value in absorbing layers
		if (valueOn) for (let c = 0; c < valueOn.length; c++) if (!valueOn[c]) on[mesh.cells.domain[c]!] = 0;
		return on.includes(0) && on.includes(1) ? on : null;
	});
	/** colour-range box: the region of interest unless the view frames the whole model */
	const rangeBox = $derived(frameAll ? null : focus);
	/** refined-lattice level, lowered on large meshes (nested accuracy levels) to keep the display near 3e5 sub-triangles */
	// (audit S2: about 3e5 sub-triangles; a finer nested level needs fewer sub-triangles per element for the same look)
	const lv = $derived(m2 ? Math.max(1, Math.min(level, Math.floor(Math.sqrt(3e5 / Math.max(1, m2.nT))))) : level);
	const fkey = $derived(field && m2 ? `${m2.nT}:${sol?.run.startedAt}:${keyOf(field)}:${field.step ?? 0}:${comp}:${lv}:${rule}:${ownDisp.a}:${rangeBox?.join(',')}:${rawField}:${solvedOn?.join('') ?? ''}:${gNodal?.key ?? ''}:${pair ? (cxLat ? `cx:${part}` : `${part}`) : ''}` : '');
	$effect(() => {
		const f = field, m = m2, key = fkey;
		if (!f || !m || mode !== 'results' || !drawable) return;
		const r = f.space === 'DG0' && rawField ? 1 : lv;
		// plain copies: $state proxies cannot be posted to a worker
		const a = ownDisp.a, b = ownDisp.b, c = f.components > 1 ? comp : 0, rl = rule, fc: [number, number, number, number] | null = rangeBox ? [rangeBox[0], rangeBox[1], rangeBox[2], rangeBox[3]] : null;
		const P = pair, pt = part, on = solvedOn;
		if (cxLat && P) {
			// |u|, arg u, Re(u e^(j phi)): the exact Re and Im values at the lattice points, interpolated linearly and combined
			// per fragment by the renderer (Layer2D.complex); the phase is a uniform, so the animation uploads nothing.
			// Colour range and peak from the combination at the lattice points (inst: +-max |u|, phase independent)
			if (lat?.key === key && (lat.cx || lat.cxv)) return;
			const one = (g: FieldData, k = c) => s.post.call<'lattice'>({ type: 'lattice', field: postField(g), comp: k, r: lv, a: pt === 'arg' ? 1 : a, b: 0, psi: false, rule: 'full', focus: null, smooth: false });
			if (pt === 'inst' && c < 0 && P.re.components > 1) {
				// Re(u e^(j phi)) of a vector at magnitude: per-component Re and Im lattices, the norm combined per frame
				const ks = Array.from({ length: P.re.components }, (_, k) => k);
				void Promise.all([s.post.display(lv), Promise.all(ks.map((k) => one(P.re, k))), Promise.all(ks.map((k) => one(P.im, k)))]).then(([d, A, B]) => {
					if (s.m2 !== m || fkey !== key) return;
					const re = A.map((x) => x.values), im = B.map((x) => x.values), pk = peakAbsVector(re, im);
					const vals = instNorm(re, im, phase), st = latticeStats(vals, d.pos, d.c0, fc, rl);
					lat = { key, d, out: { values: vals, lo: 0, hi: pk, dataLo: st.dataLo, dataHi: st.dataHi, peak: null, ms: A.reduce((t, x) => t + x.ms, 0) + B.reduce((t, x) => t + x.ms, 0), coef: null }, cxv: { re, im, peak: pk } };
				});
				return;
			}
			void Promise.all([s.post.display(lv), one(P.re), one(P.im)]).then(([d, A, B]) => {
				if (s.m2 !== m || fkey !== key) return;
				const pk = peakAbs(A.values, B.values);
				const vals = Float32Array.from(complexPart(A.values, B.values, pt === 'inst' ? 'abs' : pt));
				const st = latticeStats(vals, d.pos, d.c0, fc, rl);
				lat = { key, d, out: { values: vals, lo: pt === 'inst' ? -pk : st.lo, hi: pt === 'inst' ? pk : st.hi, dataLo: st.dataLo, dataHi: st.dataHi, peak: pt === 'inst' ? null : st.peak, ms: A.ms + B.ms, coef: null }, cx: { re: A.values, im: B.values, peak: pk } };
			});
			return;
		}
		void Promise.all([s.post.display(r), s.post.call<'lattice'>({ type: 'lattice', field: postField(f), comp: c, r, a, b, psi: false, rule: rl, focus: fc, smooth: !rawField, on: on ? Uint8Array.from(on) : null })])
			.then(([d, out]) => { if (s.m2 === m && fkey === key) lat = { key, d, out }; });
	});
	// deformation attribute (plot2d group): the displacement field (a vector field reference) at the lattice points and
	// the mesh nodes, scaled; the display positions move, the per-pixel field evaluation (barycentric) does not change
	const dfmRef = $derived.by(() => {
		const e = typeof gv?.deform?.expr === 'string' ? gv.deform.expr.trim() : '';
		const m = /^([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_][A-Za-z0-9_]*)$/.exec(e);
		if (!m || !sol || !physIds.includes(m[1]!)) return null;
		const fs = sol.fields.filter((f) => f.name === m[2] && (f.physics === undefined || f.physics === m[1]) && f.components === 2 && (f.space === 'H1P1' || f.space === 'H1P2'));
		// the displacement of the shown step
		return field ? pickStep(fs, field.step ?? step).field : null;
	});
	const dfmScale = $derived.by(() => {
		const d = gv?.deform, f = dfmRef;
		if (!d || !f || !mesh) return 0;
		if (typeof d.scale === 'number' && d.scale > 0) return d.scale;
		if (seqSpan && seqOn && animFixed && seqSpan.scale > 0) return seqSpan.scale;
		return foldLimit(motionScale(mesh, cellsOf(f), dfmWave?.re.data ?? f.data, dfmWave?.im?.data ?? null, 2), () => dfmWave?.peak ?? 0);
	});
	/** cells where a displacement is solved (null: all) */
	const cellsOf = (u: FieldData) => (mesh ? (solvedCells(s.model.data, mesh, s.solvedStudy ?? undefined)(u)?.cells ?? null) : null);
	/** copies of a travelling wave: movement times wave number stays below 0.5, so that neighbouring cells do not fold over each other */
	function foldLimit(auto: number, peak: () => number): number {
		if (!cells?.phased) return auto;
		const kn = Math.max(...cells.factors.map((x, i) => Math.abs(Math.atan2(x.im, x.re)) / cells!.steps[i]!)), pk = kn > 0 ? peak() : 0;
		return pk > 0 ? Math.min(auto, 0.5 / (kn * pk)) : auto;
	}
	let dfmLat = $state.raw<{ key: string; ux: Float32Array; uy: Float32Array } | null>(null);
	$effect(() => {
		const f = dfmRef, m = m2, r = field?.space === 'DG0' && rawField ? 1 : lv;
		if (!f || !m || mode !== 'results') { dfmLat = null; return; }
		const key = `${sol?.run.startedAt}:${f.name}:${r}`;
		if (dfmLat?.key === key) return;
		const one = (c: number) => s.post.call<'lattice'>({ type: 'lattice', field: { space: f.space as Space, data: f.data, components: 2 }, comp: c, r, a: 1, b: 0, psi: false, rule: 'full', focus: null, smooth: false });
		void Promise.all([one(0), one(1)]).then(([x, y]) => { if (s.m2 === m) dfmLat = { key, ux: x.values, uy: y.values }; });
	});
	/** a refined display moved by s u (same lattice order as the display positions) */
	function deformed(d: RefinedDisplay): RefinedDisplay {
		const L = dfmLat, sc = dfmScale;
		if (!L || !sc || L.ux.length * 2 !== d.pos.length) return d;
		const pos = new Float32Array(d.pos.length);
		for (let i = 0; i < L.ux.length; i++) { pos[2 * i] = d.pos[2 * i]! + sc * L.ux[i]!; pos[2 * i + 1] = d.pos[2 * i + 1]! + sc * L.uy[i]!; }
		return { ...d, pos };
	}
	// heat flux lines of a temperature field (post/flux2d.ts): traced along -grad T from the inflow boundary
	const fluxField = $derived(sol && m2 && field && field.name === 'T' && field.components === 1 && (field.space === 'H1P1' || field.space === 'H1P2') ? field : null);
	let flux = $state.raw<{ segs: Float64Array; arrows: Float64Array; n: number } | null>(null);
	$effect(() => {
		const f = fluxField, m = m2;
		if (!f || !m || !fieldLines || mode !== 'results') { flux = null; return; }
		void s.post.call<'flux'>({ type: 'flux', field: { space: f.space as Space, data: f.data, components: 1 }, n: 26 }).then((r) => { if (s.m2 === m && fluxField === f) flux = { segs: r.segs, arrows: r.arrows, n: r.nLines }; });
	});
	// field lines of an axisymmetric magnetic field: contours of the flux function r A_phi (top-10 #3)
	const aphi = $derived(sol && m2 && mesh?.axisym ? (sol.fields.find((f) => f.name === 'A_phi' && (f.space === 'H1P1' || f.space === 'H1P2')) ?? null) : null);
	$effect(() => {
		const f = aphi, m = m2;
		if (!f || !m || !fieldLines || mode !== 'results') { psi = null; return; }
		const r = lv, key = `${sol?.run.startedAt}:${r}`;
		void Promise.all([s.post.display(r), s.post.call<'lattice'>({ type: 'lattice', field: postField(f, 1), comp: 0, r, a: 1, b: 0, psi: true, rule: 'full', focus: null })])
			.then(([d, out]) => { if (s.m2 === m) psi = { key, d, out }; });
	});

	/** mirrored copies of the 2D view: geometry and results (not the mesh view: it shows what was computed) */
	const parity = $derived(mirror && field ? mirror.parity(field.name, field.components > 1 ? comp : -1) : null);
	const mirrored = $derived.by(() => (!!mirror && mirrorOn && !cells && !!m2 && mode !== 'mesh' && (mode === 'geometry' || !sol || !drawable || !!parity)));
	function copies(p: [number, number] | null): Array<{ sx: number; sy: number; sign: number }> | undefined {
		if (!mirrored || !mirror) return undefined;
		const px = p?.[0] ?? 1, py = p?.[1] ?? 1, out = [{ sx: 1, sy: 1, sign: 1 }];
		if (mirror.planes.x) out.push({ sx: -1, sy: 1, sign: px });
		if (mirror.planes.y) out.push({ sx: 1, sy: -1, sign: py });
		if (mirror.planes.x && mirror.planes.y) out.push({ sx: -1, sy: -1, sign: px * py });
		return out;
	}
	/** whole-model box (mirrored when the view mirrors) */
	const fullBox = $derived.by((): [number, number, number, number] | null => {
		if (!m2) return null;
		const [x0, y0, x1, y1] = m2.bbox;
		if (cells) { const X = cells.copies.map((c) => c.off[0]!), Y = cells.copies.map((c) => c.off[1]!); return [x0 + Math.min(...X), y0 + Math.min(...Y), x1 + Math.max(...X), y1 + Math.max(...Y)]; }
		if (!mirrored || !mirror) return [x0, y0, x1, y1];
		return [mirror.planes.x ? -Math.max(Math.abs(x0), Math.abs(x1)) : x0, mirror.planes.y ? -Math.max(Math.abs(y0), Math.abs(y1)) : y0, mirror.planes.x ? Math.max(Math.abs(x0), Math.abs(x1)) : x1, mirror.planes.y ? Math.max(Math.abs(y0), Math.abs(y1)) : y1];
	});
	/** the model in its deformed shape is on screen */
	const moved = $derived.by(() => mode === 'results' && !!dfmRef && !!dfmScale && !!boundaryLines?.length);
	/** part of the 2D model the saved camera shows */
	const viewBox = $derived.by((): [number, number, number, number] | null => { const c = vs.view?.camera, b = fullBox; if (!c || !b || (!c.at && !c.zoom)) return null; const z = 2 * (c.zoom ?? 1), at = c.at ?? [0.5, 0.5], x = b[0] + at[0]! * (b[2] - b[0]), y = b[1] + at[1]! * (b[3] - b[1]), w = (b[2] - b[0]) / z, h = (b[3] - b[1]) / z; return [x - w, y - h, x + w, y + h]; });
	/** what the view is fitted to: the model, and its deformed shape where that is drawn */
	const shownBox = $derived.by((): [number, number, number, number] | null => (seqSpan?.box && seqOn && animFixed ? seqSpan.box : ownBox));
	const ownBox = $derived.by((): [number, number, number, number] | null => {
		if (!fullBox || !moved) return fullBox;
		if (cells || dfmWave?.live) { const p = dfmScale * (dfmWave?.peak ?? 0) * (cells?.amp ?? 1); return [fullBox[0] - p, fullBox[1] - p, fullBox[2] + p, fullBox[3] + p]; }
		const b: [number, number, number, number] = [...fullBox], L = boundaryLines!;
		for (let i = 0; i < L.length; i += 2) { b[0] = Math.min(b[0], L[i]!); b[1] = Math.min(b[1], L[i + 1]!); b[2] = Math.max(b[2], L[i]!); b[3] = Math.max(b[3], L[i + 1]!); }
		return b;
	});
	// unmirrored views (mesh mode, or mirroring off) frame the region of interest within the computed model (audit S5)
	const frameBox = $derived.by((): [number, number, number, number] | null => {
		if (viewBox && !cells) return viewBox;
		if (frameAll || !focus || !fullBox || cells) return shownBox;
		if (mirrored || !mirror) return focus;
		const b: [number, number, number, number] = [Math.max(focus[0], fullBox[0]), Math.max(focus[1], fullBox[1]), Math.min(focus[2], fullBox[2]), Math.min(focus[3], fullBox[3])];
		return b[2] > b[0] && b[3] > b[1] ? b : fullBox;
	});
	const frameKey = $derived.by(() => (`${viewBox?.join(',') ?? ''}:${frameAll}:${focus?.map((v) => v.toPrecision(4)).join(',') ?? ''}:${mirrored}:${moved}:${cells?.copies.map((c) => c.n.join('.')).join('_') ?? ''}`));

	/** contour levels of the group's contour item: {count} = about count nice levels, {values} = those values */
	function contourLevels(r: { min: number; max: number }): number[] | null {
		const lv0 = gv?.contour?.levels as { count?: number; values?: unknown[] } | undefined;
		if (!lv0) return null;
		if (typeof lv0.count === 'number') return niceTicks(r.min, r.max, lv0.count);
		if (Array.isArray(lv0.values)) {
			try {
				const sc = scopeOf(s.activeParams ?? new Map());
				return lv0.values.map((q) => { const v = resolveQuantity(q as never, sc); return v.na ? NaN : valueScale.a * v.si + valueScale.b; }).filter((v) => Number.isFinite(v));
			} catch { return null; }
		}
		return null;
	}
	const view2d = $derived.by(() => {
		type CB = { min: number; max: number; label: string; unit: string; cm: ColormapName; scale: ScaleMode; note: string; levels?: number[] };
		const none = { layers: [] as Layer2D[], cb: null as CB | null, map: null as ReturnType<typeof mapping> | null, peak: null as LatticeOut['peak'], peakCell: false, nat: null as { lo: number; hi: number } | null };
		if (!m2 || !d1) return none;
		if (mode === 'geometry' || (mode === 'results' && !(sol && drawable && lat))) return { ...none, layers: [{ kind: 'region', disp: d1, regionColors, wire: mode !== 'geometry' && wire, mirror: copies(null), copies: cells?.inst2 ?? null } as Layer2D] };
		if (mode === 'mesh') {
			const q = s.quality;
			if (!q || q.length !== m2.nT || vs.view?.color === 'domain' || plainColor) return { ...none, layers: [{ kind: 'region', disp: d1, regionColors, wire: true, ...(plainColor ? { wireColor: token('--line') } : {}), copies: cells?.inst2 ?? null } as Layer2D] };
			let lo = Infinity, hi = -Infinity;
			for (const v of q) { if (v < lo) lo = v; if (v > hi) hi = v; }
			const mp = mapping(lo, hi);
			return { ...none, map: mp, layers: [{ kind: 'surface', disp: d1, values: perElement(q), range: mp.range, colormap: cmUser === 'auto' ? 'viridis' : cmUser, reverse: cmRev, wire: true, copies: cells?.inst2 ?? null } as Layer2D], cb: { ...mp.range, label: 'element shape quality q = 4 sqrt(3) A / sum(l^2), 1 = equilateral', unit: '1', cm: cmUser === 'auto' ? 'viridis' : cmUser, scale: 'linear' as ScaleMode, note: '' } };
		}
		const L = lat!;
		// phase animation of a complex field: Re(u e^(j phi)) combined per frame from the Re / Im lattices, range +-max |u|
		const inst = !!L.cx && part === 'inst';
		// complex parts: Re and Im lattices combined per fragment (renderer2d), the phase as a uniform
		// the complex components (gfx/wave.ts): the instant and the factor of each copy are applied in the shader
		const W = waveOn && wlat?.key === wkey ? wlat : null, as = W ? drawnAs(wv!, live) : null;
		const cxl = as ? { wave: { re: W!.re, im: W!.im, nc: W!.nc, mode: as.mode, cs: as.cs }, coef: null } : L.cx && (part === 'abs' || part === 'arg' || part === 'inst') ? { values: L.cx.re, values2: L.cx.im, complex: { mode: part, phase }, coef: null } : null;
		// a complex vector at magnitude, Re(u e^(j phi)): norm over the components combined on the CPU per frame, range 0..max |u|
		const vecInst = !!L.cxv && part === 'inst';
		const vals = vecInst ? instNorm(L.cxv!.re, L.cxv!.im, phase) : L.out.values;
		// odd fields mirrored with both signs: the range covers the reflected values too
		let lo = inst ? -L.cx!.peak : vecInst ? 0 : L.out.lo, hi = inst ? L.cx!.peak : vecInst ? L.cxv!.peak : L.out.hi;
		if (as && as.mode !== 'arg') {
			const pk = wavePeak1(W!, as.mode) * (cells?.amp ?? 1);
			if (as.mode === 'abs') { if (cells && cells.amp > 1) hi = pk; } else { if (loadOn) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); } else { lo = as.mode === 'signed' ? -pk : 0; hi = pk; } }
		}
		const nat = { lo, hi };
		if (seqSpan && seqOn && animFixed) { lo = Math.min(lo, seqSpan.lo); hi = Math.max(hi, seqSpan.hi); }
		const cp = copies(parity);
		if (cp?.some((c) => c.sign < 0)) { const m = Math.max(Math.abs(lo), Math.abs(hi)); lo = -m; hi = m; }
		const mp0 = mapping(lo, hi);
		// phase: fixed -pi..pi on a cyclic map
		const mp = as?.mode === 'arg' || (!as && L.cx && part === 'arg') ? { range: { min: -Math.PI, max: Math.PI }, both: true, logOk: false, scale: 'linear' as ScaleMode, cm: (cmUser !== 'auto' ? cmUser : 'twilight') as ColormapName } : mp0;
		const levels = contours && (field!.space !== 'DG0' || !rawField) && mp.scale !== 'log' ? (contourLevels(mp.range) ?? niceTicks(mp.range.min, mp.range.max, 14)).filter((l) => compact ? Math.min(l - mp.range.min, mp.range.max - l) > 1e-3 * (mp.range.max - mp.range.min) : !as || (l > mp.range.min && l < mp.range.max)) : [];
		const mv = moveOn && mvLat?.key === mvKey && dfmWave ? ({ u: mvLat.u, s: dfmScale, cs: dfmWave.cs } satisfies Move2D) : null;
		const D = dfmRef && !mv ? deformed(L.d) : L.d;
		const layers: Layer2D[] = gv && !gv.surface ? [{ kind: 'region', disp: mv ? L.d : dfmRef ? deformed(d1) : d1, regionColors: domains.map(() => token('--surface-3')), wire, mirror: cp } as Layer2D]
			: [{ kind: 'surface', disp: D, values: vals, coef: L.out.coef, range: mp.range, scale: mp.scale, colormap: mp.cm, reverse: cmRev, wire, mirror: cp, ...cxl }];
		const cColor = gv?.contour ? (gv.contour.color === 'colormap' || !gv.surface ? null : token('--bg')) : token('--bg');
		if (levels.length) layers.push({ kind: 'contour', disp: D, values: vals, coef: L.out.coef, range: mp.range, scale: mp.scale, colormap: mp.cm, reverse: cmRev, levels, uniform: cColor, opacity: cColor ? 0.5 : 1, mirror: cp, ...cxl });
		const bp = band && bandOn && field!.name === band.field ? probePts.find((q) => q.id === band.probe) : undefined;
		if (bp && mp.scale !== 'log') layers.push({ kind: 'contour', disp: L.d, values: L.out.values, coef: L.out.coef, range: mp.range, scale: mp.scale, colormap: mp.cm, levels: [Math.abs(bp.v) * (1 - band!.rel), Math.abs(bp.v) * (1 + band!.rel)], uniform: token('--pick'), opacity: 1, mirror: cp });
		if (psi && fieldLines) {
			// r A_phi is even across the axis: the mirrored lines are the reflected contours
			const P = psi.out, n = 22, pl = Array.from({ length: n }, (_, i) => P.dataLo + ((i + 0.5) * (P.dataHi - P.dataLo)) / n);
			layers.push({ kind: 'contour', disp: psi.d, values: P.values, coef: P.coef, range: { min: P.dataLo, max: P.dataHi }, colormap: mp.cm, levels: pl, uniform: token('--ink'), opacity: 0.8, mirror: copies([1, 1]) });
		}
		if (solvedOn) {
			// outside the field's physics: the plain material, not the solver's zero fill
			for (const l of layers) l.regionMask = solvedOn;
			layers.unshift({ kind: 'region', disp: D, regionColors: domains.map(() => token('--surface-3')), regionMask: Uint8Array.from(solvedOn, (x) => 1 - x), mirror: cp } as Layer2D);
		}
		for (const l of layers) { l.copies = cells?.inst2 ?? null; l.move = l.disp === L.d ? mv : null; }
		const label = wv && ((as && live && !loadOn) || (wv.kind === 'mises' && isComplex(wv))) ? waveLabel(wv) : g2 && gBase ? `${gBase.label ?? said(gBase)}` : pair ? fieldLabel : field!.name + (field!.components > 1 ? (comp < 0 ? ' magnitude' : ` component ${comp}`) : '');
		const cxNote = as ? waveNote : L.cx ? `${PART_TIP[part]}; Re and Im are the exact values at the refined lattice points, interpolated linearly and combined per pixel${inst ? `; colour range ±max |${pair?.base ?? ''}| over the mesh (fixed while the phase moves)` : ''}`
			: vecInst ? `${PART_TIP[part]}; magnitude = norm over the components of Re(u_k e^(jφ)), from the exact Re and Im of each component at the refined lattice points (interpolated linearly between them); colour range 0 to max |${pair?.base ?? ''}| over the mesh (fixed while the phase moves)` : '';
		return { layers, map: mp, nat, peak: live || cells ? null : L.out.peak, peakCell: !!L.out.peakCell, cb: { ...mp.range, label, unit: disp.unit, cm: mp.cm, scale: mp.scale, note: [disp.note, cxNote, L.out.peakCell && L.out.coef ? `drawn smoothed: ${L.out.coef.note}; colorbar ends and peak marker are the exact per-cell values (Raw draws the cells)` : ''].filter(Boolean).join('. '), levels } };
	});
	/** the 2D layers of a view: hidden areas and elements left out */
	let keep2 = $state.raw<{ mesh: unknown; where: unknown; keep: Uint8Array | null; error: string } | null>(null);
	$effect(() => {
		const w = m2 ? vs.where : null, m = mesh;
		if (!w || !m) { keep2 = null; return; }
		void s.post.call<'keep'>({ type: 'keep', ...w }).then((r) => { if (s.mesh === m && vs.where === w) { keep2 = { mesh: m, where: w, keep: r.keep, error: r.error }; const n = m.cells.domain.length; vs.count = { cells: r.keep ? r.keep.reduce((a, x) => a + x, 0) : n, total: n, error: r.error }; } });
	});
	/** displays without the left-out elements, one per display: the renderer keeps their buffers */
	let cut = new WeakMap<RefinedDisplay, RefinedDisplay>(), cutFor: Uint8Array | null = null;
	const layers2 = $derived.by(() => {
		const dom = vs.shown?.dom.includes(0) ? vs.shown.dom : null, keep = keep2 && keep2.mesh === mesh && vs.where ? keep2.keep : null, L = view2d.layers;
		if (!dom && !keep) return L;
		if (cutFor !== keep) { cutFor = keep; cut = new WeakMap(); }
		const part = (d: RefinedDisplay) => { let o = cut.get(d); if (!o && keep) { const w = d.sub.length / d.nT, sub: number[] = []; for (let e = 0; e < d.nT; e++) if (keep[e]) for (let i = w * e; i < w * (e + 1); i++) sub.push(d.sub[i]!); o = { ...d, sub: Uint32Array.from(sub) }; cut.set(d, o); } return o ?? d; };
		return L.map((l): Layer2D => ({ ...l, disp: part(l.disp), ...(dom ? { regionMask: l.regionMask ? l.regionMask.map((x, i) => x & dom[i]!) : dom } : {}) }));
	});
	const bnd2 = (ids: readonly string[]) => { if (!mesh || mesh.dim !== 2) return null; const on = vs.boundaries(ids); return on.size ? facetSegments(mesh, { keep: (b) => on.has(b), copies: copies(null) ?? [{ sx: 1, sy: 1, sign: 1 }] }) : null; };
	const hi2 = $derived(vs.view?.highlight ? bnd2([...vs.view.highlight, ...highlight]) : null);
	const sel2 = $derived(bnd2(vs.chosen)), hov2 = $derived(vs.lit.length ? bnd2(vs.lit) : null);
	// the spec's probe results mark their own points (e.g. T_E at E, B_center at the centre); otherwise the peak
	let probePts = $state.raw<Array<{ x: number; y: number; label: string; tip: string; id: string; v: number }>>([]);
	let bandOn = $state(true);
	$effect(() => {
		const so = sol, me = mesh, params = s.activeParams;
		const results = resultsSpec;
		if (!so || !me || me.dim !== 2 || !params || !headlineItems(results).some((r) => r.type === 'point')) { probePts = []; return; }
		void headlines(results, so, me, params, s.post, { spec: s.model.data, study: s.answers, label: s.activeLabel }).then((h) => {
			if (s.solution !== so) return;
			probePts = h.filter((x) => x.at && x.value !== null && (!compact || x.nth === undefined)).map((x) => ({ id: x.id, v: x.value!, x: x.at![0], y: x.at![1], label: `${compact ? '' : `${x.label} `}${fmt(x.value!, 4)}${x.unit ? ` ${unitLabel(x.unit)}` : ''}`, tip: `probe ${x.label}: ${x.tip}` }));
		});
	});
	const fieldLabel = $derived(!field ? '' : (pair ? partLabel(part, pair.base) : g2 && gRef ? partName(sol?.fields ?? [], field) : field.name) + (field.components > 1 ? (comp < 0 ? ' magnitude' : ` component ${field.name === 'E_rphiz' ? ['r', 'phi', 'z'][comp] : comp}`) : ''));
	const valueUnit = $derived(disp.unit || (eigen ? 'normalized' : '1'));
	/** probe-table rows of the shown dataset and field, marked on the 2D plot */
	const probeMarks = $derived(mode !== 'results' || !probes ? [] : probes.rows.filter((r) => r.dim === 2 && r.key === s.datasetKey && r.field === fieldLabel).map((r) => ({
		x: r.p[0], y: r.p[1], kind: 'probe' as const, label: `#${r.n}`,
		tip: `probe #${r.n}: ${r.field} = ${r.value === null ? 'N/A (outside the mesh, or the field is not solved here)' : `${fmt(r.value, 6)} ${unitLabel(r.unit)}`} at (${fmt(r.p[0] * r.lu.f, 5)}, ${fmt(r.p[1] * r.lu.f, 5)}) ${unitLabel(r.lu.unit)}${r.dataset ? `, ${r.dataset}` : ''}`
	})));
	const markers0 = $derived(mode !== 'results' || stale ? [] : probePts.length ? (compact && view2d.peak ? probePts.map((q) => (Math.abs(q.v) < 1e-6 * Math.abs(view2d.peak!.v) ? { ...q, label: q.label.replace(/^\S+/, '0') } : q)) : probePts) : view2d.peak ? [{ x: view2d.peak.x, y: view2d.peak.y, label: eigen && !disp.unit ? (compact ? 'largest' : `max |${field?.name}|`) : `${fmt(view2d.peak.v)}${disp.unit ? ` ${unitLabel(disp.unit)}` : ''}`, tip: `largest |${field?.name}| ${rangeBox ? 'in the view box' : 'on the mesh'} (${view2d.peakCell ? 'cell value, at the cell centroid' : 'lattice point of the drawn field'})` }] : []);
	const markers = $derived.by(() => ([...(g2 ? (mode === 'results' && !stale && !live ? (gOver?.markers ?? []) : []) : markers0), ...probeMarks]));
	/** probe rows of the shown dataset and field in the 3D view (viewer frame: relative to the mesh centre; undeformed) */
	const probeMarks3 = $derived(mode !== 'results' || !probes || !ext || rev ? [] : probes.rows.filter((r) => r.dim === 3 && r.key === s.datasetKey && (r.field === fieldLabel || gCuts.some((c) => c.of?.expr === r.field))).map((r) => ({
		p: [r.p[0] - origin3[0], r.p[1] - origin3[1], r.p[2] - origin3[2]] as [number, number, number], label: `#${r.n}`,
		tip: `probe #${r.n}: ${r.field} = ${r.value === null ? 'N/A (outside the mesh, or the field is not solved here)' : `${fmt(r.value, 6)} ${unitLabel(r.unit)}`} at (${r.p.map((x) => fmt(x * r.lu.f, 5)).join(', ')}) ${unitLabel(r.lu.unit)}${r.dataset ? `, ${r.dataset}` : ''}`
	})));
	// group overlays: max / min, points, boundary line colours, arrows (post worker through R3's ResultsClient)
	let oTok = 0;
	const overCm = $derived(view2d.map?.cm ?? 'viridis');
	$effect(() => {
		const g = gFlat, so = sol, data = s.model.data, cmn = overCm, st = typeof reqStep === 'number' ? (field?.step ?? reqStep) : reqStep, eig = eigen;
		void paramKey;
		if (!g || !so || !m2 || g.type !== 'plot2d' || mode !== 'results' || gDsType !== 'solution' || !gItems.some((i) => ['maxmin', 'point', 'line', 'arrow'].includes(i.type))) { gOver = null; return; }
		const L = { unit: lu.unit, f: lu.f };
		const t = ++oTok;
		void (async () => {
			const run = await runOf(s);
			if (!run || t !== oTok) return;
			const lut = colormapLut(cmn);
			const o = await overlay2d(resultsClient(s.post), data, g, run, (x) => { const i = 4 * Math.max(0, Math.min(255, Math.round(255 * x))); return `rgb(${lut[i]}, ${lut[i + 1]}, ${lut[i + 2]})`; }, L, { ...(st !== undefined ? { step: st } : {}), eigen: eig });
			if (t === oTok && s.solution === so) gOver = o;
		})().catch((e: unknown) => { if (t === oTok) { gOver = null; gErr = `overlay: ${e instanceof Error ? e.message : String(e)}`; } });
	});
	/** cut lines and cut points of the model (dashed guides; the selected cut line solid, with end handles) */
	const guides = $derived.by(() => {
		if (!m2 || mode === 'mesh' || !tools) return [];
		const r = resultsOf(s.model.data), sc = scopeOf(s.activeParams ?? new Map());
		const vecSi = (v: unknown): number[] | null => {
			try {
				if (v && typeof v === 'object' && !Array.isArray(v) && Array.isArray((v as { value?: unknown }).value)) { const q = v as { value: number[]; unit: string }; return q.value.map((x) => { const r = resolveQuantity({ value: x, unit: q.unit }, sc); return r.na ? NaN : r.si; }); }
				if (Array.isArray(v)) return v.map((x) => { const r = resolveQuantity(x as never, sc); return r.na ? NaN : r.si; });
			} catch { /* unresolved */ }
			return null;
		};
		const out: Array<{ id: string; seg?: [number, number, number, number]; pt?: [number, number]; label: string; tip: string; on?: boolean }> = [];
		r.datasets.forEach((d, i) => {
			if (d.enabled === false) return;
			const ptr = `/results/datasets/${i}`;
			if (d.type === 'cutline') {
				const a = vecSi(d.from), b = vecSi(d.to);
				if (a && b && a.length === 2 && b.length === 2) out.push({ id: d.id, seg: [a[0]!, a[1]!, b[0]!, b[1]!], label: d.id, tip: `cut line ${d.id}: (${fmt(a[0]! * lu.f, 4)}, ${fmt(a[1]! * lu.f, 4)}) to (${fmt(b[0]! * lu.f, 4)}, ${fmt(b[1]! * lu.f, 4)}) ${unitLabel(lu.unit)}${d.n ? `, ${d.n} points` : ', element-crossing points'}`, on: editLine === ptr });
			} else if (d.type === 'cutpoint' && Array.isArray(d.points)) {
				d.points.forEach((p, k) => { const a = vecSi(p); if (a && a.length === 2) out.push({ id: `${d.id}#${k}`, pt: [a[0]!, a[1]!], label: d.points!.length > 1 ? `${d.id}.${k + 1}` : d.id, tip: `cut point ${d.id}${d.points!.length > 1 ? ` #${k + 1}` : ''}: (${fmt(a[0]! * lu.f, 4)}, ${fmt(a[1]! * lu.f, 4)}) ${unitLabel(lu.unit)}`, on: editLine === ptr }); });
			}
		});
		return out;
	});
	const lineHandles = $derived.by((): Handle[] => {
		const at = editLine ? nodeAt(s.model.data, editLine) : null;
		const gd = at?.node.type === 'cutline' ? guides.find((x) => x.id === at.node.id) : null;
		if (!gd?.seg) return [];
		return [{ id: 'cl:from', x: gd.seg[0], y: gd.seg[1], tip: `drag: ${gd.id} start (one operation per drag)` }, { id: 'cl:to', x: gd.seg[2], y: gd.seg[3], tip: `drag: ${gd.id} end (one operation per drag)` }];
	});
	const pctx = (): PlotCtx => ({ data: s.model.data, mesh: s.mesh, sol: s.solution, study: s.answers, params: s.activeParams ?? null });
	/** Play writes nothing into the model: the same revolution of a copy of it */
	const turnView = $derived.by((): { data: unknown; g: PlotGroup; base: PlotItem } | null => {
		if (tools || !revUser || revMode || g2 || mode !== 'results' || !sol || shortcutNo(pctx(), 'revolve')) return null;
		const now = quickNow(scaleUser === 'log'), r = now && shortcutPatch(pctx(), 'revolve', null, now);
		if (!r || 'error' in r) return null;
		const data = applyPatch(s.model.data, r.patch).doc, g = plotGroup(data, r.group), base = g && enabledItems(g).find((i) => i.type === 'surface');
		return g && base ? { data, g, base } : null;
	});
	/** setups that go together (results/shortcuts.ts): why the model has none, and whether the shown plot is on such a dataset */
	const turnNo = $derived(shortcutNo(pctx(), 'revolve')), bodyNo = $derived(shortcutNo(pctx(), 'mirror'));
	const turnOn = $derived(!!turnView || (mode === 'results' && !!shortcutOn(pctx(), 'revolve', g2?.id ?? null))), bodyOn = $derived(mode === 'results' && !!shortcutOn(pctx(), 'mirror', g2?.id ?? null));
	const press = (id: 'revolve' | 'mirror', on: boolean) => { if (!tools) revUser = !revUser; else void (on ? shortcutOff() : shortcut(id)); };
	let shortFault = $state.raw<{ of: string; text: string } | null>(null);
	const shortErr = $derived(shortFault && shortFault.of === (g2?.id ?? '') ? [shortFault.text] : []);
	/** what the shortcuts wrote in this session: switching one off takes it away again (after a reload everything stays) */
	let made: { model: unknown; list: Made[] } = { model: null, list: [] };
	const madeHere = () => (made.model === s.model ? made.list : []);
	async function shortcut(id: ShortcutId, more?: (r: { pointer: string }) => Array<{ op: 'add' | 'replace'; path: string; value: unknown }>) {
		const from = g2?.id ?? null, quick = quickNow(logNow());
		let r = null as ReturnType<typeof shortcutPatch> | null, before: unknown;
		// built from the model as the edit before it left it
		const op = await s.model.edit((d) => {
			before = d;
			r = shortcutPatch({ ...pctx(), data: d }, id, from, quick);
			return 'error' in r ? null : [...r.patch, ...(more?.(r) ?? [])];
		}, () => `${SHORTCUTS[id].label}: dataset ${r && 'dataset' in r ? r.dataset : ''}`);
		const done = r as ReturnType<typeof shortcutPatch> | null;
		if (!done) return;
		shortFault = 'error' in done ? { of: from ?? '', text: `${SHORTCUTS[id].label}: ${done.error}` } : null;
		if ('error' in done) return;
		if (op) {
			const now = madeBy(before, s.model.data, from);
			made = { model: s.model, list: [...madeHere().filter((m) => !now.some((n) => n.id === m.id)), ...now] };
		}
		arrUser = null;
		onshortcut?.({ pointer: done.pointer, group: done.group });
	}
	async function shortcutOff() {
		if (!g2) return;
		const g = g2.id, r = shortcutOffPatch(pctx(), g, madeHere());
		shortFault = null;
		// the view leaves the plot first when it goes
		if (r.group !== g) onplot?.(r.group);
		if (r.patch.length) await s.model.apply(r.patch, r.removed.length ? `remove ${r.removed.join(', ')}` : `plot ${g} on the solution`);
	}
	/** copies on the plot: in the workbench the array dataset of the model; elsewhere, and on geometry and mesh, this view only */
	function setArray(v: { on: boolean; counts: number[]; phase: ArrayPhase }) {
		const node = arrNode, at = node ? datasets.indexOf(node) : -1;
		if (!tools || mode !== 'results' || (!v.on && !g2)) { arrUser = v; return; }
		if (!v.on) { arrUser = null; if (shortcutOn(pctx(), 'array', g2?.id ?? null)) void shortcutOff(); return; }
		const set = (ptr: string, has: O1) => [{ op: 'replace' as const, path: `${ptr}/copies`, value: v.counts }, ...(v.phase === 'stated' || (has.phase ?? 'floquet') === v.phase ? [] : [{ op: 'add' as const, path: `${ptr}/phase`, value: v.phase }])];
		if (node && (arrModel || !g2)) { arrUser = null; if (arrAsk) void s.model.apply(set(`/results/datasets/${at}`, node as O1), `copies of ${node.id}`); return; }
		void shortcut('array', arrUser ? (r) => set(r.pointer, {}) : undefined);
	}
	type O1 = { phase?: unknown };
	let dragT = 0;
	// ---------------------------------------------------------------- drawing, and the handles of the chosen shape
	/** the flat view of a 3D model, or an empty 2D model */
	const drawFlat = $derived(!!drawing?.on && !m2);
	const chosen = $derived(drawing && tools && mode === 'geometry' && shape && !drawing.tool && !picking?.on && !rev && !alt && (m2 || drawing.flat) ? (drawing.shapes.find((f) => f.pointer === shape) ?? null) : null);
	const shapeGrips = $derived.by((): Handle[] => (chosen ? shapeHandles(s.model.data, chosen).map((h) => ({ ...h, id: `sh:${h.id}` })) : []));
	/** a drag is one operation; steps that come faster than the model takes them are left out, the last one never is */
	let grip: { x: number; y: number; on: boolean; at: string } | null = null, gripBusy = false, gripNext: { id: string; x: number; y: number; px: number } | null = null;
	async function dragShape(id: string, x: number, y: number, phase: 'move' | 'end', px: number) {
		if (!drawing) return;
		if (!grip) { if (phase === 'end') return; grip = { x, y, on: false, at: shape }; }
		if (!grip.on && Math.hypot(x - grip.x, y - grip.y) > 3 * px) grip.on = true;
		if (grip.on) gripNext = { id: id.slice(3), x, y, px };
		const at = grip.at;
		if (phase === 'end') grip = null;
		if (gripBusy) return;
		gripBusy = true;
		try {
			while (gripNext) {
				const n = gripNext;
				gripNext = null;
				// of an array the step is on the grid, not the place of the copy
				const o = drawing.shapes.find((f) => f.pointer === at)?.step, q = snap(n.x - (o?.x ?? 0), n.y - (o?.y ?? 0), { shapes: o ? [] : drawing.shapes.filter((f) => f.pointer !== at), px: n.px, reach: 8, unit: drawing.unit, axisym: drawing.axisym && !o, free: !drawing.snaps }), to = { x: q.x + (o?.x ?? 0), y: q.y + (o?.y ?? 0) };
				const patch = dragPatch(s.model.data, drawing.scope, at, n.id, to.x, to.y, drawing.unit);
				if (patch.length) await s.model.dragStep(patch, `drag ${drawing.shapes.find((f) => f.pointer === at)?.id ?? 'shape'}`);
			}
		} finally { gripBusy = false; if (!grip) s.model.endDrag(); }
	}
	/** Esc while a handle is held: the drag is taken back, nothing of it stays */
	function breakOff(e: KeyboardEvent) {
		if (e.key !== 'Escape' || !c2?.letGo()) return;
		e.preventDefault(); e.stopImmediatePropagation();
		grip = gripNext = null;
		void s.model.cancelDrag();
	}
	/** the point of the lit row, and the side that begins there */
	const litAt = $derived.by((): number[] | null => {
		const l = light?.at, f = l && drawing && (m2 || drawing.flat) && mode === 'geometry' ? drawing.shapes.find((q) => `${q.pointer}/settings/points` === l.pointer) : null, p = f?.pts[l?.row ?? -1];
		if (!f || !p || l!.row >= f.corners) return null;
		const e = f.edges.find(([a]) => a === l!.row), q = e && f.pts[e[1]];
		return q ? [p.x, p.y, q.x, q.y] : [p.x, p.y];
	});
	/** and the other way round: the point of the chosen outline under the pointer, or the layer of the body */
	function lightRow(p: { x: number; y: number } | null, px = 0) {
		if (!light || rows?.kind !== 'points') return;
		const f = p && mode === 'geometry' && !drawing?.tool ? drawing?.shapes.find((q) => q.pointer === rows.of) : null;
		let row: number | null = null, d = 14 * px;
		if (f && p) for (let i = 0; i < f.corners; i++) { const q = Math.hypot(f.pts[i]!.x - p.x, f.pts[i]!.y - p.y); if (q < d) { d = q; row = i; } }
		light.set(rows.pointer, row, 'picture');
	}
	$effect(() => {
		const id = vs.hover, r = rows;
		if (r?.kind !== 'layers' || !light) return;
		const L = (r.pointer.split('/').slice(1).reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], s.model.data) ?? []) as Array<{ id?: string }>, name = id?.replace(/#.*$/, '').split('.') ?? [];
		if (name.length && /^(top|bottom)$/.test(name.at(-1)!)) name.pop();
		const i = id ? L.findIndex((l, k) => (l?.id ?? `L${k}`) === name.at(-1)) : -1;
		untrack(() => light.set(r.pointer, i < 0 ? null : i, 'picture'));
	});
	function startDraw(t: DrawTool) { if (!drawing || drawNo) return; if (tool !== 'none') tool = 'none'; mode = 'geometry'; drawing.start(t); }
	$effect(() => { if (drawing?.on && (mode !== 'geometry' || alt || rev || (drawing.dim !== 3 && drawing.flat))) untrack(() => drawing.setFlat(false)); });
	function handle(id: string, x: number, y: number, phase: 'move' | 'end', px = 0) {
		if (id.startsWith('sh:')) { void dragShape(id, x, y, phase, px); return; }
		if (!id.startsWith('cl:')) { onhandle?.(id, x, y, phase); return; }
		if (!editLine) return;
		const patch = cutLineEndPatch(pctx(), editLine, id === 'cl:from' ? 'from' : 'to', [x, y]);
		const t0 = performance.now();
		dragT = t0;
		if (patch.length) void s.model.dragStep(patch, `drag cut line ${id.slice(3)}`).then(() => { if (dragT === t0) ondragms?.(performance.now() - t0); });
		if (phase === 'end') s.model.endDrag();
	}
	/** arrows at their (deformed, when the group deforms) node positions */
	const arrowsShown = $derived.by(() => {
		const A = gOver?.arrows, nd = gOver?.arrowNodes, U = dfmRef && dfmScale ? dfmRef.data : null;
		if (!A || !U || !nd) return A ?? null;
		const B = Float64Array.from(A);
		for (let k = 0; k < nd.length; k++) { B[4 * k] = A[4 * k]! + dfmScale * U[2 * nd[k]!]!; B[4 * k + 1] = A[4 * k + 1]! + dfmScale * U[2 * nd[k]! + 1]!; }
		return B;
	});
	let tool = $state<'none' | 'line' | 'point'>('none');
	/** expression of the shown colour field (the line graph of a drawn cut line plots it) */
	const shownExpr = $derived.by(() => {
		if (g2) return typeof base0?.expr === 'string' ? base0.expr : null;
		if (!field || eigen || !exprName) return null;
		const ph = field.physics ?? shownPhysics[0] ?? firstPhysics ?? '';
		return componentExpr(ph, exprName, field.components > 1 ? comp : -1, field.components, !!mesh?.axisym, sol?.fields);
	});
	/** solution field name of the shown quantity (complex parts: Re, Im and |.| are fields; phase and Re(u e^(j phi)) are not) */
	const exprName = $derived(!field ? null : !pair ? field.name : part === 're' ? pair.re.name : part === 'im' ? pair.im.name : part === 'abs' && cxGroup?.abs ? `${pair.base}_abs` : null);
	async function drawn(p0: { x: number; y: number }, p1: { x: number; y: number } | null) {
		const t = tool;
		tool = 'none';
		const r = t === 'line' && p1 ? cutLinePatch(pctx(), [p0.x, p0.y], [p1.x, p1.y], shownExpr) : t === 'point' ? cutPointPatch(pctx(), [p0.x, p0.y]) : null;
		if (!r) return;
		const op = await s.model.apply(r.patch, t === 'line' ? `draw cut line ${r.id}` : `click cut point ${r.id}`);
		if (op) oncreated?.({ dataset: r.id, pointer: r.pointer, group: (r as { group?: string | null }).group ?? null });
	}
	/** toolbar state as a plot; a phase or an instant has no expression of its own: the real part stands for it */
	const logNow = () => scaleUser === 'log' && !!map?.logOk;
	const quickNow = (log: boolean): QuickView | null => (!field || g2 ? null : {
			physics: field.physics ?? shownPhysics[0] ?? firstPhysics, field: exprName ?? pair!.re.name, comp, components: field.components, axisym: !!mesh?.axisym, step: field.step ?? step, nSteps: ownSteps.length,
			unit: eigen ? '' : ownDisp.unit, rule, log, colormap: cmUser, contours, levels: 14, wire: wireUser
	});
	async function saveQuick() {
		const now = quickNow(logNow());
		if (!now || !exprName) return;
		const q = quickViewPatch(pctx(), now);
		if (!q) return;
		const op = await s.model.apply(q.patch, `save quick view as plot group ${q.id}`);
		if (op) onplot?.(q.id);
	}
	// ---- the tools that make an entry of the tree, for its menus: each goes to the view it needs first
	const savesView = (row: string) => pictureAt(s.model.data, row)?.picture;
	/** why the camera in view cannot be saved with the picture of this row of the tree, nor set to what is saved there */
	export function viewNo(row: string): string {
		const p = savesView(row), now = vs.picture;
		if (!p) return 'this row has no picture';
		if (!now || now.kind !== p.kind || (now.kind === 'plot' && p.kind === 'plot' && now.id !== p.id)) return 'another picture is shown';
		return rev ? 'not of a revolved body' : other || (box ? '' : 'nothing is drawn yet');
	}
	export const saveView = (row: string): void => { if (!viewNo(row)) void saveCamera(); };
	export function backToView(row = ''): void { if (row && viewNo(row)) return; const c = vs.view?.camera; parallelUser = null; if (alt ? alt3 : is3d) { if (c) goCamera(c); } else fit++; }
	export function toolNo(t: PictureTool, row = ''): string {
		if (t === 'save-view') return viewNo(row);
		if (t === 'draw-line' || t === 'draw-rect' || t === 'draw-circle') return drawing?.no ?? 'workbench only';
		if (t === 'cut-line' || t === 'cut-point') return !mesh ? 'no mesh' : !m2 || rev ? '2D only' : other;
		if (!sol) return 'not computed';
		if (t === 'save-plot') return g2 ? 'the shown plot is saved already' : mode === 'results' && !exprName ? 'what is shown is no field' : '';
		return shortcutNo(pctx(), t) || (shortcutOn(pctx(), t, g2?.id ?? null) ? 'the shown plot has it' : '');
	}
	export async function startTool(t: PictureTool, row = ''): Promise<void> {
		if (toolNo(t, row)) return;
		if (t === 'save-view') { await saveCamera(); return; }
		if (t === 'draw-line' || t === 'draw-rect' || t === 'draw-circle') {
			const d = t === 'draw-line' ? 'line' : t === 'draw-rect' ? 'rect' : 'circle';
			mode = 'geometry';
			await tick();
			if (drawing?.tool !== d) startDraw(d);
			return;
		}
		if (t === 'cut-line' || t === 'cut-point') { if (drawing?.tool) drawing.stop(); if (mode === 'mesh') mode = sol ? 'results' : 'geometry'; tool = t === 'cut-line' ? 'line' : 'point'; return; }
		mode = 'results';
		await tick();
		if (t === 'save-plot') await saveQuick(); else await shortcut(t);
	}
	const boundaryLines = $derived.by(() => {
		if (!mesh || mesh.dim !== 2 || mode === 'mesh') return null;
		const seen = vs.view?.rest !== 'outline' && vs.shown && !vs.shown.all ? vs.shown.bnd : null;
		// deformed outline: x + s u at the nodes (the displacement field is nodal on this mesh)
		const U = mode === 'results' && dfmRef && dfmScale && sol ? dfmRef.data : null;
		const N = U ? mesh.nodes.map((v, i) => v + dfmScale * (i < U.length ? U[i]! : 0)) : mesh.nodes;
		const tol = 1e-9 * (m2 ? Math.max(m2.bbox[2] - m2.bbox[0], m2.bbox[3] - m2.bbox[1]) : 1);
		// facets on a symmetry plane are interior lines of the mirrored model
		return facetSegments(mesh, { ...(seen ? { keep: (b: number) => seen[b] === 1 } : {}), nodes: N, copies: copies(null) ?? [{ sx: 1, sy: 1, sign: 1 }], skipPlanes: mirror?.planes ?? null, tol });
	});

	/** inner edge of the PML of a driven solve (dashed; the PML lies between it and the outer boundary) */
	const pmlBoxes = $derived.by(() => {
		const P = wave?.pml;
		if (!P || !m2 || mode === 'mesh') return [];
		const fmtL = (v: number) => `${fmt(v * lu.f, 4)}`;
		return [{ ...P.inner, label: 'PML', tip: `Perfectly matched layer: between this box and the outer boundary (complex coordinate stretching; the field there is not physical). Inner box x ${fmtL(P.inner.x0)} to ${fmtL(P.inner.x1)}, y ${fmtL(P.inner.y0)} to ${fmtL(P.inner.y1)} ${unitLabel(lu.unit)}` }];
	});

	// ---------------------------------------------------------------- 3D
	// surface of revolution, built in the post worker (audit S2); used only with the mesh it was built from
	let revBuilt = $state.raw<{ mesh: unknown; cut: boolean; surf: RevolvedSurface } | null>(null);
	$effect(() => {
		const m = mesh, cut = cutaway;
		if (!rev || !m) return;
		void s.post.call<'revolve'>({ type: 'revolve', nPhi: 64, cut: cut ? [0, 1.5 * Math.PI] : null }).then((r) => { if (s.mesh === m) revBuilt = { mesh: m, cut, surf: r }; });
	});
	$effect(() => { if (alt3 && !Canvas3D) void import('./Canvas3D.svelte').then((mod) => (Canvas3D = mod.default)); });
	const revSurf = $derived(rev && revBuilt && revBuilt.mesh === mesh ? revBuilt.surf : null);
	$effect(() => {
		if (rev && !Canvas3D) void import('./Canvas3D.svelte').then((mod) => (Canvas3D = mod.default));
		if (!is3d || !mesh || mesh.dim !== 3) { ext = null; return; }
		// results: the surface of the solved cells, so that no fill value is drawn or sets the colour range
		const m = mesh, on = valueOn, q = vs.request;
		if (!Canvas3D) void import('./Canvas3D.svelte').then((mod) => (Canvas3D = mod.default));
		// a view of entities that are not read yet
		if (q === undefined) return;
		void (q ? s.post.call<'scene'>({ type: 'scene', ...q, on }) : s.post.call<'exterior'>({ type: 'exterior', on })).then((r) => {
			if (s.mesh !== m || valueOn !== on || vs.request !== q) return;
			vs.count = 'cells' in r ? { cells: r.cells, total: r.total, error: r.error } : null;
			vs.faint = 'faint' in r ? r.faint : null;
			ext = { mesh: m, on, view: q, pos: r.pos, node: r.node, pair: r.pair, nrm: r.nrm, cell: r.cell, edges: r.edges, features: r.features, c0: r.c0 };
		});
	});
	// ---------------------------------------------------------------- views of the picture (gfx/view-state.svelte.ts)
	const listOn = $derived(((vs.list && barOpen) || !!(picking?.on && picking.listed)) && !rev);
	const listPane = new Panes<'list'>('amp-web-entities', { list: 230 }, { list: 150 });
	$effect(() => { if (picking) picking.aside = listOn ? listPane.size.list + 3 : 0; });
	onMount(() => listPane.restore());
	/** projection chosen by hand; null: as the picture has it */
	let parallelUser = $state<boolean | null>(null);
	const parallel = $derived(parallelUser ?? vs.view?.camera?.projection === 'parallel');
	const box = $derived.by(() => { if (alt3) return aBox && aBox.id === aG?.g.id ? { lo: aBox.c0.map((x, k) => x - aBox!.half[k]!), hi: aBox.c0.map((x, k) => x + aBox!.half[k]!) } : null; if (!mesh) return null; const d = mesh.dim, lo = Array<number>(d).fill(Infinity), hi = Array<number>(d).fill(-Infinity); for (let i = 0; i < mesh.nodes.length; i++) { const v = mesh.nodes[i]!, k = i % d; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v; } return { lo, hi }; });
	const pictureKey = $derived.by(() => { const p = vs.picture; return p ? (p.kind === 'plot' ? `plot ${p.id}` : p.kind) : ''; });
	const camKey = $derived(JSON.stringify(vs.view?.camera ?? null));
	type Vec3 = [number, number, number];
	/** where a camera without a point of its own aims (model coordinates): the middle of the model, or of all its copies */
	const middle = $derived(box?.lo.length === 3 ? ([0, 1, 2].map((k) => (box.lo[k]! + box.hi[k]!) / 2 + (cells?.mid[k] ?? 0)) as Vec3) : null);
	/** the middle a saved view was aimed at; null: it has its own point */
	let aimed: Vec3 | null = null;
	// the copies come with the result, after the view was opened: the camera goes along unless it was moved away
	$effect(() => {
		const to = middle, was = aimed;
		if (!to || !was || to.every((x, k) => x === was[k])) return;
		untrack(() => {
			const l = cameraLook(), c = vs.view?.camera, size = Math.hypot(...box!.hi.map((x, k) => x - box!.lo[k]!));
			aimed = to;
			if (!l) { if (c) goCamera(c); } else if (Math.hypot(...l.at.map((x, k) => x - was[k]!)) < 1e-3 * size) applyCamera({ ...l, at: to });
		});
	});
	function goCamera(c: NonNullable<View['camera']>) {
		if (box?.lo.length !== 3) return;
		const f = c.from ?? 'iso', at = c.at;
		aimed = at ? null : middle;
		applyCamera({ dir: typeof f === 'string' ? presetDirection(f) : [f[0], f[1], f[2]], at: at ? ([0, 1, 2].map((k) => box.lo[k]! + (at[k] ?? 0.5) * (box.hi[k]! - box.lo[k]!)) as Vec3) : middle!, zoom: c.zoom ?? 1 });
	}
	// a picture opens with its camera; going on to one without, the camera is again where it was before
	let camWas = '', camOn = false, freeCam: ReturnType<typeof cameraLook> = null, linkCam = false;
	$effect(() => {
		const key = `${pictureKey}|${camKey}`, m = mesh, ready = (alt3 || is3d) && !rev && !!box;
		// the drawing of a mirrored, revolved or repeated body is another 3D view than that of the model: it opens with the camera again
		if (!m || !ready || (key === camWas && camOn === alt3)) return;
		untrack(() => {
			const c = vs.view?.camera, had = !!camWas && !camWas.endsWith('|null'), moved = camWas.split('|')[0] !== pictureKey;
			camWas = key; camOn = alt3;
			if (moved) parallelUser = null;
			if (linkCam) { linkCam = false; return; }
			if (c && (c.from || c.at || c.zoom)) { if (!had) freeCam = cameraLook(); goCamera(c); }
			else if (had && moved && freeCam) { applyCamera(freeCam); freeCam = null; }
		});
	});
	let c2 = $state.raw<ReturnType<typeof Canvas2D> | undefined>();
	const r3 = (x: number) => Number(x.toFixed(4));
	async function saveCamera() {
		if (!box) return;
		if (box.lo.length === 2) { const q = fullBox && c2?.look(fullBox); if (q) await vs.set({ camera: { at: q.at.map(r3), zoom: r3(q.zoom) } }, 'save camera'); return; }
		const l = cameraLook();
		if (!l) return;
		const name = currentPreset(), part3 = (p: readonly number[]) => p.map((x, k) => { const w = box.hi[k]! - box.lo[k]!; return w > 0 ? r3((x - box.lo[k]!) / w) : 0.5; }), at = part3(l.at), mid = part3(middle ?? l.at);
		await vs.set({ camera: { from: name ?? (l.dir.map(r3) as [number, number, number]), ...(at.some((x, k) => Math.abs(x - mid[k]!) > 1e-3) ? { at } : {}), ...(Math.abs(l.zoom - 1) > 1e-3 ? { zoom: r3(l.zoom) } : {}), ...(parallel ? { projection: 'parallel' as const } : {}) } }, 'save camera');
		parallelUser = null;
	}
	const half = $derived.by((): [number, number, number] => {
		if (revSurf) return revSurf.half;
		if (!mesh || mesh.dim !== 3) return [1, 1, 1];
		const b = bbox3(mesh.nodes), w = (k: number) => (b.hi[k]! - b.lo[k]!) / 2 + (cells ? Math.max(...cells.copies.map((c) => c.off[k]! - cells!.mid[k]!)) : 0);
		// a turned copy reaches as far as the diagonal of its box
		if (cells?.copies[0]?.rot) { const r = Math.hypot((b.hi[0]! - b.lo[0]!) / 2, (b.hi[1]! - b.lo[1]!) / 2), t = (k: number) => r + Math.max(...cells!.copies.map((c) => Math.abs(c.off[k]! - cells!.mid[k]!))); return [t(0), t(1), w(2)]; }
		return [w(0), w(1), w(2)];
	});
	/** model coordinates of the viewer origin: the middle of the cell, or of its copies */
	const origin3 = $derived.by((): [number, number, number] => (revSurf ? revSurf.c0 : ext ? [ext.c0[0] + (cells?.mid[0] ?? 0), ext.c0[1] + (cells?.mid[1] ?? 0), ext.c0[2] + (cells?.mid[2] ?? 0)] : [0, 0, 0]));
	const nodal3 = $derived(is3d && !rev && mesh?.dim === 3 && sol && field && (field.space === 'H1P1' || field.space === 'H1P2') ? field : null);
	/** displacement that deforms the 3D view (gfx/motion.ts: of a driven solid, at the phase of its largest motion) */
	const motion = $derived.by(() => (is3d && mode === 'results' && sol && !gOther ? displacement(sol.fields, field?.step ?? step, field?.name, pair && part === 'inst' ? phaseStatic : undefined, frameOn ? (framePhase ?? 0) : undefined) : null));
	const dispField = $derived(motion?.field ?? null);
	const canAnimate = $derived.by(() => (kinds.length > 0));
	const autoScale = $derived.by(() => {
		if (!dispField || !mesh || !motion) return 0;
		if (seqSpan && seqOn && animFixed && seqSpan.scale > 0) return seqSpan.scale;
		return foldLimit(motionScale(mesh, cellsOf(motion.re), motion.re.data, motion.im?.data ?? null, 3), () => vectorPeak(motion!.re.data, motion!.im?.data ?? null, 3));
	});
	const deformOn = $derived(deformPick && deformPick.of === (g2?.id ?? '') ? deformPick.on : aG ? enabledItems(aG.g).some((i) => i.type === 'deformation') || (!g2 && /^norm?u$/i.test(field?.name.replace(/_(re|im|abs)$/, '') ?? '')) : drawnDeformed(motion?.field ?? null, field, g2 ? !!gv?.deform : null));
	const deform = $derived(dispField && deformOn ? (deformUser ?? (typeof gv?.deform?.scale === 'number' && gv.deform.scale > 0 ? gv.deform.scale : autoScale)) : 0);
	function pct(a: Float32Array): { lo: number; hi: number } {
		const st = Math.max(1, Math.floor(a.length / 40000)), x: number[] = [];
		for (let i = 0; i < a.length; i += st) if (Number.isFinite(a[i]!)) x.push(a[i]!);
		x.sort((p, q) => p - q);
		return { lo: x[Math.floor(0.01 * (x.length - 1))] ?? 0, hi: x[Math.ceil(0.99 * (x.length - 1))] ?? 1 };
	}
	const azimuthal = $derived(sol ? (sol.scalars[`m_${field?.step ?? 0}`]?.value ?? 0) : 0);
	/** slices of a mode without a surface beside them: the range of what they show, once they are there */
	let cutSpan = $state.raw<{ of: string; lo: number; hi: number } | null>(null);
	const cutsOf = $derived(`${g2?.id}|${gBase?.expr}`);
	const view3d = $derived.by(() => {
		if (revSurf) {
			// field and surface must come from the same mesh; otherwise keep the last view (shown3d)
			if (!sol || !field) return null;
			const val = revolvedValues(field.data, azimuthal, comp, revSurf, 1, field.space === 'H1P1');
			let mx = 0;
			for (const v of val) mx = Math.max(mx, Math.abs(v));
			if (mx > 0) for (let i = 0; i < val.length; i++) val[i] = val[i]! / mx;
			let lo = Infinity, hi = -Infinity;
			for (const v of val) { if (v < lo) lo = v; if (v > hi) hi = v; }
			({ lo, hi } = liveRange(lo, hi));
			const mp = mapping(lo, hi);
			const label = `E ${comp < 0 ? 'magnitude' : ['r', 'phi', 'z'][comp]}, azimuthal order m = ${azimuthal}`;
			const note = `normalized: max |.| on the drawn surface = 1 (eigenmode amplitude is arbitrary). Reconstructed from the (r, z) solution: E_r cos(m phi), E_phi sin(m phi), E_z cos(m phi), one partner of an m >= 1 doublet${solNorm ? `. Solver normalization: ${solNorm}` : ''}`;
			return { surface: { pos: revSurf.pos, val, disp: null, nrm: revSurf.nrm } as Drawable, region: false, map: mp, range: mp.range, edges: revSurf.rings, ed: null, edIm: null, nat: { lo, hi }, cb: { ...mp.range, label, unit: '', cm: mp.cm, scale: mp.scale, note } };
		}
		// the exterior must belong to the current mesh (a remesh may be in flight)
		if (!ext || !mesh || ext.mesh !== mesh || ext.on !== valueOn || ext.view !== vs.request) return null;
		const nv = ext.node.length;
		const val = new Float32Array(nv);
		let lo = Infinity, hi = -Infinity, region = false, label = '', unit = '', note = '';
		if (mode === 'geometry' || (mode === 'mesh' && vs.view?.color && vs.view.color !== 'quality') || (mode === 'results' && !(sol && drawable))) {
			for (let i = 0; i < nv; i++) val[i] = mesh.cells.domain[ext.cell[i]!]!;
			region = true;
		} else if (mode === 'mesh') {
			const q = s.quality;
			if (q) for (let i = 0; i < nv; i++) { const v = q[ext.cell[i]!]!; val[i] = v; if (v < lo) lo = v; if (v > hi) hi = v; }
			label = 'cell quality: min mean ratio over the tet split (1 = regular tet)';
			unit = '1';
		} else if (field) {
			val.set(atVerts(field, field.components > 1 ? comp : 0, disp.a, disp.b)!);
			const inside = normed && !gv?.surface && cutSpan?.of === cutsOf ? cutSpan : null;
			({ lo, hi } = inside ?? (rule === 'robust' ? pct(val) : span(val)));
			({ lo, hi } = liveRange(lo, hi));
			label = label3();
			unit = disp.unit;
			note = [disp.note, wave3 ? waveNote : ''].filter(Boolean).join('. ');
		}
		const E = mode === 'mesh' || wire ? ext.edges : vs.without(ext.features), N = mesh.nodes, c0 = ext.c0;
		const edges = new Float32Array(3 * E.length);
		for (let i = 0; i < E.length; i++) for (let k = 0; k < 3; k++) edges[3 * i + k] = N[3 * E[i]! + k]! - c0[k]!;
		let dv: Float32Array | null = null, ed: Float32Array | null = null, edIm: Float32Array | null = null;
		if (wave3On && motion) { ed = atEdges(motion.re, E); if (motion.im) edIm = atEdges(motion.im, E); }
		if (dispField && !(cells && mode !== 'results')) {
			dv = new Float32Array(3 * nv);
			for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) dv[3 * i + k] = dispField.data[3 * ext.node[i]! + k]!;
			ed ??= atEdges(dispField, E);
		}
		if (region) return { surface: { pos: ext.pos, val, disp: dv, nrm: ext.nrm } as Drawable, region, cb: null, map: null, range: { min: 0, max: Math.max(1, domains.length - 1) }, edges, ed, edIm, nat: null };
		const mp = mapping(lo, hi);
		return { surface: { pos: ext.pos, val, disp: dv, nrm: ext.nrm } as Drawable, region, map: mp, range: mp.range, edges, ed, edIm, nat: { lo, hi }, cb: { ...mp.range, label, unit, cm: mp.cm, scale: mp.scale, note } };
	});
	/** values per (cell, node) of a field that jumps between bodies, as the probe reads them (null: the values at the nodes) */
	const perCells = new WeakMap<FieldData, { of: unknown; v: ArrayLike<number> | null }>();
	function perCell3(f: FieldData): ArrayLike<number> | null {
		const m = mesh;
		if (!f.elementNodal || !m || m.dim !== 3) return null;
		let c = perCells.get(f);
		if (c?.of !== m) perCells.set(f, (c = { of: m, v: withPerDomain({ nodes: m.nodes, conn: m.cells.conn, domain: m.cells.domain, nT: m.cells.domain.length, npe: m.cells.conn.length / m.cells.domain.length, dim: 3 }, postField(f)).perCell ?? null }));
		return c.v;
	}
	/** a field as the cuts of the post worker read it: a v + b of component c (-1: the length) */
	const cutField = (f: FieldData, c: number, a: number, b: number): CutField => ({ data: f.data, components: f.components, comp: f.components > 1 ? c : 0, perCell: perCell3(f), p1: f.space === 'H1P1', a, b });
	/** level of division of cuts and moving surfaces: Smoothing r; raw values: none */
	const cutR = $derived(rawField ? 1 : level);
	const span = (a: Float32Array) => { let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return { lo, hi }; };
	const atEdges = (f: FieldData, E: Int32Array) => { const o = new Float32Array(3 * E.length); for (let i = 0; i < E.length; i++) for (let k = 0; k < 3; k++) o[3 * i + k] = f.data[3 * E[i]! + k]!; return o; };
	/** a field at the vertices of the drawn surface: component c (-1: the length), a v + b */
	function atVerts(f: FieldData, c: number, a: number, b: number): Float32Array | null {
		const X = revSurf ?? ext;
		if (!X) return null;
		const nv = X.node.length, val = new Float32Array(nv), nn = f.data.length / f.components, cell = revSurf ? null : ext!.cell, per = cell ? perCell3(f) : null, C = mesh!.cells.conn, npe = C.length / mesh!.cells.domain.length;
		/** at node k of cell e, on its own side of an interface */
		const own = (e: number, k: number) => { let q = npe * e; while (C[q] !== k) q++; return scalarAt({ data: per!, components: f.components } as FieldData, q, c); };
		if (per && cell) { for (let i = 0; i < nv; i++) { const e = cell[i]!; val[i] = a * (f.space !== 'H1P1' || X.pair[2 * i] === X.pair[2 * i + 1] ? own(e, X.node[i]!) : 0.5 * (own(e, X.pair[2 * i]!) + own(e, X.pair[2 * i + 1]!))) + b; } return val; }
		for (let i = 0; i < nv; i++) {
			// mid-edge vertices: the nodal value when the field has one there (P2), else the edge mean (P1)
			const k = X.node[i]!, there = k < nn && (f.space !== 'H1P1' || X.pair[2 * i] === X.pair[2 * i + 1]);
			val[i] = a * (f.space === 'DG0' && cell ? scalarAt(f, cell[i]!, c) : there ? scalarAt(f, k, c) : 0.5 * (scalarAt(f, X.pair[2 * i]!, c) + scalarAt(f, X.pair[2 * i + 1]!, c))) + b;
		}
		return val;
	}
	const liveOn = $derived.by(() => !!live);
	const loadOn = $derived.by(() => liveOn && animKind?.id === 'load');
	/** how the moving value combines its components; unchanged from frame to frame, so the surfaces are not rebuilt */
	const liveMode = $derived.by(() => (wv && live ? drawnAs(wv, live).mode : null));
	/** the drawing needs the complex field: copies with a phase, or motion of a complex solution */
	const wave3On = $derived.by(() => is3d && mode === 'results' && !!wv && (isComplex(wv) || (!rev && !!motion?.im)) && ((animKind?.id === 'harmonic' && liveOn) || !!cells?.phased));
	const wave3 = $derived.by(() => {
		if (!wave3On || !wv || (rev ? !revSurf : !ext || ext.mesh !== mesh || ext.on !== valueOn || ext.view !== vs.request)) return null;
		const W = wv, a = waveA, re = interleave(W.parts.map((p) => atVerts(p.re, p.k, a, 0)))!, im = interleave(W.parts.map((p) => (p.im ? atVerts(p.im, p.k, a, 0) : null)));
		return { re, im, nc: W.parts.length, peak: wavePeak(re, im, W.parts.length, liveMode ?? drawnAs(W, null).mode) };
	});
	/** colour range of a moving or repeated field: symmetric for a signed value, fixed over the period */
	function liveRange(lo: number, hi: number): { lo: number; hi: number } {
		const mo = liveMode ?? (wave3 && wv ? drawnAs(wv, null).mode : null);
		if (mo === 'arg') return { lo: -Math.PI, hi: Math.PI };
		if (wave3 && mo) { const p = wave3.peak * (cells?.amp ?? 1); return mo === 'signed' ? { lo: -p, hi: p } : mo === 'abs' ? { lo, hi: Math.max(hi, cells && cells.amp > 1 ? p : hi) } : { lo: 0, hi: p }; }
		if (liveMode && loadOn) return { lo: Math.min(lo, 0), hi: Math.max(hi, 0) };
		if (liveMode) { const m = Math.max(Math.abs(lo), Math.abs(hi)); return { lo: liveMode === 'signed' ? -m : 0, hi: m }; }
		if (seqSpan && seqOn && animFixed) return { lo: Math.min(lo, seqSpan.lo), hi: Math.max(hi, seqSpan.hi) };
		return { lo, hi };
	}
	const label3 = () => (wv && ((liveOn && !loadOn) || (wv.kind === 'mises' && isComplex(wv))) ? waveLabel(wv) : g2 && gBase ? `${gBase.label ?? said(gBase)}` : pair ? fieldLabel : field!.name);
	/** copies and complex motion of the 3D view (gfx/repeat3d.ts) */
	/** the surface as it is drawn: the length of a vector is that of the interpolated vector, between the nodes too */
	const surface3 = $derived.by((): Drawable | null => {
		const v = shown3d, f = field;
		if (!v || !view3d || wave3 || rev || v.region || mode !== 'results' || !f || f.components < 2 || comp >= 0) return v?.surface ?? null;
		const nc = f.components, d = divideFaces({ ...v.surface, wave: { re: interleave(Array.from({ length: nc }, (_, k) => atVerts(f, k, 1, 0)))!, im: null, nc } }, cutR);
		if (!d.index) return v.surface;
		const U = d.wave!.re, val = Float32Array.from({ length: d.val.length }, (_, i) => { let s = 0; for (let k = 0; k < nc; k++) s += U[nc * i + k]! ** 2; return disp.a * Math.sqrt(s) + disp.b; });
		return { ...d, val, wave: null };
	});
	const repeat3 = $derived.by((): Repeat3D | null => {
		const v = view3d, C = cells;
		if (!v || (!C && !wave3) || (wave3On && !wave3)) return null;
		const inst = new Float32Array(7 * (C?.copies.length ?? 1));
		if (C) C.copies.forEach((c, i) => inst.set([c.off[0]! - C.mid[0]!, c.off[1]! - C.mid[1]!, c.off[2]! - C.mid[2]!, c.re, c.im, c.rot?.[0] ?? 1, c.rot?.[1] ?? 0], 7 * i));
		else inst[3] = inst[5] = 1;
		const M = wave3 && !rev ? motion : null, vec = (f: FieldData | null | undefined) => (f && ext ? interleave([0, 1, 2].map((k) => atVerts(f, k, 1, 0))) : null);
		return { inst, surface: wave3 ? divideFaces({ ...v.surface, disp: M ? vec(M.re) : null, dispIm: M ? vec(M.im) : null, wave: wave3 }, cutR) : surface3!, region: v.region, edges: v.edges, edgeDisp: v.ed, edgeDispIm: v.edIm, cuts: [...gCuts, ...cuts].filter((c) => !c.fixed && (!wave3 || c.wave)), wave: !!wave3 };
	});
	/** where the copies stand, and the part of the complex displacement each one shows at the still instant */
	const copies3 = $derived.by(() => {
		const C = cells;
		if (!is3d || rev || (!C && !wave3On)) return null;
		const [x, y] = wave3On && !liveOn && instant3 ? instant3.csd : [1, 0], L = C ? C.copies.map((c) => ({ off: [c.off[0]! - C.mid[0]!, c.off[1]! - C.mid[1]!, c.off[2]! - C.mid[2]!] as [number, number, number], re: c.re, im: c.im, rot: c.rot })) : [{ off: [0, 0, 0] as [number, number, number], re: 1, im: 0, rot: undefined }];
		return L.map((c) => (wave3On ? { off: c.off, rot: c.rot, a: x * c.re - y * c.im, b: x * c.im + y * c.re, f: { re: c.re, im: c.im } } : { off: c.off, rot: c.rot, a: 1, b: 0, f: { re: 1, im: 0 } }));
	});
	/** a slice of a complex field: the same plane for every component and for both parts of the displacement */
	async function waveSlice(W: Wave, n: [number, number, number], d: number, on: Uint8Array | null): Promise<Drawable> {
		const a = waveA, M = motion, np = W.parts.length, cx = W.parts.some((p) => p.im), zero = { data: new Float64Array(mesh!.nodes.length / 3), components: 1, comp: 0 };
		const fields = [...W.parts.map((p) => cutField(p.re, p.k, a, 0)), ...(cx ? W.parts.map((p) => (p.im ? cutField(p.im, p.k, a, 0) : zero)) : [])];
		const r = await s.post.call<'cut'>({ type: 'slice', normal: n, d, r: cutR, fields, disp: M ? Float64Array.from(M.re.data) : null, dispIm: M?.im ? Float64Array.from(M.im.data) : null, on });
		return { pos: r.pos, index: r.index, val: r.vals[0]!, disp: r.disp, dispIm: r.dispIm, wave: { re: interleave(r.vals.slice(0, np))!, im: cx ? interleave(r.vals.slice(np)) : null, nc: np } };
	}
	/** triples turned about z with a copy of a sector */
	const turnAll = (a: Float32Array, r: [number, number] | undefined): Float32Array => { if (!r) return a; const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) o.set(turnZ(a.subarray(i, i + 3), r), i); return o; };
	/** isosurfaces of a complex field that stands still: each copy has values of its own */
	const ISO_COPIES = 27;
	async function isoCopies(levels: number[], on: Uint8Array | null, now: () => boolean): Promise<Drawable[]> {
		const W = wv, C = copies3, at = instant3, m = mesh, M = motion, out: Drawable[] = [];
		if (!W || !C || !at || !m || C.length > ISO_COPIES) return out;
		// at the nodes, on both sides of an interface where the field jumps
		const np = W.parts.length, per = W.parts.some((p) => perCell3(p.re)), n = per ? m.cells.conn.length : m.nodes.length / 3, a = waveA, P = W.parts.map((p) => ({ k: p.k, re: p.re, im: p.im, cr: perCell3(p.re), ci: p.im && perCell3(p.im) }));
		const read = (f: FieldData | null, own: ArrayLike<number> | null, k: number, i: number) => (!f ? 0 : own ? own[f.components * i + k]! : f.data[f.components * (per ? m.cells.conn[i]! : i) + k]!);
		for (const [copy, c] of C.entries()) {
			// a length is that of the interpolated vector: its components go along
			const nc = at.mode === 'norm' ? np : at.mode === 'abs' ? 2 * np : 1, re: number[] = [], im: number[] = [], data = new Float64Array(nc * n);
			for (let i = 0; i < n; i++) {
				P.forEach((p, k) => { re[k] = read(p.re, p.cr, p.k, i); im[k] = read(p.im, p.ci, p.k, i); });
				if (nc === 1) { data[i] = (at.mode === 'arg' ? 1 : a) * waveValue(re, im, at.mode === 'abs' || at.mode === 'norm' ? 'signed' : at.mode, at.cs, c.f); continue; }
				for (let k = 0; k < np; k++) { const x = c.f.re * re[k]! - c.f.im * im[k]!, y = c.f.re * im[k]! + c.f.im * re[k]!; if (at.mode === 'norm') data[nc * i + k] = a * (at.cs[0] * x - at.cs[1] * y); else { data[nc * i + k] = a * x; data[nc * i + np + k] = a * y; } }
			}
			const field: CutField = { data, components: nc, comp: nc > 1 ? -1 : 0, perCell: per ? data : null, p1: W.parts[0]!.re.space === 'H1P1' };
			const r = await s.post.call<'cut'>({ type: 'iso', field, levels, r: cutR, disp: M ? Float64Array.from(M.re.data, (x, i) => c.a * x - c.b * (M.im?.data[i] ?? 0)) : null, on });
			if (!now()) return [];
			const Q = turnAll(r.pos, c.rot);
			out.push({ pos: Q.map((x, i) => x + c.off[i % 3]!), index: r.index, val: r.vals[0]!, disp: r.disp && turnAll(r.disp, c.rot), fixed: true, copy });
		}
		return out;
	}
	/** overlays of the view, and the arrows of a 3D plot group */
	const layers3 = $derived.by(() => (vs.layers || gArrows ? { ...vs.layers, arrows: gArrows } : null));
	const instant3 = $derived.by((): Instant3D | null => {
		if (!wv || !wave3On) return null;
		const as = drawnAs(wv, hold), t = live ? phase + wv.phase0 : (motion?.phase ?? 0);
		return { mode: as.mode, cs: as.cs, csd: [Math.cos(t), Math.sin(t)] };
	});
	// keep the last complete 3D view while a remesh is in flight: unmounting the canvas would recreate the WebGL
	// context (setSize + context loss measured at 100-400 ms per drag step; audit S6)
	let last3d: NonNullable<typeof view3d> | null = null;
	const shown3d = $derived.by(() => {
		const v = view3d;
		if (v) last3d = v;
		return v ?? (is3d ? last3d : null);
	});
	const isoNo = $derived(!wave3On ? '' : liveOn ? 'Isosurfaces are drawn for a field that stands still' : (copies3?.length ?? 0) > ISO_COPIES ? `Isosurfaces are drawn for up to ${ISO_COPIES} copies with a phase` : '');
	const clip3 = $derived.by(() => {
		if (!clipOn || !mesh || !is3d) return null;
		if (revSurf) { const n: [number, number, number] = [0, 0, 0]; n[clipAxis] = 1; return { n, d: (2 * clipFrac - 1) * revSurf.half[clipAxis]! }; }
		const n: [number, number, number] = [0, 0, 0];
		n[clipAxis] = 1;
		return { n, d: (2 * clipFrac - 1) * half[clipAxis]! };
	});
	/** the outer surface is drawn; else only slices and isosurfaces are, and a click reads those */
	const surfOn = $derived(mode !== 'results' || ((!g3 || !!gv?.surface || !gBase) && (!(sliceOn || (isoOn && !isoNo)) || clipOn)));
	$effect(() => {
		const f = nodal3, m = mesh, on = cutOn, t = ++qTok;
		if (!f || !m || (!sliceOn && !isoOn) || mode !== 'results') { cuts = []; return; }
		const own = cutField(f, comp, disp.a, disp.b), draw = (r: { pos: Float32Array; index: Uint32Array; vals: Float32Array[]; disp: Float32Array | null }): Drawable => ({ pos: r.pos, index: r.index, val: r.vals[0]!, disp: r.disp });
		const dsp = dispField ? Float64Array.from(dispField.data) : null;
		const b = bbox3(m.nodes);
		const jobs: Promise<Drawable>[] = [], W = wave3On ? wv : null;
		let more: Promise<Drawable[]> = Promise.resolve([]);
		if (sliceOn) {
			const n: [number, number, number] = [0, 0, 0];
			n[sliceAxis] = 1;
			const d = b.lo[sliceAxis]! + sliceFrac * (b.hi[sliceAxis]! - b.lo[sliceAxis]!);
			jobs.push(W ? waveSlice(W, n, d, on) : s.post.call<'cut'>({ type: 'slice', normal: n, d, r: cutR, fields: [own], disp: dsp, on }).then(draw));
		}
		if (isoOn && !isoNo && view3d?.cb) {
			const { min, max } = view3d.cb;
			const levels = Array.from({ length: isoN }, (_, i) => min + ((i + 1) * (max - min)) / (isoN + 1));
			if (W) more = isoCopies(levels, on, () => t === qTok);
			else jobs.push(s.post.call<'cut'>({ type: 'iso', field: own, levels, r: cutR, disp: dsp, on }).then(draw));
		}
		void Promise.all([Promise.all(jobs), more]).then(([d, e]) => { if (s.mesh === m && t === qTok) cuts = [...d, ...e]; });
	});

	// slices, isosurfaces and arrows of a 3D plot group, each with its own expression; one colour scale: that of the first
	let gCuts = $state.raw<Drawable[]>([]), gArrows = $state.raw<Shape | null>(null), gInfo = $state.raw<string[]>([]), gCutErr = $state.raw<string[]>([]);
	/** cells of the bodies the view shows, with values */
	const cutOn = $derived.by((): Uint8Array | null => { const d = vs.shown?.dom, on = valueOn, m = mesh; return !d || !m || !d.includes(0) ? on : Uint8Array.from(m.cells.domain, (k, e) => (d[k] && (!on || on[e]) ? 1 : 0)); });
	let cTok = 0, qTok = 0;
	/** slices, isosurfaces and arrows of the drawn instant are on their way */
	let cutBusy = $state(false);
	/** range of another quantity over the frames of a running period */
	let cutSpans = { of: '', by: new Map<string, { lo: number; hi: number }>() };
	$effect(() => {
		const g = gFlat, m = mesh, so = sol, on = cutOn, base = nodal3, D = dispField, data = s.model.data, st = typeof reqStep === 'number' ? (field?.step ?? reqStep) : reqStep;
		const W = wave3On ? wv : null, moving = !!W && liveOn, C = W && !moving ? copies3 : null, at0 = W && !moving ? instant3 : null, M = W ? motion : null, now = frameOn ? framePhase : null, shape = eigen, of0 = gKey0;
		const items = g3 && g && m && so && mode === 'results' && gDsType === 'solution' && !rev ? enabledItems(g).filter((i) => ['slice', 'isosurface', 'arrow'].includes(i.type)) : [];
		// the colours are needed for levels and for a second quantity; the range of plain slices comes from the slices
		const cb0 = items.some((i) => i.type === 'isosurface' || i.expr !== gBase?.expr) ? (shown3d?.cb ?? null) : null, nk = normed ? disp.a : 1, own1 = normed && !gv?.surface ? cutsOf : '', robust = rule === 'robust';
		const t = ++cTok;
		if (!items.length || !m || !so) { if (untrack(() => gCuts.length)) gCuts = []; gArrows = null; gInfo = []; gCutErr = []; cutBusy = false; return; }
		cutBusy = true;
		const a = disp.a, b = disp.b, R = cutR, c = comp, info: string[] = [], errs: string[] = [], sc = scopeOf(s.activeParams ?? new Map());
		const si = (q: unknown): number => { try { const r = resolveQuantity(q as never, sc); return r.na ? NaN : r.si; } catch { return NaN; } };
		void (async () => {
			const run = await runOf(s), cutsOut: Drawable[] = [], dsp = D ? Float64Array.from(D.data) : null;
			let arrows: Shape | null = null;
			const seen: Float32Array[] = [];
			for (const it of items) {
				const key = `${it.id}`;
				if (it.type === 'arrow') {
					const q = /^([A-Za-z_]\w*)\.([A-Za-z_]\w*)$/.exec(String(it.expr).trim()), f = q ? pickStep(so.fields.filter((x) => x.name === q[2] && (x.physics === undefined || x.physics === q[1])), field?.step ?? step).field : null;
					if (!f || f.components !== 3 || f.space === 'DG0') { info.push(`${key}: arrows need a vector with values at the nodes`); continue; }
					if (moving) { info.push(`${key}: arrows are drawn for a field that stands still`); continue; }
					const at = spreadNodes(m, on).filter((i) => i < f.data.length / 3), bb = bbox3(m.nodes), len = Math.max(...bb.hi.map((x, k) => x - bb.lo[k]!)) / 9;
					let S: { max: number };
					if (C && at0) {
						// each copy at its own phase of the complex vector, all to one scale
						const im = /_re$/.test(f.name) ? so.fields.find((x) => x.name === f.name.replace(/_re$/, '_im') && x.physics === f.physics && (x.step ?? 0) === (f.step ?? 0)) : undefined, cs = M && f.unit === 'm' ? at0.csd : at0.cs;
						const V = C.map((c) => { const p = cs[0] * c.f.re - cs[1] * c.f.im, q = cs[0] * c.f.im + cs[1] * c.f.re; return Float64Array.from(f.data, (x, i) => p * x - q * (im?.data[i] ?? 0)); });
						const max = Math.max(0, ...V.map((v) => { let q = 0; for (const i of at) q = Math.max(q, Math.hypot(v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!)); return q; }));
						const parts = V.map((v, k) => { const c = C[k]!, A = arrowShape(m, at, v, c.rot ? bb.c : bb.c.map((x, j) => x - c.off[j]!), len, max), re = M ? moveOf(A.node, M.re) : null, i2 = M?.im ? moveOf(A.node, M.im) : null; const u = re ? re.map((x, i) => c.a * x - c.b * (i2?.[i] ?? 0)) : new Float32Array(A.pos.length); return { pos: c.rot ? turnAll(A.pos, c.rot).map((x, i) => x + c.off[i % 3]!) : A.pos, disp: turnAll(u, c.rot) }; });
						const join = (L: Float32Array[]) => { const o = new Float32Array(L.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of L) { o.set(x, k); k += x.length; } return o; };
						arrows = { pos: join(parts.map((p) => p.pos)), disp: join(parts.map((p) => p.disp)), once: true };
						S = { max };
					} else if (now !== null) { const V = vectorAt(so.fields, f, now, shape && f.step !== undefined), A = arrowShape(m, at, V.data, bb.c, len, V.peak); arrows = { pos: A.pos, disp: D ? moveOf(A.node, D) : null }; S = A; }
					else { const A = arrowShape(m, at, f.data, bb.c, len); arrows = { pos: A.pos, disp: D ? moveOf(A.node, D) : null }; S = A; }
					info.push(`${it.label ?? said(it)}: longest arrow ${fmt(S.max)} ${unitLabel(f.unit)}`);
					continue;
				}
				if (W) {
					// copies with a phase, or motion: the complex field behind the colours
					if (!gBase || it.expr !== gBase.expr) { info.push(`${key}: with copies at a phase or motion, only ${gBase ? said(gBase) : 'the colour field'} is cut`); continue; }
					if (it.type === 'slice') { const n0 = normalOf(it.normal); if (n0) for (const q of (it.at as unknown[]) ?? []) { const d = si(q); if (Number.isFinite(d)) cutsOut.push(await waveSlice(W, n0, d, on)); } continue; }
					if (isoNo) { info.push(`${key}: ${isoNo}`); continue; }
					cutsOut.push(...(await isoCopies(levelsOf(it as unknown as Record<string, unknown>, cb0 ?? { min: 0, max: 1 }, valueScale, si), on, () => t === cTok)));
					continue;
				}
				const planes: Array<[[number, number, number], number]> = [], n0 = it.type === 'slice' ? normalOf(it.normal) : null, scalar = (data: Float64Array): CutField => ({ data, components: 1, comp: 0 });
				if (n0) for (const q of (it.at as unknown[]) ?? []) { const d = si(q); if (Number.isFinite(d)) planes.push([n0, d]); }
				const of = !gBase || it.expr === gBase.expr ? {} : { of: { expr: String(it.expr), ...(it.unit ? { unit: String(it.unit) } : {}) } };
				const isField = !!(base && gBase && it.expr === gBase.expr && gRef), same = !gBase || it.expr === gBase.expr;
				const ask = (at: CellPoints | 'cells' | undefined, phase: number | null) => resultsClient(s.post).nodalValues(data, String(it.expr), run!, { ...(it.unit ? { unit: it.unit } : {}), ...(st !== undefined ? { step: st } : {}), ...(g!.data ? { dataset: String(g!.data) } : {}), ...(at ? { at } : {}), ...(phase !== null ? { phase } : {}) });
				const read = atInstant(ask, now, same);
				/** the field itself, or an expression at the nodes: for the levels of an isosurface and the range of another quantity */
				let own: CutField | null = isField ? cutField(base!, c, a, b) : null, unit = isField ? disp.unit : '', lo = Infinity, hi = -Infinity;
				if (!own && run && (it.type !== 'slice' || !same)) {
					const nv = await read();
					if (nv.error || !nv.values) { errs.push(`${key}: ${nv.error ?? 'no values'}`); continue; }
					unit = nv.unit;
					for (const x of nv.values) if (Number.isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; }
					if (now !== null && !same) {
						if (cutSpans.of !== of0) cutSpans = { of: of0, by: new Map() };
						const w = cutSpans.by.get(key);
						if (w) { lo = Math.min(lo, w.lo); hi = Math.max(hi, w.hi); }
						cutSpans.by.set(key, { lo, hi });
					}
					own = { ...scalar(nv.values), ...(same ? { a: nk } : {}) };
					if (it.type !== 'slice' && !nv.continuous) {
						// an expression that jumps between cells: its values at the nodes of every cell
						const v = await read('cells');
						if (v.values) own = { ...own, perCell: v.values };
					}
				}
				if (t !== cTok || (!own && !run)) continue;
				// another quantity runs over the same colours with its own range
				const shift = (x: number) => (same || !cb0 || !(hi > lo) ? x : cb0.min + ((x - lo) / (hi - lo)) * (cb0.max - cb0.min));
				if (!same) info.push(`${it.label ?? said(it)}: ${fmt(lo)} to ${fmt(hi)} ${unitLabel(unit)} over the same colours`);
				if (it.type === 'slice') for (const [normal, d] of planes) {
					let r = await s.post.call<'cut'>({ type: 'slice', normal, d, r: R, fields: isField ? [own!] : [], disp: dsp, on, where: !isField });
					let val = r.vals[0];
					if (!val) {
						// an expression: evaluated at the drawn points, each in its own cell
						const v = await onCut(r.at!, read);
						if ('error' in v) { errs.push(`${key}: ${v.error}`); break; }
						if ('nodes' in v) {
							if (!info.includes(`${key}: ${v.note}`)) info.push(`${key}: ${v.note}`);
							r = await s.post.call<'cut'>({ type: 'slice', normal, d, r: R, fields: [{ ...scalar(v.nodes), ...(same ? { a: nk } : {}) }], disp: dsp, on });
							val = r.vals[0]!;
						} else val = Float32Array.from(v.points, (x) => (same ? nk * x : x));
					}
					if (same) seen.push(val);
					cutsOut.push({ pos: r.pos, index: r.index, val: same ? val : val.map(shift), disp: r.disp, ...of });
				} else {
					const levels = levelsOf(it as unknown as Record<string, unknown>, same && cb0 ? cb0 : { min: lo, max: hi }, !same ? displayScale(unit || undefined) : isField ? valueScale : { a: nk * valueScale.a, b: valueScale.b }, si), r = await s.post.call<'cut'>({ type: 'iso', field: own!, levels, r: R, disp: dsp, on });
					cutsOut.push({ pos: r.pos, index: r.index, val: same ? r.vals[0]! : r.vals[0]!.map(shift), disp: r.disp, ...of });
				}
			}
			if (t !== cTok || s.mesh !== m) return;
			gCuts = cutsOut; gArrows = arrows; gInfo = info; gCutErr = errs; cutBusy = false;
			if (own1 && seen.length) { const v = Float32Array.from(seen.flatMap((x) => [...x])), r = robust ? pct(v) : span(v), w = untrack(() => cutSpan); if (r.hi >= r.lo && (w?.of !== own1 || w.lo !== r.lo || w.hi !== r.hi)) cutSpan = { of: own1, ...r }; }
		})().catch((e: unknown) => { if (t === cTok) { cutBusy = false; gErr = e instanceof Error ? e.message : String(e); } });
	});
	const normalOf = (v: unknown): [number, number, number] | null => { const n = v === 'x' ? [1, 0, 0] : v === 'y' ? [0, 1, 0] : v === 'z' ? [0, 0, 1] : siVector(v), l = n ? Math.hypot(...n) : 0; return n && l > 0 ? [n[0]! / l, n[1]! / l, n[2]! / l] : null; };
	/** levels of an isosurface item in the drawn unit: its values, or evenly between the ends */
	function levelsOf(it: Record<string, unknown>, r: { min: number; max: number }, k: { a: number; b: number }, si: (q: unknown) => number): number[] {
		const L = it.levels as { count?: number; values?: unknown[] } | undefined, N = L?.count ?? 5;
		return Array.isArray(L?.values) ? L.values.map((q) => k.a * si(q) + k.b).filter(Number.isFinite) : Array.from({ length: N }, (_, i) => r.min + ((i + 1) * (r.max - r.min)) / (N + 1));
	}
	const moveOf = (node: Int32Array, f: FieldData) => { const o = new Float32Array(3 * node.length); for (let i = 0; i < node.length; i++) for (let k = 0; k < 3; k++) o[3 * i + k] = f.data[3 * node[i]! + k]!; return o; };

	// eigen solutions open on their first non-zero mode, or the spec's plot result step
	let solSeen: unknown = null;
	$effect(() => {
		if (sol && sol !== solSeen) {
			const first = solSeen === null;
			solSeen = sol;
			if (!first && untrack(() => step) < (sol.steps?.values.length ?? 0)) return;
			// a link's step wins once, on the first solution (view state in the link)
			if (first && linkStep !== null && linkStep < (sol.steps?.values.length ?? 1)) { step = linkStep; linkStep = null; }
			else {
				const v = sol.steps?.kind === 'eigen' ? sol.steps.values : null;
				const ps = plotResult?.step ?? plotStep(plotResult?.steps, sol).step;
				// leaky modes: the guided one (lowest loss) instead of the first of the search, unless the plot names a step
				const loss = v ? Array.from(v, (_, i) => sol.scalars[`lossDbPerM_${i}`]?.value ?? NaN) : [];
				const low = loss.some((x) => x > 0) ? loss.reduce((m, x, i) => (x < loss[m]! || Number.isNaN(loss[m]!) ? i : m), 0) : null;
				const want = ps === 'last' ? (sol.steps?.values.length ?? 1) - 1 : (ps ?? low ?? (v ? v.findIndex((x) => x > 0) : 0));
				step = want > 0 ? want : 0;
				if (ownSteps.length && !ownSteps.includes(step)) step = ownSteps[0]!;
			}
			// a complex field opens on the part the spec's plot names (`<u>_abs` -> |.|), unless the user chose one
			if (!partUser) {
				const e = storedName(plotResult?.expr ?? '', sol.fields, step);
				part = /_abs$/.test(e) ? 'abs' : /_im$/.test(e) ? 'im' : 're';
			}
		}
	});
	$effect(() => { stepDrawn = g2 && gBase && sol?.steps ? (typeof reqStep === 'number' ? reqStep : (field?.step ?? null)) : null; });
	// quick view (no plot group for this study): the step asked for from a table moves the toolbar step
	$effect(() => { if (stepPick !== null && sol && !(g2 && gBase)) step = stepPick; });

	// ---------------------------------------------------------------- the step chosen in the toolbar or by its keys
	/** chosen, not yet drawn: it waits for the picture before it, and a newer choice takes its place */
	let stepWanted = $state<number | null>(null);
	const stepAsked = $derived(stepWanted ?? stepNow);
	function putStep(k: number) {
		stepWanted = null;
		if (!stepsHere.includes(k)) return;
		// a period goes on at the new step; a run over steps or values ends
		if (seqOn && !frameOn) endAnim();
		const saved = !!(g2 && gBase);
		if (!saved) { step = k; if (animOn) stepHome = k; }
		if (frameOn && saved && k !== stepNow) { seqTok++; reading = -1; seqSpan = null; goOn.change(); carryOn = true; }
		onstep?.(saved && k === stepOwn ? null : k, saved);
	}
	$effect(() => {
		const k = stepWanted;
		if (k === null) return;
		if (settled || stepErr || gErr || aErrs.length) { untrack(() => putStep(k)); return; }
		const t = setTimeout(() => putStep(k), 2000);
		return () => clearTimeout(t);
	});
	$effect(() => { void animOf; untrack(() => (stepWanted = null)); });
	function saveShownStep() {
		const g = g2, b = gBase, k = stepNow, st = sol?.steps;
		if (g && b) void s.model.edit((d) => saveStep(d, g.id, k, st, [b.id]), `save ${word.toLowerCase()} ${k + 1} in ${g.id}`).then(() => onstep?.(null, true));
	}
	/** the setting of the plot behind a locked control */
	function toSetting(key: string) {
		const g = g2;
		if (!g) return;
		const at = `/results/plots/${((s.model.data as { results?: { plots?: Array<{ id?: unknown }> } } | null)?.results?.plots ?? []).findIndex((x) => x?.id === g.id)}`;
		const it = key === 'contour' ? gv?.contour : gBase, j = it ? g.items.findIndex((x) => x.id === it.id) : -1;
		onsetting?.(j < 0 ? at : `${at}/items/${j}`, j < 0 ? '+' : key === 'contour' ? 'levels' : key);
	}

	// ---------------------------------------------------------------- view state in the link (gfx/view-link.ts)
	let linkStep: number | null = null;
	function applyView(v: ViewState) {
		if (v.mode) mode = v.mode;
		if (v.field) fieldKey = v.field;
		if (v.part) { part = v.part; partUser = true; }
		// the link's component belongs to the link's field (or the shown one; '' = the first field drawn)
		if (v.comp !== undefined) { compUser = v.comp; compEntry = v.field ? (names.length ? entryOf(v.field) : '') : entryKey; }
		if (v.step !== undefined) linkStep = v.step;
		if (v.phase !== undefined) phase = v.phase;
		if (v.anim) linkAnim = { id: v.anim, plot: v.plot ?? null, ...(v.phase !== undefined ? { phase: v.phase } : {}) };
		if (v.cm) cmPick = v.cm;
		if (v.reverse !== undefined) cmRev = v.reverse;
		if (v.rule) ruleUser = v.rule;
		if (v.log !== undefined) scalePick = v.log ? 'log' : 'linear';
		if (v.axes) axes = v.axes;
		if (v.cells) arrUser = { on: v.cells.counts.length > 0, counts: v.cells.counts.length ? v.cells.counts : [1], phase: v.cells.phase };
		if (v.cam) { linkCam = true; applyCamera(v.cam); }
		if (v.plot) onplot?.(v.plot);
	}
	/** the animation of the link starts once, when the first solution is drawn; it stands still for those who asked for less motion */
	let linkAnim = $state.raw<{ id: string; plot: string | null; phase?: number } | null>(null);
	$effect(() => {
		const a = linkAnim;
		if (!a || mode !== 'results' || !sol || s.status !== 'solved') return;
		// something else was opened before the solve
		if ((g2?.id ?? null) !== a.plot) { linkAnim = null; return; }
		if (!settled || !kinds.some((k) => k.id === a.id)) return;
		untrack(() => {
			// the solve that it waited for does not end it
			linkAnim = null; animPick = a.id; animWas = animOf;
			playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
			startAnim();
			if (a.phase !== undefined) phase = a.phase;
		});
	});
	function viewState(): ViewState {
		const cam = (alt ? alt3 : is3d) ? cameraPose() : null;
		return {
			mode, ...(g2 && mode === 'results' ? { plot: g2.id } : {}), ...(fieldKey || entryKey ? { field: fieldKey || entryKey } : {}), ...(pair ? { part } : {}), ...(compUser !== -1 ? { comp: compUser } : {}),
			...(ownSteps.length > 1 ? { step } : {}), ...(pair && part === 'inst' ? { phase: wrapPhase(phase) } : {}), ...(animOn && animKind ? { anim: animKind.id } : {}), ...(cmPick !== 'auto' ? { cm: cmPick } : {}),
			...(cmRev ? { reverse: true } : {}), ...(ruleUser !== 'full' ? { rule: ruleUser } : {}), ...(scalePick === 'log' ? { log: true } : {}),
			...(axes !== (compact ? 'scale' : 'axes') ? { axes } : {}), ...(arrUser ? { cells: { counts: arrUser.on ? arrUser.counts : [], phase: arrUser.phase } } : {}), ...(cam ? { cam } : {})
		};
	}
	// agent probe and quick-view tools (lane E7 request R1): this view's probe table, a probe at a point, the quick view
	$effect(() => {
		if (!probes) return;
		const P = probes;
		return registerViewHooks({
			probes: P,
			probeAt: async (p) => {
				if (mode !== 'results') return { row: null, message: 'switch to the results view first' };
				if (!sol || !field || !drawable) return { row: null, message: 'no field is drawn' };
				const n0 = P.rows.length;
				if (m2) await pick2d({ x: p[0], y: p[1] });
				else return { row: null, message: '3D probe at a point: not wired (needs probe3d at p with any ray direction)' };
				return P.rows.length > n0 ? { row: P.rows.at(-1)! } : { row: null, message: 'the solution changed while probing' };
			},
			quick: () => { const q = mode === 'results' && sol && exprName ? quickNow(logNow()) : null; return q && { ...q, deformed: !!dispField && deformOn }; },
			quickView: (): QuickViewInfo | null => (mode !== 'results' || !sol || !names.length) ? null : {
				field: field ? (pair ? entryKey : keyOf(field)) : null, fields: [...cx.entries],
				component: field && field.components > 1 ? boundComponent(compUser, field.components) : null,
				components: field && field.components > 1 ? Array.from({ length: field.components }, (_, i) => (field!.name === 'E_rphiz' ? ['r', 'phi', 'z'][i]! : String(i))) : [],
				colormap: cmPick, colormaps: [...COLORMAPS], range: ruleUser === 'robust' ? 'p1-99' : 'full',
				log: scalePick === 'log', logAvailable: !!map?.logOk, contours: contoursUser, wire: wireUser, plotGroup: grp?.id ?? null
			},
			setQuickView: (q: QuickViewPatch) => {
				if (q.field !== undefined && !names.includes(q.field) && !cx.entries.includes(q.field)) return { ok: false, message: `no field ${q.field}` };
				if (q.colormap !== undefined && q.colormap !== 'auto' && !(COLORMAPS as readonly string[]).includes(q.colormap)) return { ok: false, message: `no colormap ${q.colormap}` };
				// the component is checked against the field it will apply to (the requested one, else the shown one)
				const target = q.field !== undefined ? entryOf(q.field) : entryKey;
				if (q.component !== undefined) {
					const why = componentProblem(q.component, componentsOf(target), target);
					if (why) return { ok: false, message: why };
				}
				if (q.field !== undefined) fieldKey = q.field;
				if (q.component !== undefined) { compUser = q.component; compEntry = target; }
				if (q.colormap !== undefined) cmPick = q.colormap as 'auto' | ColormapName;
				if (q.range !== undefined) ruleUser = q.range === 'p1-99' ? 'robust' : 'full';
				if (q.log !== undefined) scalePick = q.log ? 'log' : 'linear';
				if (q.contours !== undefined) contoursUser = q.contours;
				if (q.wire !== undefined) wireUser = q.wire;
				return { ok: true, ...(grp ? { message: `plot group ${grp.id} is drawn; the quick view applies after returning to it` } : {}) };
			}
		});
	});
	onMount(() => {
		const code = typeof location !== 'undefined' ? viewCodeOf(location.hash) : null;
		if (code) applyView(decodeView(code));
		return registerViewState(viewState);
	});

	onMount(() => {
		let raf = 0, last = performance.now();
		const tick = (t: number) => {
			raf = requestAnimationFrame(tick);
			if (s.status === 'solving') now = t;
			if (playing && !animOn) startAnim();
			if (!playing || !animOn || seqOn || saving >= 0) { last = t; return; }
			const dt = (t - last) / 1000;
			last = t;
			phase = (phase + dt * 2 * Math.PI * 0.5 * animSpeed) % (2 * Math.PI);
		};
		raf = requestAnimationFrame(tick);
		const key = (e: KeyboardEvent) => {
			const by = stepKey(e);
			if (by) {
				const k = !stepKeys || e.defaultPrevented || mode !== 'results' || keyIsTaken(e.target) ? null : nextStep(stepsHere, stepAsked, by);
				if (k !== null && stepsHere.length > 1) { e.preventDefault(); stepWanted = k; }
				return;
			}
			const t = e.target as HTMLElement | null;
			if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
			if (e.metaKey || e.ctrlKey || e.altKey) return;
			const k = e.key.toLowerCase();
			// a selection is being filled: a letter typed beside its box is no command for the picture
			if (picking?.on && /^[a-z]$/.test(k)) return;
			if (tools && mode === 'geometry' && !drawNo && (k === 'l' || k === 'b' || k === 'c')) startDraw(k === 'l' ? 'line' : k === 'b' ? 'rect' : 'circle');
			else if (k === 'g') mode = 'geometry';
			else if (k === 'm') mode = 'mesh';
			else if (k === 'r') mode = 'results';
			else if (k === 'w') wireUser = !wireUser;
			else if (k === 'f') fit++;
			else if (tools && !rev && k >= '1' && k <= '4') { const l = (['dom', 'bnd', mesh?.dim === 2 ? 'bnd' : 'edg', 'pnt'] as const)[Number(k) - 1]!; if (vs.levels.includes(l)) onlevel(l); }
			else if (tools && !rev && k === 'h') vs.hide();
			else if (tools && !rev && k === 'o') vs.only();
			else if (tools && !rev && k === 'a') vs.all();
			else if (tools && !rev && k === 'i') vs.invert();
			else if (picking?.on && (k === 'escape' || (k === 'enter' && t?.tagName !== 'BUTTON'))) picking.stop();
			else if (barOpen && k === 'escape') { vs.boxing = false; vs.select([]); }
			else if (k === ' ' && canAnimate) { e.preventDefault(); togglePlay(); }
		};
		window.addEventListener('keydown', key);
		return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', key); };
	});

	// ---------------------------------------------------------------- array of the periodic cell (gfx/cells.ts)
	const periods = $derived.by(() => (mesh && isPeriodic(s.model.data, s.solvedStudy) ? cellPeriods(s.model.data, mesh) : []));
	/** SI vector of a model value (params resolved), or null */
	const siVector = (v: unknown): number[] | null => {
		try {
			const sc = scopeOf(s.activeParams ?? new Map()), one = (q: unknown) => { const r = resolveQuantity(q as never, sc); return r.na ? NaN : r.si; };
			const w = Array.isArray(v) ? v.map(one) : v && typeof v === 'object' && Array.isArray((v as { value?: unknown }).value) ? (v as { value: number[]; unit: string }).value.map((x) => one({ value: x, unit: (v as { unit: string }).unit })) : null;
			return w && w.every(Number.isFinite) ? w : null;
		} catch { return null; }
	};
	/** array dataset that applies: of the drawn group, else (quick view) of the first plot that reads one */
	const arrNode = $derived.by(() => (g2 ? (datasets.find((x) => x.id === g2.data && x.type === 'array') ?? null) : (datasets.find((x) => x.type === 'array' && x.enabled !== false && !derivedSet(s.model.data, x as never) && resultsOf(s.model.data).plots.some((p) => p.data === x.id && p.enabled !== false)) ?? null)));
	const arrModel = $derived.by(() => {
		const d = arrNode;
		if (!d) return null;
		const off = Array.isArray(d.offsets) ? d.offsets.map(siVector) : null, k = d.phase !== undefined && typeof d.phase !== 'string' ? siVector(d.phase) : null;
		return { copies: Array.isArray(d.copies) ? d.copies.map(Number) : [], phase: (k ? 'stated' : d.phase === 'off' ? 'off' : 'floquet') as ArrayPhase, k, offsets: off?.every((x) => x) ? (off as number[][]) : null };
	});
	const dirs = $derived(arrModel?.offsets?.length ?? periods.length);
	const arrDefault = $derived(Array.from({ length: dirs }, (_, i) => (arrModel?.copies[i] && arrModel.copies[i]! > 1 ? arrModel.copies[i]! : periods[i]?.turn ? periods[i]!.turn!.sectors : dirs === 1 ? 5 : 3)));
	// the mesh view opens on the one cell that is meshed; copies there only when asked for on the plot
	const arrAsk = $derived(!dirs || (arrUser ? !arrUser.on : !arrModel || mode === 'mesh') ? null : { copies: arrUser?.counts ?? arrModel!.copies, phase: arrUser?.phase ?? arrModel!.phase, k: arrModel?.k ?? null, offsets: arrModel?.offsets ?? null });
	const arrBuilt = $derived.by((): Cells | { error: string } | null => {
		if (!arrAsk || !mesh || rev || alt) return null;
		// copies that overlap on this mesh are listed under Messages and not drawn
		const no = arrNode && arrAsk.offsets ? s.issues.find((i) => i.code === 'dataset_mesh' && i.pointer === `/results/datasets/${datasets.indexOf(arrNode)}`) : undefined;
		if (no) return { error: no.message };
		const res = mode === 'results' && sol && field && drawable;
		return arrayCells(arrAsk, periods, mesh, res ? sol : null, res ? field : null, res ? wv : null, comp);
	});
	const cells = $derived(arrBuilt && 'copies' in arrBuilt ? arrBuilt : null);
	const arrErr = $derived(arrBuilt && 'error' in arrBuilt ? `Array not drawn: ${arrBuilt.error}` : '');

	// ---------------------------------------------------------------- the complex solution behind the plot (gfx/wave.ts)
	/** the parts of a formula that is linear in the fields, at the nodes */
	const formulaWave = $derived.by((): Wave | null => (gMove?.key === gKey0 && gMove.motion.kind === 'linear' && gNodal?.key === gKey ? waveOfFormula(gMove.motion, gNodal.f, gMove.label) : null));
	const wv = $derived.by((): Wave | null => (!field || !sol || mode !== 'results' || !drawable ? null : pair && !g2 ? waveOfPair(pair, part, field.components > 1 ? comp : 0) : g2 && !gRef ? (waveOfLength(String(gBase?.expr ?? ''), sol.fields, field.step ?? step, eigen, sol.steps?.values.length ?? 0) ?? formulaWave) : waveOf(sol.fields, field, field.components > 1 ? comp : 0, eigen || linearLoad)));
	/** stored values (SI) to drawn ones: those of an expression come in its unit, the vector behind it does not */
	const waveA = $derived(ownDisp.a * (g2 && !gRef && gNodal && !alt ? valueScale.a : 1));
	/** the instant that is drawn, while an animation is open */
	const live = $derived.by(() => (animOn && animKind?.id === 'harmonic' ? { phase: framePhase ?? phase } : animOn && animKind?.id === 'load' ? { load: (1 - Math.cos(phase)) / 2 } : null));
	/** still value of the part Re(u e^(j phi)) chosen by hand */
	const hold = $derived(live ?? (part === 'inst' && pair && !g2 ? { phase } : null));
	const waveOn = $derived(!!wv && (!!live || (!!cells?.phased && isComplex(wv))));
	const wkey = $derived(waveOn && wv && m2 ? `${m2.nT}:${sol?.run.startedAt}:${s.datasetKey}:${wv.parts.map((p) => `${keyOf(p.re)}.${p.k}`).join(',')}:${wv.parts[0]!.re.step ?? 0}:${lv}:${waveA}:${rawField}${wv === formulaWave ? `:${gKey0}` : ''}` : '');
	let wlat = $state.raw<{ key: string; re: Float32Array; im: Float32Array | null; nc: number; peaks: Map<string, number> } | null>(null);
	$effect(() => {
		const w = wv, m = m2, key = wkey, r = lv, a = waveA, sm = !rawField;
		if (!key || !w || !m || wlat?.key === key) return;
		const one = (f: FieldData, k: number) => s.post.call<'lattice'>({ type: 'lattice', field: postField(f), comp: k, r, a, b: 0, psi: false, rule: 'full', focus: null, smooth: sm && f.space === 'DG0' }).then((x) => x.values);
		void Promise.all(w.parts.map((p) => Promise.all([one(p.re, p.k), p.im ? one(p.im, p.k) : null]))).then((x) => {
			if (s.m2 === m && wkey === key) wlat = { key, re: interleave(x.map((q) => q[0]))!, im: interleave(x.map((q) => q[1])), nc: x.length, peaks: new Map() };
		});
	});
	function wavePeak1(w: NonNullable<typeof wlat>, mo: ReturnType<typeof drawnAs>['mode']): number {
		let p = w.peaks.get(mo);
		if (p === undefined) w.peaks.set(mo, (p = wavePeak(w.re, w.im, w.nc, mo)));
		return p;
	}
	const waveNote = $derived.by(() => (wv ? `${live && animKind?.id === 'harmonic' ? `instantaneous value: ${wv.label ? 'the formula with the fields' : 'the components are taken'} at the phase φ = ωt${wv.label ? '' : ' first'} (time convention e^(+jωt))${wv.label ? '' : ', then combined'}; one colour range over the whole period` : live ? 'scaled with the load' : 'complex field times the phase factor of each copy'}. ${field?.space === 'DG0' ? (rawField ? 'Values per cell' : 'Values per cell, smoothed for the drawing') : 'Exact values at the refined points of the mesh, linear between them'}` : ''));
	/** displacement of the group's deformation, as a complex field */
	const dfmWave = $derived.by(() => {
		if (!dfmRef || !sol) return null;
		const w = waveOf(sol.fields, dfmRef, -1, true), p = w?.parts[0];
		if (!w || !p) return null;
		const moving = !!live && (animKind?.id === 'load' || eigen || !!p.im);
		return { re: p.re, im: p.im, cs: drawnAs(w, moving ? live : null).cs, live: moving, peak: vectorPeak(p.re.data, p.im?.data ?? null, 2) };
	});
	const moveOn = $derived(!!m2 && !!dfmWave && !!dfmScale && (!!cells || dfmWave.live));
	const mvKey = $derived(moveOn && dfmWave ? `${m2!.nT}:${sol?.run.startedAt}:${s.datasetKey}:${keyOf(dfmWave.re)}:${dfmWave.re.step ?? 0}:${field?.space === 'DG0' && rawField && !waveOn ? 1 : lv}` : '');
	let mvLat = $state.raw<{ key: string; u: Float32Array } | null>(null);
	$effect(() => {
		const w = dfmWave, m = m2, key = mvKey, r = field?.space === 'DG0' && rawField && !waveOn ? 1 : lv;
		if (!key || !w || !m || mvLat?.key === key) return;
		const one = (f: FieldData, k: number) => s.post.call<'lattice'>({ type: 'lattice', field: postField(f), comp: k, r, a: 1, b: 0, psi: false, rule: 'full', focus: null, smooth: false }).then((x) => x.values);
		void Promise.all([one(w.re, 0), one(w.re, 1), ...(w.im ? [one(w.im, 0), one(w.im, 1)] : [])]).then((x) => { if (s.m2 === m && mvKey === key) mvLat = { key, u: interleave([x[0]!, x[1]!, x[2] ?? null, x[3] ?? null])! }; });
	});
	/** arrows of the group's vector as complex arrows at the same nodes and the same longest length */
	const arrowWave = $derived.by(() => {
		const o = gOver, nd = o?.arrowNodes, it = gItems.find((i) => i.type === 'arrow');
		if (!strokesOn || !o?.arrows || !nd || !it || !mesh || !sol) return null;
		const m = /^([A-Za-z_]\w*)\.([A-Za-z_]\w*)$/.exec(String(it.expr).trim()), f = m && physIds.includes(m[1]!) ? pickStep(sol.fields.filter((x) => x.name === m[2] && (x.physics === undefined || x.physics === m[1])), field?.step ?? step).field : null;
		const w = f && f.components >= 2 ? waveOf(sol.fields, f, -1, eigen) : null, p = w?.parts[0];
		// a real vector (not a mode) stands still and repeats as it is
		const re = p ? p.re : f, im = p?.im ?? null;
		if (!re || re.components < 2 || re.space === 'DG0') return null;
		const c = re.components, pk = vectorPeak(re.data, im?.data ?? null, c), sc = pk > 0 ? o.arrowMax / pk : 0, c0 = d1?.c0 ?? [0, 0];
		const seg = new Float32Array(4 * nd.length), u = new Float32Array(8 * nd.length);
		for (let i = 0; i < nd.length; i++) {
			const n = nd[i]!;
			seg.set([mesh.nodes[2 * n]! - c0[0], mesh.nodes[2 * n + 1]! - c0[1], sc * re.data[c * n]!, sc * re.data[c * n + 1]!], 4 * i);
			if (dfmWave && dfmScale) for (const [j, g] of [dfmWave.re, dfmWave.im].entries()) if (g) { u[8 * i + 2 * j] = g.data[2 * n]!; u[8 * i + 2 * j + 1] = g.data[2 * n + 1]!; }
			if (im) { u[8 * i + 4] = sc * im.data[c * n]!; u[8 * i + 5] = sc * im.data[c * n + 1]!; }
		}
		return { seg, u, c0, wave: w };
	});
	/** outline of the cell with the displacement of its nodes */
	const outline = $derived.by(() => {
		if (!strokesOn || !mesh || !d1) return null;
		const nd = facetNodePairs(mesh), n = nd.length / 2, c0 = d1.c0, seg = new Float32Array(4 * n), w = mode === 'results' && dfmScale ? dfmWave : null, u = w ? new Float32Array(8 * n) : null;
		for (let i = 0; i < n; i++) for (const e of [0, 1]) {
			const v = nd[2 * i + e]!;
			seg[4 * i + 2 * e] = mesh.nodes[2 * v]! - c0[0]; seg[4 * i + 2 * e + 1] = mesh.nodes[2 * v + 1]! - c0[1];
			if (u && w) for (const [j, g] of [w.re, w.im].entries()) if (g) { u[8 * i + 4 * e + 2 * j] = g.data[2 * v]!; u[8 * i + 4 * e + 2 * j + 1] = g.data[2 * v + 1]!; }
		}
		return { seg, u, c0 };
	});
	/** outline and arrows are drawn with the field when they repeat or move */
	const strokesOn = $derived(!!m2 && !rev && mode !== 'mesh' && (!!cells || (!!live && (!!dfmWave?.live || gItems.some((i) => i.type === 'arrow')))));
	const strokes = $derived.by((): Strokes2D[] | null => {
		if (!strokesOn || !outline) return null;
		const base = { copies: cells?.inst2 ?? null, s: dfmWave ? dfmScale : 0, cs: dfmWave?.cs ?? ([1, 0] as [number, number]) }, A = !stale && g2 ? arrowWave : null;
		return [{ kind: 'lines', seg: outline.seg, u: outline.u, c0: outline.c0, ...base, color: token('--draw'), alpha: 0.85, width: 1 },
			...(A ? [{ kind: 'arrows' as const, seg: A.seg, u: A.u, c0: A.c0 as [number, number], ...base, vcs: A.wave ? drawnAs(A.wave, live && (isComplex(A.wave) || eigen || animKind?.id === 'load') ? live : null).cs : ([1, 0] as [number, number]), color: token('--ink'), alpha: 0.9, width: 1.1 }] : [])];
	});
	/** copy of the cell and the point inside the solved cell, candidates first to last */
	const inCells = (x: number, y: number): Array<{ x: number; y: number; c: CellCopy | null }> => (!cells || !m2 ? [{ x, y, c: null }] : copiesAt([x, y], cells.copies, [m2.bbox[0], m2.bbox[1]], [m2.bbox[2], m2.bbox[3]]).map((c) => ({ x: x - c.off[0]!, y: y - c.off[1]!, c })));
	/** value at a point of the solved cell, seen in copy c, at the drawn instant (exact Re and Im) */
	const waveAt = (w: Wave, x: number, y: number, c: CellCopy | null) => waveFrom(w, (f, k) => probe2d(s.post, f, k, x, y, valueOn), c);
	async function waveFrom(w: Wave, one: (f: FieldData, comp: number) => Promise<number | null>, c: CellCopy | null): Promise<number | null> {
		const v = await Promise.all(w.parts.flatMap((p) => [one(p.re, p.k), p.im ? one(p.im, p.k) : 0])), re = v.filter((_, i) => i % 2 === 0), im = v.filter((_, i) => i % 2 === 1);
		if (re.some((q) => q === null) || im.some((q) => q === null)) return null;
		const as = drawnAs(w, hold), out = waveValue(re as number[], im as number[], as.mode, as.cs, c ?? undefined);
		return as.mode === 'arg' ? out : waveA * out;
	}

	// ---------------------------------------------------------------- animation: what can run, and sequences of solutions
	interface SeqFrame { label: string; step?: number; point?: number; phase?: number }
	/** a formula that is not linear in the fields: computed at each of these instants */
	const PERIOD = { id: 'harmonic', label: 'One period', tip: 'The formula with the fields at the phase φ = ωt, computed at 32 instants of one period', frames: Array.from({ length: 32 }, (_, i): SeqFrame => ({ label: `${(360 * i) / 32}°`, phase: (2 * Math.PI * i) / 32 })) };
	const linearLoad = $derived.by(() => {
		// a static elastic solution is proportional to its loads: every load ramped together, displacement and stress alike
		if (!sol || !field || sol.steps || eigen) return false;
		const ph = ((s.model.data as { physics?: Array<{ id?: string; type?: string; settings?: Record<string, unknown> }> } | null)?.physics ?? []).filter((p) => !shownPhysics.length || shownPhysics.includes(String(p.id)));
		return ph.length === 1 && ph[0]!.type === 'elastic' && (gRef !== null || !g2) && /^(u|normu|normU|mises|s(xx|yy|zz|xy|yz|xz|rr|phi|rz)|s[123])$/.test(field.name) && !ph[0]!.settings?.nonlinear;
	});
	const seqList = $derived.by((): Array<AnimKind & { frames: SeqFrame[] }> => {
		const out: Array<AnimKind & { frames: SeqFrame[] }> = [];
		if (!sol || mode !== 'results' || (!alt && (!field || !drawable))) return out;
		const st = sol.steps, bs = wave?.bands?.fieldSteps, all = stepsHere;
		if (st && all.length > 1) {
			const what = st.kind === 'time' ? 'times' : st.kind === 'freq' ? 'frequencies' : bs && new Set(bs.map((x) => x.k)).size > 1 ? 'wave vectors and modes' : 'modes';
			out.push({ id: 'steps', label: `Solved ${what}`, tip: `Shows the solved ${what} one after the other`, frames: all.map((i) => ({ label: stepLabel(i), step: i })) });
			const here = bs?.find((x) => x.step === (field?.step ?? (typeof reqStep === 'number' ? reqStep : step))), own = here ? bs!.filter((x) => x.band === here.band && all.includes(x.step)) : [];
			if (own.length > 1) out.push({ id: 'branch', label: `Band ${here!.band + 1} over k`, tip: 'The stored wave vectors of one band; the phase of the copies follows the wave vector', frames: own.map((x) => ({ label: x.label, step: x.step })) });
		}
		const sw = s.sweep, at = sw && s.active >= 0 ? sw.points[s.active] : null;
		if (sw && at) sw.axes.forEach((ax) => {
			const line = sw.points.filter((p) => p.status === 'solved' && sw.axes.every((x) => x.param === ax.param || p.values[x.param] === at.values[x.param]));
			if (line.length > 1) out.push({ id: `sweep:${ax.param}`, label: `Sweep of ${ax.param}`, tip: `Runs over the solved values of ${ax.param}${sw.axes.length > 1 ? '; the other swept parameters keep their shown values' : ''}${sol.steps?.kind === 'eigen' ? '. The mode shape is followed from point to point where the mesh stays the same' : ''}`, frames: line.map((p) => ({ label: p.label, point: p.index })) });
		});
		return out;
	});
	const kinds = $derived.by((): AnimKind[] => [
		...(alt && aFrames ? [{ ...PERIOD, tip: `${PERIOD.tip}${aDiffers ? `. ${DIFFERS}` : ''}` }] : alt && aMoves ? [{ id: 'harmonic', label: 'One period', tip: 'Re(u e^(jφ)) over one period, φ = ωt: the field and the deformed shape move together', frames: null }] : []),
		...(drawable && !alt && mode === 'results' && (wv && (isComplex(wv) || eigen)) ? [{ id: 'harmonic', label: 'One period', tip: 'Re(u e^(jφ)) over one period, φ = ωt: the field, arrows and the deformed shape move together', frames: null }] : []),
		...(!alt && mode === 'results' && g2 && !gRef && !wv && gMove?.key === gKey0 && gMove.motion.kind === 'formula' ? [{ ...PERIOD, tip: `${PERIOD.tip}${gMove.motion.differs ? `. ${DIFFERS}` : ''}` }] : []),
		...seqList,
		...((alt ? alt3 && !!aBox : is3d && !rev && !!sol && drawable) && mode === 'results' ? [{ id: 'turn', label: 'Turn the view', tip: 'The camera swings around the body and comes back; the field does not change', frames: null }] : []),
		...(linearLoad && !alt ? [{ id: 'load', label: 'Load', tip: 'All loads of the static solution together from zero to their full value and back (the solution is proportional to them)', frames: null }] : [])
	]);
	/** why the quantity does not move over a period, where something in it would */
	const periodNo = $derived.by((): string => (mode !== 'results' ? '' : alt ? aWhy : g2 && !gRef && !wv && gMove?.key === gKey0 && gMove.motion.kind === 'none' ? gMove.motion.why : ''));
	/** said in the bar of the animation: how the moving picture differs from the still one, or why there is no period */
	const animNote = $derived.by(() => (periodNo ? { text: 'no period', tip: periodNo } : frameOn && (alt ? aDiffers : gMove?.motion.kind === 'formula' && gMove.motion.differs) ? { text: 'real fields', tip: DIFFERS } : null));
	// a period that turns out to have instants without a value, or another formula without one: back to the still picture
	$effect(() => { if (animOn && animKind?.id === 'harmonic' && (periodNo || (settled && !kinds.some((k) => k.id === 'harmonic')) || (frameOn && gKey0 !== frameOf && !carryOn))) untrack(endAnim); });
	// another step was chosen while a period computed frame by frame runs: the same formula there, with its own colour range
	$effect(() => { if (frameOn && carryOn && gKey0 && gKey0 !== frameOf) { frameOf = gKey0; carryOn = false; untrack(() => void goOn.again()); } });
	const goOn = new GoOn({ frame: () => animFrame, playing: () => playing, on: () => frameOn, token: () => seqTok, run: () => runSequence(), show: (i, tok) => showFrame(i, tok) });
	/** the view that a turn swings around; a camera moved by hand stops it, and playing on swings around the new view */
	let turnHome: { look: NonNullable<ReturnType<typeof cameraLook>>; at: number; of: string } | null = null;
	const SWING = (22 * Math.PI) / 180;
	const turning = $derived.by(() => animOn && animKind?.id === 'turn');
	$effect(() => {
		const p = phase, on = turning;
		untrack(() => {
			if (!on) { if (turnHome?.of === pictureKey) turnTo(-turnHome.at); turnHome = null; return; }
			if (!turnHome) { const l = cameraLook(); if (!l) return; turnHome = { look: l, at: Math.sin(p), of: pictureKey }; }
			turnTo(Math.sin(p) - turnHome.at);
		});
	});
	function turnTo(x: number) {
		if (!turnHome) return;
		const l = turnHome.look, a = SWING * x, c = Math.cos(a), q = Math.sin(a);
		applyCamera({ ...l, dir: [c * l.dir[0] - q * l.dir[1], q * l.dir[0] + c * l.dir[1], l.dir[2]] });
	}
	/** what runs; kept while the next solution of a sequence loads and nothing can be offered for a moment */
	let kindWas: AnimKind | null = null;
	const animKind = $derived.by((): AnimKind | null => (kindWas = kinds.find((k) => k.id === animPick) ?? (animOn && kindWas ? kindWas : (kinds[0] ?? null))));
	const seqOn = $derived(animOn && !!animKind?.frames);
	const seqFrames = $derived((animKind?.frames ?? []) as SeqFrame[]);
	/** a period computed frame by frame is running */
	const frameOn = $derived(seqOn && animKind?.id === 'harmonic');
	/** the drawing shows what was asked for */
	const settled = $derived.by(() => {
		if (alt) return s.pointLoading < 0 && !!aReady;
		if (!sol || !field || !drawable || s.pointLoading >= 0 || stepErr) return false;
		if (g2 && !gRef && gNodal?.key !== gKey) return false;
		if (!m2 || rev) return !!view3d && !(frameOn && cutBusy);
		return lat?.key === fkey && (!waveOn || wlat?.key === wkey) && (!moveOn || mvLat?.key === mvKey) && d1 !== null;
	});
	let seqTok = 0, stepHome: number | null = null, pointHome = -1;
	const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
	/** draw frame i of the sequence and wait until it is on the screen; false when the animation was stopped or changed */
	async function showFrame(i: number, tok: number): Promise<boolean> {
		const f = seqFrames[i];
		if (!f || tok !== seqTok) return false;
		animFrame = i;
		if (f.phase !== undefined) framePhase = f.phase;
		else if (f.step !== undefined) { step = f.step; seqStep = f.step; }
		else if (f.point !== undefined && s.active !== f.point) {
			const from = sol && eigenSol ? { sol, mesh, step: field?.step ?? step } : null;
			s.selectPoint(f.point);
			for (let n = 0; n < 3600 && tok === seqTok && !(s.active === f.point && s.pointLoading < 0 && s.solution && s.solution !== from?.sol && sol); n++) await nextFrame();
			if (from && sol && mesh && from.mesh?.hash === mesh.hash) { const to = followMode(from.sol, from.step, sol, mesh.nodes, mesh.dim); if (to !== null) { step = to; seqStep = to; } }
		}
		await nextFrame();
		for (let n = 0; n < 3600 && tok === seqTok && !settled; n++) await nextFrame();
		await nextFrame();
		return tok === seqTok;
	}
	/** frames forth, and back for a swept value, so that the loop closes */
	const loopFrames = $derived.by(() => { const n = seqFrames.length, f = Array.from({ length: n }, (_, i) => i); return animKind?.id === 'steps' || frameOn ? f : [...f, ...f.slice(1, -1).reverse()]; });
	async function runSequence() {
		const tok = ++seqTok;
		if (!seqOn) return;
		if (animKind!.id.startsWith('sweep:')) s.keepPoints(seqFrames.map((f) => f.point!));
		seqSpan = null;
		if (animFixed) {
			let lo = Infinity, hi = -Infinity, scale = Infinity, box: [number, number, number, number] | null = null;
			for (let i = 0; i < seqFrames.length; i++) {
				reading = i + 1;
				if (!(await showFrame(i, tok))) { if (tok === seqTok) reading = -1; return; }
				const n = alt ? aNat : m2 && !rev ? view2d.nat : view3d?.nat;
				if (n) { lo = Math.min(lo, n.lo); hi = Math.max(hi, n.hi); }
				const b = alt ? null : ownBox, sc = alt ? aAuto : m2 && !rev ? dfmScale : autoScale;
				if (b) box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b;
				if (sc > 0) scale = Math.min(scale, sc);
			}
			reading = -1;
			if (hi >= lo) seqSpan = { lo, hi, box, scale: Number.isFinite(scale) ? scale : 0 };
		} else reading = -1;
		await playSequence(tok);
	}
	async function playSequence(tok: number) {
		let k = Math.max(0, loopFrames.indexOf(animFrame));
		while (tok === seqTok && playing && seqOn) {
			const t0 = performance.now();
			k = (k + 1) % loopFrames.length;
			if (!(await showFrame(loopFrames[k]!, tok))) return;
			while (tok === seqTok && playing && performance.now() - t0 < (frameOn ? 2000 / seqFrames.length : 250) / animSpeed) await nextFrame();
		}
	}
	async function goFrame(i: number) { goOn.drop(); playing = false; await showFrame(i, ++seqTok); }
	function startAnim() {
		if (!animKind) { playing = false; return; }
		if (!animOn) {
			stepHome = step; pointHome = s.active;
			// the movement goes on from the still picture: a driven solid at the phase of the largest motion, any other plot and
			// every real mode at phase 0, not where the previous animation ended; a complex field without a plot keeps its phase
			const still = alt ? (aStill ?? 0) : g2 && motion?.im && motion.phase !== null ? motion.phase - (wv?.phase0 ?? 0) : g2 || !isComplex(wv) ? -(wv?.lead ?? 0) : null;
			if (animKind.id === 'turn') phase = 0;
			if (animKind.id === 'harmonic' && still !== null) phase = (still + 2 * Math.PI) % (2 * Math.PI);
		}
		animOn = true; frameOf = gKey0;
		if (pair && !g2 && part !== 'inst' && animKind.id === 'harmonic') part = 'inst';
		seqStep = null; framePhase = null;
		animFrame = Math.max(0, seqFrames.findIndex((f) => (f.phase !== undefined ? f.phase === 0 : f.point !== undefined ? f.point === s.active : f.step === (field?.step ?? stepNow))));
		if (animKind.frames) void runSequence(); else { seqTok++; reading = -1; }
	}
	function togglePlay() {
		playing = !playing;
		if (playing) goOn.drop();
		if (!animOn) startAnim();
		else if (playing && seqOn) { if (animFixed && !seqSpan) void runSequence(); else void playSequence(++seqTok); }
	}
	let gfxEl: HTMLDivElement;
	let saveErr = $state('');
	/** frames of one saved period, and the largest number for a sequence (evenly chosen from it) */
	const GIF_FRAMES = 32, GIF_MAX = 64;
	async function saveGif() {
		if (saving >= 0 || !animKind) return;
		playing = false; saveErr = '';
		if (seqOn && animFixed && !seqSpan) { await runSequence(); if (!seqSpan) return; }
		const tok = ++seqTok, seq = seqOn, all = loopFrames, n = seq ? Math.min(GIF_MAX, all.length) : GIF_FRAMES, back = phase, kind = animKind.id.replace(/[^A-Za-z0-9]+/g, '-');
		// a mode, frequency or time chosen in the list, unless the frames run over them
		const chosen = g2 && gBase && sol?.steps && stepPick !== null && stepPick !== stepOwn && !seqFrames.some((f) => f.step !== undefined && seq) ? stepPick : null;
		saving = 0;
		let rec: InstanceType<typeof import('./gif-record').GifRecorder> | null = null;
		try {
			const { GifRecorder } = await import('./gif-record');
			rec = new GifRecorder(gfxEl, (alt ? alt3 : is3d) ? 0 : Math.max(0, head));
			for (let i = 0; i < n; i++) {
				let label = '';
				if (seq) { const f = all[Math.floor((i * all.length) / n)]!; if (!(await showFrame(f, tok))) return; label = seqFrames[f]?.label ?? ''; }
				else { phase = (2 * Math.PI * i) / n; await tick(); await nextFrame(); if (tok !== seqTok) return; }
				await rec.frame(label);
				saving = i + 1;
			}
			const blob = await rec.finish(Math.max(2, Math.round((seq && !frameOn ? 25 : 200 / GIF_FRAMES) / animSpeed)));
			if (tok !== seqTok) return;
			const a = document.createElement('a');
			a.href = URL.createObjectURL(blob);
			a.download = `${String((s.model.data as { id?: unknown } | null)?.id ?? 'plot')}-${(plot ?? entryKey).replace(/[^A-Za-z0-9_]+/g, '-')}${chosen === null ? '' : `-${word.toLowerCase()}-${chosen + 1}`}-${kind}.gif`;
			a.click();
			setTimeout(() => URL.revokeObjectURL(a.href), 60000);
		} catch (e) { saveErr = `GIF not saved: ${e instanceof Error ? e.message : String(e)}`; }
		finally { rec?.close(); saving = -1; if (!seq) phase = back; }
	}
	function endAnim() {
		seqTok++; animOn = false; carryOn = false; goOn.drop(); playing = false; reading = -1; seqSpan = null; seqStep = null; framePhase = null;
		s.keepPoints(null);
		// back to what was shown before
		if (stepHome !== null && (ownSteps.includes(stepHome) || !sol)) step = stepHome;
		if (pointHome >= 0 && s.active !== pointHome && s.sweep?.points[pointHome]) s.selectPoint(pointHome);
		stepHome = null;
	}
	// another plot, field, study or model ends the animation; what it ran may not exist there
	const animOf = $derived(`${plot ?? ''}:${mode}:${g2 ? '' : entryKey}:${s.solvedStudy ?? ''}:${s.sweep ? s.sweep.startedAt : (sol?.run.startedAt ?? '')}`);
	let animWas = '';
	$effect(() => { const k = animOf; untrack(() => { if (animOn && animWas && k !== animWas) endAnim(); animWas = k; }); });

	let interacted = false;
	function firstTouch(e: PointerEvent) {
		if (turning && e.target instanceof HTMLCanvasElement) { playing = false; turnHome = null; }
		// calm start: the mode animation begins on the first interaction with the canvas (R5 lesson 3)
		if (autoAnimate && !interacted && eigen && canAnimate) playing = true;
		interacted = true;
	}

	function hover(p: { x: number; y: number } | null) {
		if (!p) { probe = null; return; }
		const a = disp.a, b = disp.b;
		// a mirrored point is evaluated at its computed image, times the field's parity
		let x = p.x, y = p.y, sg = 1;
		if (mirrored && mirror) {
			const pr = parity ?? [1, 1];
			if (mirror.planes.x && x < 0) { x = -x; sg *= pr[0]; }
			if (mirror.planes.y && y < 0) { y = -y; sg *= pr[1]; }
		}
		const P = cxLat ? pair : null, pt = part, ph = phase, c = field && field.components > 1 ? comp : 0, pk = pairKey;
		if (cells || (live && wv)) { hoverCells(p, inCells(x, y)); return; }
		s.post.probe(x, y, (h) => {
			// the solver's fill in a domain where the field is not solved is no value
			if (h.hit && valueOn && !valueOn[h.hit.t]) { hoverTok++; probe = { x: p.x, y: p.y, v: null, dom: domains[h.hit.domain]?.id ?? String(h.hit.domain), off: true }; return; }
			if (!h.hit || !P) { hoverTok++; probe = h.hit ? { x: p.x, y: p.y, v: h.hit.value === null ? null : sg * (a * h.hit.value) + b, dom: domains[h.hit.domain]?.id ?? String(h.hit.domain) } : null; return; }
			// |u|, phase, Re(u e^(j phi)): exact Re and Im of every component at the point from the pair resident in the
			// post worker (set once per pair and step), combined as the renderer does
			const dom = domains[h.hit.domain]?.id ?? String(h.hit.domain), t = ++hoverTok;
			if (h.hit.cx && h.hit.cx.key === pk) { probe = { x: p.x, y: p.y, v: complexVectorValue(h.hit.cx.re, h.hit.cx.im, c, pt, ph, sg, a, b), dom }; return; }
			// the worker's pair is not the shown one yet (step just changed): the exact path, once
			void complexAt(P, c, x, y).then(([re, im]) => {
				if (t === hoverTok) probe = { x: p.x, y: p.y, v: complexVectorValue(re, im, c, pt, ph, sg, a, b), dom };
			});
		});
	}
	let hoverTok = 0;
	/** the first copy that holds the point; the value from the exact Re and Im there, times the factor of the copy */
	function hoverCells(p: { x: number; y: number }, at: ReturnType<typeof inCells>) {
		const [q, ...rest] = at;
		if (!q) { hoverTok++; probe = null; return; }
		const w = wv, t = ++hoverTok;
		s.post.probe(q.x, q.y, (h) => {
			if (!h.hit) { if (t === hoverTok) hoverCells(p, rest); return; }
			const dom = domains[h.hit.domain]?.id ?? String(h.hit.domain), off = !!valueOn && !valueOn[h.hit.t];
			if (off || !w || !field) { if (t === hoverTok) probe = { x: p.x, y: p.y, v: off || h.hit.value === null ? null : disp.a * h.hit.value + disp.b, dom, ...(off ? { off } : {}) }; return; }
			void waveAt(w, q.x, q.y, q.c).then((v) => { if (t === hoverTok) probe = { x: p.x, y: p.y, v, dom }; });
		});
	}
	/** Re and Im per component at a 2D point (post worker `evalAt`, posts the fields): component c, or all for c < 0 */
	async function complexAt(P: { re: FieldData; im: FieldData }, c: number, x: number, y: number): Promise<[Array<number | null>, Array<number | null>]> {
		const nc = P.re.components, ks = c >= 0 ? [c] : Array.from({ length: nc }, (_, k) => k);
		const re: Array<number | null> = Array.from({ length: nc }, () => null), im = re.slice();
		const v = await Promise.all(ks.flatMap((k) => [probe2d(s.post, P.re, k, x, y, valueOn), probe2d(s.post, P.im, k, x, y, valueOn)]));
		ks.forEach((k, j) => { re[k] = v[2 * j]!; im[k] = v[2 * j + 1]!; });
		return [re, im];
	}
	/** identity of the complex pair last sent to the post worker (the hover uses the worker's values only for this one) */
	let pairKey = 0;
	$effect(() => {
		if (!m2) return;
		const P = mode === 'results' && drawable && cxLat ? pair : null;
		const k = ++pairKey;
		s.post.setPair(k, P ? { re: postField(P.re), im: postField(P.im) } : null);
	});
	/** the drawn formula, or the one of a slice of its own (`of`), at a point: the same expression, step, dataset and unit as the plot */
	async function exprAt(p: number[], ray: Parameters<typeof probeExpr>[2], of: { expr: string; unit?: string } | null = null): Promise<{ v: number | null; unit: string }> {
		const g = g2!, b = gBase!, st = typeof reqStep === 'number' ? (field?.step ?? reqStep) : reqStep, data = s.model.data, me = mesh!, on = valueOn, q = of ?? { expr: String(b.expr), unit: b.unit }, from = gData ?? (g.data ? String(g.data) : ''), run = await runOf(s);
		let unit = '';
		const v = !run ? null : await probeExpr(me, p, ray, of ? null : on, async (at) => { const r = await resultsClient(s.post).nodalValues(data, q.expr, run, { ...(q.unit ? { unit: String(q.unit) } : {}), ...(st !== undefined ? { step: st } : {}), ...(from ? { dataset: from } : {}), ...(at ? { at } : {}) }); unit = r.unit; return r; });
		return { v, unit };
	}
	/** click in Results: one probe-table row at the point (exact FE value, display unit) */
	async function pick2d(p: { x: number; y: number }) {
		const f = field, so = sol;
		if (!probes || mode !== 'results' || !so || !f || !drawable || !m2) return;
		let x = p.x, y = p.y, sg = 1;
		if (mirrored && mirror) {
			const pr = parity ?? [1, 1];
			if (mirror.planes.x && x < 0) { x = -x; sg *= pr[0]; }
			if (mirror.planes.y && y < 0) { y = -y; sg *= pr[1]; }
		}
		const a = disp.a, b = disp.b, label = fieldLabel, unit = valueUnit, L = { unit: lu.unit, f: lu.f }, ds = s.activeLabel, pt = s.active, key = s.datasetKey;
		// probing a dataset pins it: a running sweep no longer switches the display (audit m8)
		s.pinView();
		const P = cxLat ? pair : null, c = f.components > 1 ? comp : 0, pt0 = part, ph0 = phase, formula = !!g2 && !gRef;
		const still = (x: number, y: number) => (formula ? exprAt([x, y], null).then((r) => r.v) : probe2d(s.post, f, c, x, y, valueOn));
		// complex |u|, phase, Re(u e^(j phi)): exact Re and Im at the point, combined
		const inside = async (): Promise<number | null> => {
			for (const q of inCells(x, y)) { const v = wv ? await waveAt(wv, q.x, q.y, q.c) : await still(q.x, q.y).then((r) => (r === null ? null : a * r + b)); if (v !== null) return v; }
			return null;
		};
		const value = cells || live ? await inside() : P ? complexVectorValue(...(await complexAt(P, c, x, y)), c, pt0, ph0, sg, a, b)
			: await still(x, y).then((v) => (v === null ? null : sg * (a * v) + b));
		if (s.solution !== so) return;
		onprobe?.(probes.add({ dim: 2, p: [p.x, p.y, 0], lu: L, field: label, value, unit, dataset: ds, point: pt, run: so.run.startedAt, key }));
	}
	/** nearest hit of the ray on what is drawn (surface, slices, isosurfaces), over the copies (camera frame): the point on the solved cell, its copy, and the quantity when it is not the one of the colours */
	function hit3(o: [number, number, number], dir: [number, number, number], S: Drawable): { ref: [number, number, number]; c: CellCopy | null; of: Drawable['of'] | null } | null {
		type P3 = [number, number, number];
		const R = repeat3, t = instant3?.csd ?? null, L = frameOn ? null : live, still: number = L === null ? 1 : 'load' in L ? (L.load ?? 1) : Math.cos(phase), all = [...gCuts, ...cuts], C = cells;
		const moved = (D: Drawable, re: number, im: number) => { if (!D.disp) return null; if (!t || D.fixed) return still === 1 ? D.disp : D.disp.map((x) => still * x); const a = t[0] * re - t[1] * im, g = t[0] * im + t[1] * re, I = D.dispIm; return D.disp.map((x, i) => a * x - g * (I?.[i] ?? 0)); };
		const bodies = [...(surfOn ? [{ D: R?.surface ?? S, cut: false }] : []), ...(R ? R.cuts : all.filter((x) => !x.fixed)).map((D) => ({ D, cut: true }))];
		let best: { ref: P3; c: CellCopy | null; of: Drawable['of'] | null } | null = null, near = Infinity;
		const take = (q: P3, d: P3, D: Drawable, clip: typeof clip3, re: number, im: number, back: (ref: P3) => P3, c: CellCopy | null) => {
			const h = rayHit(q, d, D.pos, moved(D, re, im), deform, clip, D.index ?? null), z = h ? Math.hypot(...h.drawn.map((x, k) => x - q[k]!)) : Infinity;
			if (h && z < near) { near = z; best = { ref: back(h.ref), c, of: D.of ?? null }; }
		};
		const same = (x: P3) => x;
		// made for all copies: drawn where they stand
		for (const D of all) if (D.fixed) { const c = C?.copies[D.copy ?? 0] ?? null; take(o, dir, D, null, 1, 0, (r) => (c ? (turnZ(r.map((x, k) => x - c.off[k]! + C!.mid[k]!), c.rot, true) as P3) : r), c); }
		if (!C) { for (const b of bodies) take(o, dir, b.D, b.cut ? null : clip3, 1, 0, same, null); return best; }
		const e = bbox3(mesh!.nodes), rad = 1.3 * Math.hypot(...[0, 1, 2].map((k) => (e.hi[k]! - e.lo[k]!) / 2));
		for (const c of C.copies) {
			const d = c.off.map((x, k) => x - C.mid[k]!), q = turnZ(o.map((x, k) => x - d[k]!), c.rot, true) as P3, dir1 = turnZ(dir, c.rot, true) as P3;
			// a ball around the copy, enlarged by the movement, before its triangles
			const along = -(q[0] * dir1[0] + q[1] * dir1[1] + q[2] * dir1[2]);
			if (Math.hypot(...q.map((x, k) => x + along * dir1[k]!)) > rad) continue;
			const clip = clip3 && { n: turnZ(clip3.n, c.rot, true) as P3, d: clip3.d - clip3.n.reduce((s0, x, k) => s0 + x * d[k]!, 0) };
			for (const b of bodies) take(q, dir1, b.D, b.cut ? null : clip, c.re, c.im, same, c);
		}
		return best;
	}
	async function pick3d(o: [number, number, number], dir: [number, number, number]) {
		const v3 = shown3d, f = field, so = sol, me = mesh;
		if (!probes || mode !== 'results' || !so || !f || !drawable || !me || me.dim !== 3 || rev || !v3?.surface || !ext) return;
		// a running mode animation moves the drawn shape: no pick
		if (playing) return;
		const hit = hit3(o, dir, v3.surface);
		if (!hit) return;
		const c0 = ext.c0, at = hit.c, P: [number, number, number] = [hit.ref[0] + c0[0], hit.ref[1] + c0[1], hit.ref[2] + c0[2]];
		const a = disp.a, b = disp.b, label = hit.of ? (said(gItems.find((i) => i.expr === hit.of!.expr)) || hit.of.expr) : fieldLabel, unit = valueUnit, L = { unit: lu.unit, f: lu.f }, ds = s.activeLabel, pt = s.active, key = s.datasetKey;
		// probing a dataset pins it: a running sweep no longer switches the display (audit m8)
		s.pinView();
		const bb = bbox3(me.nodes), ray = { dir, c: [bb.c[0]!, bb.c[1]!, bb.c[2]!] as [number, number, number], size: bb.diag }, p0 = [...P];
		const one = (g: FieldData, k: number) => probe3d(me, g, k, P, dir, ray.c, ray.size, valueOn);
		// |E|, phase and Re(u e^(j phi)) of a complex field come from its Re and Im at the point
		const w = hit.of ? null : wave3On || live || cxLat ? wv : null, own = hit.of ? await exprAt(p0, ray, hit.of) : null;
		const v = own ? own.v : w ? await waveFrom(w, one, at) : g2 && !gRef ? (await exprAt(p0, ray)).v : await one(f, f.components > 1 ? comp : 0);
		if (s.solution !== so) return;
		if (at) { const t = turnZ(hit.ref, at.rot); P.forEach((_, k) => (P[k] = c0[k]! + t[k]! + at.off[k]!)); }
		onprobe?.(probes.add({ dim: 3, p: P, lu: L, field: label, value: v === null ? null : own || w ? v : a * v + b, unit: own ? own.unit || '1' : unit, dataset: ds, point: pt, run: so.run.startedAt, key }));
	}
	$effect(() => {
		if (!m2) return;
		if (mode === 'results' && field && drawable) s.post.setField({ ...postField(field), comp: field.components > 1 ? comp : 0 });
		else s.post.setField(null);
	});

	/** what the toolbar says about its controls (GfxToolbar.svelte) */
	const hasRoi = $derived.by(() => !!m2 && !rev && !!focus && !!fullBox && (focus[2] - focus[0] < 0.9 * (fullBox[2] - fullBox[0]) || focus[3] - focus[1] < 0.9 * (fullBox[3] - fullBox[1])));
	/** why what works on the solved body alone does nothing here */
	const other = $derived(!alt ? '' : altShape?.revolved && altShape.kind === 'domain' ? 'not on a revolved body' : 'only on the solved body');
	/** why nothing can be drawn now ('' = it can) */
	const drawNo = $derived(!drawing ? 'workbench only' : drawing.no || (mode === 'geometry' && rev ? 'not on a revolved body' : vs.active && picking?.on ? 'a selection is being picked' : ''));
	const mirrorNo = $derived.by((): string => {
		if (!mesh) return 'no mesh';
		// halves drawn beside the solved one, set up for this model in Play and for a few library models
		if (mirror) return other || (rev ? 'not on a revolved body' : !m2 ? '2D only' : mode === 'mesh' ? 'not on the mesh' : mirrorOn && !mirrored ? 'this field has no stated parity' : '');
		// a mirror dataset of the model
		return bodyOn ? '' : rev ? 'not on a revolved body' : bodyNo || (!tools ? 'workbench only' : mode !== 'results' ? 'results only' : !sol ? 'not computed' : '');
	});
	const plots = $derived(resultsOf(s.model.data).plots.filter((p) => p.type === 'plot2d' || p.type === 'plot3d').map((p) => ({ id: p.id, label: typeof p.label === 'string' && p.label ? p.label : p.id })));
	const lines = $derived(fluxField ? { name: 'Heat flux lines', help: `Heat flux lines: tangent to q = -k grad T, traced from the boundary where heat enters, seeded at equal inflow, so each line carries the same heat; arrows point downstream${flux ? `. ${flux.n} lines` : ''}.` } : aphi ? { name: 'Magnetic field lines', help: 'Magnetic field lines: contours of the flux function r A_phi at equal flux steps; they are denser where |B| is larger.' } : null);
	/** the full account of a control, behind the "i" of its box */
	const rawHelp = $derived(is3d && !rev ? 'Raw values: linear between the 6 nodes of each face of a tet10 element (4 triangles). Off: the quadratic basis of the face is evaluated in every pixel. The colour range is taken over the values at the nodes.' : `Raw values: values per cell flat, values at nodes linear between the points. Off: the basis of the element is evaluated in every pixel${field?.space === 'DG0' ? '; values per cell are recovered to the corners of the elements (area-weighted mean within each body)' : ''}.`);
	const bandNo = $derived(!band ? 'none' : !m2 || rev || g2 || mode !== 'results' || !drawable || field?.name !== band.field || !probePts.some((q) => q.id === band.probe) ? 'not for this field' : '');
	const rawNo = $derived(other ? other : m2 && !rev ? '' : is3d && !rev && mesh?.cells.type === 'tet10' ? '' : 'linear elements');
	/** curves of a driven or a band solve stand beside the picture, not on it */
	const insetOn = $derived(mode === 'results' && !!wave && inset !== 'none' && !stale);
	/** px of the pane below which two or three lines of toolbar would leave no picture */
	const LOW = 260;
	let paneW = $state(0), paneH = $state(0), animH = $state(0);
	/** height of what stands at the top: the toolbar, and the bar of the animation 3 px below it */
	const head = $derived(topH + (animOn && animKind && mode === 'results' ? animH + 3 : 0));
	$effect(() => { headH = head; });
	/** the toolbar starts 6 px below the edge of the pane */
	const lay = $derived(insetOn && paneW ? beside(paneW, paneH, head + 6, paneW > 0 && narrow()) : null);
	const px = (n: number | undefined) => (n === undefined ? undefined : `${n}px`);
	const running = $derived(s.status === 'solving');
	const longRun = $derived(running && s.runStart > 0 && now - s.runStart > 1000);
	const cb = $derived(alt ? aCb : m2 && !rev ? view2d.cb : (shown3d?.cb ?? null));
	const map = $derived(alt ? aMap : m2 && !rev ? view2d.map : (shown3d?.map ?? null));
	const meshChanged = $derived(!!s.solution && !!mesh && s.solution.meshHash !== mesh.hash);
	/** plot-group chips: items not evaluated, not drawn, and group info */
	const groupChips = $derived.by(() => {
		if (aG) return { errs: [...shortErr, ...aErrs], notes: enabledItems(aG.g).filter((i) => !drawnOn(aG.data, aG.g.data, i.type)).map((i) => `${i.id}: ${i.type} is not drawn on this dataset yet`), info: aInfo };
		if (!g2) return { errs: [...shortErr, ...(arrErr ? [arrErr] : [])], notes: [] as string[], info: [] as string[] };
		return {
			errs: [...shortErr, ...(arrErr ? [arrErr] : []), ...(gErr ? [gErr] : []), ...gCutErr.filter((e) => e !== gErr), ...(gOver?.errors ?? []).map((e) => `${e.id}: ${e.message}`)],
			notes: [...(gv?.notes ?? []), ...(gv?.deform && !dfmRef && !g3 ? [`${gv.deform.id}: deformation needs a 2-component nodal vector field reference (e.g. solid.u)`] : []), ...(gDsType !== 'solution' ? [`${g2.id}: dataset ${g2.data} is ${gDsType ?? 'not found'}; joins are not drawn yet`] : []), ...(!m2 && !g3 ? [`${g2.id}: a 2D plot group is drawn on a 2D mesh only`] : []), ...(g3 && mesh?.dim !== 3 ? [`${g2.id}: a 3D plot group is drawn on a 3D mesh only`] : [])],
			info: [
				...(gOver?.lineRange ? [`line ${gOver.lineRange.expr} on the boundaries: ${fmt(gOver.lineRange.min)} to ${fmt(gOver.lineRange.max)} ${unitLabel(gOver.lineRange.unit)} (own colour range)`] : []),
				...gInfo,
				...(live && gMove?.key === gKey0 && !gRef && gMove.motion.still.length ? [standing(gMove.motion.still)] : []),
				...(gOver?.arrowNote ? [gOver.arrowNote] : []),
				...(dfmRef && dfmScale && !rev ? [`deformation: x + s ${said(gv?.deform)}, s = ${fmt(dfmScale)}${gv?.deform?.scale === 'auto' ? ' (auto: the largest movement is 10 % of the diagonal of the moving bodies, less where copies would fold over each other)' : ''}; the probe, markers and guides use the undeformed positions`] : [])
			]
		};
	});
</script>

<svelte:window onkeydowncapture={breakOff} />

{#if listOn}
	<div class="ents" style:width="{listPane.size.list}px"><EntityList v={vs} onclose={() => { vs.list = false; if (picking) picking.listed = false; }} /></div>
	<div class="entsp" style:right="{listPane.size.list}px"><PaneSplitter dir="col" label="Resize the entity list" sign={-1} size={listPane.size.list} min={150} max={480} onsize={(px) => listPane.set('list', px, 480)} onreset={() => listPane.reset('list')} onend={listPane.save} /></div>
{/if}
<div class="gfx" data-drawn={settled} bind:this={gfxEl} bind:clientWidth={paneW} bind:clientHeight={paneH} style:right={listOn ? `${listPane.size.list + 3}px` : undefined} class:stale={stale} role="presentation" onpointerdown={firstTouch}>
	<!-- the stage excludes the colorbar strip: nothing is drawn under the colorbar -->
	<div class="stage" class:bg3={alt ? alt3 : is3d} style:top={px(lay?.stage.top)} style:width={px(lay?.stage.width)} style:height={px(lay?.stage.height)} style:right={lay ? 'auto' : undefined} style:bottom={lay ? 'auto' : undefined}>
	{#if aG}
		<DatasetView {s} data={aG.data} g={aG.g} base={aG.base} step={reqStep} {eigen} {normed} {phase} live={animOn && animKind?.id === 'harmonic' && !frameOn} span={seqSpan} fixed={seqOn && animFixed} {mapping} {rule} reverse={cmRev} {wire} {domains} colors={regionColors} {lu} {axes} topH={lay?.stacked ? 0 : head} {padTop} fitKey={fitKey + fit} open={cutaway} {parallel} {deformOn} {deformUser} {Canvas3D}
			clipOf={(h) => (clipOn ? { n: [0, 1, 2].map((k) => (k === clipAxis ? 1 : 0)) as [number, number, number], d: (2 * clipFrac - 1) * h[clipAxis]! } : null)} onframe={(ms) => (frameMs = ms)}
			bind:cb={aCb} bind:map={aMap} bind:unit={aUnit} bind:nat={aNat} bind:moves={aMoves} bind:frames={aFrames} bind:differs={aDiffers} bind:why={aWhy} at={frameOn ? (framePhase ?? 0) : null} bind:ready={aReady} bind:info={aInfo} bind:errs={aErrs} bind:probe bind:autoScale={aAuto} bind:hasDisp={aDisp} bind:stillPhase={aStill} bind:solid={aBox} bodies={vs.request === undefined ? undefined : vs.request ? vs.request.dom : null} off={mesh?.dim === 2 && vs.view?.hide ? vs.boundaries(vs.view.hide) : null} triad={vs.view?.axes !== false} near={focus && !frameAll ? focus : null} />
	{:else if (m2 || drawFlat) && !rev}
			<Canvas2D bind:this={c2} layers={layers2} dots={vs.dots2} onpoint={drawing?.tool ? (e) => drawing!.point(e) : vs.active && m2 ? vs.pointer2 : undefined} bbox={drawing?.tool || drawFlat ? drawing!.box : frameBox} {frameKey} {padTop} {tags} {barLines} axisRoom={!compact} toolbar={lay?.stacked ? 0 : head} fitKey={fitKey + fit} handles={drawing?.tool ? [] : [...handles, ...lineHandles, ...shapeGrips]} onhandle={handle} onhover={(p, px) => { lightRow(p, px); if (m2) hover(p); }} onpick={probes ? pick2d : undefined} onframe={(ms) => (frameMs = ms)} lines={strokes ? null : boundaryLines} {strokes} hiLines={hi2 ?? hiLines} selLines={sel2} hovLines={hov2} {markers} flow={flux && !stale && !g2 && !cells ? flux : null}
				draw={tool === 'none' ? null : tool} ondraw={drawn} colorLines={g2 && !stale ? (gOver?.lines ?? []) : []} arrows={g2 && !stale && !strokes ? arrowsShown : null} {guides}
				axes={mode === 'mesh' && axes === 'axes' ? 'scale' : axes} axesBox={drawFlat || drawing?.tool ? drawing!.box : shownBox} axisNames={drawing?.on ? drawing.names : mesh?.axisym ? ['r', 'z'] : ['x', 'y']} {lu} boxes={cells ? [] : pmlBoxes} over={(drawing && (drawing.on || litAt)) || (m2 && vs.shared.length) ? overlay : undefined} under={drawing?.tool ? rulers : undefined} />
			{#snippet rulers(v: Over)}<DrawGrid d={drawing!} {v} />{/snippet}
			{#snippet overlay(v: Over)}{#if m2 && vs.shared.length}<OverlapLayer list={vs.shared} {v} />{/if}{#if drawing && (drawing.on || litAt)}<DrawLayer d={drawing} {v} lit={litAt} />{/if}{/snippet}
	{:else if is3d && Canvas3D && shown3d}
		<Canvas3D toolbar={lay?.stacked ? 0 : head} {padTop} surface={surface3 ?? shown3d.surface} regionColors={shown3d.region ? regionColors : null} edges={shown3d.edges} edgeDisp={shown3d.ed} colormap={shown3d.map?.cm ?? 'viridis'} reverse={cmRev} origin={origin3} repeat={repeat3} instant={instant3} range={shown3d.range} logScale={shown3d.map?.scale === 'log'} wire={true} grid={vs.view?.grid ? lu : null} {parallel} darkWire={plainColor && !!shown3d.region} layers={layers3} dots={vs.dots3} pointer={vs.active ? vs.pointer : undefined} boxing={vs.boxing && !!vs.active} onbox={vs.box} triad={vs.view?.axes !== false}
			showSurface={surfOn} {deform} clip={clip3} cuts={gCuts.length ? [...gCuts, ...cuts] : cuts} phase={!live || wave3On || frameOn ? null : 'load' in live ? Math.acos(live.load ?? 1) : phase} smooth={!rawField} animValue={!!liveMode} animAbs={liveMode === 'norm' || liveMode === 'mises'} {half} fitKey={fitKey + fit} onframe={(ms) => { frameMs = ms; camNow = currentPreset(); }} onpick={probes ? pick3d : undefined} marks={probeMarks3} />
	{:else}
		<div class="empty dim">{(mode === 'results' ? !sol || invalid.length : noShape) ? '' : s.status === 'meshing' ? 'Meshing...' : s.status === 'error' ? 'No picture: see Messages' : ''}</div>
	{/if}
	</div>
	{#if longRun}<div class="prog" data-tip={[s.progress?.stage ?? 'Computing', s.progress?.msg].filter(Boolean).join(': ')}><span style="width: {Math.round(100 * (s.progress?.frac ?? 0))}%" class:ind={!s.progress?.frac}></span></div>{/if}

	<div class="top" bind:clientHeight={topH}>
		<GfxToolbar {drawing} {drawNo} ondraw={startDraw} {s} {words} v={vs} m2={alt ? !alt3 : m2} {rev} {compact} low={paneH > 0 && paneH < LOW} is3d={alt ? alt3 : is3d} {other} has3d={!!Canvas3D} {camNow} roi={hasRoi} {mirrorNo} mirrored={mirrored || bodyOn} mirrorTip={mirror ? `Mirror: ${mirror.tip}. Display only; the solve uses the reduced model.` : tools ? 'Mirror: the other halves across the symmetry planes of the model, as a Mirror dataset.' : ''} {wire} onmirror={() => (mirror ? (mirrorOn = !mirrorOn) : press('mirror', bodyOn))}
			active={barOpen} {onlevel} onlist={() => { if (!vs.list && !barOpen) { vs.level = 'off'; setBar(true); } vs.list = !vs.list; }} saved={!!vs.view?.camera} onsavecam={() => void saveCamera()} onresetcam={() => backToView()} ondropcam={() => void vs.set({ camera: undefined } as never, 'remove the saved camera')}
			{cb} {g2} grp={grp ? { id: grp.id, type: grp.type, ...(grp.label ? { label: grp.label } : {}) } : null} {plots} plotText={gBase?.expr ? said(gBase) : 'none'} stored={String(gBase?.expr ?? '')} {onplot} {cmUser} {map} {shownExpr} {sol} {field} drawable={drawable || alt} {exprName} {fieldLabel} {saveQuick} {names} {cx} {entryKey} {pair} onpart={() => (partUser = true)}
			stepWord={word} {stepsHere} stepShown={stepAsked} {stepsNamed} {stepLabel} onstep={(k) => (stepWanted = k)} onsetting={toSetting} {scaleUser} ruleShown={rule} ownRange={!!manualRange} compShown={comp} {canAnimate} animNo={periodNo} {animOn} ontoggle={() => (animOn ? endAnim() : (playing = true, startAnim()))} {contours} {band} {bandNo} {lines} {hasS} {hasBands} {hasFF} {rawNo} {rawHelp}
			turn={{ on: turnOn, no: turnOn ? '' : turnNo }} onturn={() => press('revolve', turnOn)} {dirs} arr={{ on: !!arrAsk, counts: arrAsk?.copies ?? arrDefault, phase: arrAsk?.phase ?? 'floquet', stated: !!arrModel?.k, tip: cells ? phaseText(cells) : '', error: arrErr }} onarr={(v) => setArray({ on: v.on, counts: v.counts, phase: v.phase })}
			nodal={!!nodal3} {isoNo} hasDisp={alt ? aDisp : !!dispField} dispPhase={alt ? aStill : (motion?.phase ?? null)} deform={alt ? (deformOn ? (deformUser ?? aAuto) : 0) : deform} autoScale={alt ? aAuto : autoScale} {parallel} onparallel={() => (parallelUser = !parallel)} grid={!!vs.view?.grid} ongrid={() => void vs.set({ grid: vs.view?.grid ? undefined : true } as never, vs.view?.grid ? 'grid off' : 'grid on')}
			undeformed={!!vs.view?.undeformed} onundeformed={() => void vs.set({ undeformed: vs.view?.undeformed ? undefined : true } as never, vs.view?.undeformed ? 'undeformed outline off' : 'undeformed outline on')}
			bind:mode bind:frameAll bind:wireUser bind:fit bind:cmPick bind:cmRev bind:axes bind:tool bind:fieldKey bind:part bind:phase bind:playing bind:compUser bind:ruleUser bind:scalePick bind:contoursUser bind:rawField bind:bandOn bind:fieldLines bind:level bind:inset
			bind:cutaway bind:clipOn bind:clipAxis bind:clipFrac bind:sliceOn bind:sliceAxis bind:sliceFrac bind:isoOn bind:isoN bind:deformOn={() => deformOn, (on) => (deformPick = { of: g2?.id ?? '', on })} bind:deformUser />
	</div>
	{#if animOn && animKind && mode === 'results'}
		<div class="animbar" bind:clientHeight={animH} style:top="{topH + 9}px"><AnimBar {kinds} kind={animKind} {playing} {phase} frame={animFrame} speed={animSpeed} fixed={animFixed} {reading} {saving} error={saveErr} note={animNote}
			onkind={(id) => { animPick = id; startAnim(); }} onplay={togglePlay} onphase={(p) => { playing = false; phase = p; }} onframe={(i) => void goFrame(i)} onspeed={(v) => (animSpeed = v)} onfixed={(v) => { animFixed = v; if (seqOn) void runSequence(); }} onsave={() => void saveGif()} onclose={endAnim} /></div>
	{/if}

	{#if lay && wave && inset !== 'none'}
		<DrivenInset run={s.startSeq} w={wave} view={inset} step={field?.step ?? step} box={lay.panel} onclose={() => (inset = 'none')} />
	{/if}
	{#if mode === 'results'}
		{#if stepMoved && onstep}<div class="moved" style:top="{topH + 9 + (animOn && animKind ? animH + 3 : 0)}px"><StepSaved {word} now={stepNow} named={stepsNamed} name={g2?.label || (g2?.id ?? '')} rename={g2 && gBase ? newName(s.model.data, g2.id, stepNow, sol?.steps, [gBase.id]) : ''} items={g2 && gBase ? itemNames(s.model.data, g2.id, stepNow, sol?.steps, [gBase.id]) : []} onback={() => onstep(null, true)} onsave={saveShownStep} /></div>{/if}
		<GfxNotes one={gAsk.of && stepPick === null && typeof gStep === 'number' && mode === 'results' ? `${stepLabel(gStep)}, 1 of ${gAsk.of} steps` : ''} missing={stepErr} missingTip={`Choose another ${word.toLowerCase()} in the list of the toolbar`} errs={gOther ? [] : groupChips.errs} notes={groupChips.notes} info={groupChips.info} infoLabel={dfmRef && dfmScale && !rev ? `deformed x${fmt(dfmScale)}` : 'info'} solver={solverNotes} lacking={openModesOf(sol)} />
	{/if}
	<GfxStatus {s} {onmissing} {onshape} hidden={tools && !alt && !drawing?.tool ? vs.hidden : null} onall={() => vs.all()} shared={tools ? vs.shared : []} blank={noShape && !drawing?.tool} needs={gOther} {mode} hasSol={!!sol} {field} {drawable} {invalid} {stale} {coarse} {running} {longRun} {now} {meshChanged} grp={plot && grp ? { id: grp.id, type: grp.type, ...(grp.enabled === false ? { enabled: false } : {}) } : null} showGroupBadges={tools} top={topH + 8 + (animOn ? 28 : 0)} />

	{#if drawing?.on}<DrawBar d={drawing} />{/if}
	{#if cb}
		<Colorbar colormap={cb.cm} reverse={cmRev} min={cb.min} max={cb.max} scale={cb.scale} label={cb.label} unit={cb.unit} note={cb.note} rule={mode === 'results' ? (manualRange ? 'manual' : rule) : 'full'} scoped={mode === 'results' && !!rangeBox} levels={'levels' in cb ? ((cb.levels as number[] | undefined) ?? []) : []} />
	{/if}

	<GfxFoot {s} over={vs.active && !alt ? vs.over : ''} {probe} {lu} label={alt ? (aCb?.label ?? '') : pair ? fieldLabel : (words[field?.name ?? ''] ?? field?.name ?? '')} unit={disp.unit} {compact} {frameMs} />
</div>

<style>
	.gfx { position: absolute; inset: 0; background: var(--bg); overflow: hidden; user-select: none; -webkit-user-select: none; }
	.stage { position: absolute; left: 0; top: 0; bottom: 0; right: 84px; }
	.stage.bg3 { background: var(--stage3); }
	.gfx.stale :global(canvas) { filter: saturate(0.2) brightness(0.65); }
	.empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
	.top { position: absolute; left: 6px; top: 6px; right: 90px; pointer-events: none; }
	.moved { position: absolute; left: 6px; z-index: 1; }
	.animbar { position: absolute; left: 6px; right: 90px; z-index: 1; pointer-events: none; }
	.animbar > :global(*) { pointer-events: auto; }
	.prog { position: absolute; left: 0; right: 0; top: 0; height: 2px; background: color-mix(in srgb, var(--info) 15%, transparent); }
	.prog span { position: absolute; left: 0; top: 0; bottom: 0; background: var(--info); transition: width 0.2s; }
	.prog span.ind { width: 30% !important; animation: slide 1.2s linear infinite; }
	@keyframes slide { from { left: -30%; } to { left: 100%; } }
	.ents { position: absolute; top: 0; bottom: 0; right: 0; z-index: 3; border-left: 1px solid var(--line); background: var(--surface); }
	.entsp { position: absolute; top: 0; bottom: 0; z-index: 4; display: flex; }
	@media (max-width: 760px) {
		.gfx { right: 0 !important; }
		.ents { top: 58%; left: 0; width: auto !important; border-left: 0; border-top: 1px solid var(--line); }
		.entsp { display: none; }
		.top, .animbar { right: 6px; }
		.stage { right: 0; bottom: 52px; }
	}
</style>
