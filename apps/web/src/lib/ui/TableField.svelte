<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// A list of the model as a table: points of an outline, layers of an extrusion, points of a band path. One cell typed,
	// one row put in, moved or deleted, one paste: each is one operation. There is always an empty row at the end.
	// Keys: Tab and Enter as in a spreadsheet (Enter goes down, after Tabs to the column they began in), Shift Enter and the
	// arrows up and down, Alt and an arrow moves the row, Ctrl or Cmd Enter puts one in below, Esc restores the cell.
	import type { Snippet } from 'svelte';
	import { tick, untrack } from 'svelte';
	import type { Field } from '../schema/form';
	import type { RowLight } from '../workbench/row-light.svelte';
	import { quantityLabel, unitLabel } from '../gfx/units';
	import { onlyOpen } from '../state/open-items';
	import Tool from './Tool.svelte';
	import ExpressionList from './ExpressionList.svelte';
	import { nameSource } from './name-source';
	import { between, insertRow, moveRow, pasteCells, pasteText, removeRow, typeCell, unitFor, type Names, type RowsEdit, type Table } from './table';

	const formula = nameSource()?.formula();
	let { f, t, onrows, resolve, issueAt, names, light, detail }: {
		f: Field; t: Table;
		/** one operation on the rows; `what` stands in the timeline */ onrows: (pointer: string, edit: RowsEdit, what: string) => void;
		resolve: (v: unknown) => string; issueAt: (pointer: string) => string;
		/** parameters and their units */ names: Names;
		light?: RowLight; /** fields of a row that have no column */ detail?: Snippet<[string, unknown]>;
	} = $props();

	const rows = $derived((f.value ?? []) as unknown[]);
	const total = $derived(rows.length + 1);
	/** the cell being typed in */
	let cell = $state<{ r: number; c: number; draft: string; was: string } | null>(null);
	/** the row the tools work on */
	let at = $state(0);
	let open = $state<number | null>(null);
	/** column the Tabs began in */
	let start: number | null = null;
	let box = $state<HTMLDivElement>();
	/** what the last paste did not take, until the next edit */
	let left = $state('');
	let top = $state(0), high = $state(24);
	const row = $derived(Math.min(at, rows.length));
	$effect(() => { void total; high = box?.querySelector<HTMLElement>('[data-row]')?.offsetHeight || 24; });
	const place = $derived(f.pointer);
	$effect(() => { void place; untrack(() => { at = 0; open = null; cell = null; left = ''; }); });

	// long lists: only the rows in view stand in the page
	const LONG = 150, VIEW = 60;
	const from = $derived(total > LONG ? Math.max(0, Math.min(total - VIEW, Math.floor(top / high) - 15)) : 0);
	const to = $derived(total > LONG ? Math.min(total, from + VIEW) : total);
	const seen = $derived(Array.from({ length: to - from }, (_, i) => from + i));

	const lit = $derived(light?.at?.pointer === f.pointer ? light.at.row : -1);
	/** the picture leads: its row comes into view */
	$effect(() => { const l = light?.at; if (l?.pointer === f.pointer && l.by === 'picture' && !cell) untrack(() => void show(l.row)); });
	async function show(r: number) {
		if (!box) return;
		if (r < from || r >= to) { box.scrollTop = Math.max(0, r * high - box.clientHeight / 2); top = box.scrollTop; await tick(); }
		const el = box.querySelector<HTMLElement>(`[data-row="${r}"]`);
		if (el && (el.offsetTop < box.scrollTop + high || el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight)) box.scrollTop = el.offsetTop - box.clientHeight / 2;
	}

	/** a row that is only there once the operation is applied gets the focus then */
	let want: { r: number; c: number } | null = null;
	async function go(r: number, c: number) {
		want = { r: Math.max(0, r), c };
		await tick();
		void arrive();
	}
	async function arrive() {
		if (!want || want.r > rows.length) return;
		const { r, c } = want;
		want = null;
		if (r < from || r >= to) await show(r);
		const el = box?.querySelector<HTMLInputElement>(`[data-row="${r}"] input[data-col="${c}"]`);
		el?.focus(); el?.select();
	}
	$effect(() => { void rows.length; untrack(() => void tick().then(arrive)); });

	function commit() {
		const e = cell;
		cell = null;
		if (!e || e.draft === e.was) return false;
		if (e.r >= rows.length && !e.draft.trim()) return false;
		left = '';
		onrows(f.pointer, typeCell(t, e.r, e.c, e.draft, names), `${t.one} ${e.r}: ${t.columns[e.c]!.head}`);
		return true;
	}
	function insert(r: number) { if (rows.length) { onrows(f.pointer, (now) => insertRow(r, between(t, now, r))(now), `add ${t.one} ${r}`); open = null; void go(r, 0); } }
	function remove() { const r = row; if (r >= rows.length) return; onrows(f.pointer, removeRow(r), `delete ${t.one} ${r}`); open = null; at = Math.min(r, rows.length - 1); }
	function move(by: -1 | 1, focus?: number) { const r = row; if (r + by < 0 || r + by >= rows.length || r >= rows.length) return; onrows(f.pointer, moveRow(r, by), `move ${t.one} ${r}`); open = null; at = r + by; if (focus !== undefined) void go(r + by, focus); }

	function key(e: KeyboardEvent, r: number, c: number) {
		const el = e.currentTarget as HTMLInputElement, last = t.columns.length - 1;
		if (e.key === 'Escape') { cell = null; el.blur(); e.stopPropagation(); return; }
		if (e.key === 'Tab') {
			start ??= c;
			const n = e.shiftKey ? (c ? { r, c: c - 1 } : { r: r - 1, c: last }) : c < last ? { r, c: c + 1 } : { r: r + 1, c: 0 };
			// out of the table at its ends
			if (n.r < 0 || (n.r >= total && !(r >= rows.length && cell && cell.draft.trim()))) { start = null; return; }
			e.preventDefault(); commit(); void go(n.r, n.c);
			return;
		}
		if (e.key === 'Enter') {
			e.preventDefault();
			if (e.ctrlKey || e.metaKey) { commit(); insert(Math.min(r + 1, rows.length)); return; }
			const typed = commit(), n = e.shiftKey ? r - 1 : r + 1;
			if (n < 0 || (n >= total && !typed)) { el.blur(); return; }
			void go(n, start ?? c); start = null;
			return;
		}
		if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
		e.preventDefault();
		const by = e.key === 'ArrowUp' ? -1 : 1;
		commit();
		if (e.altKey) move(by, c); else if (r + by >= 0 && r + by < total) void go(r + by, c);
	}
	function paste(e: ClipboardEvent, r: number, c: number) {
		const got = pasteText(t, c, e.clipboardData?.getData('text/plain') ?? '', names);
		if (!got) return;
		const { cells } = got;
		e.preventDefault();
		cell = null;
		onrows(f.pointer, pasteCells(t, r, c, cells, names), `paste ${cells.length} ${t.one}${cells.length > 1 ? 's' : ''}`);
		left = got.left.join('; ');
		void go(Math.min(r + cells.length, rows.length + cells.length), c);
	}
	const more = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).some((k) => !t.shown.has(k));
	const rowTip = (i: number) => (i >= rows.length ? `a new ${t.one}` : t.kind === 'points' ? `point ${i}; the side to the next point is ${i}` : t.kind === 'layers' ? `layer ${i}, counted from the bottom` : `point ${i + 1}`);
	const issue = $derived(issueAt(f.pointer));
	const at0 = (i: number, c: number) => issueAt(`${f.pointer}/${i}${t.columns[c]!.at}`);
</script>

<div class="tab" role="group" aria-label={f.key} data-key={f.key} data-pointer={f.pointer} class:bad={!!issue} class:open={onlyOpen(issue)}>
	<div class="bar">
		<span class="k" data-tip={`${f.description ?? f.key}${f.required ? ' (required)' : ''}\nseveral rows can be pasted from a spreadsheet; Ctrl or Cmd Enter puts a row in, Alt and an arrow moves it${issue ? `\n${issue}` : ''}`}>{f.key}{f.required ? '' : '?'}</span><span class="dim n">{rows.length || ''}</span>
		<span class="ops" role="presentation" onpointerdown={(e) => e.preventDefault()}>
			{#if t.kind === 'layers' && detail}<Tool icon="more" name="More of this layer" tip="height, leaning walls" kind="bare" on={open === row} mark={more(rows[row])} no={row >= rows.length ? 'choose a layer' : ''} onclick={() => (open = open === row ? null : row)} />{/if}
			<Tool icon="add" name={`Add a ${t.one} here`} tip="before the chosen row" kind="bare" no={rows.length ? '' : 'type into the first row'} onclick={() => insert(row)} />
			<Tool icon="up" name="Move up" key="Alt Up" kind="bare" no={row >= rows.length ? 'choose a row' : row ? '' : 'it is the first'} onclick={() => move(-1)} />
			<Tool icon="down" name="Move down" key="Alt Down" kind="bare" no={row >= rows.length ? 'choose a row' : row < rows.length - 1 ? '' : 'it is the last'} onclick={() => move(1)} />
			<Tool icon="delete" name={`Delete the ${t.one}`} kind="bare" no={row >= rows.length ? 'choose a row' : ''} onclick={remove} />
		</span>
	</div>
	{#if left}<div class="left" role="status">Pasted; {left}</div>{/if}
	<div class="cells" style:--cols={`26px ${t.columns.map((c) => `minmax(0, ${c.w}fr)`).join(' ')}`} bind:this={box} onscroll={() => (top = box?.scrollTop ?? 0)}>
		<div class="line head"><span></span>{#each t.columns as c (c.head)}<span data-tip={c.tip}>{c.head}</span>{/each}</div>
		{#if from}<div style:height="{from * high}px"></div>{/if}
		{#each seen as i (i)}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="line" class:cur={i === row && (cell !== null || open === i || at > 0)} class:lit={i === lit} class:ghost={i >= rows.length} data-row={i}
				onpointerenter={() => { if (i < rows.length) light?.set(f.pointer, i, 'table'); }} onpointerleave={() => light?.set(f.pointer, null, 'table')}>
				<button type="button" class="no mono" tabindex="-1" aria-label={rowTip(i)} data-tip={rowTip(i)} onclick={() => { at = i; }}>{i < rows.length ? i : '+'}{#if more(rows[i])}<i></i>{/if}</button>
				{#each t.columns as c, k (c.head)}
					{@const s = i < rows.length ? c.read(rows[i]) : ''}
					{@const no = i < rows.length ? at0(i, k) : ''}
					{@const on = cell?.r === i && cell.c === k}
					<input class="mono" class:invalid={!!no} class:open={onlyOpen(no)} data-col={k} aria-label={`${t.one} ${i} ${c.head}`} value={on ? cell!.draft : c.unit ? quantityLabel(s) : s} placeholder={i >= rows.length ? (c.unit ? unitLabel(unitFor(t, rows, i, k, names) || c.unit) : rows.length ? '' : c.head) : ''} autocomplete="off" spellcheck="false"
						data-tip={no || (i < rows.length && c.value(rows[i]) !== undefined ? resolve(c.value(rows[i])) : '')}
						onfocus={(e) => { cell = { r: i, c: k, draft: s, was: s }; at = i; if (i < rows.length) light?.set(f.pointer, i, 'table'); const el = e.currentTarget as HTMLInputElement; void tick().then(() => { if (document.activeElement === el) el.select(); }); }}
						oninput={(e) => { if (cell) cell.draft = (e.currentTarget as HTMLInputElement).value; }}
						onpointerdown={() => (start = null)}
						onblur={() => { if (cell?.r === i && cell.c === k) commit(); light?.set(f.pointer, null, 'table'); }}
						onkeydown={(e) => key(e, i, k)} onpaste={(e) => paste(e, i, k)} />
					{#if on && c.unit && formula}<ExpressionList names={formula} place={`position: absolute; right: 0; top: 0; bottom: 0; grid-column: ${k + 2} / ${k + 3}`} />{/if}
				{/each}
			</div>
			{#if open === i && detail && i < rows.length}<div class="det">{@render detail(`${f.pointer}/${i}`, rows[i])}</div>{/if}
		{/each}
		{#if to < total}<div style:height="{(total - to) * high}px"></div>{/if}
	</div>
</div>

<style>
	.tab { display: flex; flex-direction: column; gap: 2px; margin: 2px 0 4px; min-width: 0; }
	.bar { display: flex; align-items: center; gap: 6px; min-height: 22px; }
	.k { color: var(--ink-2); }
	.bad .k { color: var(--crit); }
	.open { --crit: var(--warn); }
	.n { font-size: 11px; }
	.left { color: var(--warn); font-size: 11px; overflow-wrap: anywhere; }
	.ops { margin-left: auto; display: flex; }
	.cells { position: relative; max-height: 264px; overflow-y: auto; border: 1px solid var(--line); overscroll-behavior: contain; }
	.line { position: relative; display: grid; grid-template-columns: var(--cols); }
	.head { position: sticky; top: 0; z-index: 1; background: var(--surface); color: var(--ink-3); font-size: 11px; line-height: 18px; border-bottom: 1px solid var(--line); }
	.head > span:not(:first-child) { padding-left: 5px; border-left: 1px solid var(--line); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.line + .line { border-top: 1px solid var(--line); }
	.line:hover { background: var(--hover); }
	.cur, .lit, .lit:hover { background: var(--sel); }
	.no { position: relative; border: 0; background: none; padding: 0; color: var(--ink-3); font-size: 10px; min-height: 0; height: auto; }
	.no i { position: absolute; right: 3px; top: 5px; width: 4px; height: 4px; background: var(--ink-2); }
	.line input { width: 100%; min-width: 0; border: 0; border-left: 1px solid var(--line); background: transparent; padding: 0 5px; }
	.line input:focus { background: var(--surface); }
	.line input.invalid { color: var(--crit); box-shadow: inset 0 0 0 1px var(--crit); }
	.det { padding: 4px 6px 6px 26px; border-top: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px; --lab: 84px; }
</style>
