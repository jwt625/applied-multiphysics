<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Plot group on a cut plane, a mirrored, revolved or chained body (DevLog-087): asks the post worker for the values at
	// the triangles of the dataset and draws them with the renderers of the graphics view. The solved mesh is not repeated.
	// What is drawn, its label and its colour range come from one answer, so an older picture never carries a new label.
	import { displayScale, type Session } from '../workbench/session.svelte';
	import { scopeOf } from '../engine/spec-adapter';
	import { resolveQuantity } from '@amp/spec';
	import { solvedCells } from '@amp/post/solved';
	import { resultsClient, runOf, type ResultsClient } from '../results/api';
	import { unitLabel } from './units';
	import { chainText, chainTo, datasetShape, physicsOf, siVec } from '../results/chains';
	import type { PlotGroup, PlotItem } from '@amp/spec';
	import type { RangeRule } from '../post/post.worker';
	import { token } from '../ui/palette';
	import Canvas2D from './Canvas2D.svelte';
	import type { ColormapName } from './colormaps';
	import { bentScale, linesWithout, move4, standing, pictureAsk, pictureOf, regionShare, sliceOf, topOf, valueAt, withSlices, type Picture } from './dataset-picture';
	import type { Drawable } from './viewer3d';
	import type { Layer2D, ScaleMode, Strokes2D } from './renderer2d';
	import { fmt, niceTicks } from './ticks';
	import { drawnAs, isComplex, waveLabel, wavePeak, waveValue } from './wave';
	import { NO_VALUE } from '../results/moving';

	type Map = { range: { min: number; max: number }; cm: ColormapName; scale: ScaleMode; both: boolean; logOk: boolean };
	type Bar = { min: number; max: number; label: string; unit: string; cm: ColormapName; scale: ScaleMode; note: string; levels: number[] };
	let { s, data, g, base, step, eigen, normed, phase, live, span, fixed, mapping, rule, reverse, wire, domains, colors, lu, axes, topH, fitKey, clipOf, open, parallel, deformOn, deformUser, Canvas3D, onframe,
		cb = $bindable(null), map = $bindable(null), unit = $bindable(''), nat = $bindable(null), moves = $bindable(false), frames = $bindable(false), differs = $bindable(false), why = $bindable(''), at = null, ready = $bindable(''), info = $bindable([]), errs = $bindable([]), probe = $bindable(null), autoScale = $bindable(0), hasDisp = $bindable(false), stillPhase = $bindable(null), solid = $bindable(null), near = null, padTop = 0, bodies = null, off = null, triad = true }: {
		s: Session; /** the model that has the dataset and the plot */ data: unknown; g: PlotGroup; /** the item that sets the colours */ base: PlotItem; step: number | 'last' | undefined; eigen: boolean; /** a mode, drawn with the largest value of the solved part at 1 */ normed: boolean;
		/** the instant of a running period, else null */
		phase: number; live: boolean;
		/** one range and one scale of a running sequence */
		span: { lo: number; hi: number; scale: number } | null; fixed: boolean;
		mapping: (lo: number, hi: number) => Map; rule: RangeRule; reverse: boolean; wire: boolean; domains: Array<{ id: string }>; colors: string[]; lu: { unit: string; f: number }; axes: 'axes' | 'scale' | 'none';
		topH: number; padTop?: number; fitKey: number; clipOf: (half: readonly number[]) => { n: [number, number, number]; d: number } | null; /** a full turn is drawn without its last quarter */ open: boolean; parallel: boolean;
		deformOn: boolean; deformUser: number | null; Canvas3D: typeof import('./Canvas3D.svelte').default | null; onframe: (ms: number) => void;
		/** 1 per domain that is drawn; null: all, undefined: not known yet */ bodies?: Uint8Array | null | undefined; /** boundaries whose lines the view of the plot hides (flat pictures) */ off?: ReadonlySet<number> | null; triad?: boolean; /** middle and half size of the body on the screen, of plot `id` */ solid?: { id: string; c0: readonly number[]; half: readonly number[] } | null;
		cb?: Bar | null; map?: Map | null; unit?: string; nat?: { lo: number; hi: number } | null; moves?: boolean;
		/** the formula is computed at each instant of a period */ frames?: boolean; /** the still picture comes from complex products */ differs?: boolean; /** why it does not move over a period */ why?: string; /** the instant to compute, null: as it stands */ at?: number | null;
		/** the step whose picture is on the screen ('' = none yet) */
		ready?: string; info?: string[]; errs?: string[]; probe?: { x: number; y: number; v: number | null; dom: string } | null; autoScale?: number; hasDisp?: boolean;
		/** phase of the still picture of a complex movement, where the animation starts */
		stillPhase?: number | null; /** part of the section that matters (r0, z0, r1, z1): the revolved body is framed there */ near?: readonly number[] | null;
	} = $props();

	const shape = $derived(datasetShape(data, g.data));
	const items = $derived((g.items ?? []).filter((i) => i.enabled !== false));
	const dfm = $derived(items.find((i) => i.type === 'deformation') ?? null);
	const contour = $derived(items.find((i) => i.type === 'contour' && (i === base || i.expr === base.expr)) ?? null);
	const surface = $derived(base.type !== 'contour');
	/** slices through a 3D body; without a surface or a volume beside them the body is not covered */
	const slices = $derived(shape.dim === 3 ? items.filter((i) => i.type === 'slice') : []);
	const bare = $derived(slices.length > 0 && !items.some((i) => i.type === 'surface' || i.type === 'volume'));
	const params = $derived([...(s.activeParams ?? new Map())].map(([k, v]) => `${k}=${(v as { si?: number }).si}`).join(','));
	const key0 = $derived(JSON.stringify([s.solution?.run.startedAt, s.solution?.meshHash, g.id, g.data, base.expr, base.unit, normed, dfm?.expr ?? null, slices.map((i) => [i.id, i.expr, i.unit, i.normal, i.at]), step ?? null, open && shape.revolved, bodies ? [...bodies] : null, params, (data as { results?: { datasets?: unknown } } | null)?.results?.datasets]));
	/** of the picture as it stands: how the formula moves, its stored sizes, and its largest value */
	let how = $state.raw<{ key: string; frames: boolean; differs: boolean; why: string; still: string[]; top: number } | null>(null);
	/** the instant to draw, once it is known how this formula moves */
	const atNow = $derived(how?.key === key0 ? at : null);
	const key = $derived(atNow === null ? key0 : `${key0}:${atNow}`);
	let seenOf = '', seen = new Map<string, NonNullable<typeof pic>>();
	/** slices of the plotted quantity (`own`) or of another one, in its own range over the same colours */
	type Cut = { own: boolean; d: Drawable; lo: number; hi: number };
	/** range of another quantity over the frames of a running period */
	let cutSpans = { of: '', by: new Map<string, { lo: number; hi: number }>() };
	let pic = $state.raw<{ key: string; group: string; p: Picture; cuts: Cut[]; notes: string[] } | null>(null);
	let err = $state('');
	let tok = 0;
	$effect(() => {
		const k = key, k0 = key0, now = atNow, so = s.solution, d = data, b = base, grp = g, sh = shape, st = step, cut = open && shape.revolved, deform = typeof dfm?.expr === 'string' ? dfm.expr : null, eig = eigen, one = normed, doms = bodies, flat = slices;
		if (!so || doms === undefined || pic?.key === k) return;
		const t = ++tok;
		if (seenOf !== k0) { seenOf = k0; seen = new Map(); }
		const had = seen.get(k);
		if (had) { pic = had; return; }
		void (async () => {
			const run = await runOf(s);
			if (!run || t !== tok) return;
			const at = typeof st === 'number' ? st : so.steps ? so.steps.values.length - 1 : 0;
			const ask = pictureAsk(so, at, String(b.expr), sh, physicsOf(d, s.solvedStudy).map((p) => String(p.id ?? '')), eig, deform), when = now !== null ? { phase: now } : ask.wave ? {} : { motion: true };
			const v = await resultsClient(s.post).datasetValues(d, String(grp.data), String(b.expr), run, { ...(b.unit ? { unit: String(b.unit) } : {}), ...(st !== undefined ? { step: st } : {}), ...(ask.more.length ? { more: ask.more } : {}), ...when, ...(cut ? { open: true } : {}), ...(doms ? { bodies: doms } : {}) });
			if (t !== tok || s.solution !== so) return;
			// each slice item is a cut plane on the same dataset
			const S: Array<{ it: PlotItem; v: Awaited<ReturnType<ResultsClient['datasetValues']>> }> = [], cuts: Cut[] = [], notes: string[] = [], sc = scopeOf(s.activeParams ?? new Map());
			for (const it of flat) {
				const n = it.normal === 'x' ? [1, 0, 0] : it.normal === 'y' ? [0, 1, 0] : it.normal === 'z' ? [0, 0, 1] : siVec(it.normal, sc), at = Array.isArray(it.at) ? it.at.flatMap((q) => { try { const r = resolveQuantity(q as never, sc); return !r.na && Number.isFinite(r.si) ? [r.si] : []; } catch { return []; } }) : [];
				if (n?.length !== 3 || !(Math.hypot(...n) > 0) || !at.length) { notes.push(`${it.id}: a slice needs a normal and a place`); continue; }
				const m = withSlices(d, String(grp.data), n, at), own = it.expr === b.expr;
				const at1 = (w: object) => resultsClient(s.post).datasetValues(m.data, m.id, String(it.expr), run, { ...((own ? b.unit : it.unit) ? { unit: String(own ? b.unit : it.unit) } : {}), ...(st !== undefined ? { step: st } : {}), ...(own && ask.more.length ? { more: ask.more } : {}), ...w });
				let v = await at1(own || now !== null ? when : {});
				// another quantity without a value at this instant stands still
				if (v.error && !own && now !== null) v = await at1({});
				S.push({ it, v });
				if (t !== tok || s.solution !== so) return;
			}
			// as the picture of the solved part: 1 is the largest value there. Copies with a phase can hold more
			const whole = one && !v.turn ? await resultsClient(s.post).nodalValues(d, String(b.expr), run, { ...(b.unit ? { unit: String(b.unit) } : {}), ...(st !== undefined ? { step: st } : {}), dataset: String(chainTo(d, grp.data).at(-1)?.id) }) : null;
			if (t !== tok || s.solution !== so) return;
			const p = pictureOf(v, ask, { label: String(b.label ?? b.expr), expr: String(b.expr), eigen: one, top: now !== null && one && how?.key === k0 ? how.top : topOf(whole?.values), axisym: sh.axisym, peak: Math.max(0, ...S.map((x) => (x.it.expr === b.expr ? topOf(x.v.values) : 0))) });
			if ('error' in p && now !== null && how?.key === k0) { how = { ...how, frames: false, why: NO_VALUE }; return; }
			if ('error' in p) { pic = null; err = `${b.id}: ${p.error}`; return; }
			for (const { it, v } of S) {
				const own = it.expr === b.expr, c = v.error ? null : sliceOf(v, p, own ? ask : null, doms);
				if (!c?.pos.length) { notes.push(`${it.id}: ${v.error ?? 'the slice does not meet the drawn bodies'}`); continue; }
				let lo = Infinity, hi = -Infinity;
				for (const x of c.val) { if (x < lo) lo = x; if (x > hi) hi = x; }
				if (now !== null && !own) {
					if (cutSpans.of !== k0) cutSpans = { of: k0, by: new Map() };
					const w = cutSpans.by.get(it.id);
					if (w) { lo = Math.min(lo, w.lo); hi = Math.max(hi, w.hi); }
					cutSpans.by.set(it.id, { lo, hi });
				}
				cuts.push({ own, d: c, lo, hi });
				if (!own) notes.push(`${it.label ?? it.expr}: ${fmt(lo)} to ${fmt(hi)} ${unitLabel(v.unit)} over the same colours`);
			}
			if (now === null) how = { key: k0, frames: v.motion?.kind === 'formula', differs: v.motion?.kind === 'formula' && v.motion.differs, why: v.motion?.kind === 'none' ? v.motion.why : '', still: v.motion?.still ?? [], top: p.normalized ? 1 / p.a : 0 };
			err = ''; pic = { key: k, group: grp.id, p, cuts, notes };
			if (now !== null && p.values.length <= 1e5) seen.set(k, pic);
		})().catch((e: unknown) => { if (t === tok) { pic = null; err = `${b.id}: ${e instanceof Error ? e.message : String(e)}`; } });
	});
	/** of this group only; a new step or parameter keeps the picture until its successor is there */
	const p = $derived(pic && pic.group === g.id ? pic.p : null);
	const cutsOf = $derived(p ? pic!.cuts : []);
	const W = $derived.by(() => { const w = p?.wave ? (p.ask.wave ?? p.formula) : null; return w && (isComplex(w) || eigen) ? w : null; });
	const as = $derived(W && live ? drawnAs(W, { phase }) : null);
	const auto = $derived.by(() => { const m = s.mesh, u = p?.ask.move; return p?.disp && u && m ? bentScale(p, m, solvedCells(s.model.data, m, s.solvedStudy ?? undefined)(u.re)?.cells ?? null) : 0; });
	/** scale stated by the deformation item, else the automatic one */
	const wanted = $derived(typeof dfm?.scale === 'number' && dfm.scale > 0 ? dfm.scale : fixed && span?.scale ? span.scale : auto);
	const scale = $derived(!p?.disp ? 0 : p.flat ? wanted : !deformOn ? 0 : (deformUser ?? wanted));
	/** cos and sin of the instant of the displacement: with the value while it moves, else where it stands still */
	const csd = $derived.by((): [number, number] => { const t = live && W ? phase + W.phase0 : (at ?? p?.ask.move?.phase ?? 0); return [Math.cos(t), Math.sin(t)]; });

	const region = $derived(shape.revolved && p?.body && near?.length === 4 ? near : null);
	/** half box that the camera frames, around the middle of the body */
	const frame = $derived.by((): [number, number, number] | null => {
		const b = p?.body, n = region;
		if (!b || !n) return b?.half ?? null;
		const r = Math.max(Math.abs(n[0]!), Math.abs(n[2]!)), z = Math.max(Math.abs(n[1]! - b.c0[2]), Math.abs(n[3]! - b.c0[2]));
		return [Math.min(r, b.half[0]), Math.min(r, b.half[1]), Math.min(z, b.half[2])];
	});
	const range = $derived.by(() => {
		if (!p) return null;
		const V = p.values;
		let lo = Infinity, hi = -Infinity;
		if (rule === 'robust') {
			const within = region && p.body ? regionShare(p.body, V, region) : null;
			if (within) ({ lo, hi } = within);
			else {
				const x: number[] = [], st = Math.max(1, Math.floor(V.length / 40000));
				for (let i = 0; i < V.length; i += st) if (Number.isFinite(V[i]!)) x.push(V[i]!);
				x.sort((a, b) => a - b); lo = x[Math.floor(0.01 * (x.length - 1))] ?? 0; hi = x[Math.ceil(0.99 * (x.length - 1))] ?? 1;
			}
		} else for (const v of V) { if (v < lo) lo = v; if (v > hi) hi = v; }
		// the inside of the body can hold more than its surface
		const inside = cutsOf.filter((c) => c.own);
		if (inside.length && rule !== 'robust') { if (bare) { lo = Infinity; hi = -Infinity; } for (const c of inside) { lo = Math.min(lo, c.lo); hi = Math.max(hi, c.hi); } }
		if (!(hi >= lo)) return null;
		if (live && W && p.wave) { const mode = drawnAs(W, { phase: 0 }).mode, k = Math.max(wavePeak(p.wave.re, p.wave.im, p.wave.nc, mode), ...inside.map((c) => (c.d.wave ? wavePeak(c.d.wave.re, c.d.wave.im, c.d.wave.nc, mode) : 0))); return mode === 'signed' ? { lo: -k, hi: k } : { lo: 0, hi: k }; }
		return { lo, hi };
	});
	const mp = $derived(range ? (fixed && span ? mapping(Math.min(range.lo, span.lo), Math.max(range.hi, span.hi)) : mapping(range.lo, range.hi)) : null);
	const inUnit = $derived(displayScale(p?.unit || undefined));
	const levels = $derived.by((): number[] => {
		const L = contour?.levels as { count?: number; values?: unknown[] } | undefined;
		if (!contour || !mp || !p?.flat || mp.scale === 'log') return [];
		if (Array.isArray(L?.values)) {
			const sc = scopeOf(s.activeParams ?? new Map());
			// in the unit of the plot, as the colour bar
			return L.values.map((q) => { try { const r = resolveQuantity(q as never, sc); return r.na ? NaN : inUnit.a * r.si + inUnit.b; } catch { return NaN; } }).filter(Number.isFinite);
		}
		return niceTicks(mp.range.min, mp.range.max, L?.count ?? 14).filter((l) => l > mp.range.min && l < mp.range.max);
	});

	const layers = $derived.by((): Layer2D[] => {
		const f = p?.flat;
		if (!f || !p || !mp) return [];
		const u = p.disp && scale ? { u: move4(p)!, s: scale, cs: csd } : null, w = as && p.wave ? { ...p.wave, mode: as.mode, cs: as.cs } : null;
		const common = { disp: f.d, values: p.values, range: mp.range, scale: mp.scale, colormap: mp.cm, reverse, move: u, wave: w }, dark = domains.map(() => token('--surface-3'));
		const color = contour && (contour.color === 'colormap' || !surface) ? null : token('--bg');
		return [
			...(f.none.length ? [{ kind: 'region', disp: { ...f.d, sub: f.none }, regionColors: dark, move: u } as Layer2D] : []),
			surface ? { kind: 'surface', ...common, wire } : ({ kind: 'region', disp: f.d, regionColors: dark, move: u, wire } as Layer2D),
			...(levels.length ? [{ kind: 'contour', ...common, levels, uniform: color, opacity: color ? 0.5 : 1 } as Layer2D] : [])
		];
	});
	const strokes = $derived.by((): Strokes2D[] | null => {
		const f = p?.flat, u = p && p.disp && scale ? move4(p) : null;
		if (!f || !u) return null;
		const ok: number[] = [], ends = linesWithout(f.ends, 2, f.of, off);
		for (let i = 0; i < ends.length; i += 2) if (ends[i]! >= 0 && ends[i + 1]! >= 0) ok.push(ends[i]!, ends[i + 1]!);
		return [{ kind: 'lines', seg: Float32Array.from({ length: 2 * ok.length }, (_, i) => f.d.pos[2 * ok[i >> 1]! + (i % 2)]!), u: Float32Array.from({ length: 4 * ok.length }, (_, i) => u[4 * ok[i >> 2]! + (i % 4)]!), c0: f.d.c0, copies: null, s: scale, cs: csd, color: token('--draw'), alpha: 0.85, width: 1 }];
	});
	const box2 = $derived.by((): [number, number, number, number] | null => {
		const f = p?.flat;
		if (!f) return null;
		let m = 0;
		if (p!.disp && scale) for (let i = 0; i < p!.disp.length; i++) m = Math.max(m, Math.hypot(p!.disp[i]!, p!.dispIm?.[i] ?? 0));
		m *= scale;
		return [f.box[0] - m, f.box[1] - m, f.box[2] + m, f.box[3] + m];
	});
	const at3 = (P: Float32Array, E: Int32Array) => { const o = new Float32Array(3 * E.length); for (let i = 0; i < E.length; i++) for (let k = 0; k < 3; k++) o[3 * i + k] = P[3 * E[i]! + k]!; return o; };
	/** still displacement: the part of the complex one at its phase */
	const still = $derived.by(() => { const q = p; if (!q?.disp || !q.body) return null; const t = at ?? q.ask.move?.phase ?? 0, c = Math.cos(t), n = Math.sin(t); return q.dispIm ? q.disp.map((x, i) => c * x - n * q.dispIm![i]!) : at !== null && eigen ? q.disp.map((x) => c * x) : q.disp; });
	const three = $derived.by(() => {
		const b = p?.body;
		if (!b || !p) return null;
		return { surface: { pos: b.pos, val: p.values, disp: still, nrm: b.nrm }, edges: at3(b.pos, b.edges), ed: still && at3(still, b.edges) };
	});
	const repeat = $derived.by(() => {
		const b = p?.body, w = p?.wave;
		if (!three || !b || !w || !live || !W) return null;
		return { inst: Float32Array.of(0, 0, 0, 1, 0, 1, 0), region: false, edges: three.edges, cuts: cutsOf.filter((c) => c.own && c.d.wave).map((c) => c.d), wave: true, edgeDisp: p!.disp && at3(p!.disp, b.edges), edgeDispIm: p!.dispIm && at3(p!.dispIm, b.edges), surface: { pos: b.pos, val: p!.values, disp: p!.disp, dispIm: p!.dispIm, nrm: b.nrm, wave: w } };
	});

	/** slices that stand still: at the phase of the still picture, another quantity stretched over the colours */
	const cuts = $derived.by((): Drawable[] => {
		if (!mp || !cutsOf.length) return [];
		const r = mp.range, t = at ?? p?.ask.move?.phase ?? 0, c = Math.cos(t), n = Math.sin(t);
		return cutsOf.map(({ own, d, lo, hi }) => ({ pos: d.pos, val: own || !(hi > lo) ? d.val : d.val.map((x) => r.min + ((x - lo) / (hi - lo)) * (r.max - r.min)), disp: d.disp && d.dispIm ? d.disp.map((x, i) => c * x - n * d.dispIm![i]!) : d.disp && at !== null && eigen ? d.disp.map((x) => c * x) : d.disp }));
	});

	const bar = $derived.by((): Bar | null => {
		if (!p || !mp) return null;
		const note = [p.normalized ? `normalized mode: the largest value ${p.whole ? 'at the nodes of the solved part' : 'on this dataset'} is 1 (the amplitude of a mode is arbitrary)` : '', `Dataset: ${chainText(data, p.id)}`].filter(Boolean).join('. ');
		return { ...mp.range, label: live && W ? waveLabel(W) : p.label, unit: p.unit, cm: mp.cm, scale: mp.scale, note, levels };
	});
	$effect(() => { cb = bar; });
	$effect(() => { solid = p?.body ? { id: g.id, c0: p.body.c0, half: p.body.half } : null; });
	$effect(() => { map = mp; });
	$effect(() => { unit = p?.unit ?? ''; });
	$effect(() => { nat = range; });
	$effect(() => { moves = !!W; });
	$effect(() => { frames = how?.key === key0 && how.frames; differs = how?.key === key0 && how.differs; why = how?.key === key0 ? how.why : ''; });
	$effect(() => { stillPhase = p?.disp && p.dispIm && p.ask.move ? p.ask.move.phase - (W?.phase0 ?? 0) : null; });
	$effect(() => { ready = pic?.key === key ? key : ''; });
	$effect(() => { errs = err ? [err] : []; });
	$effect(() => { autoScale = p?.flat ? auto : wanted; hasDisp = !!p?.disp && !!p.body; });
	$effect(() => { info = [...(p?.notes ?? []), ...((live || at !== null) && how?.key === key0 && how.still.length ? [standing(how.still)] : []), ...(p ? pic!.notes : []), ...(live && W && cutsOf.some((c) => !c.own) ? ['slices of another quantity are drawn while the field stands still'] : []), ...(p?.flat && p.disp && scale ? [`deformation x + s ${dfm?.expr ?? ''}, s = ${fmt(scale)}`] : [])]; });

	function hover(q: { x: number; y: number } | null) {
		const h = q && p ? valueAt(p, q.x, q.y) : null;
		if (!h || !p) { probe = null; return; }
		const c = [0, 1, 2].map((k) => 3 * h.t + k), mix = (V: ArrayLike<number>, n = 1, k = 0) => c.reduce((t, i, j) => t + h.w[j]! * V[n * i + k]!, 0), w = p.wave;
		const v = as && w ? waveValue(Array.from({ length: w.nc }, (_, k) => mix(w.re, w.nc, k)), w.im ? Array.from({ length: w.nc }, (_, k) => mix(w.im!, w.nc, k)) : null, as.mode, as.cs) : mix(p.values);
		probe = { x: q!.x, y: q!.y, v: Number.isFinite(v) ? v : null, dom: domains[p.flat!.d.reg[3 * h.t]!]?.id ?? '' };
	}
</script>

{#if p?.flat}
	<Canvas2D {layers} {strokes} lines={strokes ? null : linesWithout(p.flat.lines, 4, p.flat.of, off)} bbox={box2} frameKey={`${p.id}:${p.flat.box.map((x) => x.toPrecision(5)).join()}:${scale > 0}`} toolbar={topH} {fitKey} onhover={hover} {onframe} {axes} axesBox={box2} axisNames={p.flat.axes} {lu} />
{:else if three && p?.body && Canvas3D && mp}
	<Canvas3D toolbar={topH} {padTop} surface={three.surface} edges={three.edges} edgeDisp={three.ed} {cuts} showSurface={!bare || !!clipOf(p.body.half)} {repeat} instant={repeat && as ? { mode: as.mode, cs: as.cs, csd } : null} colormap={mp.cm} {reverse} origin={p.body.c0} range={mp.range} logScale={mp.scale === 'log'} deform={scale} clip={clipOf(p.body.half)} {parallel} {triad} half={frame ?? p.body.half} {fitKey} {onframe} />
{:else if !err}
	<div class="empty dim">Reading the dataset...</div>
{/if}

<style>
	.empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
</style>
