<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Play view per hero (DevLog-001 Q8, DevLog-011 s.1.7): a large canvas with drag handles, a few sliders with exact
	// fields bound to spec params, presets, share-by-URL (the spec diff), coarse re-mesh / re-solve while dragging.
	// Every drag is one coalesced operation in the same op log as the workbench.
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { resultUnits, units } from '@amp/spec';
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
	import { ACCURACY, BAND, FOCUS, HANDLES, MIRROR, presetsFor } from './heroes';
	import HeroHead from './HeroHead.svelte';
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
	let failed = $state('');
	let mode = $state<Mode>('geometry');
	/** phones: the aside is a bottom sheet (peek / open) */
	let sheetOpen = $state(false);
	let hasPhysics = $state(false);

	onMount(() => {
		panes.restore();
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
	const params = $derived(paramViews(data?.params as never, original?.params as never).filter((p) => p.value !== null).slice(0, 6));
	const info = $derived(s?.model.parsed?.params);
	const presets = $derived(presetsFor(original));
	const title = $derived((data?.title as string | undefined) ?? simId);
	const defs = $derived(HANDLES[simId] ?? []);
	const handles = $derived.by((): Handle[] => {
		if (!info || !s?.m2) return [];
		const out: Handle[] = [];
		for (const d of defs) {
			const at = d.at(info);
			if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) out.push({ id: d.id, tip: d.tip, ...at });
		}
		return out;
	});

	// the focus box is taken once per model (the view stays put while the user drags)
	let focus = $state<[number, number, number, number] | null>(null);
	$effect(() => { if (!focus && info && FOCUS[simId]) focus = FOCUS[simId]!(info); });
	/** after a gesture or an exact edit: re-frame (eased) when the region of interest moved by more than 10 % */
	function reframe() {
		const f = info && FOCUS[simId] ? FOCUS[simId]!(info) : null;
		if (!f || !focus) return;
		const size = Math.max(focus[2] - focus[0], focus[3] - focus[1]);
		if (f.some((v, i) => Math.abs(v - focus![i]!) > 0.1 * size)) focus = f;
	}

	const factor = (u: string) => { try { return units.parseUnit(u || '1').factor; } catch { return 1; } };

	// B1 (audit): every drag step goes through the op log; the gesture ends only after its last op has landed, and the
	// exact field commits one op that re-solves through the session (autoCompute on every op that invalidates results)
	let lastStep: Promise<unknown> = Promise.resolve();
	function patchFor(p: ParamView, v: number) {
		const pi = info?.get(p.name);
		return pi ? paramPatchSI(data?.params as Record<string, unknown>, p.name, v * factor(p.unit), pi.dim) : [];
	}
	function stepParam(p: ParamView, v: number) {
		if (!s) return;
		lastStep = s.model.dragStep(patchFor(p, v), `drag ${p.name}`);
	}
	async function endDrag() {
		await lastStep;
		s?.finishDrag();
		reframe();
	}
	async function commitParam(p: ParamView, v: number) {
		if (!s) return;
		await s.model.apply(patchFor(p, v), `set ${p.name}`);
		reframe();
	}

	function onhandle(id: string, x: number, y: number, phase: 'move' | 'end') {
		if (!s || !info) return;
		const d = defs.find((h) => h.id === id);
		const pi = d ? info.get(d.param) : undefined;
		const pv = params.find((p) => p.name === d?.param) ?? paramViews(data?.params as never, original?.params as never).find((p) => p.name === d?.param);
		if (!d || !pi) return;
		let v = d.value(x, y, info);
		if (pv?.span) { const f = factor(pv.unit); v = Math.min(pv.span[1] * f, Math.max(pv.span[0] * f, v)); }
		if (!(v > 0)) return;
		lastStep = s.model.dragStep(paramPatchSI(data?.params as Record<string, unknown>, d.param, v, pi.dim), `drag ${d.param} on the canvas`);
		if (phase === 'end') void endDrag();
	}

	async function preset(values: Record<string, number>, name: string) {
		if (!s || !data) return;
		const patch = [];
		for (const [k, v] of Object.entries(values)) {
			const pi = info?.get(k);
			const pv = paramViews(data.params as never, original?.params as never).find((p) => p.name === k);
			if (!pi || !pv) continue;
			const cur = pv.value;
			if (cur === v) continue;
			patch.push(...paramPatchSI(data.params as Record<string, unknown>, k, v * factor(pv.unit), pi.dim));
		}
		await s.model.apply(patch, `preset ${name}`);
		reframe();
	}

	const shareLink = () => `${location.origin}${resolve('/play/[sim]', { sim: simId })}${solver3d ? '?solver=3d' : ''}${s?.model.sharePatch().length ? `#d=${s.model.shareCode()}` : ''}`;

	// module scalars except the per-mode lists (shown as the mode list); SI with display symbols; dimensionless without "1"
	// per-mode scalars (`<name>_<k>`) are listed for the selected mode only; frequencies are the mode buttons
	const scalars = $derived(s?.solution ? Object.entries(s.solution.scalars).filter(([k]) => { const m = /_(\d+)$/.exec(k); return !m || (Number(m[1]) === step && !/^f_\d+$/.test(k)); }) : []);
	const modes = $derived(s?.solution?.steps?.kind === 'eigen' ? Array.from(s.solution.steps.values) : []);
	const modeUnit = $derived(s?.solution?.steps?.unit ?? '');
	let step = $state(0);
	let playing = $state(false);
	const ranges: Record<string, 'full' | 'robust'> = { 'helmholtz-coil': 'robust' };
	/** temperatures shown in degC when the model reports its own results in degC (display only; SI in the tooltip) */
	const degC = $derived(resultUnits(data?.results).some((r) => r.unit === 'degC'));
	const solState = $derived(!s?.solution ? '' : s.staleSolution ? 'stale' : s.solutionCoarse ? 'coarse' : '');
</script>

<Tip />
{#if failed}
	<div class="fail">Failed to open {simId}: {failed}</div>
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
			{#if s}<Graphics {s} bind:headH bind:mode bind:step bind:playing {handles} {onhandle} {focus} compact revolve={specId !== simId} rangeDefault={ranges[simId] ?? 'full'} contoursDefault={simId !== 'helmholtz-coil'} fieldLinesDefault autoAnimate mirror={MIRROR[simId] ?? null} band={BAND[simId] ?? null} padTop={72} />{/if}
			{#if s && mode === 'results'}<HeroHead {s} {step} top={headH + 12} asModel={JSON.stringify(data?.params ?? null) === JSON.stringify(original?.params ?? null)} accNote={solver3d ? 'No mesh error estimate for the 3D Nedelec solve (no nested sequence); the axisymmetric solver has one' : ''} />{/if}
		</div>
		{#if !panes.shut.controls}<PaneSplitter dir="col" label="Resize Parameters" sign={-1} size={controlsW} min={PLAY_MIN.controls} max={maxOf('controls')} onsize={(px) => panes.set('controls', px, maxOf('controls'))} onreset={() => panes.reset('controls')} onend={panes.save} />{/if}
		<aside class="pane" class:shut={panes.shut.controls} class:open={sheetOpen} style:--w="{controlsW}px" aria-label="Parameters">
			<PaneHead name="Parameters" at="right" shut={panes.shut.controls} ontoggle={() => panes.toggle('controls')} />
			<button class="grab" onclick={() => (sheetOpen = !sheetOpen)} aria-expanded={sheetOpen} data-tip="Parameters, presets and results">{sheetOpen ? 'Hide parameters' : 'Parameters'}</button>
			<div class="pb ctl compact">
			{#each params as p (p.name)}
				{@const pi = info?.get(p.name)}
				<ParamSlider {p} resolved={pi ? `= ${fmt(pi.si, 6)} ${units.formatUnit(pi.dim)} (SI)` : ''} onpreview={(v) => stepParam(p, v)} ondragend={() => void endDrag()} oncommit={(v) => void commitParam(p, v)} />
			{/each}
			{#if presets.length}
				<h2 class="ghead">Presets</h2>
				<div class="pre">{#each presets as pr}<button data-tip={pr.tip} onclick={() => preset(pr.values, pr.name)}>{pr.name}</button>{/each}</div>
			{/if}
			<h2 class="ghead">Results{#if solState}<span class="warn"> {solState}</span>{/if}</h2>
			{#if modes.length}
				<div class="seg wrap">
					{#each modes as f, i}{@const mm = s?.solution?.scalars[`m_${i}`]?.value}{@const e = fmtEng(f, modeUnit, 4)}<button class:on={i === step} data-tip={`mode ${i}: ${fmt(f, 6)} ${unitLabel(modeUnit)}${mm !== undefined ? `, azimuthal order m = ${mm}` : ''}; click to show`} onclick={() => { step = i; playing = true; mode = 'results'; }}>{e.num} {unitLabel(e.unit)}{mm !== undefined ? ` m${mm}` : ''}</button>{/each}
				</div>
			{/if}
			{#if scalars.length}
				<div class="sc" class:dimv={!!solState}>
					{#each scalars as [k, q]}{@const e = q.unit === 'K' && degC ? { num: fmt(q.value - 273.15, 4), unit: 'degC' } : fmtEng(q.value, q.unit)}<div class="kv mono" data-tip={`${fmt(q.value, 6)} ${unitLabel(q.unit)} (SI)`}><span>{k}</span><span>{e.num} {unitLabel(e.unit)}</span></div>{/each}
				</div>
			{:else if !modes.length}
				<div class="na" class:crit={s?.status === 'error'}>{s?.status === 'solving' ? 'computing...' : s?.status === 'error' ? (s.model.parsed && !s.model.parsed.ok ? `model invalid: ${friendlyIssues(s.model.parsed.issues, data?.params as never).join('; ')}` : `run failed: ${s.error.split('\n').filter(Boolean).slice(-1)[0] ?? ''}`) : s?.status === 'unavailable' ? `unavailable: ${s.reasons[0] ?? ''}` : hasPhysics ? 'not computed' : 'unavailable: no @amp/physics module registered'}</div>
			{/if}
			{#if s?.caseInfo}
				<label class="case" data-tip={`Fill missing values from the reference case, with their sources:\n${s.caseInfo.materials}`}><input type="checkbox" checked={s.useCase} onchange={(e) => { if (s) { s.useCase = (e.currentTarget as HTMLInputElement).checked; s.requestCompute(); } }} /> Fill missing values</label>
				<div class="dim small">{s.caseFilled.length ? `values used from the reference case: ${s.caseFilled.join(', ')}` : 'materials from the model'}</div>
			{/if}
			{#if PLAY_SPEC[simId]}
				<h2 class="ghead">Solver</h2>
				<div class="seg">
					<a class="btn" class:on={!solver3d} href={resolve('/play/[sim]', { sim: simId })} data-sveltekit-reload data-tip="Meridional (r, z) section, azimuthal orders m = 0, 1, 2 (emw-axisym); modes drawn revolved in 3D">Axisymmetric</a>
					<a class="btn" class:on={solver3d} href="{resolve('/play/[sim]', { sim: simId })}?solver=3d" data-sveltekit-reload data-tip="Full 3D Nedelec eigen solve (emw, tet10)">3D</a>
				</div>
			{/if}
			<h2 class="ghead">Timing</h2>
			<div class="kv mono" data-tip="input to result arrival of the last drag step (coarse mesh, sizes x2), before the next frame"><span>Drag preview</span><span>{s?.dragMs ? fmtMs(s.dragMs) : '-'}</span></div>
			<div class="kv mono" data-tip="worker round trip of the last full mesh"><span>Mesh</span><span>{s?.meshInfo ? `${fmtMs(s.meshInfo.roundTripMs)}, ${s.meshInfo.cells} cells` : '-'}</span></div>
			<div class="kv mono"><span>Edits</span><span>{s?.model.ops.length ?? 0}</span></div>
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
	.t { flex: 0 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-right: 8px; }
	.gap { width: 8px; flex: none; }
	.agent { flex: 0 0 var(--w); }
	.agent.hidden { display: none; }
	.cv { position: relative; flex: 1 1 0; min-width: 0; min-height: 0; }
	aside { flex: 0 0 var(--w); }
	aside.shut { border-left: 1px solid var(--line); }
	.ctl { padding: 8px; display: flex; flex-direction: column; gap: 4px; }
	.pre { display: flex; flex-wrap: wrap; gap: 3px; }
	.kv { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; }
	.na { font-size: 11px; color: var(--ink-2); }
	.small { font-size: 10px; }
	.dimv { opacity: 0.55; }
	.case { display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--ink-2); }
	.grab { display: none; }
	@media (max-width: 760px) {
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
		.t { flex-basis: 100%; }
	}
</style>
