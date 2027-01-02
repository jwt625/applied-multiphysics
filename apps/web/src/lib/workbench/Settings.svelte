<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Settings of the selected tree node: forms generated from the registry's JSON Schema (schema/form.ts), the
	// Parameters table, and the forms of sources, assumptions and open points (NotesForm.svelte). Every commit is one operation.
	// Results (DevLog-027): `x-amp-ref` fields are pickers of the ids they may name (compatible first; others disabled
	// with the reason); folders and groups list their add entries; results nodes have the tree actions as buttons.
	// Model nodes (DevLog-051): features, materials, physics and conditions have Duplicate / Delete buttons; an edit of
	// their id field is a rename (references updated, state/edit-ops.ts); Geometry, Materials, Physics and physics
	// nodes list their add entries; study nodes and the Studies folder show the parametric sweep editor.
	import { plainType } from '../icons/map';
	import { isUnfinished, onlyOpen, placeSaid, plainWhy } from '../state/open-items';
	import { placesAxes, withAxes } from '../state/material-ops';
	import { stepLength } from '@amp/geom/spec';
	import { classifyString, resolveQuantity, units } from '@amp/spec';
	import type { Snippet } from 'svelte';
	import type { Session } from './session.svelte';
	import { SchemaWalker, type Field } from '../schema/form';
	import type { TreeNode } from '../state/tree';
	import { changedFields, getAt, setOp } from '../state/diff';
	import { paramViews } from '../state/params';
	import { scopeOf } from '../engine/spec-adapter';
	import { fmt } from '../gfx/ticks';
	import FieldEditor from '../ui/FieldEditor.svelte';
	import StepField from '../ui/StepField.svelte';
	import { stepWord, studySteps } from '../gfx/step-list';
	import { datasetStudy } from '../state/study-results';
	import { LET_GO } from '../state/kept-runs';
	import { keyChoices, nameChoices, setChoices, type LibraryFile } from '../ui/names';
	import FieldTree, { type Shared } from './FieldTree.svelte';
	import { giveNames } from '../ui/name-source';
	import { namesOf } from '../results/session-names';
	import { loadMaterials, materialRows } from '../materials';
	import { unitLabel } from '../gfx/units';
	import { resolve as href } from '$app/paths';
	import { pageOfLib } from '../atlas/pages';
	import type { Library } from '@amp/materials';
	import ParamTable from './ParamTable.svelte';
	import NotesForm from './NotesForm.svelte';
	import { noteBlockOf } from '../state/note-ops';
	import { ABOUT } from '../state/notes';
	import MaterialForm from './MaterialForm.svelte';
	import SavedView from './SavedView.svelte';
	import { pictureAt, savedView, viewPatch } from '../gfx/view-ops';
	import type { View } from '@amp/spec';
	import { fmtMs } from '../gfx/ticks';
	import { followDataset } from '../results/follow-dataset';
	import { chainText, datasetShape } from '../results/chains';
	import { refOptions } from '../results/plot-ops';
	import type { NodeEntry } from '../state/tool-entries';
	import { deleteFrom } from '../state/delete-uses';
	import { nodeActions, renamable, siblingsOf, type TreeAction } from '../state/node-actions';
	import Tool from '../ui/Tool.svelte';
	import InfoPop from '../ui/InfoPop.svelte';
	import { ADD_PARENTS, type TreeOp } from '../state/edit-ops';
	import { namesIn } from '../state/pick';
	import SweepEditor from './SweepEditor.svelte';
	import { tick, untrack } from 'svelte';
	import { fieldsOf, findField, formItems, groupsOf, groupTip, issuesIn, isSet, pathTo, startsOpen, summary, valueText, type Group, type Item } from '../schema/groups';
	import type { SettingFolds } from './setting-folds.svelte';
	import FoldGroup from './FoldGroup.svelte';
	import type { Picking } from './picking.svelte';
	import type { RowLight } from './row-light.svelte';
	import type { RowsEdit } from '../ui/table';
	import { loadPhysics } from '../engine/physics';
	import { propsInUse } from '../engine/props-in-use';
	import { materialIdFromRef } from '@amp/materials';

	let { s, node, walker, folds, menu, onadd, onaction, onrename, onop, onrows, light, camera = null, onshow, oncompute, onlead, shown = '', picking = null, onpick, tryOptions, onsay }: {
		/** a line under the tree: what an edit left out */ onsay?: (text: string) => void;
		/** one operation on the rows of a list */
		onrows?: (pointer: string, edit: RowsEdit, what: string) => void;
		/** the camera of the picture, by row of the tree */
		camera?: { no: (row: string) => string; save: (row: string) => void; back: (row: string) => void } | null;
		/** the row that is lit in the picture */
		light?: RowLight;
		/** fills selection fields from the picture */
		picking?: Picking | null; onpick?: (f: Field, on: boolean) => void;
		/** choices of a list that cannot work, with the reason */
		tryOptions?: (f: Field, options: readonly string[]) => Map<string, string>;
		/** any operation of the model tree */
		onop?: (op: TreeOp, what: string) => Promise<boolean>;
		s: Session; node: TreeNode | null; walker: SchemaWalker; folds: SettingFolds;
		menu?: (n: TreeNode) => NodeEntry[]; onadd?: (e: NodeEntry) => void; onaction?: (n: TreeNode, a: TreeAction) => void;
		/** rename a model node (its id field) */
		onrename?: (n: TreeNode, id: string) => void;
		/** show a plot group in the graphics pane; `shown` = its pointer when shown */
		onshow?: (pointer: string) => void; shown?: string;
		/** to an entry or field elsewhere in the model */
		onlead?: (to: { pointer: string; key?: string }) => void;
		/** solve one study */
		oncompute?: (study: string) => void;
	} = $props();
	/** a union whose every alternative is a string (e.g. linegraph x: 'arc' or an expression) is edited as plain text */
	const stringOnly = (f: Field): boolean => {
		const alts = (f.schema.anyOf ?? f.schema.oneOf) as Array<Record<string, unknown>> | undefined;
		return !!alts?.length && alts.every((a0) => { const a = walker.deref(a0); return a.type === 'string' || typeof a.const === 'string'; });
	};
	const refKind = (f: Field): string | null => (typeof f.schema['x-amp-ref'] === 'string' ? (f.schema['x-amp-ref'] as string) : null);
	/** the box "Saved view" below has the camera */
	const addEntries = $derived(node && (node.kind === 'rfolder' || node.addable || (ADD_PARENTS as readonly string[]).includes(node.kind)) && menu ? menu(node).filter((e) => !('tool' in e && e.tool === 'save-view')) : []);
	const modelNode = $derived(!!node && renamable(node));
	/** parametric sweep editor target: an existing parametric study, a new sweep of a study, or the Studies folder */
	const sweepAt = $derived.by((): { id: string | null; inner: string | null } | null => {
		if (node?.kind === 'studies') return { id: null, inner: null };
		if (node?.kind !== 'study') return null;
		const st = getAt(data, node.pointer) as { id?: unknown; type?: unknown } | undefined;
		if (typeof st?.id !== 'string') return null;
		return st.type === 'parametric' ? { id: st.id, inner: null } : { id: null, inner: st.id };
	});
	/** pointer of the plot group of a plot node (the group itself, or an item's group) */
	const plotGroup = $derived(node?.section === 'plots' && node.kind === 'result' ? node.pointer.replace(/\/items\/\d+$/, '') : '');
	const m = $derived(s.model);
	giveNames(namesOf(() => s));
	const data = $derived(m.data as Record<string, unknown> | null);
	const issues = $derived(s.issues);
	const turned = $derived(node?.section === 'evaluations' && /\bRevolution\b/.test(node.tip ?? ''));
	/** coordinates of a point: those of the dataset a dataset reads (3 on a revolved body), else those of the model */
	const space = $derived(node?.section === 'datasets' && node.kind === 'result' ? datasetShape(data, (getAt(data, node.pointer) as { data?: string } | undefined)?.data).embed : Number((data?.geometry as { dim?: number } | undefined)?.dim ?? 2));
	/** the step of an array has as many components as what it repeats */
	const stepOf = (f: Field) => { const i = /^\/geometry\/features\/(\d+)\/settings\/step$/.exec(f.pointer)?.[1], F = ((data?.geometry as { features?: unknown[] } | undefined)?.features ?? []) as never[]; return i === undefined ? null : stepLength(F, F[Number(i)]!); };
	const scope = $derived(scopeOf(m.parsed?.params ?? new Map()));

	function resolve(v: unknown): string {
		if (v === undefined) return 'not set';
		try {
			const r = resolveQuantity(v, scope);
			if (r.na) return 'N/A';
			return `= ${fmt(r.si, 6)} ${units.formatUnit(r.dim)} (SI)`;
		} catch {
			// a formula of fields or coordinates has no single value; what is wrong with one is said by the check of the model
			return '';
		}
	}
	/** names of the drawn bodies, sides, edges and points, for the selections */
	const parts = $derived(s.mesh ? namesIn(s.mesh.entities) : []);
	const pick = $derived(picking && onpick && node ? { with: picking, data, label: node.label, start: onpick } : undefined);
	const names = $derived(new Map(Object.entries((data?.params as Record<string, unknown> | undefined) ?? {}).map(([k, v]) => { const u = (v as { unit?: unknown } | null)?.unit, c = typeof v === 'string' ? classifyString(v) : null; return [k, typeof u === 'string' ? u : c?.kind === 'literal' ? c.unit : ''] as const; })));
	const heads = $derived((data?.geometry as { axisym?: boolean } | undefined)?.axisym ? ['r', 'z'] : ['x', 'y', 'z']);
	const issueAt = (p: string) => issues.filter((i) => i.pointer === p || i.pointer.startsWith(p + '/')).map((i) => i.message).join('\n');

	/** fields that each physics has, for what is stated per field */
	let fieldNames = $state.raw<Record<string, { fields: string[] }>>({});
	$effect(() => { if (node?.section === 'datasets') void loadPhysics().then((p) => { fieldNames = p?.RESULT_NAMES ?? {}; }); });
	const fileOf = (ref: string) => matLib?.get(materialIdFromRef(ref)) as LibraryFile | undefined;
	/** a sign for each plane of a mirror */
	const slotsOf = (p: string): number | undefined => { const at = /^(\/results\/datasets\/\d+)\/parity\//.exec(p)?.[1], planes = at ? (getAt(data, at) as { planes?: unknown[] }).planes : undefined; return planes?.length; };
	const shared = $derived<Shared>({
		walker, data, onset: (p, v) => void set(p, v), resolve, issueAt, parts, pick, tryOptions, slotsOf,
		dimOf: (f) => stepOf(f) ?? space, choicesOf: (p) => nameChoices(data, m.reg, p) ?? (matLib ? setChoices(data, p, fileOf) : null),
		keysOf: (p) => keyChoices(data, p, (type) => fieldNames[type]?.fields ?? [], fileOf),
		table: onrows ? { onrows, issueAt, names, light, heads, detail: rowDetail } : undefined
	});

	const issuePtrs = $derived(issues.map((i) => i.pointer));
	// ---- the view saved with the picture of this row
	const viewAt = $derived(node ? pictureAt(data, node.pointer) : null);
	const viewNow = $derived(viewAt ? savedView(data, viewAt.picture) : null);
	const viewDim = $derived(viewAt?.picture.kind === 'plot' && node?.sub === 'plot3d' ? 3 : Number((data?.geometry as { dim?: number } | undefined)?.dim ?? 2));
	const viewIssues = $derived(viewAt ? issuePtrs.filter((p) => p === viewAt.at || p.startsWith(`${viewAt.at}/`)).length : 0);
	const viewSum = $derived.by(() => { const v = viewNow, n = (v?.hide?.length ?? 0) + (v?.show?.length ?? 0); return !v ? 'none' : [v.camera ? 'camera' : '', n ? `${n} part${n > 1 ? 's' : ''}` : '', v.elements ? 'cut open' : ''].filter(Boolean).join(', ') || 'looks'; });
	async function putView(v: View | null, what: string) { const p = viewAt?.picture; if (p) await m.edit((d) => viewPatch(d, p, v) as ReturnType<typeof setOp>, what); }

	/** what goes when a field is cleared: with the last value of an optional group the group itself */
	function emptied(data: unknown, pointer: string): string {
		const up = pointer.slice(0, pointer.lastIndexOf('/')), group = getAt(data, up);
		if (!node || up.length <= node.pointer.length || !group || typeof group !== 'object' || Array.isArray(group) || Object.keys(group).length > 1) return pointer;
		const over = up.slice(0, up.lastIndexOf('/')), f = walker.fields(data, over, getAt(data, over)).find((x) => x.pointer === up);
		return f && !f.required ? emptied(data, up) : pointer;
	}
	async function set(pointer: string, v: unknown) {
		// the id of a model node: a rename (references updated in the same op, or refused with the reason)
		if (node && modelNode && onrename && pointer === `${node.pointer}/id` && typeof v === 'string') { if (v !== node.label) onrename(node, v.trim()); return; }
		await m.edit((d) => { const p = [...setOp(d, v === undefined ? emptied(d, pointer) : pointer, v), ...followDataset(d, pointer, v)]; return placesAxes(pointer) ? withAxes(d, p) : p; }, `set ${pointer}`);
	}

	const fields = $derived.by((): Field[] => {
		if (!node || !data || ['params', 'param'].includes(node.kind) || notes) return [];
		const value = getAt(data, node.pointer);
		if (node.forms) return [];
		return walker.fields(data, node.pointer, value, new Set([...(node.childKeys ?? []), ...(node.kind === 'material' ? ['ref', 'override'] : [])]));
	});
	// the form as a tree of groups (schema/groups.ts); which are open: setting-folds.svelte.ts
	const items = $derived.by((): Item[] => {
		if (!node) return [];
		if (!node.forms) return formItems(walker, data, node.pointer, fields, node.kind === 'material');
		// a solver step: the settings of its physics and couplings, each at its own place in the model
		return node.forms.flatMap((f): Item[] => {
			const inner = formItems(walker, data, f.pointer, walker.fields(data, f.pointer, getAt(data, f.pointer) ?? {}).filter((x) => !f.keys || f.keys.includes(x.key)));
			return inner.length ? [{ group: { id: f.pointer, title: f.title, tip: 'The same settings stand at the physics or coupling itself', items: inner, pointer: f.pointer, required: true } }] : [];
		});
	});
	/** fields above the first group */
	const lead = $derived(items.findIndex((i) => i.group) < 0 ? items : items.slice(0, items.findIndex((i) => i.group)));
	const typeOf = (n: TreeNode) => { const v = getAt(data, n.pointer) as { type?: unknown } | undefined; return [n.kind, n.section, typeof v?.type === 'string' ? v.type : ''].filter(Boolean).join(':'); };
	$effect.pre(() => folds.enter(node?.pointer ?? '', node ? typeOf(node) : ''));
	$effect(() => { const ids = groupsOf(items).filter((g) => startsOpen(g, issuePtrs)).map((g) => g.id); untrack(() => folds.keep(ids)); });
	$effect(() => { folds.groups = [...groupsOf(items).map((g) => g.id), ...(mat ? ['in-use', 'library'] : []), ...(addEntries.length ? ['add'] : []), ...(sweepAt ? ['sweep'] : []), ...(node?.kind === 'study' ? ['state'] : [])]; });
	/** a change of this node that comes from elsewhere (undo, redo, agent) opens the groups around it */
	let before: { at: string; value: unknown } | null = null;
	$effect(() => {
		const at = node?.pointer ?? '', value = getAt(data, at), was = before;
		before = { at, value };
		if (!at || !was || was.at !== at || was.value === undefined || value === undefined) return;
		const changed = changedFields(at, was.value, value);
		untrack(() => { for (const p of changed) folds.lead(pathTo(items, p)); });
	});
	/** led to a field: by a message, a link or the agent */
	$effect(() => {
		const go = folds.target;
		if (!go || go.node !== node?.pointer) return;
		untrack(() => {
			folds.target = null;
			if (notes) { void toNote(go.key === '+' ? '+' : (go.pointer ?? '')); return; }
			if (go.key?.startsWith('prop:')) { void toValue(go.key.slice(5)); return; }
			const at = go.pointer ?? (go.key ? findField(items, go.key) : null);
			if (!at && go.mark) {
				// no field of its own: the list of what can be added, else the head of the node
				if (go.key === '+' || go.key === 'sweep') folds.lead([go.key === '+' ? 'add' : 'sweep']);
				void tick().then(() => {
					const row = (go.key === '+' ? root?.querySelector<HTMLElement>('.adds') : go.key === 'sweep' ? root?.querySelector<HTMLElement>('.sweepbox') : null) ?? root?.querySelector<HTMLElement>('.hdr'), to = row?.querySelector<HTMLElement>(go.key === 'sweep' ? '.ax select' : 'button:not(:disabled, [aria-disabled=true])') ?? row;
					if (!row) return;
					row.scrollIntoView({ block: 'nearest' }); to?.focus({ preventScroll: true }); mark(row);
				});
				return;
			}
			if (!at) return;
			folds.lead(pathTo(items, at));
			void tick().then(() => {
				const f = fieldsOf(items).find((x) => at === x.pointer || at.startsWith(`${x.pointer}/`)), row = f && document.querySelector<HTMLElement>(`[data-pointer="${CSS.escape(f.pointer)}"]`);
				row?.scrollIntoView({ block: 'nearest' });
				if (!row) document.querySelector(`[data-pointer="${CSS.escape(at)}"]`)?.scrollIntoView({ block: 'nearest' });
				const to = row ?? (go.mark ? (document.querySelector<HTMLElement>(`.set [data-pointer="${CSS.escape(at)}"]`) ?? root?.querySelector<HTMLElement>('.hdr')) : null);
				if (go.key || go.mark) to?.querySelector<HTMLElement>('input, select')?.focus({ preventScroll: true });
				if (go.mark && to) mark(to);
			});
		});
	});
	/** the row of a value of the material: the form shows it once the library is read */
	let asked = $state.raw<{ at: string; prop: string } | null>(null);
	async function toValue(prop: string) {
		const axes = prop === 'axes';
		if (!axes) asked = { at: node?.pointer ?? '', prop };
		let row: HTMLElement | null | undefined;
		for (let n = 0; n < 60 && !(row = root?.querySelector<HTMLElement>(axes ? '[data-prop="axes"]' : `[data-pointer$="/override/${CSS.escape(prop)}"]`)); n++) await new Promise((r) => setTimeout(r, 25));
		row ??= root?.querySelector<HTMLElement>('.mf');
		if (!row) return;
		row.scrollIntoView({ block: 'nearest' });
		row.querySelector<HTMLElement>('input, select')?.focus({ preventScroll: true });
		mark(row);
	}
	/** `steps` of a results node: what the steps of its data are called, and the solved ones */
	const stepInfo = $derived.by(() => {
		if (node?.kind !== 'result' || !['plots', 'datasets', 'evaluations'].includes(node.section ?? '')) return null;
		const own = getAt(data, node.pointer) as { id?: unknown; data?: unknown; items?: Array<{ data?: unknown }> } | undefined, up = /^(.*)\/items\/\d+$/.exec(node.pointer)?.[1];
		// a group that names no data itself: the study all its items share
		const ofItems = [...new Set((own?.items ?? []).map((it) => datasetStudy(data, it?.data)))];
		const study = datasetStudy(data, node.section === 'datasets' ? own?.id : (own?.data ?? (up ? (getAt(data, up) as { data?: unknown } | undefined)?.data : undefined))) ?? (!own?.data && !up && ofItems.length === 1 ? ofItems[0]! : null);
		const here = study ? (s.resultsFor(study)?.solution?.steps ?? null) : null, said = studySteps(data, study);
		return { word: here ? stepWord(here) : said.word, steps: here, count: said.count, unset: up ? (node.section === 'plots' ? '(as the plot)' : '(as the evaluation)') : node.section === 'datasets' ? '(not set: all)' : '(not set)' };
	});
	/** the field a locked control led to stands out for a moment */
	let marked: { el: HTMLElement; t: ReturnType<typeof setTimeout> } | null = null;
	function mark(el: HTMLElement) {
		if (marked) { clearTimeout(marked.t); marked.el.classList.remove('led'); }
		el.classList.add('led');
		marked = { el, t: setTimeout(() => { el.classList.remove('led'); marked = null; }, 2000) };
	}
	let root = $state<HTMLDivElement>();
	const params = $derived(paramViews(data?.params as never, (m.originalData as { params?: never } | null)?.params));
	const paramInfo = $derived(m.parsed?.params);
	const notes = $derived(node ? noteBlockOf(node.pointer) : null);
	/** the source, assumption or open point whose fields show */
	let noteOpen = $state('');
	/** to an entry, or with '+' to the row that makes a new one */
	async function toNote(to: string) {
		const at = /^\/(?:provenance\/values\/[^/]+|assumptions\/\d+|missing\/\d+)/.exec(to)?.[0];
		if (at) noteOpen = at;
		await tick();
		const row = to === '+' ? root?.querySelector<HTMLElement>('.newnote') : at ? root?.querySelector<HTMLElement>(`[data-pointer="${CSS.escape(at)}"]`) : null;
		if (!row) return;
		row.scrollIntoView({ block: 'nearest' });
		row.querySelector<HTMLElement>('select, input, textarea')?.focus({ preventScroll: true });
		mark(row);
	}
	let matLib = $state.raw<Library | null>(null);
	let matIssues = $state<string[]>([]);
	/** published sets are named in the forms of materials and of the dispersion */
	const readsLibrary = $derived(node?.kind === 'material' || fields.some((f) => f.key === 'dispersion'));
	$effect(() => { if (readsLibrary && !matLib) void loadMaterials().then((r) => { matLib = r.lib; matIssues = r.issues; }); });
	const mat = $derived.by(() => {
		if (node?.kind !== 'material' || !matLib) return null;
		const m0 = getAt(data, node.pointer) as { ref?: string; T?: unknown; alternative?: unknown } | undefined;
		if (!m0?.ref) return null;
		let T: number | undefined;
		try { const r = m0.T === undefined ? null : resolveQuantity(m0.T, scope); if (r && !r.na) T = r.si; } catch { /* said at the field */ }
		return materialRows(matLib, m0.ref, { ...(T !== undefined ? { T } : {}), alternative: m0.alternative }) ?? { id: m0.ref, name: '', rows: [] };
	});
	/** properties the physics on this material reads (engine/props-in-use.ts): undefined = being asked, null = not known */
	let inUse = $state.raw<{ node: string; props: Set<string> | null } | undefined>(undefined);
	$effect(() => {
		const lib = matLib, d = data, mesh = s.mesh, at = node?.kind === 'material' ? node.pointer : null;
		if (at === null || !lib || !d) return;
		const m0 = getAt(d, at) as Record<string, unknown> | undefined;
		if (typeof m0?.ref !== 'string') return;
		let live = true;
		const t = setTimeout(async () => {
			const props = await propsInUse(await loadPhysics(), d, m0, mesh, (id) => lib.get(materialIdFromRef(id)), true);
			if (live) inUse = { node: at, props };
		}, untrack(() => inUse?.node === at) ? 100 : 0);
		return () => { live = false; clearTimeout(t); };
	});
	/** rows of the library box: the values in use (an override in place of the library value), and the other library values */
	const values = $derived.by(() => {
		if (!mat || inUse?.node !== node?.pointer) return null;
		const used = inUse!.props, ov = (getAt(data, `${node!.pointer}/override`) ?? {}) as Record<string, unknown>;
		const lib = mat.rows.map((r) => ({ ...r, unit: unitLabel(r.unit), over: false }));
		const row = (prop: string) => {
			const r = lib.find((x) => x.prop === prop);
			if (!Object.hasOwn(ov, prop)) return r;
			const text = valueText(ov[prop]);
			return { prop, text, unit: '', na: false, over: true, tip: `${prop} = ${text}\noverride in this model${r ? `\nin place of the library value ${r.text} ${r.unit}` : ''}` };
		};
		const names = [...new Set([...lib.map((r) => r.prop), ...Object.keys(ov)])];
		const now = names.filter((p) => !used || used.has(p)).flatMap((p) => row(p) ?? []);
		return { now, known: !!used, lib };
	});
	/** dataset selector: shown on the study and result nodes while the session holds a sweep (DevLog-020 s.1.3) */
	const showDs = $derived(!!s.sweep && !!node && ['studies', 'study', 'results', 'result'].includes(node.kind));
	const said = $derived(node?.sub ? plainType(node.kind, node.sub) : '');
	const nodeIssues = $derived(node ? issues.filter((i) => i.pointer === node.pointer || i.pointer.startsWith(node.pointer + '/')) : []);
</script>

{#snippet rowDetail(at: string, value: unknown)}
	{#each walker.fields(data, at, value, new Set(['id', 'thickness', 'sketch', 'nz'])) as x (x.key)}<FieldTree f={x} with={shared} />{/each}
{/snippet}

<div class="set compact" bind:this={root}>
	{#if !node}
		<div class="dim pad">Select a node in the Model Builder.</div>
	{:else}
		<div class="hdr" tabindex="-1" data-at={node.pointer || '/'}><span class="t" data-tip={node.forms ? 'Solver step' : `In the model file: ${node.pointer || '/'}`}>{node.label}</span>{#if said !== node.label}<span class="dim" class:mono={said === node.sub} data-tip={said === node.sub ? undefined : node.sub}>{said}</span>{/if}{#if node.forms}<span class="dim of">{node.study}</span>{/if}{#if notes}<InfoPop label={ABOUT[notes].title}>{ABOUT[notes].text}</InfoPop>{/if}</div>
		{#if nodeIssues.length}
			<div class="iss">{#each nodeIssues.filter((i) => !isUnfinished(i)) as i}<div class={isUnfinished(i, data) ? 'warn' : 'crit'} data-tip={`${i.pointer}${i.line ? `, line ${i.line}` : ''}`}>{placeSaid(data, i.pointer)}: {plainWhy(i.message)}</div>{/each}</div>
		{/if}
		{#if ['params', 'param'].includes(node.kind)}
			<ParamTable {s} {params} info={paramInfo} at={node.kind === 'param' ? node.label : ''} {issueAt} onset={set} {onop} />
		{:else if notes}
			{#key notes}<NotesForm {data} block={notes} bind:open={noteOpen} {issueAt} {onop} {onlead} />{/key}
		{:else}
			{#snippet box(id: string, title: string, start: boolean, sum: string, tip: string, body: Snippet)}
				<FoldGroup {title} open={folds.isOpen(id, start)} {sum} {tip} ontoggle={(v) => folds.set([id], v)} ondraw={(v) => folds.draw(id, v)}>{@render body()}</FoldGroup>
			{/snippet}
			{#snippet tree(list: Item[], depth: number)}
				{#each list as i ((i.field ?? i.group!).pointer + (i.group?.id ?? ''))}
					{#if i.field}{@render field(i.field)}
					{:else}
						{@const g = i.group!}
						<FoldGroup title={g.title} open={folds.isOpen(g.id, startsOpen(g, issuePtrs))} sum={summary(g, stepInfo?.word)} tip={groupTip(g, stepInfo?.word)} issues={issuesIn(g, issuePtrs)} soft={!issuesIn(g, issuePtrs.filter((_, k) => !isUnfinished(issues[k]!, data)))}
							ontoggle={(v, deep) => folds.set([g.id, ...(deep ? groupsOf(g.items).map((x: Group) => x.id) : [])], v)} ondraw={(v) => folds.draw(g.id, v)}>
							<div class="grp" style:--lab="{Math.max(72, 112 - 15 * depth)}px">{@render tree(g.items, depth + 1)}</div>
						</FoldGroup>
					{/if}
				{/each}
			{/snippet}
			{#snippet field(f: Field)}
					{#if refKind(f)}
						{@const opts = refOptions(data, f.pointer, refKind(f)!).map((o) => ({ ...o, label: o.label.replace(/ \((\w+)\)$/, (_, t) => ` (${plainType('study', t)})`) }))}
						{@const cur = typeof f.value === 'string' ? f.value : ''}
						<div class="ref" class:bad={!!issueAt(f.pointer)} class:open={onlyOpen(issueAt(f.pointer))} data-key={f.key} data-pointer={f.pointer}>
							<span class="k" data-tip={`${f.description ?? f.key}${f.required ? ' (required)' : ''}${issueAt(f.pointer) ? `\n${issueAt(f.pointer)}` : ''}`}>{f.key}{f.required ? '' : '?'}</span>
							<select value={cur} data-tip={`${cur && refKind(f) === 'dataset' ? `${chainText(data, cur)}\n` : ''}id of a ${refKind(f)}; ids that do not fit are disabled`} onchange={(e) => set(f.pointer, (e.currentTarget as HTMLSelectElement).value || undefined)}>
								{#if !f.required || !cur}<option value="">{f.required ? '(choose)' : f.key === 'startFrom' ? '(T0)' : '(group default)'}</option>{/if}
								{#if cur && !opts.some((o) => o.id === cur)}<option value={cur}>{cur} (not found)</option>{/if}
								{#each opts as o (o.id)}<option value={o.id} disabled={!o.ok && o.id !== cur}>{o.label}{o.ok ? '' : `: ${o.why}`}</option>{/each}
							</select>
						</div>
					{:else if f.key === 'steps' && stepInfo}
						<StepField {f} {...stepInfo} onset={set} issue={issueAt(f.pointer)} />
					{:else if f.widget.kind === 'snippet' && stringOnly(f) && (f.value === undefined || typeof f.value === 'string')}
						<FieldEditor f={{ ...f, widget: { kind: 'string', untrusted: false } }} onset={set} {resolve} issue={issueAt(f.pointer)} dim={space} />
					{:else}
						<FieldTree {f} with={shared} />
					{/if}
			{/snippet}
			{#if (['meshsize', 'refine'].includes(node.kind) || modelNode) && onaction}
				<div class="acts">
					{#if node.kind === 'study' && oncompute}{@const id = node.label}<div class="seg icons"><Tool icon="run" name={`Compute ${id}`} word="Compute" kind="go" no={s.status === 'solving' ? 'a run is under way' : ''} onclick={() => oncompute(id)} /></div>{/if}
					<div class="seg icons" role="group" aria-label="Actions">
						{#each nodeActions(node, siblingsOf(data, node.pointer), 0, deleteFrom(data, node.pointer)).filter((a) => a.id !== 'rename' && a.id !== 'yaml') as a (a.id)}
							<Tool icon={a.icon} name={a.name} tip={a.tip} key={a.key} no={a.no} kind={a.id === 'delete' ? 'stop' : ''} on={a.id === 'show' ? !!plotGroup && shown === plotGroup : a.id === 'toggle' ? !!node.off && !node.offByGroup : undefined} onclick={() => (a.id === 'show' ? onshow?.(plotGroup) : onaction(node, a.id))} />
						{/each}
					</div>
					<InfoPop label="About these actions">Each action is one operation in the Timeline; Undo takes it back. {#if node.kind !== 'result'}Editing the id below renames the node: selections, studies, couplings and result expressions that use it are updated in the same operation (F2 or a double click in the tree does the same). Delete also takes it out of the selections that hold it. A shape that another shape is made from stays until that one is changed. A disabled shape or condition stays in the model and is left out of the geometry and the solve.{:else}A disabled node and everything that reads it are not computed. Delete removes the node and every results node that reads it.{/if}{#if turned} On a revolved body a quantity with a kink over the angle, such as abs(u.x), is summed in steps of the angle: its integral can be off by a few tenths of a percent.{/if}</InfoPop>
				</div>
			{/if}
			<div class="grp">
				{@render tree(lead, 1)}
				{#if node.kind === 'material'}<MaterialForm {onsay} {asked} {s} pointer={node.pointer} lib={matLib} {issueAt} {resolve} />{/if}
				{#if mat && values}
					{#if values.known}{@render box('in-use', 'In use', true, values.now.map((r) => r.prop).join(', ') || 'none', 'Values that the physics on this material reads', inUseRows)}{/if}
					{@render box('library', 'All library values', !values.known, String(values.lib.length), `${mat.name}: values of the material file`, libraryRows)}
				{/if}
				{@render tree(items.slice(lead.length), 1)}
				{#if addEntries.length}{@render box('add', `Add ${['rfolder', 'results', 'geometry', 'materials', 'physics', 'couplings', 'mesh', 'studies'].includes(node.kind) ? `to ${node.label}` : node.kind === 'phys' ? 'a condition' : node.section === 'datasets' ? `on ${node.label}` : 'an item'}`, true, '', '', adds)}{/if}
				{#if viewAt}{@render box('view', 'Saved view', viewIssues > 0, viewSum, 'Camera, hidden parts and looks that this picture opens with', viewBox)}{/if}
				{#if sweepAt}{@render box('sweep', sweepAt.id ? 'Parametric sweep' : 'New parametric sweep', !!sweepAt.id || node.kind === 'studies', '', 'A parametric sweep runs its inner study once per point; axes combine row-major (first slowest). Each point is a full solve.', sweep)}{/if}
			</div>
			{#snippet adds()}<div class="adds">{#each addEntries as e (e.label)}{#if 'head' in e && e.head}<span class="ah dim">{e.head}</span>{/if}<button aria-disabled={!!e.disabled} data-tip={e.disabled ? `${e.label}: ${e.disabled}` : e.tip} onclick={() => { if (!e.disabled) onadd?.(e); }}>{e.label}</button>{/each}</div>{/snippet}
			{#snippet viewBox()}
				{#if viewAt}<SavedView at={viewAt.at} view={viewNow} dim={viewDim} mesh={viewAt.at === '/views/mesh'} with={shared} no={camera?.no(node.pointer) ?? 'no picture'} backNo={viewNow?.camera ? (camera?.no(node.pointer) ?? 'no picture') : 'no camera is saved'}
					onsave={() => camera?.save(node.pointer)} onback={() => camera?.back(node.pointer)} onput={putView} />{/if}
			{/snippet}
			{#snippet sweep()}{#if sweepAt}<div class="sweepbox"><SweepEditor {s} id={sweepAt.id} inner={sweepAt.inner} /></div>{/if}{/snippet}
			{#snippet valueRow(r: { prop: string; text: string; unit: string; na: boolean; tip: string; over?: boolean })}
				<div class="mrow" data-tip={r.tip}><span class="mono">{r.prop}</span><span class="mono" class:na={r.na}>{r.text}</span><span class="dim mono">{r.unit}</span>{#if r.over}<span class="tag">override</span>{/if}</div>
			{/snippet}
			{#snippet inUseRows()}
				{#each values!.now as r (r.prop)}{@render valueRow(r)}{/each}
				{#if !values!.now.length}<div class="dim note">No physics that is solved reads a value of it yet.</div>{/if}
			{/snippet}
			{#snippet libraryRows()}
				{#each values!.lib as r (r.prop)}{@render valueRow(r)}{/each}
				{#if mat?.name}<a class="note" href={href('/materials/[id]', { id: pageOfLib(mat.id) })} target="_blank" rel="noopener" data-tip="Every published value of this material, with sources (new tab)">{mat.name}: all published values</a>{:else}<div class="na note">{mat?.id} is not in the materials library</div>{/if}
				{#each matIssues as mi}<div class="crit">{mi}</div>{/each}
			{/snippet}
			{#if node.kind === 'study'}
				{@const res = s.resultsFor(node.label)}{@const own = !!res && !res.point}
				{@render box('state', 'Run state', true, s.status !== 'solving' && own ? 'solved' : '', '', state)}
				{#snippet state()}
					{#if s.status === 'unavailable'}{#each s.reasons as r}<div class="na">{r}</div>{/each}
					{:else if s.status !== 'solving' && res && !res.point}<div>solved{res.stale ? ' (stale)' : ''}</div>{#if s.fieldsLetGo(node.label)}<div class="dim">{LET_GO}; Compute brings the fields back</div>{/if}
					{:else}<div class="dim">not run (Compute)</div>{/if}
				{/snippet}
			{/if}
			{#if showDs && s.sweep}
				{@const sw = s.sweep}
				<div class="sub"><div class="subh dim" data-tip={`parametric sweep ${sw.studyId} over inner study ${sw.innerId}; axes row-major (first slowest)`}>dataset: {sw.studyId}, {sw.done}/{sw.points.length} points</div>
					<select class="ds" value={s.active} onchange={(e) => s.selectPoint(Number((e.currentTarget as HTMLSelectElement).value))} data-tip="Displayed dataset: the plot, colorbar, probes and headline numbers show this point">
						{#if s.active < 0 || s.status !== 'solving'}<option value={-1}>{sw.done ? 'base model (spec values)' : 'no dataset yet'}</option>{/if}
						{#each sw.points as p}<option value={p.index} disabled={!p.held && p.status !== 'solved'}>{p.label} ({p.index + 1}/{sw.points.length})</option>{/each}
					</select>
					<div class="dsl mono">
						{#each sw.points as p}
							<div class="dsr" class:on={p.index === s.active} role="button" tabindex="0" aria-disabled={!p.held && p.status !== 'solved'} data-tip={p.message || `${p.label}: ${p.status}${p.dof ? `, ${p.dof} DOF` : ''}${p.status === 'solved' && !p.held ? '; mesh and solution not held in memory (re-solved on selection); scalars kept' : ''}`}
								onclick={() => (p.held || p.status === 'solved') && s.selectPoint(p.index)} onkeydown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && (p.held || p.status === 'solved')) { e.preventDefault(); s.selectPoint(p.index); } }}>
								<span class="dim">{p.index + 1}</span><span>{p.label}</span><span class:na={p.status !== 'solved'} class="dim">{p.status === 'solved' ? `${fmtMs(p.ms)}${p.held ? '' : ' *'}` : p.status}</span>
							</div>
						{/each}
					</div>
				</div>
			{/if}
		{/if}
	{/if}
</div>

<style>
	.set { padding: 6px 8px; display: flex; flex-direction: column; gap: 6px; }
	.pad { padding: 8px 0; }
	.set :global(.led) { background: var(--sel); outline: 1px solid var(--accent); outline-offset: 1px; }
	.hdr:focus { outline: none; }
	.hdr { display: flex; gap: 8px; align-items: baseline; border-bottom: 1px solid var(--line); padding-bottom: 4px; }
	.t { font-weight: 600; }
	.of { margin-left: auto; font-size: 10px; }
	.grp { display: flex; flex-direction: column; gap: 2px; }
	.sub { border-left: 1px solid var(--line); padding-left: 6px; margin: 2px 0; display: flex; flex-direction: column; gap: 2px; }
	.subh { font-size: 11px; }
	.iss { font-size: 11px; display: flex; flex-direction: column; gap: 2px; }
	.mrow { display: grid; align-items: center; grid-template-columns: 90px minmax(0, 1fr) auto auto; gap: 6px; min-height: 17px; font-size: 11px; }
	.note { font-size: 11px; }
	.mrow span:nth-child(2) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.ds { max-width: 100%; }
	.dsl { display: flex; flex-direction: column; font-size: 11px; }
	.dsr { display: grid; grid-template-columns: 22px minmax(0, 1fr) 72px; gap: 6px; padding: 0 4px; cursor: default; }
	.dsr:hover { background: var(--hover); }
	.dsr.on { background: var(--sel); }
	.ref { display: grid; grid-template-columns: var(--lab, 112px) minmax(0, 1fr); gap: 6px; align-items: center; min-height: 24px; }
	.ref .k { color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.ref.open { --crit: var(--warn); }
	.ref.bad .k { color: var(--crit); }
	.ref select { min-width: 0; }
	.acts, .adds { display: flex; flex-wrap: wrap; gap: 3px; }
	.ah { flex: 0 0 100%; font-size: 11px; }
	.acts button, .adds button { padding: 0 6px; font-size: 11px; }
	.adds button[aria-disabled='true'] { color: var(--ink-3); cursor: default; opacity: 0.6; }
</style>
