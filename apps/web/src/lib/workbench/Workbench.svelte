<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// The workbench (DevLog-011 s.1.4): toolbar / [Model Builder | Settings (Form, YAML) | Graphics] / bottom
	// tabs. Pane sizes persist (try/catch). Grid tracks use minmax(0, ...) so panels scroll inside and the canvas only
	// changes size when a splitter or the window does.
	// DevLog-020: every pane edge is a splitter (tree, settings, agent, bottom; graphics takes the rest), clamped to
	// minimum sizes and to the window, double-click / Enter resets; Compute switches the view to Results when its
	// solution arrives; a tree selection switches the view mode (and highlights the node's entities); clicks in
	// Results fill the Table tab; a sweep shows the dataset of the selected point everywhere.
	// Results (DevLog-027): tree "+" menus and node actions are one op each (results/plot-ops.ts); selecting a plot group
	// (or one of its items) shows it in the single graphics pane, a 1D group in the 1D view with an optional split
	// (field above, graph below); a selected cut line shows its end handles; `showPlot(id)` is the agent host hook.
	// Model tree ops (DevLog-051): add / delete / duplicate / rename of geometry features, materials, physics and
	// conditions through state/edit-ops.ts (one op each; refusals shown under the tree and in the Log); the Graphics
	// step is bound here so the Modes table selects a mode; after a solve of another study the plot group of that study
	// is shown (state/study-results.ts).
	import { onMount, tick, untrack, type ComponentProps } from 'svelte';
	import { parseEntityId, validateSpec } from '@amp/spec';
	import { parseMeet } from '@amp/spec/view-elements';
	import { SIM_IDS, loadSimText } from '../sims';
	import { decodeView, viewCodeOf } from '../gfx/view-link';
	import { loadPhysics, type PhysicsExports } from '../engine/physics';
	import { appRegistry } from '../engine/registry';
	import { Session, studiesOf } from './session.svelte';
	import { bench } from '../guide/bench.svelte';
	import type { SchemaWalker, Field } from '../schema/form';
	import { walkerOf } from '../schema/walker';
	import { buildTree, findNode } from '../state/tree';
	import { appLog } from '../state/log.svelte';
	import { fmtMs } from '../gfx/ticks';
	import { withViewCode } from '../gfx/view-link';
	import Tree from './Tree.svelte';
	import Settings from './Settings.svelte';
	import { OpenList } from './open-list.svelte';
	import { plainType } from '../icons/map';
	import OpenTool from './OpenTool.svelte';
	import { optionProblems } from '../state/options';
	import type { OpenItem } from '../state/open-items';
	import { SettingFolds } from './setting-folds.svelte';
	import YamlTab from './YamlTab.svelte';
	import Bottom, { type BottomTab } from './Bottom.svelte';
	import PickBar from '../gfx/PickBar.svelte';
	import { Picking } from './picking.svelte';
	import { RowLight } from './row-light.svelte';
	import { Drawing } from './drawing.svelte';
	import ImportOutline from './ImportOutline.svelte';
	import { importShapes, repeatStart, type Imported } from '../state/array-ops';
	import type { RowsEdit } from '../ui/table';
	import { getAt, setOp } from '../state/diff';
	import Graphics, { type Mode } from '../gfx/Graphics.svelte';
	import { HOOKS } from '../shell/hooks';
	import Headlines from '../ui/Headlines.svelte';
	import FirstResults from '../results/FirstResults.svelte';
	import { FirstKeep } from '../state/first-results.svelte';
	import ShareButton from '../ui/ShareButton.svelte';
	import TopBar from '../ui/TopBar.svelte';
	import PaneHead from '../ui/PaneHead.svelte';
	import { Panes, panelWidth, refocus, STRIP } from '../ui/panes.svelte';
	import AgentPanel from '../agent/AgentPanel.svelte';
	import { makeNavHost, resolvePointer, type CameraRequest, type NavResult, type SyncNavHost, type ViewMode } from '../state/nav.svelte';
	import PaneSplitter from '../ui/PaneSplitter.svelte';
	import { ProbeTable } from '../state/probes.svelte';
	import { viewFor } from '../state/tree-view';
	import { FOCUS, MIRROR } from '../play/heroes';
	import { comparedOf } from '../library/compared';
	import Tip from '../ui/Tip.svelte';
	import LibraryPicker from '../library/LibraryPicker.svelte';
	import { CATALOG, LISTED_ENTRIES, listedIds, withMeasured, libraryFor } from '../library/catalog';
	import { exampleGroups } from '../library/groups';
	import { examples } from '../library/side.svelte';
	import ExampleTree from '../library/ExampleTree.svelte';
	import PanelStrip from '../ui/PanelStrip.svelte';
	import SidePanel from '../ui/SidePanel.svelte';
	import { pairedCases } from '../cases';
	import { isMeasuredCase, loadRecord, type Loaded } from '../measured/files';
	import { openPlot, openPlotById } from '../state/show-plot';
	import { stepOfTarget, type MeasuredSummary, type MeasuredTarget } from '../measured/record';
	import Plot1D from '../gfx/Plot1D.svelte';
	import StepPick from '../gfx/StepPick.svelte';
	import ConvergenceTab from './ConvergenceTab.svelte';
	import { drawn, ended, FIRST, growing, picked, PLOT_AFTER_MS, started, type Front, type FrontView } from '../state/front';
	import { firstGrowing, growsLive, growsWith } from '../results/plot-data';
	import { setCameraPreset } from '../gfx/camera';
	import { alone, leaveOpen } from '../state/first-choice';
	import { addPatch, buildNode, cascadeRemovePatch, duplicatePatch, movePatch, nodeAt, togglePatch } from '../results/plot-ops';
	import { deleteFrom } from '../state/delete-uses';
	import { nodeActions, nodeYaml, siblingsOf, type TreeAction } from '../state/node-actions';
	import InfoPop from '../ui/InfoPop.svelte';
	import Tool from '../ui/Tool.svelte';
	import type { TreeNode } from '../state/tree';
	import { applyTreeOp, type EditHost, type TreeOp } from '../state/edit-ops';
	import { isNoteTool, nodeEntries, TOOLS, type NodeEntry, type ToolId } from '../state/tool-entries';
	import { noteBlockOf } from '../state/note-ops';
	import { openCarried, openOwn } from '../own/open';
	import { own } from '../own/store.svelte';
	import { encodeText } from '../own/files';
	import OwnList from '../own/OwnList.svelte';
	import OwnBar from '../own/OwnBar.svelte';
	import { isTyping, nodeInView, treeFollows } from '../state/tree-follow';
	import { drafts, shortHash } from '../own/drafts.svelte';
	import { followLinks } from '../own/follow-link';
	import OwnGone from '../own/OwnGone.svelte';
	import { drivenWave3d, firstPlotForStudy, notSolvedText, openingPlot, plotGroupForStudy, plotReads, plotReadsOf, plotStays, plotUnsolved, studyOfPlot, studyAtOpen } from '../state/study-results';

	// Library: the shared listing rule of library/catalog.ts (hidden acoustics analogs of EM problems; still openable by ?sim=)
	const LIB_IDS = listedIds(SIM_IDS);

	let { simId, ownId = '', carried = '', share = '', measured = {}, studies: studyTypes = {} }: { /** a model of the visitor: its id, or the code of a link that carries one; simId is '' then */ ownId?: string; carried?: string; /** study types per model (prerendered) */ studies?: Record<string, string[]>; simId: string; share?: string; /** outcome per model from the result records (prerendered) */ measured?: Record<string, MeasuredSummary> } = $props();
	/** said before a long solve (library/catalog-measured.ts `time`) */
	const solveTime = $derived(CATALOG.find((e) => e.id === simId)?.time);
	const LIB_ENTRIES = $derived(withMeasured(LISTED_ENTRIES, measured).map((e) => ({ ...e, studies: studyTypes[e.id] })));
	/** result records of the open model when it is checked against measured data; undefined = it is not */
	let records = $state.raw<Loaded[] | null | undefined>(undefined);

	let s = $state.raw<Session | null>(null);
	let walker = $state.raw<SchemaWalker | null>(null);
	let failed = $state('');
	let gone = $state.raw<{ reason: string; raw?: string } | null>(null);
	let selected = $state('/params');
	let settingsTab = $state<'form' | 'yaml'>('form');
	/** open and closed groups of the Settings panel; a jump to a field opens the groups around it */
	const folds = new SettingFolds();
	let treeView = $state.raw<Tree | null>(null);
	/** list of the modes, frequencies or times of the line plot in view */
	let line = $state.raw<ComponentProps<typeof StepPick> | null>(null);
	let mode = $state<Mode>('mesh');
	let bottomTab = $state<BottomTab>('messages');
	let mobilePane = $state<'tree' | 'settings' | 'graphics' | 'bottom'>('graphics');
	let fitKey = $state(0);
	type Pane = 'tree' | 'settings' | 'agent' | 'bottom';
	/** minimum pane sizes, px; the graphics pane keeps at least GW x GH */
	const MIN: Record<Pane, number> = { tree: 140, settings: 220, agent: 240, bottom: 60 };
	const GW = 240, GH = 160;
	const panes = new Panes<Pane>('amp-web-panes', { tree: 220, settings: 340, agent: 300, bottom: 170 }, MIN);
	const shut = panes.shut;
	/** px; in a narrower window three panels leave no room for the graphics: Settings start hidden */
	const SETTINGS_FROM = 1000;
	/** phones show one pane at a time (the 760 px rules below) */
	const phone = () => window.matchMedia('(max-width: 760px)').matches;
	let agentOpen = $state(false);
	/** px of the column splitters: 3 each, none beside a hidden pane */
	const SPL = () => 3 * (Number(!panes.shut.tree) + Number(!panes.shut.settings) + Number(agentOpen));
	let mainW = $state(0);
	let wbH = $state(0);
	let topH = $state(33);
	/** px from which the open examples panel moves the others aside when they fit; else it lies over them */
	const BESIDE_FROM = 1200;
	/** hidden side panels, in the one strip at the left edge */
	const flip = (k: 'tree' | 'settings', name: string) => { panes.toggle(k); refocus(name); };
	const hiddenPanels = $derived([
		...(examples.over ? [] : [{ name: 'Examples', show: () => { examples.over = true; refocus('Examples'); } }]),
		...(panes.shut.tree ? [{ name: 'Model Builder', show: () => flip('tree', 'Model Builder') }] : []),
		...(panes.shut.settings ? [{ name: 'Settings', show: () => flip('settings', 'Settings') }] : []),
	]);
	const stripW = $derived(hiddenPanels.length ? STRIP : 0);
	/** px the examples panel can take with every other pane at its smallest */
	const exRoom = $derived((mainW || 1440) - SPL() - 3 - (panes.shut.tree || panes.shut.settings ? STRIP : 0) - (panes.shut.tree ? 0 : MIN.tree) - (panes.shut.settings ? 0 : MIN.settings) - (agentOpen ? MIN.agent : 0) - GW);
	const exBeside = $derived((mainW || 1440) >= BESIDE_FROM && exRoom >= examples.panes.min.tree);
	/** px of the open examples panel with its splitter; 0 while it lies over the others */
	const exW = $derived(examples.over && exBeside ? panelWidth(examples, exRoom) + 3 : 0);
	/** largest size of a pane that leaves the others at their current size and the graphics pane at GW x GH */
	function maxOf(k: Pane): number {
		if (k === 'bottom') return Math.max(MIN.bottom, (wbH || 900) - topH - 3 - GH);
		const others = (['tree', 'settings', 'agent'] as const).filter((x) => x !== k && (x !== 'agent' || agentOpen)).reduce((a, x) => a + eff[x], 0);
		return Math.max(MIN[k], (mainW || 1440) - others - stripW - exW - SPL() - GW);
	}
	/** sizes as drawn: the stored ones clamped to the window (the stored values are kept for a larger window) */
	const eff = $derived.by(() => {
		const W = (mainW || 1440) - stripW - exW - SPL(), H = wbH || 900;
		const sizes = panes.size, least = panes.shut.settings ? 0 : MIN.settings;
		const tree = panes.shut.tree ? 0 : Math.max(MIN.tree, Math.min(sizes.tree, W - GW - least - (agentOpen ? MIN.agent : 0)));
		const settings = panes.shut.settings ? 0 : Math.max(MIN.settings, Math.min(sizes.settings, W - GW - tree - (agentOpen ? MIN.agent : 0)));
		const agent = Math.max(MIN.agent, Math.min(sizes.agent, W - GW - tree - settings));
		const bottom = panes.shut.bottom ? STRIP : Math.max(MIN.bottom, Math.min(sizes.bottom, H - topH - 3 - GH));
		return { tree, settings, agent, bottom };
	});
	let highlight = $state<string[]>([]);
	/** highlight of the selected tree node (separate from the agent's highlight_selection) */
	let treeHi = $state<string[]>([]);
	const probes = new ProbeTable();
	// hero models: symmetry mirroring and the region of interest of the Play view (taken once per model; DevLog-015)
	let roi = $state<[number, number, number, number] | null>(null);
	$effect(() => { const p = s?.model.parsed?.params; if (!roi && p && FOCUS[simId]) roi = FOCUS[simId]!(p); });
	/** RESULT_NAMES of @amp/physics (field and scalar names per physics type) for the add-menu templates before a solve */
	let resultNames = $state.raw<Record<string, { fields: string[]; scalars: string[] }> | undefined>(undefined);
	/** plot groups shown (DevLog-027): a 2D group drawn by Graphics (null = quick view), a 1D group in the 1D view */
	let plot2d = $state<string | null>(null);
	let plot1d = $state<string | null>(null);
	/** which view the single pane shows without the split */
	let pane = $state<'2d' | '1d'>('2d');
	let split = $state(false);
	/** result or convergence plot in the graphics panel; any view of the model that is picked brings the result back */
	let front = $state.raw<Front>(FIRST);
	const look = (v: FrontView) => { front = picked(front, v); };
	/** pointer of the selected cut-line dataset (its ends become handles) */
	/** id of the selected cut-line dataset (resolved to its current pointer, so moves, undo and agent edits keep it) */
	let editId = $state<string | null>(null);
	const editLine = $derived.by(() => {
		const ds = (s?.model.data as { results?: { datasets?: Array<{ id?: unknown; type?: unknown }> } } | null)?.results?.datasets ?? [];
		const i = editId ? ds.findIndex((d) => d?.id === editId && d.type === 'cutline') : -1;
		return i >= 0 ? `/results/datasets/${i}` : null;
	});
	/** timings for the gates: cut-line handle move to op, 1D re-plot compute */
	let dragMs = $state(0);
	let plotMs = $state(0);
	let plotSeq = $state(0);
	// the panel stays mounted once opened (closing hides it; the chat and its session survive)
	let agentMounted = $state(false);
	$effect(() => { if (s) void s.checkDatasets().catch((e: unknown) => console.warn('result datasets not checked:', e)); });
	$effect(() => { if (agentOpen) agentMounted = true; });

	// Navigation host for the agent (L9, @amp/agent NavigationHost): UI state only, every call in the navigation trail
	// (shared factory state/nav.svelte.ts, also used by the Play view)
	function navHost(actor: string): SyncNavHost {
		const sel = (pointer: string): NavResult => {
			const p = s ? resolvePointer(s.model.data, pointer) : null;
			if (p === null) return { ok: false, message: `no node at ${pointer}` };
			jump(p);
			return { ok: true };
		};
		return makeNavHost(actor, {
			focusNode: (pointer) => { const r = sel(pointer); if (r.ok) mobilePane = 'tree'; return r; },
			openSettings: (pointer, field) => {
				const r = sel(pointer);
				if (r.ok && field) folds.target = { node: node?.pointer ?? '', key: field };
				return r;
			},
			highlightSelection: (ids) => { highlight = [...ids]; mode = 'geometry'; look('result'); return { ok: true }; },
			setCamera: (req: CameraRequest) => {
				if (req.kind === 'fit') { fitKey++; return { ok: true }; }
				// presets and look-at act on the mounted 3D view (gfx/camera.ts); false when no 3D view is shown
				const ok = setCameraPreset(req.preset ?? 'iso', req.kind === 'look_at' ? req.target : undefined);
				return ok ? { ok: true } : { ok: false, message: 'no 3D view is shown (camera presets apply to 3D models in the Geometry, Mesh or Results view)' };
			},
			setViewMode: (m: ViewMode) => ((mode = m), look('result'), { ok: true }),
			showPlot
		}, (tool) => `${tool} is not available`);
	}
	onMount(() => {
		examples.restore();
		panes.restore(window.innerWidth < SETTINGS_FROM ? ['settings'] : []);
		folds.restore();
		let alive = true, stopOwn = () => {};
		const stopLinks = followLinks({ carried, share }, () => s?.model);
		const ask = (e: BeforeUnloadEvent) => { if (drafts.unkept && !own.leaving) e.preventDefault(); };
		addEventListener('beforeunload', ask);
		void (async () => {
			try {
				const t0 = performance.now();
				const mine = !!ownId || !!carried;
				const [text0, phys] = await Promise.all([mine ? '' : loadSimText(simId), loadPhysics()]);
					const { reg, source } = appRegistry(phys);
					resultNames = phys?.RESULT_NAMES;
					solveSteps = phys?.solveSteps;
				const o = ownId ? await openOwn(ownId, reg) : carried ? await openCarried(carried, reg) : null;
				if (o && 'reason' in o) { gone = o; return; }
				if (o) stopOwn = o.stop;
				// nothing to look at yet: on a phone the tree comes first
				if (o && !((o.session.model.data as { geometry?: { features?: unknown[] } } | null)?.geometry?.features ?? []).length) mobilePane = 'tree';
				const sess = o ? o.session : await Session.open(simId, text0, reg), text = sess.model.text;
				sess.sweepEnabled = true;
				if (!alive) { stopOwn(); return sess.dispose(); }
				walker = walkerOf(reg);
				appLog.info(`opened ${simId || 'your model'} (${text.length} B) with ${source} in ${fmtMs(performance.now() - t0)}`);
				if (!mine) {
					const again = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
					const r = await drafts.follow(sess.model, `${simId}${share ? `#${shortHash(share)}` : ''}`, share, again === 'reload' || again === 'back_forward');
					stopOwn = r.stop;
					if (r.error) appLog.error(`the edits in the address or of before the reload: ${r.error}`);
				}
				if (!alive) { stopOwn(); return sess.dispose(); }
				// checked against measured data: the comparison is the first bottom tab, records load after the model shows
				const cases = [...new Set([...pairedCases(text), ...(CATALOG.find((e) => e.id === simId)?.evalCases ?? [])])].filter(isMeasuredCase);
				if (cases.length) { records = null; bottomTab = 'measured'; void Promise.all(cases.map(loadRecord)).then((r) => (records = r)); }
				else if (comparedOf(simId)) bottomTab = 'compared';
				// the first plot, the one on the card of the model, is what the first Compute opens; 3D waves open with one frequency, the sweep is one click away in the list of studies
				sess.study ??= studyAtOpen(sess.model.data, sess.runStudy, cases.length > 0);
				// a link to a plot: Compute solves the study it reads; a link to a field in the quick view keeps that view
				const v0 = decodeView(viewCodeOf(location.hash) ?? ''), linked = v0.plot;
				quickLink = !linked && !!v0.field;
				if (linked && studiesOf(sess.model.data).length > 1) sess.study = studyOfPlot(sess.model.data, linked) ?? sess.study;
				s = sess;
				void sess.buildMesh();
			} catch (e) {
				failed = (e as Error).message;
			}
		})();
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement | null;
			if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && s) { e.preventDefault(); void (e.shiftKey ? s.model.redo() : s.model.undo()); }
		};
		window.addEventListener('keydown', key);
			if (HOOKS) (window as unknown as { __ampWorkbench?: unknown }).__ampWorkbench = {
				get session() { return s; }, setTab: (t: BottomTab) => (bottomTab = t), setMode: (m: Mode) => { mode = m; look('result'); }, look, get front() { return front.view; }, get mode() { return mode; }, get sizes() { return { ...panes.size }; }, get eff() { return { ...eff }; }, get probes() { return probes.rows; }, nav: navHost, picking, drawing, missing,
				// DevLog-027 gates: plot state, timings, the browser half of gate 7 (R1 fixture hash in a module worker)
				get plots() { return { plot2d, plot1d, pane, shown: activePtr, node: node?.pointer ?? '', split, editLine, dragMs, plotMs, plotSeq }; }, showPlot, setSplit: (v: boolean) => (split = v), select: (p: string) => treeSelect(p),
				// a table of the model on the shown solution (scripts/banner-media.ts)
				table: async (id: string) => { const { resultsClient, runOf } = await import('../results/api'), run = await runOf(s!); if (!run) throw new Error('no solution'); return resultsClient(s!.post).table(s!.model.data, id, [run]); },
				gate7: () => new Promise((res) => { const w = new Worker(new URL('../results/plot-gate7.worker.ts', import.meta.url), { type: 'module', name: 'amp-gate7' }); w.onmessage = (e) => { res(e.data); w.terminate(); }; w.onerror = (e) => { res({ ok: false, error: e.message }); w.terminate(); }; w.postMessage('run'); })
			};
		return () => { alive = false; window.removeEventListener('keydown', key); removeEventListener('beforeunload', ask); stopLinks(); stopOwn(); s?.dispose(); };
	});

	/** steps of each study in solve order, once the engine is loaded */
	let solveSteps = $state.raw<PhysicsExports['solveSteps']>(undefined);
	const stepsOf = (study: string) => { try { return solveSteps?.(s!.model.data as never, study) ?? []; } catch { return []; } };
	/** what the chosen study still needs: the number beside Compute, Messages and the tree */
	const missing = new OpenList();
	missing.follow(() => s, () => picking.typed);
	const tryOptions = (f: Field, options: readonly string[]) => (s ? optionProblems(s.model.data, s.model.reg, f.pointer, f.value, options, s.runStudy, missing.ready, f.widget.kind === 'enum' && f.widget.numbers) : new Map<string, string>());
	const treeIssues = $derived(s ? [...s.issues, ...missing.forTree.filter((i) => !s!.issues.some((x) => x.pointer === i.pointer || x.pointer.startsWith(`${i.pointer}/`)))] : []);
	const tree = $derived(s ? buildTree(s.model.data, treeIssues, solveSteps && stepsOf) : []);
	/** studies of the model (study picker, DevLog-040) and the one Compute solves */
	const studies = $derived(s ? studiesOf(s.model.data) : []);
	const runStudyId = $derived(s?.runStudy ?? null);
	/** physics types of the study Compute solves, in the study's order (header label of multiphysics models, C11) */
	const studyPhys = $derived.by(() => {
		const d = s?.model.data as { physics?: Array<{ id?: string; type?: string }> } | null | undefined;
		const st = studies.find((x) => x.id === runStudyId);
		const ids = st?.type === 'parametric' ? (studies.find((x) => x.id === st.inner)?.physics ?? []) : (st?.physics ?? []);
		return ids.map((id) => d?.physics?.find((p) => p.id === id)?.type ?? id);
	});
	const physNames = $derived(studyPhys.map((t) => plainType('phys', t)).join(' + '));
	/** text of a study in the picker, cut to 40 characters; the hover text has all of it */
	const brief = (label: string) => (label.length > 40 ? `${label.slice(0, 39).trimEnd()}…` : label);
	function studyTip(x: ReturnType<typeof studiesOf>[number]): string {
		return `${x.id}: ${x.label ? `${x.label}; ` : ''}${plainType('study', x.type)}${x.inner ? ` over ${x.inner}` : ''}${x.physics.length ? `, physics ${x.physics.join(' + ')}` : ''}`;
	}
	const node = $derived(findNode(tree, selected) ?? tree[1] ?? null);

	// a run someone started: the bottom panel shows its progress, a hidden one opens at its kept height (on a phone the
	// pane opens). Once per run, so a tab picked or a panel hidden while it runs stays so
	let seenStart = 0;
	/** a phone still shows the progress that the start of the run opened: nobody picked a pane since */
	let runPane = false;
	/** on a phone, in place of that progress: the convergence plot while it runs, the picture when it is solved */
	/** study chosen for the run, null: the default run; the visitor picked a node of the tree since it started */
	let ranChoice: string | null = null, nodePicked = false;
	const nodePick = () => { if (s?.status === 'solving') nodePicked = true; };
	/** A plot came into view by itself: the tree selects its node, opens the rows above it and scrolls to it, and the
	 *  settings follow. No pane opens on a phone. Call it after the plot is placed (state/tree-follow.ts has the rule);
	 *  `asked`: the visitor brought the plot into view, so a row picked in the run before does not count. */
	function treeToPlot(asked = false) {
		if (!s) return;
		const to = treeFollows(node?.pointer ?? '', nodeInView(s.model.data, show1d && !split ? g1 : g2id, s.solvedStudy), { picked: nodePicked && !asked, typing: isTyping(document.activeElement) });
		if (to === null || !findNode(tree, to)) return;
		selected = to; treeHi = []; editId = null;
		treeView?.reveal(to);
	}
	const toGraphics = () => { if (runPane && mobilePane === 'bottom' && bottomTab === 'progress') mobilePane = 'graphics'; };
	$effect(() => {
		const n = s?.startSeq ?? 0;
		if (n === seenStart) return;
		seenStart = n;
		bottomTab = 'progress';
		if (panes.shut.bottom) panes.toggle('bottom', false);
		mobilePane = 'bottom'; runPane = true;
		ranChoice = untrack(() => s!.chosenStudy); nodePicked = false;
		front = started(untrack(() => front));
	});
	// its convergence plot comes to the front of the graphics panel while it runs, the result when it is solved or when
	// the shown curve over a sweep has its first point
	// points of direct solves come together with the values of the study: they take the panel only when no line plot grows with those
	const drawable = $derived(s?.status === 'solving' && (s.convergence.some((c) => c.kind !== 'direct') || (s.convergence.length > 0 && !!s.live && !!s.activeParams && !firstGrowing(s.model.data, s.live, s.activeParams))));
	$effect(() => {
		if (!drawable) return;
		const t = setTimeout(() => {
			if (!front.follow) return;
			front = drawn(front);
			toGraphics();
		}, Math.max(0, PLOT_AFTER_MS - (performance.now() - untrack(() => s!.runStart))));
		return () => clearTimeout(t);
	});
	// values per frequency: when the plot in view does not grow with them, the first line plot that does takes the panel, and
	// the one in view before comes back with the solution
	let before: { pane: '2d' | '1d'; plot1d: string | null; ours: string } | null = null;
	$effect(() => {
		const l = s?.live, p = s?.activeParams;
		if (!l || !p || s?.status !== 'solving') return;
		const t = setTimeout(() => {
			if (!front.follow || before || (show1d && growsLive(s!.model.data, g1, l, p))) return;
			const id = firstGrowing(s!.model.data, l, p);
			if (!id) return;
			before = { pane, plot1d, ours: id };
			place(id, 'plot1d');
			toGraphics();
		}, Math.max(0, PLOT_AFTER_MS - (performance.now() - untrack(() => s!.runStart))));
		return () => clearTimeout(t);
	});
	const grows = $derived.by(() => s?.status === 'solving' && show1d && (growsWith(s.model.data, g1, s.sweep) || (!!s.activeParams && growsLive(s.model.data, g1, s.live, s.activeParams))));
	$effect(() => { if (grows) untrack(() => { front = growing(front); treeToPlot(); }); });
	let wasSolving = false;
	$effect(() => {
		const st = s?.status;
		if (st === 'solving') { wasSolving = true; return; }
		if (!wasSolving) return;
		wasSolving = false;
		if (before && !untrack(() => s!.live) && untrack(() => plot1d === before!.ours && pane === (split ? before!.pane : '1d'))) ({ pane, plot1d } = before);
		before = null;
		untrack(() => { front = ended(front, s!.stopped ? 'stopped' : st === 'solved' ? 'solved' : 'failed', s!.convergence.length > 0); });
	});

	// Compute delivered a full-resolution solution: show it (a later manual mode click is not undone)
	let seenSolved = 0;
	/** study of the previous solve (undefined = nothing solved yet): a solve of another study shows a plot group of that study */
	let lastSolved: string | null | undefined, lastOn: string[] | null | undefined;
	/** the link names a field of the quick view, not a plot */
	let quickLink = false;
	$effect(() => {
		const n = s?.solvedSeq ?? 0;
		if (n <= seenSolved || !s) return;
		seenSolved = n;
		mode = 'results';
		const st = s.solvedStudy, data = s.model.data;
		untrack(() => {
			// a point of a sweep stands for the repeated study too, unless that one has results of its own
			const on = s!.answers;
			toGraphics();
			// the first solve opens the study's first plot, a line plot included; in models checked against measured data and for 3D waves so does the first of any study
			// a plot opened before its study was solved is what the visitor waits for: it stays; so does an open line plot of the solved study
			const waited = plotStays(data, pane === '1d' ? plot1d : plot2d, lastOn, on);
			const g0 = waited ? null : lastSolved === undefined ? (quickLink ? null : openingPlot(data, ranChoice)) : (records !== undefined || drivenWave3d(data)) && st !== lastSolved ? firstPlotForStudy(data, st) : null;
			if (g0?.type === 'plot1d') { plot2d = plotGroupForStudy(data, on, null); place(g0.id, g0.type); }
			else if (g0) place(g0.id, g0.type);
			else if ((lastSolved !== undefined && st !== lastSolved) || plot2d) {
				const g = plotGroupForStudy(data, on, plot2d), keeps = pane === '1d' && (waited || plotReads(data, plot1d, on)), line = g === null && !keeps ? firstPlotForStudy(data, st) : null;
				if (g !== plot2d) { plot2d = g; if (!keeps) pane = '2d'; }
				// a sweep mostly has its curve only
				if (line) place(line.id, line.type);
			}
			lastSolved = st; lastOn = on;
			treeToPlot();
		});
	});
	/** solution step shown by Graphics (eigen mode, time, frequency); the Modes table sets it */
	let gstep = $state(0);
	/** step of the plot group in view, null in the quick view */
	let stepDrawn = $state<number | null>(null);
	/** step asked for by a click: a measured row (its simulated value names the mode), a line of the Modes table or the list above the picture. It changes the view, not the model; another plot or another solve ends it */
	let modeAsk = $state.raw<{ target: MeasuredTarget } | { step: number; seq: number } | null>(null);
	const stepPick = $derived.by(() => {
		const st = s?.solution?.steps;
		if (!modeAsk || !st) return null;
		if ('step' in modeAsk) return modeAsk.seq === s!.solvedSeq && modeAsk.step < st.values.length ? modeAsk.step : null;
		return st.kind === 'eigen' ? stepOfTarget(modeAsk.target, st) : null;
	});

	/** keyboard way past the panels: the Measured tab with its first row in focus */
	async function goMeasured() {
		bottomTab = 'measured';
		if (panes.shut.bottom) panes.toggle('bottom', false);
		mobilePane = 'bottom';
		agentOpen = agentOpen && !phone();
		await tick();
		(document.querySelector<HTMLElement>('.bottom tbody tr[tabindex="0"]') ?? document.querySelector<HTMLElement>('.bottom [role=tab][aria-selected=true]'))?.focus();
	}

	/** tree selection: settings of the node, and the view mode / highlight it implies (state/tree-view.ts); a plot group
	 *  (or item) is shown in the graphics pane; a cut-line dataset gets its end handles */
	/** solve one study: from its row, its settings, or the bar (the chosen one) */
	function compute(study?: string) {
		if (!s) return;
		if (study !== undefined) s.study = study;
		if (phone()) agentOpen = false;
		s.requestCompute();
		if (missing.stops.length) missing.open = true;
	}
	/** a list of the model is being filled: a shape clicked in the tree is taken or dropped, and the entry stays open */
	function treeTake(p: string): boolean {
		const id = picking.at && !picking.at.pointer.startsWith('/geometry/') && /^\/geometry\/features\/\d+$/.test(p) ? (nodeValue(p) as { id?: unknown } | undefined)?.id : undefined;
		if (typeof id !== 'string') return false;
		picking.body(id);
		return true;
	}
	function treeSelect(p: string) {
		nodePick();
		selected = p;
		mobilePane = 'settings';
		highlight = [];
		const n = findNode(tree, p);
		// the study chosen in the tree is the one Compute solves, as in the list of the bar
		if (s && n?.kind === 'study') s.study = n.label;
		else if (s && n?.study) s.study = n.study;
		// the quick view shows the results of the study that was picked
		if (s && n?.kind === 'study' && g2id === null && !show1d) s.showStudy(n.label);
		if (n && !phone()) void pickFor(p);
		const v = viewFor(n, s?.model.data ?? null, s?.mesh ?? null);
		if (v.mode) { mode = v.mode; look('result'); }
		treeHi = v.ids;
		const at = s ? nodeAt(s.model.data, p) : null;
		editId = at?.sec === 'datasets' && at.node.type === 'cutline' ? String(at.node.id) : null;
		if (n?.section === 'plots' && n.kind === 'result') {
			const g = s ? nodeAt(s.model.data, p.replace(/\/items\/\d+$/, '')) : null;
			if (g) openPlot(opener, String(g.node.id), String(g.node.type));
		}
	}
	/** an entity selected in the picture: its geometry feature is the selected node of the tree, the picture stays */
	function fromView(id: string) {
		const f = parseEntityId(parseMeet(id)?.faces[0] ?? id)?.features[0], fs = (s?.model.data as { geometry?: { features?: Array<{ id?: unknown }> } } | null)?.geometry?.features ?? [], i = fs.findIndex((x) => x?.id === f);
		if (i >= 0 && findNode(tree, `/geometry/features/${i}`)) { nodePick(); selected = `/geometry/features/${i}`; treeHi = []; }
	}
	/** show a plot group: 2D drawn by Graphics (Results mode), 1D in the 1D view and 3D groups in the graphics pane */
	function show(id: string, type: string) {
		// picked before anything is solved: Compute solves the study it reads
		if (s && lastSolved === undefined && s.status !== 'solving' && plotUnsolved(s.model.data, id, s.runStudy).length) s.study = studyOfPlot(s.model.data, id) ?? s.study;
		look('result');
		before = null;
		place(id, type);
		bringBack(id);
	}
	/** the study whose results the plot in view reads: kept ones come back with it, so that the picture, the modes, the
	 *  headline numbers and the point of the sweep are those of one study */
	const inView = $derived.by(() => { const id = show1d && !split ? g1 : g2id; return id ? `${id} ${s ? (studyOfPlot(s.model.data, id) ?? '') : ''}` : ''; });
	// not after a run that failed: what it says stays in view until something else is opened
	$effect(() => { if (inView && s && s.status !== 'solving' && s.status !== 'error' && s.status !== 'unavailable') untrack(() => bringBack(inView.split(' ')[0]!)); });
	/** nothing to bring back for a line plot that draws the shown study among others */
	function bringBack(id: string) { if (s && !plotReadsOf(s.model.data, id).some((x) => s!.answers?.includes(x))) s.showStudy(studyOfPlot(s.model.data, id)); }
	function place(id: string, type: string) {
		if (type === 'plot1d') { plot1d = id; if (!split) pane = '1d'; }
		else { plot2d = id; pane = '2d'; mode = 'results'; }
	}
	/** a line plot asked for by a link: it has the pane */
	function show1dOf(id: string): boolean {
		const ps = (s?.model.data as { results?: { plots?: Array<{ id?: unknown; type?: unknown }> } } | null)?.results?.plots ?? [], i = ps.findIndex((g) => g?.id === id && g.type === 'plot1d');
		if (i >= 0) { selected = `/results/plots/${i}`; show(id, 'plot1d'); }
		return i >= 0;
	}
	const opener = { dropMode: () => { modeAsk = null; }, select: (p: string) => { selected = p; }, show };
	/** agent host hook (`show_plot`, lane R3): select the group in the tree and show it */
	function showPlot(id: string): NavResult {
		const r = (s?.model.data as { results?: { plots?: Array<{ id?: unknown; type?: unknown }> } } | null)?.results?.plots ?? [];
		const done = openPlotById(opener, r, id);
		if (done.ok) mobilePane = 'graphics';
		// the group is open, but its values belong to a study that is not solved: said to the caller too
		const need = done.ok && s ? plotUnsolved(s.model.data, id, s.solvedStudy).filter((x) => !s!.resultsFor(x)) : [];
		return need.length ? { ...done, message: need.map(notSolvedText).join('; ') } : done;
	}
	const ctxOf = () => ({ data: s?.model.data ?? null, mesh: s?.mesh ?? null, sol: s?.solution && s.mesh && s.solution.meshHash === s.mesh.hash ? s.solution : null, study: s?.answers ?? null, names: resultNames, params: s?.activeParams ?? null });
	let importing = $state(false);
	/** the first plots and the table of a solved study in one operation (state/first-results.svelte.ts) */
	const firstKeep = new FirstKeep(() => s);
	async function keepFirst() {
		await firstKeep.prepare();
		await modelOp({ op: 'add', parent: '/results', type: 'plot-and-table' }, 'keep as plot and table');
	}
	// evaluations that were added or changed after a sweep get their values at its points too, shown or kept
	$effect(() => { void s?.model.data; if (s && s.status !== 'solving') untrack(() => void s!.followSweep()); });
	async function takeOutlines(list: Imported[]): Promise<boolean> {
		if (!s) return false;
		const r = await applyTreeOp(editHost(), { op: 'shapes', shapes: [] }, { reg: s.model.reg, make: (_, d) => ({ op: 'shapes', shapes: importShapes(d, list) }) });
		if (!r.ok) { say(`import: ${r.reason}`, true); return false; }
		selected = r.pointer; treeHi = []; highlight = []; mode = 'geometry'; look('result');
		if (phone()) mobilePane = 'graphics';
		return true;
	}
	// ---- what can be made under a row of the tree (state/tool-entries.ts); the tools run where their buttons are
	let picture = $state<ReturnType<typeof Graphics>>();
	let bottom = $state<ReturnType<typeof Bottom>>();
	function toolNo(t: ToolId, row = ''): string {
		if (t === 'import-outline' || isNoteTool(t)) return '';
		if (t === 'pin-probes') return bottom?.pinNo() ?? 'no picture';
		if (t === 'plot-and-table') return firstKeep.no();
		if (t !== 'sweep') return picture?.toolNo(t, row) ?? 'no picture';
		const d = s?.model.data as { studies?: Array<{ type?: string }>; params?: object } | null;
		return !d?.studies?.some((x) => x.type !== 'parametric') ? 'add the study to repeat first' : !Object.keys(d.params ?? {}).length ? 'add a parameter first' : '';
	}
	const menuFor = (n: TreeNode): NodeEntry[] => (s ? nodeEntries(n, ctxOf(), s.model.reg, toolNo) : []);
	async function startTool(t: ToolId, row = '') {
		if (t === 'save-view') { await picture?.startTool(t, row); return; }
		if (t === 'import-outline') { importing = true; return; }
		if (t === 'sweep') { toSetting('/studies', 'sweep'); return; }
		if (isNoteTool(t)) { toSetting(TOOLS[t].at, '+'); return; }
		if (t === 'pin-probes') { const at = await bottom?.pinAll(); if (at) treeSelect(at); return; }
		if (t === 'plot-and-table') { await keepFirst(); return; }
		picking.stop();
		look('result');
		if (!show2d) pane = '2d';
		if (phone()) { mobilePane = 'graphics'; runPane = false; }
		await picture?.startTool(t);
	}
	/** refusal or note of the last model tree op (shown under the tree) */
	let treeMsg = $state<{ text: string; bad: boolean; /** of a form: said there too when the tree does not show */ form?: boolean } | null>(null);
	let treeMsgT: ReturnType<typeof setTimeout> | undefined;
	function say(text: string, bad: boolean, form = false) {
		treeMsg = { text, bad, form };
		clearTimeout(treeMsgT);
		treeMsgT = setTimeout(() => (treeMsg = null), bad || form ? 9000 : 4000);
		if (bad) appLog.warn(text); else appLog.info(text);
	}
	const editHost = (): EditHost => s!.model;
	const light = new RowLight();
	/** a drawn shape is one operation like "+ of Geometry"; it is chosen in the tree, and the picture stays in front */
	const drawing = new Drawing(() => s, async (type, settings) => {
		if (!s) return false;
		const r = await applyTreeOp(editHost(), { op: 'add', parent: '/geometry', type, settings }, { reg: s.model.reg });
		if (!r.ok) { say(`draw: ${r.reason}`, true); return false; }
		selected = r.pointer; treeHi = []; highlight = [];
		return true;
	});
	/** the table of the chosen shape, and the names its lit row stands for in a 3D picture */
	const rowsOf = $derived.by(() => {
		const f = node?.kind === 'feature' && s ? (getAt(s.model.data, node.pointer) as { type?: string } | undefined) : undefined;
		return f?.type === 'polygon' || f?.type === 'polyline' ? { pointer: `${node!.pointer}/settings/points`, kind: 'points' as const, of: node!.pointer } : f?.type === 'extrude' ? { pointer: `${node!.pointer}/settings/layers`, kind: 'layers' as const, of: node!.pointer } : null;
	});
	const litIds = $derived.by((): string[] => {
		const l = light.at, d = s?.model.data as { geometry?: { features?: Array<{ id?: string; settings?: { layers?: Array<{ id?: string; sketch?: string[] }> } }> } } | null;
		const f = l && d?.geometry?.features?.[Number(l.pointer.split('/')[3])];
		if (!f || !l) return [];
		if (l.pointer.endsWith('/points')) return [`bnd:${f.id}.e${l.row}`];
		const y = f.settings?.layers?.[l.row];
		return y ? (y.sketch ?? []).map((k) => `dom:${k}.${y.id ?? `L${l.row}`}`) : [];
	});
	// ---- a selection field filled in the picture (picking.svelte.ts)
	const picking = new Picking(() => s, (op, what, at) => modelOp(op, what, at), (entry) => { selected = entry; });
	// an edit from elsewhere, such as Undo, can move or take away the entry that is filled
	$effect(() => { void s?.model.data; untrack(() => { picking.keep(); if (picking.on) picking.sync(); }); });
	/** clicks in the picture fill this field */
	function pickStart(pointer: string, kinds: readonly string[], fresh = false) {
		if (!s?.mesh || s.picture?.sketch) return;
		const label = findNode(tree, pointer.slice(0, pointer.lastIndexOf('/')))?.label ?? node?.label ?? '';
		if (mode === 'results') mode = 'geometry';
		look('result');
		if (!show2d) pane = '2d';
		treeHi = []; highlight = [];
		picking.start({ pointer, kinds, label, fresh });
		if (phone()) { mobilePane = 'graphics'; runPane = false; }
	}
	function onpick(f: Field, on: boolean) { if (!on) picking.stop(); else if (f.widget.kind === 'selection') pickStart(f.pointer, f.widget.kinds); }
	function pickDone() { picking.stop(); if (phone()) mobilePane = 'settings'; }
	/** the required selection of an entry: at once after it was added (`fresh`: copied, so the first click replaces it), or while it is empty */
	async function pickFor(at: string, fresh = false, always = false) {
		await tick();
		const v = s && walker ? (nodeValue(at) as Record<string, unknown> | undefined) : undefined;
		if (!v || !walker || node?.pointer !== at) return;
		const f = walker.fields(s!.model.data, at, v).find((x) => x.widget.kind === 'selection' && (x.required || (Array.isArray(x.value) && !x.value.length)));
		if (f?.widget.kind === 'selection' && (fresh || always || !(f.value as unknown[] | undefined)?.length)) pickStart(f.pointer, f.widget.kinds, fresh && !!(f.value as unknown[] | undefined)?.length);
	}
	const nodeValue = (p: string): unknown => p.split('/').slice(1).reduce<unknown>((x, k) => (x as Record<string, unknown> | null | undefined)?.[k.replace(/~1/g, '/').replace(/~0/g, '~')], s?.model.data);
	$effect(() => {
		const at = picking.at;
		if (at && (mode === 'results' || front.view !== 'result' || !s?.mesh || !node || !`${at.pointer}/`.startsWith(`${node.pointer}/`))) untrack(() => picking.stop());
	});
	/** one model tree op (also the host hook for agent tools: state/edit-ops.ts applyTreeOp with the agent's log) */
	async function modelOp(op: TreeOp, what: string, at?: (data: unknown) => string | null): Promise<boolean> {
		if (!s) return false;
		const r = await applyTreeOp(editHost(), op, { reg: s.model.reg, validate: (d) => validateSpec(d, s!.model.reg).issues, results: firstKeep.patch, ...(at ? { at } : {}) });
		if (!r.ok) { say(`${what}: ${r.reason}`, true); return false; }
		// the form of the notes stays as it is
		if (op.op === 'select' || noteBlockOf(r.pointer)) return true;
		say(`${what}: done${r.note ? `; ${r.note}` : ''}`, false);
		if (op.op === 'delete') selectNear(r.pointer); else treeSelect(r.pointer);
		if (op.op === 'add' || op.op === 'duplicate') await pickFor(r.pointer, op.op === 'duplicate');
		return true;
	}
	/** one operation on the rows of a list; of a shape the names of edges, corners and layers follow */
	async function editRows(pointer: string, edit: RowsEdit, what: string): Promise<void> {
		if (!s) return;
		const now = (d: unknown) => { const v = getAt(d, pointer); return Array.isArray(v) ? (v as unknown[]) : []; };
		if (!pointer.startsWith('/geometry/features/')) {
			try { await s.model.edit((d) => { const e = edit(now(d)); return e ? setOp(d, pointer, e.rows.length ? e.rows : undefined) : null; }, what); } catch (err) { say(`${what}: ${(err as Error).message}`, true); }
			return;
		}
		const r = await applyTreeOp(editHost(), { op: 'rows', pointer, rows: [] }, { reg: s.model.reg, reason: what, make: (op, d) => { const e = edit(now(d)); return e ? { ...op, ...e } as TreeOp : ''; } });
		if (!r.ok) { if (r.reason && !/already$/.test(r.reason)) say(`${what}: ${r.reason}`, true); } else if (r.note) say(`${what}: ${r.note}`, false);
	}
	function selectNear(pointer: string) {
		let p = pointer;
		while (p && !findNode(tree, p)) p = p.slice(0, p.lastIndexOf('/'));
		selected = p || '/params';
	}
	async function addEntry(e: NodeEntry) {
		if (!s) return;
		if ('tool' in e) { await startTool(e.tool, e.row); return; }
		if ('parent' in e) { await modelOp({ op: 'add', parent: e.parent, type: e.type, ...(e.from ? { from: e.from } : {}), ...(e.to ? { to: e.to } : {}) }, `add ${e.label}`); return; }
		try {
			// built from the model as the edit before it left it: two quick clicks share one solution dataset
			let made: ReturnType<typeof addPatch> = null, off: ReturnType<typeof alone> = { ops: [], ids: [] };
			const op = await s.model.edit((d) => { const ctx = { ...ctxOf(), data: d }; made = addPatch(ctx, e, leaveOpen(buildNode(ctx, e), ctx.mesh)); if (!made) return null; off = alone(d, made.pointer, e.type); return [...made.patch, ...off.ops]; }, () => `add ${e.label} ${made?.id}`);
			const a = made as ReturnType<typeof addPatch>;
			if (!op || !a) return;
			treeSelect(a.pointer);
			if (off.ids.length) say(`${a.id} is drawn now; ${off.ids.join(', ')} is switched off`, false);
			if (e.section === 'plots' && !e.group) show(a.id, e.type);
			await pickFor(a.pointer);
		} catch (err) { appLog.error(`add ${e.label}: ${(err as Error).message}`); }
	}
	/** the menu of a tree row; Delete says how many nodes that read a results node go with it */
	const actionsFor = (n: TreeNode) => (s ? nodeActions(n, siblingsOf(s.model.data, n.pointer), n.kind === 'result' ? cascadeRemovePatch(s.model.data, n.pointer).removed.length - 1 : 0, deleteFrom(s.model.data, n.pointer)) : []);
	async function treeAction(n: TreeNode, a: TreeAction) {
		if (!s) return;
		try { await treeAction0(n, a); } catch (err) { appLog.error(`${a} ${n.label}: ${(err as Error).message}`); }
	}
	async function treeAction0(n: TreeNode, a: TreeAction) {
		if (!s) return;
		const d = s.model.data;
		if (a === 'show') { treeSelect(n.pointer); mobilePane = 'graphics'; return; }
		if (a === 'yaml') {
			const text = nodeYaml(s.model.text, n.pointer);
			try { await navigator.clipboard.writeText(text); say(`${n.label} copied as YAML`, false); } catch { say('The browser refused the clipboard', true); }
			return;
		}
		if (a === 'repeat') {
			const r = await applyTreeOp(editHost(), { op: 'repeat', pointer: n.pointer }, { reg: s.model.reg, make: (op, m) => ({ ...op, settings: repeatStart(m, n.pointer, drawing.scope, drawing.unit) }) as TreeOp });
			if (r.ok) treeSelect(r.pointer); else say(`repeat ${n.label}: ${r.reason}`, true);
			return;
		}
		const gone = a === 'delete' && n.kind === 'result' ? cascadeRemovePatch(d, n.pointer).removed : [];
		const op: TreeOp = a === 'delete' ? { op: a, pointer: n.pointer, free: true } : a === 'duplicate' || a === 'toggle' ? { op: a, pointer: n.pointer } : { op: 'move', pointer: n.pointer, by: a === 'up' ? -1 : 1 };
		if (!(await modelOp(op, `${a === 'toggle' ? (n.off && !n.offByGroup ? 'enable' : 'disable') : a === 'up' || a === 'down' ? 'move' : a} ${n.label}${a === 'up' || a === 'down' ? ` ${a}` : ''}`))) return;
		if (plot2d && gone.includes(plot2d)) plot2d = null;
		if (plot1d && gone.includes(plot1d)) plot1d = null;
	}
	function renameNode(n: TreeNode, id: string) { void modelOp({ op: 'rename', pointer: n.pointer, id }, `rename ${n.label} to ${id}`); }
	/** a 1D group exists to show (selected or the first one) */
	const g1 = $derived.by(() => {
		const ps = ((s?.model.data as { results?: { plots?: Array<{ id?: unknown; type?: unknown }> } } | null)?.results?.plots ?? []);
		return plot1d && ps.some((g) => g?.id === plot1d && g.type === 'plot1d') ? plot1d : null;
	});
	const show1d = $derived(!!g1 && (split || pane === '1d'));
	const show2d = $derived(!show1d || split);
	/** the shown 2D group still exists (a delete or undo can remove it) */
	const g1label = $derived(((s?.model.data as { results?: { plots?: Array<{ id?: unknown; label?: string }> } } | null)?.results?.plots ?? []).find((g) => g?.id === g1)?.label ?? g1);
	const g2id = $derived(plot2d && ((s?.model.data as { results?: { plots?: Array<{ id?: unknown }> } } | null)?.results?.plots ?? []).some((g) => g?.id === plot2d) ? plot2d : null);
	const activePtr = $derived.by(() => {
		const ps = ((s?.model.data as { results?: { plots?: Array<{ id?: unknown }> } } | null)?.results?.plots ?? []);
		const id = show1d && !split ? g1 : g2id;
		const i = ps.findIndex((g) => g?.id === id);
		return i >= 0 ? `/results/plots/${i}` : '';
	});
	// the guide of a first visit waits for a solution and says how this picture is turned (lib/guide)
	$effect(() => { bench.view = show1d && !split ? 'line' : s?.mesh?.dim === 3 ? '3d' : '2d'; bench.solved = s?.solvedSeq ?? 0; bench.busy = s?.status === 'solving'; });
	const hiShown = $derived(litIds.length ? litIds : highlight.length ? highlight : treeHi);

	/** session view for the headline numbers: the params of the displayed dataset (sweep point) */
	const hasSweep = $derived(!!s?.sweep);
	const hv = $derived.by(() => {
		const x = s;
		if (!x || !hasSweep) return x;
		return {
			get solution() { return x.solution; }, get mesh() { return x.mesh; }, post: x.post,
			get staleSolution() { return x.staleSolution; }, get solutionCoarse() { return x.solutionCoarse; }, get solvedStudy() { return x.solvedStudy; }, get answers() { return x.answers; },
			get caseFilled() { return x.caseFilled; }, get caseInfo() { return x.caseInfo; },
			model: { get parsed() { return { params: x.activeParams }; }, get data() { return x.model.data; } }
		} as unknown as Session;
	});

	function goModel(id: string) { location.href = `?sim=${encodeURIComponent(id)}`; }
	/** a model of the visitor, or a text that could not be kept; Back finds the changes of the example that was open */
	function goOwn(at: { id: string } | { text: string }) {
		if (!own.mine && s?.model.sharePatch().length) history.replaceState(history.state, '', shareLink());
		location.href = 'id' in at ? `?own=${encodeURIComponent(at.id)}` : `?new=${Date.now()}#m=${encodeText(at.text)}`;
	}
	$effect(() => { const at = own.id ? `own:${own.id}` : carried ? `m:${shortHash(carried)}` : simId; if (s) untrack(() => drafts.open(at)); });
	/** the start page; changes of an example stay in its address, so Back finds them */
	function goNew() {
		if (!own.mine && s?.model.sharePatch().length) history.replaceState(history.state, '', shareLink());
		location.href = location.pathname;
	}
	/** the open model as one of the visitor's own */
	function copyOpen() {
		if (!s) return;
		const c = { text: s.model.text, log: s.model.jsonl() }, r = own.add(c);
		goOwn('id' in r ? r : { text: c.text });
	}
	const ownTitle = $derived.by(() => {
		const d = own.mine ? (s?.model.data as { title?: string; physics?: Array<{ id: string; type: string }>; couplings?: Array<{ type: string; from: string; to: string }> } | null) : null;
		if (!d) return null;
		const type = (id: string) => d.physics?.find((p) => p.id === id)?.type ?? id;
		return { title: d.title ?? '', physics: [...new Set((d.physics ?? []).map((p) => p.type))], couplings: (d.couplings ?? []).map((c) => ({ type: c.type, from: type(c.from), to: type(c.to) })) };
	});
	const shareLink = () => withViewCode(own.mine ? `${location.origin}${location.pathname}?shared#m=${encodeText(s?.model.text ?? '')}` : `${location.origin}${location.pathname}?sim=${encodeURIComponent(simId)}${s?.model.sharePatch().length ? `#d=${s.model.shareCode()}` : ''}`);
	/** from a locked control above the picture to its setting: the node in the tree, the panel open, the field marked and in focus */
	function toSetting(at: string, key: string) {
		nodePick();
		selected = at; treeHi = []; editId = null;
		settingsTab = 'form';
		if (panes.shut.settings) panes.toggle('settings', false);
		if (phone()) agentOpen = false;
		mobilePane = 'settings';
		treeView?.reveal(at);
		void tick().then(() => { if (node?.pointer === at) folds.target = { node: at, key, mark: true }; });
	}
	/** from a line of what is missing to the place that settles it: marked and in focus, an empty selection ready for clicks */
	function lead(i: OpenItem) {
		mode = mode === 'results' ? 'geometry' : mode;
		if (i.key) { toSetting(i.pointer, i.key); return; }
		if (panes.shut.settings) panes.toggle('settings', false);
		if (phone()) agentOpen = false;
		jump(i.pointer, true);
		if (node) { treeView?.reveal(node.pointer); if (!phone()) void pickFor(node.pointer, false, i.pointer.endsWith('/select')); }
	}
	function jump(pointer: string, mark = false) {
		let p = pointer;
		while (p && !findNode(tree, p)) p = p.slice(0, p.lastIndexOf('/'));
		nodePick();
		selected = p || '';
		settingsTab = 'form';
		mobilePane = 'settings';
		folds.target = pointer === p && !mark ? null : { node: p, pointer, ...(mark ? { mark: true } : {}) };
	}
	/** counted steps of the run and the time left (on a second line where the bar is full) */
	const tally = $derived(s?.status === 'solving' ? appLog.brief : null);
	const statusText = $derived(!s ? '' : s.status === 'solving' ? ['computing', tally?.count].filter(Boolean).join(', ') : s.status === 'meshing' ? 'meshing' : s.status === 'unavailable' ? 'results unavailable' : s.status === 'error' ? 'error' : s.status === 'solved' ? `solved ${fmtMs(s.lastOutcomeMs)}` : s.meshInfo ? `meshed ${fmtMs(s.meshInfo.roundTripMs)}` : '');
</script>

<!-- one button: opens all while anything is closed, then closes all -->
{#snippet foldAll(all: boolean, no: string, set: (open: boolean) => void)}<span class="folds"><Tool icon={all ? 'collapse' : 'expand'} name={all ? 'Collapse all' : 'Expand all'} kind="bare" {no} onclick={() => set(!all)} /></span>{/snippet}

<Tip />
{#if gone}
	<OwnGone {...gone} />
{:else if failed}
	<div class="fail">Failed to open {simId || 'the model'}: {failed}</div>
{:else}
	<div class="wb" class:chat={agentOpen} bind:clientHeight={wbH} style="--tw: {eff.tree}px; --sw: {eff.settings}px; --bh: {eff.bottom}px; --cw: {eff.agent}px">
		<div bind:clientHeight={topH}><TopBar page="workbench" sim={simId || undefined} edits={() => ({ code: !own.mine && s?.model.sharePatch().length ? s.model.shareCode() : '', self: own.mine ? location.href : shareLink() })}>
			<LibraryPicker current={simId} onpick={goModel} available={LIB_IDS} entries={LIB_ENTRIES} own={ownTitle}>
				{#snippet top(query, close)}<OwnList {query} reg={s?.model.reg ?? null} onopen={(id) => goOwn({ id })} onnew={() => { close(); goNew(); }} ongone={() => (location.href = location.pathname)} />{/snippet}
			</LibraryPicker>
			<Tool icon="add" name="New model" word="New" onclick={goNew} />
			<Tool icon="duplicate" name="Copy" tip="this model as one of yours" no={s ? '' : 'model is loading'} onclick={copyOpen} />
			{#if studyPhys.length > 1}<span class="phys" data-tip={`${physNames}\nPhysics solved by the chosen study (couplings set the solve order); in the file ${studyPhys.join(', ')}`}>{physNames}</span>{/if}
			{#if s && studies.length > 1}
				<select class="study" value={runStudyId ?? ''} onchange={(e) => { if (s) s.study = (e.currentTarget as HTMLSelectElement).value; }} data-tip={`Study that Compute solves\n${studies.map((x) => `${x.id === runStudyId ? '> ' : '  '}${studyTip(x)}`).join('\n')}`}>
					{#each studies as x (x.id)}<option value={x.id} title={x.label}>{x.id}: {brief(x.label ?? plainType('study', x.type))}</option>{/each}
				</select>
			{/if}
			<span class="brk"></span>
			<div class="seg icons" role="group" aria-label="Run">
				<Tool icon="mesh" name="Mesh" tip="build it again" no={!s ? 'model is loading' : s.status === 'solving' ? 'a run is under way' : ''} onclick={() => s?.buildMesh()} />
				<Tool icon="run" name="Compute" word="Compute" kind="go" tip={`${runStudyId ? `study ${runStudyId}` : 'mesh and solve'}${solveTime ? `\n${solveTime}` : ''}`} no={!s ? 'model is loading' : s.status === 'solving' ? 'a run is under way' : ''} onclick={() => compute()} />
					<OpenTool list={missing} study={studies.length > 1 ? (runStudyId ?? '') : ''} onlead={lead} onadd={(i) => { if (i.add) void modelOp(i.add.op, i.add.name.toLowerCase()); }} />
				<Tool icon="cancel" name="Cancel" kind="stop" no={!s || (s.status !== 'solving' && s.status !== 'meshing') ? 'nothing runs' : ''} onclick={() => s?.cancel()} />
			</div>
			{#if records !== undefined}<button class="skip" onclick={goMeasured}>Go to the measured results</button>{/if}
			{#if s?.caseInfo && records === undefined}
				<span class="case"><label><input type="checkbox" bind:checked={s.useCase} /> Fill missing values</label><InfoPop label="About missing values">Values that the model does not give come from the reference case, with their sources: {s.caseInfo.materials}. {s.caseFilled.length ? `The last run used ${s.caseFilled.join(', ')}.` : 'The last run used none of them.'}</InfoPop></span>
			{/if}
			<span class="gap"></span>
			<div class="seg icons" role="group" aria-label="Edits">
				<Tool icon="undo" name="Undo" key="Ctrl/Cmd+Z" no={s?.model.canUndo ? '' : 'no edit yet'} onclick={() => s?.model.undo()} />
				<Tool icon="redo" name="Redo" key="Shift+Ctrl/Cmd+Z" no={s?.model.canRedo ? '' : 'nothing undone'} onclick={() => s?.model.redo()} />
			</div>
			<Tool icon="download" name="Download" tip={own.mine && own.unfiled ? 'the model as a file; there is none of its newest state' : 'the model as a file'} mark={own.mine && own.unfiled} no={s ? '' : 'model is loading'} onclick={() => s && own.downloadOpen(s.model)} />
			<ShareButton disabled={!s} stay={own.mine} link={shareLink} oncopied={(u, ok) => appLog.info(ok ? `link copied (${u.length} chars)` : `link: ${u}`)} />
			<Tool icon="agent" name="Agent" tip="edit the model by chat" on={agentOpen} onclick={() => (agentOpen = !agentOpen)} />
			<span class="st" class:run={s?.status === 'solving' || s?.status === 'meshing'} class:warn={s?.status === 'unavailable'} class:crit={s?.status === 'error'} data-tip={[[statusText, tally?.left].filter(Boolean).join(', '), tally?.tip].filter(Boolean).join('\n')}><span>{statusText}{tally?.left ? ',' : ''}</span>{#if tally?.left}{' '}<span>{tally.left}</span>{/if}</span>
			<div class="mob">
				{#each [['tree', 'Model'], ['settings', 'Settings'], ['graphics', 'Graphics'], ['bottom', bottomTab === 'progress' ? 'Progress' : records !== undefined ? 'Measured' : comparedOf(simId) ? 'Compared' : 'Messages']] as const as [p, l] (p)}<button class:on={mobilePane === p && !agentOpen} aria-pressed={mobilePane === p && !agentOpen} onclick={() => { mobilePane = p; runPane = false; agentOpen = false; }}>{l}</button>{/each}
			</div>
		</TopBar><OwnBar ondownload={() => s && own.downloadOpen(s.model)} onopen={goOwn} /></div>
		<div class="main" bind:clientWidth={mainW} style:--left="{stripW}px">
			<PanelStrip items={hiddenPanels} />
			<SidePanel name="Examples" side={examples} visit beside={exBeside} room={exBeside ? exRoom : undefined}><ExampleTree groups={exampleGroups(libraryFor(LIB_IDS, LIB_ENTRIES))} start={LIB_ENTRIES.find((e) => e.id === simId)?.category} model={simId} /></SidePanel>
			<section class="pane tree" class:shut={shut.tree} class:mshow={mobilePane === 'tree'} aria-label="Model Builder">
				<PaneHead name="Model Builder" ontoggle={() => flip('tree', 'Model Builder')}>
					{#snippet tools()}{@render foldAll(!!treeView?.allOpen(), treeView ? '' : 'model is loading', (v) => treeView?.setAll(v))}{/snippet}
				</PaneHead>
					<div class="pb">{#if s}<Tree bind:this={treeView} nodes={tree} oncompute={compute} busy={s.status === 'solving'} selected={node?.pointer ?? ''} onselect={treeSelect} ontake={treeTake} unavailable={s.status === 'unavailable'} menu={menuFor} actions={actionsFor} onadd={addEntry} onaction={treeAction} active={activePtr} onrename={renameNode} onnaming={() => (mobilePane = 'tree')} />{/if}</div>
				{#if treeMsg}<div class="tmsg" class:crit={treeMsg.bad} role={treeMsg.bad ? 'alert' : 'status'} data-tip={treeMsg.text}>{treeMsg.text}</div>{/if}
			</section>
			{#if !shut.tree}<PaneSplitter dir="col" label="Resize Model Builder" size={eff.tree} min={MIN.tree} max={maxOf('tree')} onsize={(px) => panes.set('tree', px, maxOf('tree'))} onreset={() => panes.reset('tree')} onend={panes.save} />{/if}
			<section class="pane settings" class:shut={shut.settings} class:mshow={mobilePane === 'settings'} aria-label="Settings">
				<PaneHead name="Settings" ontoggle={() => flip('settings', 'Settings')}>
					<button class:on={settingsTab === 'form'} onclick={() => (settingsTab = 'form')}>Settings</button>
					<button class:on={settingsTab === 'yaml'} onclick={() => (settingsTab = 'yaml')} data-tip={drafts.yaml ? 'Model file as text; a typed text is not applied yet' : 'Model file as text'}>YAML{drafts.yaml ? ' (draft)' : ''}</button>
					{@render foldAll(folds.allOpen, settingsTab !== 'form' ? 'Settings tab only' : folds.any ? '' : 'no groups here', (v) => folds.setAll(v))}
				</PaneHead>
				<div class="pb">
					{#if s && walker}
							{#if settingsTab === 'form'}<div class="scroll"><Settings onsay={(t) => say(t, false, true)} {s} {node} {walker} {folds} oncompute={compute} menu={menuFor} onadd={addEntry} onaction={treeAction} onrename={renameNode} onop={modelOp} onrows={editRows} {light} {picking} camera={picture ? { no: picture.viewNo, save: picture.saveView, back: picture.backToView } : null} {onpick} {tryOptions} onlead={(to) => lead({ ...to, text: '', kind: 'note' })} onshow={(p) => { const g = nodeAt(s!.model.data, p); if (g) show(String(g.node.id), String(g.node.type)); }} shown={activePtr} /></div>{:else}<YamlTab m={s.model} />{/if}
					{/if}
				</div>
				{#if treeMsg?.bad || treeMsg?.form}<div class="tmsg here" class:crit={treeMsg.bad} class:alone={shut.tree} role={treeMsg.bad ? 'alert' : 'status'}>{treeMsg.text}</div>{/if}
			</section>
			{#if !shut.settings}<PaneSplitter dir="col" label="Resize Settings" size={eff.settings} min={MIN.settings} max={maxOf('settings')} onsize={(px) => panes.set('settings', px, maxOf('settings'))} onreset={() => panes.reset('settings')} onend={panes.save} />{/if}
			<section class="graphics" class:mshow={mobilePane === 'graphics'}>
					{#if s}
						<div class="gtabs tabrow" role="tablist" aria-label="Graphics">
							{#each [['result', 'Result'], ['convergence', 'Convergence']] as const as [k, l] (k)}<button role="tab" aria-selected={front.view === k} class:on={front.view === k} onclick={() => look(k)}>{l}</button>{/each}
						</div>
						<div class="cvp" class:hide={front.view !== 'convergence'}><ConvergenceTab {s} /></div>
						<div class="gview" class:split={show1d && show2d} class:hide={front.view !== 'result'}>
							<div class="g2" class:hide={!show2d}>
								<div class="gv">
								<Graphics bind:this={picture} {s} bind:mode={() => mode, (m) => { mode = m; look('result'); }} bind:step={gstep} {stepPick} bind:stepDrawn stepKeys={front.view === 'result' && show2d} onstep={(k, saved) => { modeAsk = saved && k !== null ? { step: k, seq: s!.solvedSeq } : null; }} onsetting={toSetting} {fitKey} highlight={hiShown} focus={roi} mirror={MIRROR[simId] ?? null} {probes} onprobe={() => (bottomTab = 'table')}
									plot={g2id} onplot={(id) => { if (id && show1dOf(id)) return; if (!id && stepPick !== null) gstep = stepPick; modeAsk = null; plot2d = id; if (id) { const ps = (s?.model.data as { results?: { plots?: Array<{ id?: unknown }> } } | null)?.results?.plots ?? []; const i = ps.findIndex((g) => g?.id === id); if (i >= 0) selected = `/results/plots/${i}`; } else treeToPlot(true); }}
									{editLine} tools {picking} {drawing} {light} rows={rowsOf} shape={node?.kind === 'feature' ? node.pointer : ''} onmissing={missing.items?.length ? () => (missing.open = true) : undefined} onshape={() => toSetting('/geometry', '+')} onentity={fromView} oncreated={(r) => { selected = r.pointer; editId = r.dataset; if (r.group) { plot1d = r.group; split = true; } }} onshortcut={(r) => { if (r.group) show(r.group, 'plot2d'); editId = null; selected = r.pointer; settingsTab = 'form'; }} ondragms={(ms) => (dragMs = ms)} />
								{#if picking.on}<PickBar {picking} ondone={pickDone} />{/if}
				{#if g1 && !show1d}<button class="g1btn" data-tip={`Show the 1D plot group ${g1}`} onclick={() => { pane = '1d'; treeToPlot(true); }}>1D: {g1}</button>{/if}
								</div>
								{#if hv}<Headlines s={hv} />{/if}
								{#if mode === 'results' && firstKeep.offered}<FirstResults onkeep={keepFirst} onclose={() => firstKeep.dismiss()} />{/if}
							</div>
							{#if show1d && g1}
								<div class="g1">
									<div class="g1h compact">
										<span class="mono g1n" data-tip={`${g1label} (1D plot group ${g1})`}>{g1label}</span>
										<span class="gap"></span>
										{#if line}<StepPick {...line} />{/if}
										<Tool icon="split" name="Split" tip="field above, graph below" on={split} onclick={() => { split = !split; if (!split) pane = '1d'; }} />
										<Tool icon="surface" name="Field" tip="show the 2D view" no={split ? 'already above' : ''} onclick={() => (pane = '2d')} />
										<Tool icon="close" name="Close" tip="back to the field" onclick={() => { pane = '2d'; split = false; }} />
									</div>
									<div class="g1b"><Plot1D {s} group={g1} onsetting={toSetting} bind:line alone={!split} keys={front.view === 'result'} onms={(ms) => { plotMs = ms; plotSeq++; }} /></div>
								</div>
							{/if}
						</div>
					{:else}<div class="loading dim">Loading model...</div>{/if}
			</section>
			{#if agentOpen}<PaneSplitter dir="col" label="Resize Agent panel" sign={-1} size={eff.agent} min={MIN.agent} max={maxOf('agent')} onsize={(px) => panes.set('agent', px, maxOf('agent'))} onreset={() => panes.reset('agent')} onend={panes.save} />{/if}
			<section class="pane agent" class:hidden={!agentOpen} aria-label="Agent">
				<PaneHead name="Agent" at="right" ontoggle={() => (agentOpen = false)}>
					<span class="anm">Agent</span>
					<span class="folds"><Tool icon="select" name="Clear highlight" kind="bare" no={highlight.length ? '' : 'nothing highlighted'} onclick={() => (highlight = [])} /></span>
				</PaneHead>
				<div class="pb">{#if s && agentMounted}<AgentPanel {s} nav={navHost} />{/if}</div>
			</section>
		</div>
		{#if shut.bottom}<div class="edge"></div>{:else}<PaneSplitter dir="row" label="Resize bottom panel" sign={-1} size={eff.bottom} min={MIN.bottom} max={maxOf('bottom')} onsize={(px) => panes.set('bottom', px, maxOf('bottom'))} onreset={() => panes.reset('bottom')} onend={panes.save} />{/if}
		<section class="bottom" class:mshow={mobilePane === 'bottom'}>
			{#if s}<Bottom bind:this={bottom} {s} bind:tab={bottomTab} shut={shut.bottom} ontoggle={(v) => panes.toggle('bottom', v)} onjump={(p) => jump(p, true)} open={missing} onlead={lead} {probes} step={stepPick ?? stepDrawn ?? gstep} onrow={(t) => { modeAsk = { target: t }; look('result'); }} onstep={(k) => { gstep = k; modeAsk = { step: k, seq: s!.solvedSeq }; mode = 'results'; pane = '2d'; look('result'); }} measured={records} />{/if}
		</section>
	</div>
{/if}
{#if importing}<ImportOutline onclose={() => (importing = false)} ontake={takeOutlines} />{/if}

<style>
	.fail { padding: 20px; color: var(--crit); }
	.wb { height: 100%; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto var(--bh); background: var(--bg); }
	.phys { flex: 1000 1 30px; max-width: max-content; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--ink-2); white-space: nowrap; padding: 0 4px; }
	.study { flex: 1000 1 60px; max-width: 120px; }
	.gap { width: 8px; flex: none; }
	/* phones: the model on its own row, the actions under it */
	.brk { display: none; }
	/* shown while it has the keyboard focus */
	.skip:not(:focus) { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); }
	.case { display: flex; align-items: center; gap: 3px; font-size: 11px; color: var(--ink-2); white-space: nowrap; }
	.case label { display: inline-flex; align-items: center; gap: 3px; }
	/* room for the longest state in any font (the unseen text below it); in a narrow window the model name gives way */
	.st::after { content: 'about 10 min 30 s left'; display: block; height: 0; visibility: hidden; white-space: nowrap; }
	.st { flex: 1 0 0; min-width: min-content; margin-left: 8px; font-size: 11px; color: var(--ink-3); overflow: hidden; }
	/* two lines (a wide font) are as high as the buttons: the panels stay in place when the time left appears */
	.st.st { line-height: 12px; }
	.st > span { display: inline-block; white-space: nowrap; }
	.st.run { color: var(--info); }
	.st.warn { color: var(--warn); }
	.st.crit { color: var(--crit); }
	.mob { display: none; margin-left: auto; }
	.main { position: relative; display: flex; min-height: 0; }
	.tree { flex: 0 0 var(--tw); }
	.settings { flex: 0 0 var(--sw); }
	.agent { flex: 0 0 var(--cw); }
	.agent.hidden { display: none; }
	@media (min-width: 761px) { .main > .pane.shut { display: none; } }
	.edge { height: 1px; background: var(--line); }
	.tmsg { font-size: 11px; padding: 2px 6px; border-top: 1px solid var(--line); color: var(--ink-2); max-height: 64px; overflow: auto; }
	.tmsg.crit { color: var(--crit); }
	/* a refusal is said beside the form where the tree does not show */
	.tmsg.here:not(.alone) { display: none; }
	.anm { padding: 0 8px; }
	.folds { display: inline-flex; margin-left: auto; }
	.scroll { position: absolute; inset: 0; overflow: auto; }
	.graphics { flex: 1 1 0; min-width: 0; position: relative; }
	.gtabs { display: flex; height: 24px; border-bottom: 1px solid var(--line); }
	.cvp { position: absolute; inset: 24px 0 0; }
	.cvp.hide, .gview.hide { display: none; }
	.gview { position: absolute; inset: 24px 0 0; display: grid; grid-template-rows: minmax(0, 1fr); }
	.gview.split { grid-template-rows: minmax(0, 1fr) minmax(0, 1fr); }
	.g2, .g1 { position: relative; min-height: 0; overflow: hidden; }
	.g2 { display: flex; flex-direction: column; }
	.gv { position: relative; flex: 1 1 0; min-height: 0; }
	.g2.hide { display: none; }
	.g1 { display: grid; grid-template: 24px minmax(0, 1fr) / minmax(0, 1fr); background: var(--bg); }
	.gview.split .g1 { border-top: 1px solid var(--line); }
	.g1n { flex: 0 1000 auto; min-width: 40px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.g1h { display: flex; align-items: center; gap: 3px; padding: 0 4px; font-size: 11px; color: var(--ink-2); border-bottom: 1px solid var(--line); }
	.g1b { position: relative; min-height: 0; }
	/* one line above the notes of the picture (gfx/GfxNotes.svelte) */
	.g1btn { position: absolute; right: 90px; bottom: 44px; height: 20px; font-size: 11px; }
	@media (max-width: 760px) { .g1btn { right: 6px; bottom: 96px; } }
	.loading { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
	.bottom { position: relative; min-height: 0; }
	/* the icons of the model picker say it too */
	@media (max-width: 1100px) { .phys, .gap { display: none; } }
	@media (max-width: 760px) { .tmsg.here:not(.alone) { display: block; } }
	/* the list of modes in the head has the height of a finger there (StepPick.svelte) */
	@media (max-width: 760px), (pointer: coarse) { .g1 { grid-template-rows: 33px minmax(0, 1fr); } }
	@media (max-width: 760px) {
		.wb { grid-template-rows: auto minmax(0, 1fr) 0 0; }
		.case { display: none; }
		.brk { display: block; flex: 0 0 100%; }
		.mob { display: flex; margin-left: 0; width: 100%; }
		.mob button { flex: 1; }
		.st { display: none; }
		.main > :global(.sp), .main > :global(.slot), .main > :global(.folded) { display: none; }
		.tree, .settings, .agent, .graphics { display: none; flex: 1 1 0; border-right: 0; }
		.pane.mshow { display: flex; }
		.graphics.mshow { display: block; }
		.bottom { display: none; }
		/* the log pane takes the main grid row (row 2): the toolbar and pane switcher above stay reachable (audit B2) */
		.bottom.mshow { display: block; grid-row: 2; grid-column: 1; }
		.wb:has(.bottom.mshow) .main { display: none; }
		.wb > :global(.sp), .edge { display: none; }
		/* the open Agent takes the place of the pane; the pane buttons close it */
		.wb.chat .main { display: flex; }
		.wb.chat .main > .pane:not(.agent), .wb.chat .graphics, .wb.chat .bottom { display: none; }
		.wb.chat .agent { display: flex; }
	}
</style>
