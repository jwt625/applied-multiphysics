<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Real-time GPU panel (/play/rt/<kernel>): embeds an @amp/rt kernel (C9 + L6 optional members) and its WebGPU field
	// renderer. Paint on the canvas, sliders with exact fields, presets, colorbar in the kernel's units, fidelity badge.
	// Without WebGPU the panel says so and shows the platform probe; nothing is simulated in its place.
	import { onMount, untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import type { RealtimeKernelExt, ViewSpec } from '@amp/rt';
	import { RT_DEFS, RT_KERNELS, type RtKernelId } from './rt-kernels';
	import { fmt, niceTicks } from '../gfx/ticks';
	import { cssGradient } from '../gfx/colormaps';
	import Tip from '../ui/Tip.svelte';
	import TopBar from '../ui/TopBar.svelte';
	import PlayPicker from './PlayPicker.svelte';
	import PaneHead from '../ui/PaneHead.svelte';
	import PaneSplitter from '../ui/PaneSplitter.svelte';
	import Slider from '../ui/Slider.svelte';
	import About from './About.svelte';
	import { playPanes, PLAY_MIN } from './panes';

	let { kernel }: { kernel: string } = $props();
	// the kernel is fixed for the life of the panel (links between kernels reload the page)
	const id = untrack(() => ((RT_KERNELS as readonly string[]).includes(kernel) ? (kernel as RtKernelId) : 'lbm-d2q9'));
	const def = RT_DEFS[id];
	let P = $state<Record<string, number>>(Object.fromEntries(def.params.map((p) => [p.id, p.value])));
	let rt: typeof import('@amp/rt') | null = null;
	let device: GPUDevice | null = null;
	let renderer: InstanceType<typeof import('@amp/rt').FieldRenderer> | null = null;
	let k = $state.raw<RealtimeKernelExt | null>(null);
	let views = $state.raw<ViewSpec[]>([]);
	let viewId = $state(def.view);
	let lo = $state(0);
	let hi = $state(1);
	let auto = $state(def.autoRange);
	// calm start (R5 lesson 3, audit M9): the kernel is set up and drawn, it runs on Run or the first paint stroke
	let running = $state(false);
	let tool = $state(def.tools[0]![0]);
	let unavailable = $state('');
	let probe = $state('');
	let stats = $state({ fps: 0, sps: 0 });
	let hover = $state('');
	let canvas = $state<HTMLCanvasElement>();
	let box = $state<HTMLDivElement>();
	let presets = $state.raw<Array<[string, Record<string, number>, string]>>(def.presets);
	let dirty = true;
	/** the canvas stays invisible until it has its laid-out size: no layout shift from the 300 x 150 default (audit M1) */
	let sized = $state(false);

	const spec = $derived(views.find((v) => v.id === viewId) ?? null);
	// colorbar ticks (interior nice values that do not crowd the end labels)
	const cbPos = (v: number) => (hi > lo ? (100 * (v - lo)) / (hi - lo) : 0);
	const cbTicks = $derived(niceTicks(lo, hi, 5).filter((t) => cbPos(t) > 14 && cbPos(t) < 86));

	async function rebuild() {
		if (!rt || !device || !renderer) return;
		k?.dispose();
		const kk = await def.make(device, P, rt);
		renderer.bind(kk.view().buffer!, kk.overlay(), kk.grid.nx, kk.grid.ny, def.style);
		views = kk.views();
		kk.setView(viewId);
		const v = kk.view();
		lo = v.range[0];
		hi = v.range[1];
		k = kk;
		layout();
	}

	function layout() {
		if (!k || !canvas || !box) return;
		const { nx, ny } = k.grid;
		// the colorbar column (84 px) is outside the field area; phones: a 56 px colorbar strip below it (DevLog-015)
		const narrow = window.innerWidth <= 760;
		const W = box.clientWidth - (narrow ? 12 : 84 + 16), H = box.clientHeight - (narrow ? 40 + 56 : 40);
		const s = Math.min(W / nx, H / ny);
		const cw = Math.max(64, Math.floor(nx * s)), ch = Math.max(64, Math.floor(ny * s));
		canvas.style.width = `${cw}px`;
		canvas.style.height = `${ch}px`;
		const dpr = Math.min(2, devicePixelRatio || 1);
		canvas.width = Math.round(cw * dpr);
		canvas.height = Math.round(ch * dpr);
		sized = true;
		dirty = true;
	}

	async function autoRange() {
		if (!k || !auto) return;
		const kk = k;
		const v = await kk.readback('view');
		if (kk !== k) return;
		const stride = Math.max(1, Math.floor(v.length / 20000));
		const a: number[] = [];
		for (let i = 0; i < v.length; i += stride) { if (!Number.isFinite(v[i]!)) { running = false; unavailable = 'diverged (non-finite values): lower Re or u_max, or raise D, then Reset'; return; } a.push(Math.abs(v[i]!)); }
		a.sort((x, y) => x - y);
		const m = a[Math.floor(0.99 * (a.length - 1))] ?? 0;
		if (m > 0) { if (spec?.map === 'balance') { lo = -m; hi = m; } else { lo = 0; hi = m; } }
	}

	const panes = playPanes();
	let mainW = $state(0);
	/** the view keeps 240 px */
	const maxW = $derived(Math.max(PLAY_MIN.controls, (mainW || 1440) - 240));
	const controlsW = $derived(Math.min(panes.size.controls, maxW));

	onMount(() => {
		panes.restore();
		let raf = 0, alive = true;
		void (async () => {
			const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
			rt = await import('@amp/rt');
			const pr = await rt.probePlatform(gpu).catch(() => null);
			probe = pr ? JSON.stringify(pr.probe) : '';
			if (!gpu || !pr?.adapter) { unavailable = 'WebGPU is not available in this browser (no adapter): the real-time kernels need it'; return; }
			device = await pr.adapter.requestDevice({ requiredLimits: { maxStorageBufferBindingSize: pr.adapter.limits.maxStorageBufferBindingSize, maxBufferSize: pr.adapter.limits.maxBufferSize } });
			device.lost.then((i: GPUDeviceLostInfo) => { unavailable = `GPU device lost: ${i.message}`; });
			if (!alive || !canvas) return;
			renderer = new rt.FieldRenderer(device, canvas);
			if (id === 'gray-scott') presets = Object.entries(rt.WELL_FK).map(([n, [f, kk]]) => [n, { f, k: kk }, `The Well set: f ${f}, k ${kk}`]);
			await rebuild();
			let frame = 0, tw = performance.now(), fw = 0, sw = 0;
			const tick = () => {
				raf = requestAnimationFrame(tick);
				if (!k || !renderer) return;
				if (running) { const n = Math.max(1, Math.round(P.spf ?? 1)); k.step(n); sw += n; dirty = true; if (frame % 15 === 0) void autoRange(); }
				if (dirty) { renderer.lo = lo; renderer.hi = hi; k.view(); renderer.draw(); dirty = false; fw++; }
				frame++;
				const now = performance.now();
				if (now - tw > 500) { stats = { fps: (fw * 1000) / (now - tw), sps: (sw * 1000) / (now - tw) }; tw = now; fw = 0; sw = 0; }
			};
			raf = requestAnimationFrame(tick);
		})().catch((e) => (unavailable = (e as Error).message));
		const ro = new ResizeObserver(() => layout());
		if (box) ro.observe(box);
		return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); k?.dispose(); device?.destroy(); };
	});

	$effect(() => { void lo; void hi; dirty = true; });
	$effect(() => { if (k && spec && renderer) { k.setView(viewId); renderer.setColormap(spec.map); dirty = true; } });

	let reinit = 0;
	function setP(p: (typeof def.params)[number], v: number, drag = false) {
		P[p.id] = v;
		if (p.id === 'spf' || !k) return;
		if (p.reinit) { if (drag) return; clearTimeout(reinit); reinit = window.setTimeout(() => void rebuild(), 50); return; }
		try { def.live(k, P); } catch (e) { unavailable = (e as Error).message; }
		dirty = true;
	}

	function cell(e: PointerEvent): [number, number] {
		const r = canvas!.getBoundingClientRect();
		return [((e.clientX - r.left) / r.width) * k!.grid.nx - 0.5, (1 - (e.clientY - r.top) / r.height) * k!.grid.ny - 0.5];
	}
	let drag: [number, number] | null = null;
	function paint(a: [number, number], b: [number, number]) {
		if (!k) return;
		k.paint({ tool: def.paintTool(tool), shape: 'line', x0: a[0], y0: a[1], x1: b[0], y1: b[1], r: 4, value: tool === 'dielectric' ? 4 : 1 });
		dirty = true;
	}
	let hb: GPUBuffer | null = null, hbusy = false;
	function hoverAt(e: PointerEvent) {
		if (!k || !device || hbusy) return;
		const [fi, fj] = cell(e), i = Math.round(fi), j = Math.round(fj);
		if (i < 0 || j < 0 || i >= k.grid.nx || j >= k.grid.ny) return;
		hbusy = true;
		hb ??= device.createBuffer({ size: 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
		const enc = device.createCommandEncoder();
		enc.copyBufferToBuffer(k.view().buffer!, (j * k.grid.nx + i) * 4, hb, 0, 4);
		device.queue.submit([enc.finish()]);
		const [x, y, u] = def.phys(k, i, j);
		const b = hb;
		b.mapAsync(GPUMapMode.READ).then(() => { const v = new Float32Array(b.getMappedRange())[0]!; b.unmap(); hover = `x ${fmt(x)} ${u}, y ${fmt(y)} ${u}, ${spec?.label ?? ''} ${fmt(v)} ${spec?.unit ?? ''}`; hbusy = false; }, () => (hbusy = false));
	}
</script>

<Tip />
<div class="rt">
	<TopBar page="play">
		<PlayPicker current={id} />
		<span class="tag warn" data-tip={def.caveat}>realtime fidelity</span>
	</TopBar>
	<div class="main" bind:clientWidth={mainW}>
	<div class="cv" bind:this={box}>
		<canvas bind:this={canvas} class:hide={(!!unavailable && !k) || !sized} class:abs={!sized}
			onpointerdown={(e) => { if (!k) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag = cell(e); paint(drag, drag); running = true; }}
			onpointermove={(e) => { hoverAt(e); if (drag) { const c = cell(e); paint(drag, c); drag = c; } }}
			onpointerup={() => (drag = null)}></canvas>
		{#if k && !running && k.info().steps === 0 && !unavailable}<div class="hint">Run, or draw on the field to start</div>{/if}
		{#if unavailable}<div class="unav"><div class="na">{unavailable}</div>{#if probe}<div class="dim mono">{probe}</div>{/if}</div>{/if}
		{#if spec}
			<div class="cb" data-tip={`${spec.label} [${spec.unit}]: ${fmt(lo)} to ${fmt(hi)}${auto ? ', auto range from the 99th percentile of |value|' : ''}`}>
				<span class="mono un">{spec.unit}</span>
				<div class="bar v" style="background: {cssGradient(spec.map)}">
					{#each [lo, ...cbTicks, hi] as t}<div class="tk" style="bottom: {cbPos(t)}%"><span class="mono">{fmt(t)}</span></div>{/each}
				</div>
				<div class="bar h" style="background: {cssGradient(spec.map, false, 'to right')}">
					{#each [lo, ...cbTicks, hi] as t}<div class="tkh" style="left: {cbPos(t)}%"><span class="mono">{fmt(t)}</span></div>{/each}
				</div>
			</div>
		{/if}
		<div class="foot mono"><span>{hover}</span><span class="sp"></span>{#if k}<span>{stats.fps.toFixed(0)} fps, {fmt(stats.sps)} steps/s, {k.grid.nx} x {k.grid.ny}</span>{/if}</div>
	</div>
	{#if !panes.shut.controls}<PaneSplitter dir="col" label="Resize Parameters" sign={-1} size={controlsW} min={PLAY_MIN.controls} max={maxW} onsize={(px) => panes.set('controls', px, maxW)} onreset={() => panes.reset('controls')} onend={panes.save} />{/if}
	<aside class="pane" class:shut={panes.shut.controls} style:--w="{controlsW}px" aria-label="Parameters">
		<PaneHead name="Parameters" at="right" shut={panes.shut.controls} ontoggle={() => panes.toggle('controls')} />
		<div class="pb ctl compact">
		<div class="ti"><span>{def.title}</span><About about={def.about} sizes={def.params.map((p) => ({ name: p.label, text: `${fmt(P[p.id] ?? p.value)} ${p.unit === '1' ? '' : p.unit}`.trim() }))} conditions={def.conditions} source={def.source} /></div>
		<div class="row"><button class:on={running} onclick={() => (running = !running)}>{running ? 'Pause' : 'Run'}</button><button onclick={() => void rebuild()} data-tip="Re-initialise the kernel">Reset</button></div>
		<h2 class="ghead">View</h2>
		<select bind:value={viewId}>{#each views as v}<option value={v.id}>{v.label} [{v.unit}]</option>{/each}</select>
		<div class="row"><label data-tip="Colour range from the 99th percentile of |value|"><input type="checkbox" bind:checked={auto} /> Auto range</label></div>
		<h2 class="ghead">Parameters</h2>
		{#each def.params as p}
			<div class="pr">
				<span class="mono" data-tip={p.tip}>{p.label}</span>
				<Slider min={p.min} max={p.max} step={p.step} value={P[p.id] ?? p.min} label={p.label} tip={p.tip} oninput={(v) => setP(p, v, true)} onchange={(v) => setP(p, v)} />
				<input class="mono" type="number" min={p.min} max={p.max} step={p.step} value={P[p.id]} onchange={(e) => setP(p, Number((e.currentTarget as HTMLInputElement).value))} />
				<span class="dim mono u">{p.unit === '1' ? '' : p.unit}</span>
			</div>
		{/each}
		<h2 class="ghead">Draw</h2>
		<div class="seg wrap">{#each def.tools as [t, l, tip]}<button class:on={tool === t} data-tip={tip} onclick={() => (tool = t)}>{l}</button>{/each}</div>
		{#if presets.length}
			<h2 class="ghead">Presets</h2>
			<div class="row wrap">{#each presets as [n, pp, tip]}<button data-tip={tip} onclick={() => { Object.assign(P, pp); void rebuild(); }}>{n}</button>{/each}</div>
		{/if}
		<h2 class="ghead">Fidelity</h2>
		<div class="dim cav">{def.caveat}</div>
		</div>
	</aside>
	</div>
</div>

<style>
	.rt { height: 100%; display: flex; flex-direction: column; background: var(--bg); }
	.main { flex: 1; min-height: 0; display: flex; }
	.t { flex: 0 1 auto; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.gap { width: 8px; flex: none; }
	.foot .sp { flex: 1; }
	.cv { position: relative; flex: 1 1 0; min-height: 0; min-width: 0; display: flex; align-items: center; justify-content: center; padding-right: 84px; background: var(--bg); overflow: hidden; }
	canvas { display: block; touch-action: none; cursor: crosshair; }
	.hide { visibility: hidden; }
	.abs { position: absolute; }
	.hint { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); background: color-mix(in srgb, var(--bg) 85%, transparent); border: 1px solid var(--border); padding: 6px 10px; font-size: 12px; pointer-events: none; }
	.unav { position: absolute; inset: 0; display: flex; flex-direction: column; gap: 6px; align-items: center; justify-content: center; padding: 20px; text-align: center; font-size: 11px; overflow-wrap: anywhere; }
	.cb { position: absolute; right: 0; top: 0; bottom: 0; width: 84px; padding: 10px 6px 26px 12px; border-left: 1px solid var(--line); display: flex; flex-direction: column; font-size: 10px; color: var(--ink-2); }
	.cb .un { font-size: 12px; color: var(--ink); margin-bottom: 10px; }
	.cb .bar { position: relative; border: 1px solid var(--border); }
	.cb .bar.v { flex: 1; width: 14px; }
	.cb .bar.h { display: none; }
	.tk { position: absolute; left: 14px; height: 0; width: 4px; border-top: 1px solid var(--ink-3); }
	.tk span { position: absolute; left: 7px; top: -7px; white-space: nowrap; }
	.tkh { position: absolute; top: 12px; width: 0; height: 4px; border-left: 1px solid var(--ink-3); }
	.tkh span { position: absolute; top: 4px; transform: translateX(-50%); white-space: nowrap; }
	.foot { position: absolute; left: 6px; right: 90px; bottom: 4px; display: flex; gap: 12px; font-size: 11px; color: var(--ink-2); white-space: nowrap; overflow: hidden; }
	aside { flex: 0 0 var(--w); }
	aside.shut { border-left: 1px solid var(--line); }
	.ctl { padding: 8px; display: flex; flex-direction: column; gap: 4px; }
	.ti { display: flex; align-items: center; justify-content: space-between; gap: 6px; font-weight: 600; }
	.row { display: flex; gap: 4px; align-items: center; }
	.wrap { flex-wrap: wrap; }
	.pr { display: grid; grid-template-columns: 96px minmax(0, 1fr) 60px 40px; gap: 4px; align-items: center; }
	.pr input[type='number'] { width: 60px; }
	.pr > span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.u { font-size: 10px; }
	.cav { font-size: 11px; }
	@media (max-width: 760px) {
		.main { flex-direction: column; }
		.main > :global(.sp) { display: none; }
		aside, aside.shut { flex: 0 0 240px; border-left: 0; border-top: 1px solid var(--line); }
		.cv { padding-right: 0; padding-bottom: 56px; }
		.cb { top: auto; left: 0; right: 0; bottom: 0; width: auto; height: 52px; flex-direction: row; gap: 10px; padding: 8px 22px 4px 8px; border-left: 0; border-top: 1px solid var(--line); }
		.cb .un { margin: 0; }
		.cb .bar.v { display: none; }
		.cb .bar.h { display: block; flex: 1; height: 12px; margin-top: 2px; }
		.foot { right: 6px; bottom: 56px; }
	}
</style>
