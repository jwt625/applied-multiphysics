<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Play view per hero (DevLog-001 Q8, DevLog-011 s.1.7, DevLog-096): a large canvas with drag handles, named sliders
	// with exact fields bound to spec params, conditions to choose from, presets, a description read from the model,
	// share-by-URL (the spec diff), coarse re-mesh / re-solve while dragging. What a view offers stands in setup.ts.
	// Every drag is one coalesced operation in the same op log as the workbench.
	import { onMount, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { units, type ParamInfo } from '@amp/spec';
	import { loadSimText, PLAY_SPEC } from '../sims';
	import { loadPhysics, moduleList } from '../engine/physics';
	import { appRegistry } from '../engine/registry';
	import { Session } from '../workbench/session.svelte';
	import { decodeShare } from '../state/diff';
	import { paramPatchSI, paramViews, type ParamView } from '../state/params';
	import { appLog } from '../state/log.svelte';
	import { fmt, fmtEng, fmtMs } from '../gfx/ticks';
	import Graphics, { type Mode } from '../gfx/Graphics.svelte';
	import type { Handle } from '../gfx/Canvas2D.svelte';
	import ParamSlider from '../ui/ParamSlider.svelte';
	import Tip from '../ui/Tip.svelte';
	import ShareButton from '../ui/ShareButton.svelte';
	import TopBar from '../ui/TopBar.svelte';
	import Tool from '../ui/Tool.svelte';
	import PlayPicker from './PlayPicker.svelte';
	import PaneHead from '../ui/PaneHead.svelte';
	import PaneSplitter from '../ui/PaneSplitter.svelte';
	import { playPanes, PLAY_MIN } from './panes';
	import { PLAY_VIEWS } from './views';
	import { ACCURACY, BAND, cavityMirror, FIELD_WORDS, FOCUS, HANDLES, MIRROR } from './heroes';
	import HeroHead from './HeroHead.svelte';
	import About from './About.svelte';
	import MiniPlot, { type Line } from './MiniPlot.svelte';
	import { conditionsOf, edgeTags, materialsOf, outlineOf } from './conditions';
	import { axisField, cancels, changedOf, choicesOf, editPatch, full, heatersOn, loopsOf, nameFull, nameOf, paramsInUse, presetPatch, SETUP, type Choice, type Data, type Now, type Preset } from './setup';
	import { cavityChart } from './closed';
	import { friendlyIssues } from '../state/issues';
	import { unitLabel } from '../gfx/units';
	import { HOOKS } from '../shell/hooks';
	import AgentPanel from '../agent/AgentPanel.svelte';
	import { makeNavHost, type NavigationHost } from '../state/nav.svelte';
	import type { ProviderAdapter } from '@amp/agent';

	let { simId, share = '' }: { simId: string; share?: string } = $props();
	// Pass 2 item 5: the cavity Play view solves the meridional section (emw-axisym, m = 0, 1, 2) and draws the
	// modes revolved in 3D; the 3D Nedelec solver stays available with ?solver=3d
	let solver3d = $state(false);
	const specId = $derived(!solver3d && PLAY_SPEC[simId] ? PLAY_SPEC[simId]! : simId);
	let agentOpen = $state(false);
	let agentMounted = $state(false);
	const panes = playPanes();
	let mainW = $state(0);
	let headH = $state(24);
	/** the view keeps 240 px */
	const maxOf = (k: 'controls' | 'agent') => Math.max(PLAY_MIN[k], (mainW || 1440) - 240 - (k === 'agent' ? (panes.shut.controls ? 24 : PLAY_MIN.controls) : agentOpen ? PLAY_MIN.agent : 0));
	const agentW = $derived(Math.min(panes.size.agent, maxOf('agent')));
	const controlsW = $derived(Math.min(panes.size.controls, Math.max(PLAY_MIN.controls, (mainW || 1440) - 240 - (agentOpen ? agentW : 0))));
	let mock = $state.raw<ProviderAdapter | null>(null);
	$effect(() => { if (agentOpen) agentMounted = true; });

	// navigation host of the Play view (agent tools; UI state only, recorded in the navigation trail; shared factory)
	function navHost(actor: string): NavigationHost {
		return makeNavHost(actor, { setViewMode: (m) => ((mode = m), { ok: true }) }, (tool) =>
			tool === 'focus_node' || tool === 'open_settings' ? 'the Play view has no model tree or settings; open the workbench'
			: tool === 'highlight_selection' ? 'highlight is available in the workbench' : 'camera control is available in the workbench');
	}
	let s = $state.raw<Session | null>(null);
	let step = $state(0);
	let playing = $state(false);
	let failed = $state('');
	let mode = $state<Mode>('geometry');
	/** phones: the aside is a bottom sheet (peek / open) */
	let sheetOpen = $state(false);
	let hasPhysics = $state(false);

	onMount(() => {
		panes.restore();
		try { tagsOn = localStorage.getItem(TAGS) !== '0'; } catch { /* private window */ }
		let alive = true;
		void (async () => {
			try {
				solver3d = new URLSearchParams(location.search).get('solver') === '3d';
				const [text, phys] = await Promise.all([loadSimText(specId), loadPhysics()]);
				const { reg } = appRegistry(phys);
				const sess = await Session.open(specId, text, reg);
				if (!alive) return sess.dispose();
				hasPhysics = moduleList(phys).length > 0;
				sess.autoCompute = hasPhysics;
				// full-accuracy sequence after each full run (nested levels of the paired case; not for the 3D cavity solve)
				if (!solver3d) sess.accuracy = ACCURACY[simId] ?? null;
				if (share) {
					try { await sess.model.apply(decodeShare(share), 'from share URL'); } catch (e) { appLog.error(`share URL: ${(e as Error).message}`); }
				}
				s = sess;
				if (hasPhysics) { mode = 'results'; sess.requestCompute(); } else void sess.buildMesh();
			} catch (e) {
				failed = (e as Error).message;
			}
		})();
		if (HOOKS) (window as unknown as { __ampPlay?: unknown }).__ampPlay = {
			get session() { return s; },
			// tests only: open the agent panel on @amp/agent's scripted mock provider (no network, no key)
			async openAgentMock(steps: unknown[]) { const A = await import('@amp/agent'); mock = new A.ScriptedProvider(steps as never); agentOpen = true; },
			get mock() { return mock; }
		};
		return () => { alive = false; s?.dispose(); };
	});

	const data = $derived((s?.model.data ?? null) as Record<string, unknown> | null);
	const original = $derived((s?.model.originalData ?? null) as Record<string, unknown> | null);
	const all = $derived(new Map(paramViews(data?.params as never, original?.params as never).map((p) => [p.name, p])));
	const info = $derived(s?.model.parsed?.params);
	/** the last model that resolved: names and values stay while a half-typed one does not */
	let lastInfo: Map<string, ParamInfo> | undefined;
	const P = $derived.by(() => (info ? (lastInfo = info) : lastInfo));
	const setup = $derived(SETUP[simId]!);
	const D = $derived(data as unknown as Data | null);
	const choices = $derived(setup && D ? new Map(choicesOf(setup).map((c) => [c.id, c.get(D)])) : new Map<string, string>());
	const chosen = (id: string) => choices.get(id) === 'on' || [...choices.values()].includes(id);
	const inUse = $derived(setup && D ? paramsInUse(setup, D) : []);
	const conditions = $derived(D && P ? conditionsOf(D, P) : []);
	const problem = $derived(D && P ? (setup.problem?.({ data: D, params: P }) ?? '') : '');
	const note = $derived(D && P && !problem ? (setup.note?.({ data: D, params: P, mesh: s?.mesh ?? null }) ?? '') : '');
	const changed = $derived(D && original ? changedOf(setup, D, original as unknown as Data) : []);
	/** what is shown: the solution with the model it belongs to; while a newer one is computed the old pair stays */
	let lastNow: Now | null = null;
	const now = $derived.by((): Now | null => {
		if (!s || !D || !P) return null;
		if (lastNow && s.solution && s.staleSolution && lastNow.sol === s.solution) return lastNow;
		const base = { data: D, params: P, changed, sol: s.solution, mesh: s.mesh, step: 0, kase: (s.caseInfo?.data ?? null) as Record<string, unknown> | null };
		let modes = setup.modes?.(base) ?? [];
		if (simId === 'cylinder-cavity' && !modes.length && s.solution?.steps?.kind === 'eigen') {
			const o = (D as unknown as { materials: Array<{ override: { eps_r: number; mu_r?: number } }> }).materials[0]!.override;
			modes = nameFull(Array.from(s.solution.steps.values), P.get('a')!.si, P.get('d')!.si, o.eps_r, o.mu_r ?? 1);
		}
		return (lastNow = { ...base, modes });
	});
	const shown = $derived(now ? { ...now, step } : null);
	const title = $derived(PLAY_VIEWS.find((v) => v.id === simId)?.title ?? simId);
	const defs = $derived(HANDLES[simId] ?? []);
	const handles = $derived.by((): Handle[] => {
		if (!info || !s?.m2) return [];
		const out: Handle[] = [];
		for (const d of defs) {
			const at = d.at(info, chosen);
			if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) out.push({ id: d.id, tip: d.tip, ...at });
		}
		return out;
	});

	// the focus box is taken once per model (the view stays put while the user drags)
	let focus = $state<[number, number, number, number] | null>(null);
	$effect(() => { if (!focus && info && FOCUS[simId]) focus = FOCUS[simId]!(info); });
	/** views that show the whole model: nothing of it may leave the picture */
	const WHOLE = new Set(['heat-plate-fin', 'cylinder-cavity']);
	/** after a gesture or an exact edit: re-frame (eased) when the region of interest moved by more than a tenth */
	function reframe() {
		const f = info && FOCUS[simId] ? FOCUS[simId]!(info) : null;
		if (!f || !focus) return;
		const size = Math.max(focus[2] - focus[0], focus[3] - focus[1]);
		if (f.some((v, i) => Math.abs(v - focus![i]!) > (WHOLE.has(simId) ? 0.02 : 0.1) * size)) focus = f;
	}

	const toSI = (v: number, u: string) => { try { const q = units.parseUnit(u || '1'); return v * q.factor + q.offset; } catch { return v; } };

	// B1 (audit): every drag step goes through the op log; the gesture ends only after its last op has landed, and the
	// exact field commits one op that re-solves through the session (autoCompute on every op that invalidates results)
	let lastStep: Promise<unknown> = Promise.resolve();
	/** a start or a length is limited by the free part near the corners: the panel shows and writes what is used */
	const used = $derived(P && setup.used ? setup.used(P) : {});
	const view = (k: string): ParamView | undefined => { const p = all.get(k), u = used[k]; return p && u && p.value !== null ? { ...p, value: u.value, span: u.span, description: `${p.description}; ${fmt(100 * (P?.get('free')?.si ?? 0))} % of the edge next to each corner stay free` } : p; };
	function patchFor(p: ParamView, v: number) {
		if (used[p.name] && p.span) v = Math.min(p.span[1], Math.max(p.span[0], v));
		const pi = info?.get(p.name);
		return pi ? paramPatchSI(data?.params as Record<string, unknown>, p.name, toSI(v, p.unit), pi.dim) : [];
	}
	function stepParam(p: ParamView, v: number) {
		if (!s) return;
		lastStep = s.model.dragStep(patchFor(p, v), `drag ${D ? full(D, p.name) : p.name}`);
	}
	async function endDrag() {
		await lastStep;
		s?.finishDrag();
		reframe();
	}
	async function commitParam(p: ParamView, v: number) {
		if (!s) return;
		await s.model.apply(patchFor(p, v), `set ${D ? full(D, p.name) : p.name}`);
		reframe();
	}

	function onhandle(id: string, x: number, y: number, phase: 'move' | 'end') {
		if (!s || !info) return;
		const d = defs.find((h) => h.id === id);
		if (!d) return;
		const patch = [];
		for (const [k, raw] of Object.entries(d.set(x, y, info))) {
			const pi = info.get(k), pv = all.get(k);
			if (!pi || !pv || !Number.isFinite(raw)) return;
			const v = pv.span ? Math.min(toSI(pv.span[1], pv.unit), Math.max(toSI(pv.span[0], pv.unit), raw)) : raw;
			patch.push(...paramPatchSI(data?.params as Record<string, unknown>, k, v, pi.dim));
		}
		lastStep = s.model.dragStep(patch, `${d.tip.replace(/^Drag: /, 'drag ')} in the picture`);
		if (phase === 'end') void endDrag();
	}

	const label = (k: string) => (D ? nameOf(D, k) : k);
	async function choose(c: Choice, option: string) {
		if (!s || !D || c.get(D) === option) return;
		await s.model.apply(editPatch(D, (d) => c.set(d, option)), `${c.name}: ${c.options.find((o) => o.id === option)?.label.toLowerCase()}`);
		reframe();
	}
	async function preset(p: Preset) {
		if (!s || !D) return;
		const want = p.mode ?? setup.mode;
		await s.model.apply(presetPatch(D, original, setup, p), `preset ${p.name}`);
		if (want) follow = want;
		if (now) locate(now.modes);
		reframe();
	}
	const isPreset = (p: Preset) => !!D && !!original && !presetPatch(D, original, setup, p).some((q) => !q.path.startsWith('/provenance'));

	const shareLink = () => `${location.origin}${resolve('/play/[sim]', { sim: simId })}${solver3d ? '?solver=3d' : ''}${s?.model.sharePatch().length ? `#d=${s.model.shareCode()}` : ''}`;

	const eigenValues = $derived(now?.sol?.steps?.kind === 'eigen' ? Array.from(now.sol.steps.values) : []);
	const modeUnit = $derived(now?.sol?.steps?.unit ?? '');
	/** modes to choose from; a room has one of frequency zero, the even pressure, which is not a sound */
	const buttons = $derived(eigenValues.map((f, i) => ({ i, f, name: now?.modes[i]?.name ?? '' })).filter((b) => b.f > 1e-3 * Math.max(...eigenValues)));
	/** name of the mode to stay with while the order of the modes changes */
	let follow = $state('');
	/** modes of one frequency share a name, 'TE011 + TM111' */
	const parts = (m: { name: string } | null | undefined) => m?.name.split(' + ') ?? [];
	function locate(modes: Now['modes']) {
		const at = modes.findIndex((m) => parts(m).includes(follow || (setup.mode ?? '')));
		if (at >= 0) step = at;
		else if (buttons.length && !buttons.some((b) => b.i === step)) step = buttons[0]!.i;
	}
	let modesWas: Now['modes'] | null = null;
	$effect(() => {
		const m = now?.modes, k = step;
		if (!m?.length) return;
		untrack(() => {
			if (m !== modesWas) { modesWas = m; locate(m); }
			// the visitor went to another mode, in the panel or in the toolbar of the picture
			else if (m[k] && !parts(m[k]).includes(follow || (setup.mode ?? ''))) follow = parts(m[k])[0]!;
		});
	});
	const short = (name: string) => { const p = name.split(' + '); return p.length > 1 ? `${p[0]} +${p.length - 1}` : name; };
	const showMode = (i: number) => { step = i; playing = true; mode = 'results'; };
	const rows = $derived(shown && !problem ? setup.results(shown) : []);

	// ---- modes over the height of the cavity: closed formula and the points solved in this visit
	let solved = $state.raw<Array<{ x: number; fa: number; name: string }>>([]);
	$effect(() => {
		const n = now;
		if (simId !== 'cylinder-cavity' || !n?.sol || s?.solutionCoarse || s?.staleSolution || !n.modes.length) return;
		const a = n.params.get('a')!.si, x = n.params.get('d')!.si / a, f = Array.from(n.sol.steps!.values);
		untrack(() => {
			const add = n.modes.flatMap((m, i) => (m ? [{ x, fa: f[i]! * a, name: m.name }] : []));
			solved = [...solved.filter((p) => Math.abs(p.x - x) > 1e-6), ...add].slice(-600);
		});
	});
	const chart = $derived.by(() => {
		if (simId !== 'cylinder-cavity' || !now || !P || !D) return null;
		const o = (D as unknown as { materials: Array<{ override: { eps_r: number; mu_r?: number } }> }).materials[0]!.override, a = P.get('a')!.si, x = P.get('d')!.si / a, name = now.modes[step]?.name ?? '', on = name.split(' + ');
		const all = now.modes.flatMap((m) => m?.name.split(' + ') ?? []), c = cavityChart(a, o.eps_r, o.mu_r ?? 1, [Math.min(0.5, 0.95 * x), Math.max(5, 1.05 * x)]);
		const lines: Line[] = c.lines.filter((l) => +l.name.at(-1)! < 3 || all.includes(l.name)).map((l) => ({ id: l.name, pts: l.pts, on: on.includes(l.name), dash: l.name.startsWith('TE'), label: l.name, tip: `${l.name}, closed formula${all.includes(l.name) ? '; click to show' : ''}` }));
		return { ...c, lines, at: x, points: solved.map((p) => ({ x: p.x, y: p.fa / a / 1e9, on: p.name === name && Math.abs(p.x - x) < 1e-6, tip: `${p.name}, solved at height / radius ${fmt(p.x, 3)}` })) };
	});
	const pickMode = (name: string) => { const i = now?.modes.findIndex((m) => m?.name.split(' + ').includes(name)) ?? -1; if (i >= 0) showMode(i); };

	// ---- field on the axis of the coils
	const axis = $derived.by(() => {
		if (simId !== 'helmholtz-coil' || !now?.sol || !now.mesh) return null;
		const p = now.params, z1 = Math.max(1.5 * p.get('R')!.si, 0.9 * p.get('d')!.si), f = loopsOf(p), pts = axisField(now.mesh, now.sol).filter((q) => Math.abs(q.z) <= z1);
		const every = Math.max(1, Math.round(pts.length / 24));
		const line = Array.from({ length: 121 }, (_, i) => { const z = z1 * (i / 60 - 1); return [100 * z, 1e6 * f(z)] as const; });
		const v = [...line.map((q) => q[1]), ...pts.map((q) => 1e6 * q.B)], lo = Math.min(0, ...v), hi = Math.max(0, ...v), c = 1e6 * f(0), pad = 0.06 * (hi - lo);
		return {
			lines: [{ id: 'formula', pts: line, on: true, tip: 'Closed formula for two thin wires' }] as Line[], points: pts.filter((_, i) => i % every === 0).map((q) => ({ x: 100 * q.z, y: 1e6 * q.B, tip: `Solved: ${fmt(1e6 * q.B, 4)} µT at ${fmt(100 * q.z, 3)} cm` })),
			x: [-100 * z1, 100 * z1] as [number, number], y: [lo < 0 ? lo - pad : 0, hi + pad] as [number, number], band: cancels(p) ? null : ([0.99 * c, 1.01 * c].sort((a, b) => a - b) as [number, number])
		};
	});

	// ---- description and marks in the picture
	/** condition under the pointer in the description or beside a choice (start of its id) */
	let mark = $state<string | null>(null);
	const highlight = $derived(mark && s?.mesh ? outlineOf(s.mesh, conditions.filter((c) => c.id === mark || (mark!.endsWith('_') && c.id.startsWith(mark!))).flatMap((c) => c.select)) : []);
	let tagsOn = $state(true);
	const TAGS = 'amp.play.conditions';
	const setTags = (on: boolean) => { tagsOn = on; try { localStorage.setItem(TAGS, on ? '1' : '0'); } catch { /* private window */ } };
	const tags = $derived(tagsOn && s?.mesh && mode !== 'mesh' ? edgeTags(s.mesh, conditions) : []);
	const valueText = (k: string) => { const p = view(k), pi = P?.get(k); if (!p) return ''; if (p.value !== null) return `${fmt(p.value, 4)} ${unitLabel(p.unit)}`.trim(); if (!pi) return ''; const e = fmtEng(pi.si, units.formatUnit(pi.dim), 4); return `${e.num} ${unitLabel(e.unit)}`.trim(); };
	const edgeOf = (k: string) => /_(bottom|right|top|left)$/.exec(k)?.[1];
	const sizes = $derived([...inUse, ...(setup?.advanced ?? [])].filter((k) => used[k] || !(edgeOf(k) || k === 'T_hot')).map((k) => ({ name: `${D ? full(D, k) : k}${setup.symbols[k] ? `, ${setup.symbols[k]}` : ''}`, text: valueText(k) })));
	const bad = $derived(s?.status === 'error' ? (s.model.parsed && !s.model.parsed.ok ? `These settings do not work: ${friendlyIssues(s.model.parsed.issues, data?.params as never).join('; ')}` : `The run failed: ${s.error.split('\n').filter(Boolean).slice(-1)[0] ?? ''}`) : s?.status === 'unavailable' ? `Not available: ${s.reasons[0] ?? ''}` : '');
	const accNote = $derived(solver3d ? 'No estimate for the 3D solver: it has no sequence of finer meshes here. The section solver has one' : '');
	let phone = $state(false);
	$effect(() => { const q = matchMedia('(max-width: 760px)'), f = () => (phone = q.matches); f(); q.addEventListener('change', f); return () => q.removeEventListener('change', f); });
	const ranges: Record<string, 'full' | 'robust'> = { 'helmholtz-coil': 'robust' };
	const solState = $derived(!s?.solution ? '' : s.staleSolution ? 'computing' : s.solutionCoarse ? 'coarse preview' : '');
</script>

{#snippet about()}
	{#if D && P}<About about={setup.about} {sizes} {conditions} materials={materialsOf(D, P)} read={setup.headline ? `${setup.headline}: ${setup.read}` : setup.read} symmetry={solver3d ? '' : setup.symmetry} source={setup.source} note={problem || note} onmark={s?.mesh?.dim === 2 ? (id) => (mark = id) : undefined} />{/if}
{/snippet}
{#snippet slider(k: string, tight = false)}
	{@const p = view(k)}
	{@const pi = P?.get(k)}
	{#if p && p.value !== null}<ParamSlider {p} {tight} label={label(k)} symbol={setup.symbols[k]} resolved={pi ? `= ${fmt(pi.si, 6)} ${units.formatUnit(pi.dim)} (SI)` : ''} onpreview={(v) => stepParam(p, v)} ondragend={() => void endDrag()} oncommit={(v) => void commitParam(p, v)} />
	{:else if p}<div class="kv" data-tip={`${p.description}\n${k} = ${p.expr}: follows the other settings`}><span>{label(k)}</span><span class="mono">{valueText(k)}</span></div>{/if}
{/snippet}
<Tip />
{#if failed}
	<div class="fail">This model did not open: {failed}</div>
{:else}
	<div class="play">
		<TopBar page="play" sim={specId} edits={() => ({ code: s?.model.sharePatch().length ? s.model.shareCode() : '', self: shareLink() })}>
			<PlayPicker current={simId} self={shareLink} />
			<Tool icon="run" name="Compute" word="Compute" kind="go" tip="at full resolution" no={!s ? 'model is loading' : s.status === 'solving' ? 'a run is under way' : ''} onclick={() => s?.requestCompute()} />
			<span class="gap"></span>
			<div class="seg icons" role="group" aria-label="Edits">
				<Tool icon="undo" name="Undo" no={s?.model.canUndo ? '' : 'no edit yet'} onclick={() => s?.model.undo()} />
				<Tool icon="redo" name="Redo" no={s?.model.canRedo ? '' : 'nothing undone'} onclick={() => s?.model.redo()} />
			</div>
			<ShareButton disabled={!s} link={shareLink} />
			<Tool icon="agent" name="Agent" tip="edit the model by chat" on={agentOpen} onclick={() => (agentOpen = !agentOpen)} />
		</TopBar>
		<div class="main" bind:clientWidth={mainW}>
		<div class="cv">
			{#if s}<Graphics {s} bind:headH bind:mode bind:step bind:playing {handles} {onhandle} {focus} compact {highlight} {tags} bars={heatersOn(conditions).flatMap((c) => c.select)} words={FIELD_WORDS[simId]} rangeDefault={ranges[simId] ?? 'full'} contoursDefault={simId !== 'helmholtz-coil'} fieldLinesDefault autoAnimate mirror={specId === 'cylinder-cavity-axisym' ? cavityMirror(now?.sol?.scalars[`m_${step}`]?.value ?? 0) : (MIRROR[simId] ?? null)} band={now && simId === 'helmholtz-coil' && cancels(now.params) ? null : (BAND[simId] ?? null)} padTop={phone ? 100 : 0} />{/if}
			{#if phone && s && shown && mode === 'results' && !problem}<div class="fl" style:top="{headH + 6}px"><HeroHead {s} {step} {setup} now={shown} {accNote} info={about} float /></div>{/if}
			{#if problem}<div class="no" role="status"><div>{problem}</div></div>{/if}
			{#if tagsOn && s?.mesh?.dim === 3 && mode !== 'mesh' && conditions.some((c) => c.short)}<div class="walls">{conditions.filter((c) => c.short).map((c) => `${c.where}: ${c.short}`).join('; ')}</div>{/if}
		</div>
		{#if !panes.shut.controls}<PaneSplitter dir="col" label="Resize Parameters" sign={-1} size={controlsW} min={PLAY_MIN.controls} max={maxOf('controls')} onsize={(px) => panes.set('controls', px, maxOf('controls'))} onreset={() => panes.reset('controls')} onend={panes.save} />{/if}
		<aside class="pane" class:shut={panes.shut.controls} class:open={sheetOpen} style:--w="{controlsW}px" aria-label="Parameters">
			<PaneHead name="Parameters" at="right" shut={panes.shut.controls} ontoggle={() => panes.toggle('controls')} />
			<button class="grab" onclick={() => (sheetOpen = !sheetOpen)} aria-expanded={sheetOpen} data-tip="Parameters, presets and results">{sheetOpen ? 'Hide parameters' : 'Parameters'}</button>
			<div class="pb ctl compact">
			{#if s && D && P}
			{#if !phone}
				<div class="ti"><span>{title}</span>{@render about()}</div>
				{#if shown && !problem && !bad}<HeroHead {s} {step} {setup} now={shown} {accNote} />{/if}
			{/if}
			{#if problem}<div class="note warn">{problem}</div>
			{:else if bad}<div class="note crit">{bad}</div>
			{:else if note}<div class="note">{note}</div>
			{:else if !s.solution}<div class="note">{s.status === 'solving' ? 'Computing' : hasPhysics ? 'Not computed' : 'Not available: no solver in this build'}</div>{/if}
			{#if buttons.length}
				<div class="modes" role="group" aria-label="Modes">
					{#each buttons as b (b.i)}{@const e = fmtEng(b.f, modeUnit, 4)}<button class:on={b.i === step} aria-pressed={b.i === step} data-tip={`${b.name ? `Mode ${b.name}${b.name.includes(' + ') ? ' (one frequency, so any mixture of them is a mode)' : ''}` : `Mode ${b.i + 1}, not named`}: ${fmt(b.f, 6)} ${unitLabel(modeUnit)}; click to show`} onclick={() => showMode(b.i)}><b>{b.name ? short(b.name) : b.i + 1}</b><span class="mono">{e.num} {unitLabel(e.unit)}</span></button>{/each}
				</div>
			{:else if now && now.modes.length > 1}
				<div class="modes" role="group" aria-label="Modes">
					{#each now.modes as m, i}{@const ne = now.sol?.scalars[`neff_${i}`]?.value}<button class:on={i === step} aria-pressed={i === step} data-tip="Click to show this mode" onclick={() => showMode(i)}><b>{m?.name ?? i + 1}</b><span class="mono">{ne === undefined ? '' : fmt(ne, 5)}</span></button>{/each}
				</div>
			{/if}
			{#if rows.length}
				<div class="sc" class:dimv={!!solState}>{#each rows as r}<div class="kv" data-tip={r.tip}><span>{r.label}</span><span class="mono">{r.num} {r.unit}</span></div>{/each}</div>
			{/if}
			{#if chart}<h2 class="ghead" data-tip="Lines: closed formula, whole for TM and dashed for TE. Squares: solved in this visit. Upright line: the present cavity">Modes over the height</h2><MiniPlot name="Frequency of the modes over height divided by radius" lines={chart.lines} points={chart.points} x={chart.x} y={chart.y} at={chart.at} xName="height / radius" yName="GHz" onpick={pickMode} />{/if}
			{#if axis}<h2 class="ghead" data-tip="Line: closed formula. Squares: solved. Yellow: within 1 % of the field at the centre">Field on the axis</h2><MiniPlot name="Field on the axis over the height" lines={axis.lines} points={axis.points} x={axis.x} y={axis.y} band={axis.band} xName="height, cm" yName="µT" />{/if}
			<h2 class="ghead">Presets</h2>
			<div class="pre">{#each setup.presets as pr (pr.name)}<button class:on={isPreset(pr)} data-tip={pr.tip} onclick={() => void preset(pr)}>{pr.name}</button>{/each}</div>
			{#each setup.groups as g (g.title)}
				{@const c = g.choice}
				{@const h = g.heater}
				<div class="gr" role="group" aria-label={g.title} onpointerenter={() => (mark = !c || c.id === 'shape' ? null : `${c.id}_`)} onpointerleave={() => (mark = null)}>
					<div class="gh"><h2 class="ghead">{g.title}</h2>{#if c}<div class="seg" role="group" aria-label={c.name}>{#each c.options as o (o.id)}<button class:on={choices.get(c.id) === o.id} aria-pressed={choices.get(c.id) === o.id} data-tip={o.tip} onclick={() => void choose(c, o.id)}>{o.label}</button>{/each}</div>{/if}{#if h}<button class="ht" class:on={choices.get(h.id) === 'on'} aria-pressed={choices.get(h.id) === 'on'} data-tip={h.options[1]!.tip} onclick={() => void choose(h, choices.get(h.id) === 'on' ? 'off' : 'on')}>Heater</button>{/if}</div>
					{#each g.params ?? [] as k (k)}{@render slider(k)}{/each}
					{#each c?.options.find((o) => o.id === choices.get(c.id))?.params ?? [] as k (k)}{@render slider(k)}{/each}
					{#if h && choices.get(h.id) === 'on'}<div class="hs" role="group" aria-label={h.name}>{#each h.options[1]!.params as k (k)}{@render slider(k, true)}{/each}</div>{/if}
				</div>
			{/each}
			{#if setup.advanced.length}<details><summary data-tip="Settings that only scale the result or belong to the numerical window">Advanced</summary>{#each setup.advanced as k (k)}{@render slider(k)}{/each}</details>{/if}
			<label class="case" data-tip="What is held, loaded or insulated, written beside its edge"><input type="checkbox" checked={tagsOn} onchange={(e) => setTags((e.currentTarget as HTMLInputElement).checked)} /> Conditions in the picture</label>
			{#if s.caseInfo && !problem && (s.useCase || s.status === 'unavailable')}
				<label class="case" data-tip={`Fill missing values from the reference case, with their sources:\n${s.caseInfo.materials}`}><input type="checkbox" checked={s.useCase} onchange={(e) => { if (s) { s.useCase = (e.currentTarget as HTMLInputElement).checked; s.requestCompute(); } }} /> Fill missing values</label>
			{/if}
			{/if}
			{#if PLAY_SPEC[simId]}
				<h2 class="ghead">Solver</h2>
				<div class="seg">
					<a class="btn" class:on={!solver3d} href={resolve('/play/[sim]', { sim: simId })} data-sveltekit-reload data-tip="One half section through the axis, once for each count around the axis (0, 1, 2): fast, follows a drag">Section</a>
					<a class="btn" class:on={solver3d} href="{resolve('/play/[sim]', { sim: simId })}?solver=3d" data-sveltekit-reload data-tip="The whole body in 3D: about ten seconds, and each pair of turned modes appears twice">3D body</a>
				</div>
			{/if}
			<details><summary>Timing</summary>
			<div class="kv mono" data-tip="input to result arrival of the last drag step (coarse mesh, sizes x2), before the next frame"><span>Drag preview</span><span>{s?.dragMs ? fmtMs(s.dragMs) : '-'}</span></div>
			<div class="kv mono" data-tip="worker round trip of the last full mesh"><span>Mesh</span><span>{s?.meshInfo ? `${fmtMs(s.meshInfo.roundTripMs)}, ${s.meshInfo.cells} cells` : '-'}</span></div>
			<div class="kv mono"><span>Edits</span><span>{s?.model.ops.length ?? 0}</span></div>
			</details>
			</div>
		</aside>
		{#if s && agentMounted}
			{#if agentOpen}<PaneSplitter dir="col" label="Resize Agent panel" sign={-1} size={agentW} min={PLAY_MIN.agent} max={maxOf('agent')} onsize={(px) => panes.set('agent', px, maxOf('agent'))} onreset={() => panes.reset('agent')} onend={panes.save} />{/if}
			<section class="pane agent" class:hidden={!agentOpen} style:--w="{agentW}px" aria-label="Agent"><PaneHead name="Agent" at="right" ontoggle={() => (agentOpen = false)} /><div class="pb"><AgentPanel {s} nav={navHost} provider={mock} /></div></section>
		{/if}
		</div>
	</div>
{/if}

<style>
	.fail { padding: 20px; color: var(--crit); }
	.play { height: 100%; display: flex; flex-direction: column; background: var(--bg); }
	.main { position: relative; flex: 1; min-height: 0; display: flex; }
	.gap { width: 8px; flex: none; }
	.agent { flex: 0 0 var(--w); }
	.agent.hidden { display: none; }
	.cv { position: relative; flex: 1 1 0; min-width: 0; min-height: 0; }
	aside { flex: 0 0 var(--w); }
	aside.shut { border-left: 1px solid var(--line); }
	.ctl { padding: 8px; display: flex; flex-direction: column; gap: 4px; }
	.pre { display: flex; flex-wrap: wrap; gap: 3px; }
	.kv { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; }
	.kv > span:first-child { color: var(--ink-2); }
	.kv > span:last-child { white-space: nowrap; }
	.ti { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-weight: 600; }
	.note { font-size: 11px; line-height: 14px; color: var(--ink-2); }
	.note.crit { color: var(--crit); overflow-wrap: anywhere; }
	.note.warn { color: var(--warn); }
	/* nothing in the panel is squeezed: it scrolls */
	.ctl > :global(*) { flex: none; }
	.modes { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 2px; }
	.modes button { display: flex; justify-content: space-between; gap: 6px; padding: 0 6px; font-size: 11px; }
	.modes b { font-weight: 600; white-space: nowrap; }
	.modes span { color: var(--ink-2); white-space: nowrap; overflow: hidden; }
	.gr { display: flex; flex-direction: column; gap: 3px; }
	.gh { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 8px; min-height: 20px; }
	.gh .ghead { margin: 0; }
	.gh .seg button, .ht { padding: 0 6px; font-size: 11px; }
	.gh .ghead { flex: 1; white-space: nowrap; }
	.hs { padding: 1px 0 1px 8px; background: var(--surface-2); }
	details { margin-top: 6px; }
	summary { cursor: pointer; font-size: 11px; font-weight: 600; color: var(--ink-2); }
	.fl { position: absolute; left: 0; right: 0; z-index: 1; }
	.no { position: absolute; inset: 0; z-index: 2; display: flex; align-items: center; justify-content: center; padding: 20px; background: color-mix(in srgb, var(--bg) 96%, transparent); pointer-events: none; }
	.no > div { max-width: 420px; padding: 10px 12px; background: var(--surface); border: 1px solid var(--border); }
	.walls { position: absolute; left: 8px; bottom: 34px; padding: 1px 4px; font: 10px var(--mono); background: color-mix(in srgb, var(--bg) 82%, transparent); }
	.dimv { opacity: 0.55; }
	.case { margin-top: 6px; display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--ink-2); }
	.grab { display: none; }
	@media (max-width: 760px) {
		.walls { bottom: 92px; }
		.main > :global(.sp), aside > :global(.phead) { display: none; }
		.cv { margin-bottom: 46px; }
		/* bottom sheet: a 46 px peek row with the grab bar; open, it covers the lower 62 % of the canvas */
		aside, aside.shut { position: absolute; left: 0; right: 0; bottom: 0; height: 46px; overflow: hidden; z-index: 4; padding: 4px 8px 0; border-left: 0; border-top: 1px solid var(--line); transition: height 0.22s ease-out; box-shadow: 0 -8px 24px var(--shadow); }
		aside.open { height: 62%; }
		.ctl { padding: 0 0 8px; }
		.grab { display: block; flex: none; width: 100%; min-height: 36px; text-align: center; color: var(--ink-2); background: var(--surface-2); border: 1px solid var(--border); margin-bottom: 4px; }
		.grab::before { content: ''; display: block; width: 36px; height: 3px; margin: 0 auto 3px; background: var(--ink-3); }
		.agent { position: absolute; inset: 0 0 46px; z-index: 3; }
		/* touch-sized controls on phones (audit M3, top-10 #9) */
		aside :global(button), aside :global(input:not([type='checkbox'])), .play > :global(header .tools button) { min-height: 36px; }
		aside :global(input[type='range']) { height: 36px; }
	}
</style>
