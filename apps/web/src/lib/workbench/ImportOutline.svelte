<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Import of outlines (DevLog-098): pasted text or a file with points, SVG paths or DXF lines, read by @amp/geom/outline.
	// The unit is asked every time, no file is trusted to say it. Names, notes and reasons can cite the file, so all of
	// them are written as text; the preview is drawn from the numbers alone.
	import { tick, untrack } from 'svelte';
	import { MAX_OUTLINE_TEXT, outlineSettings, readOutline, type OutlineResult } from '@amp/geom/outline';
	import { IMPORT_UNITS, type Imported } from '../state/array-ops';
	import { unitLabel } from '../gfx/units';
	import Tool from '../ui/Tool.svelte';
	let { onclose, ontake }: { onclose: () => void; /** the chosen outlines; true = they are in the model */ ontake: (list: Imported[]) => Promise<boolean> } = $props();
	/** lines of a list in the dialog; the rest is counted */
	const MOST = 30;
	const FORMAT = { points: 'points', svg: 'SVG', dxf: 'DXF' } as const;
	let text = $state.raw(''), file = $state(''), unit = $state(''), comma = $state<'' | 'decimal' | 'thousands'>(''), asks = $state(false);
	let r = $state.raw<OutlineResult | null>(null), off = $state.raw<ReadonlySet<number>>(new Set()), fault = $state(''), busy = $state(false);
	let box = $state<HTMLDivElement>(), area = $state<HTMLTextAreaElement>();
	$effect(() => { void tick().then(() => area?.focus()); });
	$effect(() => {
		const t = text, u = unit, c = comma;
		if (!t.trim() || !u) { r = null; return; }
		const at = setTimeout(() => {
			const x = readOutline(t, { unit: u, ...(c ? { comma: c } : {}) });
			r = x; off = new Set();
			if (!x.ok && /comma/.test(x.reason)) untrack(() => (asks = true));
		}, 120);
		return () => clearTimeout(at);
	});
	function put(t: string, name = '') { text = t; file = name; fault = ''; asks = false; comma = ''; }
	async function choose(e: Event) {
		const el = e.currentTarget as HTMLInputElement, f = el.files?.[0];
		el.value = '';
		if (!f) return;
		if (f.size > MAX_OUTLINE_TEXT) { put(''); fault = `${f.name}: larger than ${MAX_OUTLINE_TEXT / 1e6} MB`; return; }
		put(await f.text(), f.name);
	}
	const list = $derived(r?.ok ? r.outlines : []);
	/** what is taken; a hole whose outline stays behind is an outline of its own */
	const chosen = $derived.by((): Imported[] => {
		const on = list.map((_, i) => i).filter((i) => !off.has(i)), up = (i: number | null): number | null => (i === null ? null : on.includes(i) ? on.indexOf(i) : up(list[i]!.inside));
		return on.map((i) => ({ settings: outlineSettings(list[i]!, unit), inside: up(list[i]!.inside) }));
	});
	const span = $derived.by(() => {
		const b = [Infinity, Infinity, -Infinity, -Infinity];
		for (const o of list) for (const [x, y] of o.points) { b[0] = Math.min(b[0]!, x); b[1] = Math.min(b[1]!, y); b[2] = Math.max(b[2]!, x); b[3] = Math.max(b[3]!, y); }
		return list.length ? { x: b[0]!, y: b[1]!, w: b[2]! - b[0]!, h: b[3]! - b[1]! } : null;
	});
	const W = 340, H = 180, scale = $derived(span ? Math.min((W - 16) / (span.w || 1), (H - 16) / (span.h || 1)) : 1);
	const at = (x: number, y: number) => `${(W / 2 + (x - span!.x - span!.w / 2) * scale).toFixed(2)} ${(H / 2 - (y - span!.y - span!.h / 2) * scale).toFixed(2)}`;
	const path = (p: ReadonlyArray<readonly [number, number]>) => `M${p.map(([x, y]) => at(x, y)).join('L')}Z`;
	const num = (v: number) => String(Number(v.toPrecision(4)));
	const size = (p: ReadonlyArray<readonly [number, number]>) => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; for (const [x, y] of p) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); } return `${num(b - a)} x ${num(d - c)}`; };
	const no = $derived(!text.trim() ? 'nothing is pasted or chosen yet' : !unit ? 'choose the unit of the numbers' : !r ? 'reading' : !r.ok ? 'the text cannot be read' : !chosen.length ? 'no outline is chosen' : busy ? 'under way' : '');
	const name = (i: number) => list[i]!.name;
	async function take() { if (no) return; busy = true; try { if (await ontake(chosen)) onclose(); } finally { busy = false; } }
	function key(e: KeyboardEvent) {
		if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onclose(); }
		if (e.key === 'Tab' && box) {
			const F = [...box.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, textarea')].filter((x) => x.offsetParent), i = F.indexOf(document.activeElement as HTMLElement);
			if (F.length && (e.shiftKey ? i <= 0 : i === F.length - 1)) { e.preventDefault(); F.at(e.shiftKey ? -1 : 0)!.focus(); }
		}
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="back" onpointerdown={(e) => { if (e.target === e.currentTarget) onclose(); }} onkeydown={key}>
	<div class="dlg" bind:this={box} role="dialog" aria-modal="true" aria-label="Import outline" tabindex="-1">
		<div class="hd"><b>Import outline</b><Tool icon="close" name="Close" kind="bare" onclick={onclose} /></div>
		<div class="ln">
			<label class="file" data-tip="Points in two columns, SVG paths, or DXF polylines, circles and closed chains of lines and arcs (ASCII)">Choose a file<input type="file" accept=".svg,.dxf,.csv,.tsv,.txt,.dat" aria-label="Choose a file" onchange={choose} /></label>
			<span class="nm">{file || 'or paste points, SVG or DXF'}</span>
		</div>
		{#if file}
			<div class="dim cut">{text.slice(0, 160)}</div>
		{:else}
			<textarea bind:this={area} class="mono" rows="5" spellcheck="false" aria-label="Text of the outline" placeholder={'0\t0\n10\t0\n10\t2'} value={text} oninput={(e) => put(e.currentTarget.value)}></textarea>
		{/if}
		<div class="ln">
			<label class:ask={!!text.trim() && !unit} data-tip="What one step of the numbers means. A unit named in a file is only shown below, it is not used">Unit
				<select bind:value={unit} aria-label="Unit of the numbers"><option value="">choose</option>{#each IMPORT_UNITS as u (u)}<option value={u}>{unitLabel(u) || u}</option>{/each}</select></label>
			{#if asks}<label class:ask={!comma}>1,234 means
				<select bind:value={comma} aria-label="Meaning of a comma"><option value="">choose</option><option value="decimal">1.234</option><option value="thousands">1234</option></select></label>{/if}
			{#if r?.ok && span}<span class="dim">{FORMAT[r.format]}, {num(span.w)} x {num(span.h)} {unitLabel(unit) || unit}</span>{/if}
		</div>
		{#if fault}<div class="crit">{fault}</div>{/if}
		{#if r && !r.ok}<div class="crit">{r.line ? `Line ${r.line}: ` : ''}{r.reason.replace(/^line \d+: /i, '')}</div>{/if}
		{#if r?.ok && span}
			<svg viewBox="0 0 {W} {H}" role="img" aria-label="Preview of the outlines">
				{#each list as o, i (i)}<path class:off={off.has(i)} class:hole={o.inside !== null} d={path(o.points)} />{/each}
			</svg>
			<div class="list">
				{#each list.slice(0, MOST) as o, i (i)}
					<label class="o" data-tip={[`${o.direction}`, ...(o.inside !== null ? [`lies inside ${name(o.inside)}: a hole is cut out of the shape around it`] : []), ...o.notes].join('\n')}>
						<input type="checkbox" checked={!off.has(i)} onchange={() => { const x = new Set(off); if (!x.delete(i)) x.add(i); off = x; }} />
						<span class="nm">{o.name}</span><span class="dim">{o.points.length} points, {size(o.points)}{o.inside !== null ? `, inside ${name(o.inside)}` : ''}</span></label>
					{#each o.notes as n, k (k)}<div class="note dim">{n}</div>{/each}
				{/each}
				{#if list.length > MOST}<div class="dim">and {list.length - MOST} more{off.size ? '' : ', all are taken'}</div>{/if}
			</div>
			{#if r.notes.length || r.left.length}
				<div class="list">
					{#each r.notes as n, k (k)}<div class="dim">{n}</div>{/each}
					{#each r.left.slice(0, MOST) as l, k (k)}<div class="warn">{l.name}: {l.reason}</div>{/each}
					{#if r.left.length > MOST}<div class="warn">and {r.left.length - MOST} more that are not taken</div>{/if}
				</div>
			{/if}
		{/if}
		<div class="ln end"><button type="button" onclick={onclose}>Cancel</button><button type="button" class="go" disabled={!!no} data-tip={no || undefined} onclick={take}>Import{chosen.length > 1 ? ` ${chosen.length} outlines` : ''}</button></div>
	</div>
</div>

<style>
	.back { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--bg) 55%, transparent); }
	.dlg { width: min(400px, calc(100vw - 16px)); max-height: calc(100dvh - 16px); overflow: auto; display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; background: var(--surface); border: 1px solid var(--line-2); font-size: 12px; }
	.hd { display: flex; justify-content: space-between; align-items: center; }
	.ln { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; min-height: 24px; }
	.ln label { display: inline-flex; gap: 5px; align-items: center; }
	.end { justify-content: flex-end; }
	.file { padding: 2px 8px; border: 1px solid var(--border); background: var(--surface-2, var(--hover)); cursor: pointer; }
	.file:focus-within { outline: 1px solid var(--accent); }
	.file input { position: absolute; width: 1px; height: 1px; opacity: 0; }
	.nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.cut { max-height: 34px; overflow: hidden; font: 10px var(--mono); overflow-wrap: anywhere; }
	textarea { width: 100%; resize: vertical; font-size: 11px; white-space: pre; }
	.ask { color: var(--warn); }
	svg { width: 100%; border: 1px solid var(--line); background: var(--bg); }
	path { fill: color-mix(in srgb, var(--accent) 28%, transparent); stroke: var(--accent); stroke-width: 1.2; vector-effect: non-scaling-stroke; }
	path.hole { fill: var(--bg); }
	path.off { fill: none; stroke: var(--ink-3); stroke-dasharray: 3 3; }
	.list { display: flex; flex-direction: column; gap: 2px; max-height: 150px; overflow: auto; overflow-wrap: anywhere; flex: none; }
	.o { display: flex; gap: 6px; align-items: center; min-height: 20px; }
	.o .dim { margin-left: auto; white-space: nowrap; }
	.note { padding-left: 20px; }
	.crit { color: var(--crit); overflow-wrap: anywhere; }
	.warn { color: var(--warn); }
	.go { background: var(--accent); color: var(--accent-ink); }
	.go:disabled { background: none; color: var(--ink-3); }
	@media (pointer: coarse) { button, select, .file, .o { min-height: 30px; } }
</style>
