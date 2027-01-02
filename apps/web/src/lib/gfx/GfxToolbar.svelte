<script lang="ts">
	// SPDX-License-Identifier: GPL-3.0-or-later
	// Toolbar above the view (DevLog-088). One layout for every mode, plot and model: what does not apply is grey and its
	// tooltip says why, nothing comes or goes. Row 1 acts on the picture: mode, view, select, shape, copies, add, more.
	// Row 2 says what is drawn: plot, field, component, part, colours; step, dataset, animation, curves. Groups fold in a
	// fixed order by the width of the bar alone. `compact` (Play) leaves out what only the workbench has. The state stays
	// in Graphics.svelte (bound props); derived values come in as props.
	import type { FieldData, Solution } from '@amp/spec/types';
	import type { Session } from '../workbench/session.svelte';
	import type { RangeRule } from '../post/post.worker';
	import type { ScaleMode } from './renderer2d';
	import type { ArrayPhase } from './cells';
	import type { ViewState } from './view-state.svelte';
	import type { Level } from '../post/entities';
	import type { Drawing, DrawTool } from '../workbench/drawing.svelte';
	import { COLORMAPS, CYCLIC, type ColormapName } from './colormaps';
	import { CAMERA_PRESETS, PRESET_TIP, setCameraPreset, type CameraPreset } from './camera';
	import type { AxesMode } from './view-link';
	import { COMPLEX_PARTS, PART_LABEL, PART_TIP, wrapPhase, type ComplexPart } from './complex';
	import { fmt } from './ticks';
	import Slider from '../ui/Slider.svelte';
	import Tool from '../ui/Tool.svelte';
	import PopTool from '../ui/PopTool.svelte';
	import ToolGroup from '../ui/ToolGroup.svelte';
	import SelectTools from './SelectTools.svelte';
	import StepPick from './StepPick.svelte';

	type Mode = 'geometry' | 'mesh' | 'results';
	let {
		drawing = null, drawNo = '', ondraw,
		s, v, m2, rev, compact, low, is3d, other, has3d, camNow, roi, mirrorNo, mirrored, mirrorTip, wire, onmirror, active, onlevel, onlist, saved, onsavecam, onresetcam, ondropcam,
		words = {}, cb, g2, grp, plots, plotText, stored = '', onplot, cmUser, map, shownExpr, sol, field, drawable, exprName, fieldLabel, saveQuick, names, cx, entryKey, pair, onpart, stepWord, stepsHere, stepShown, stepsNamed, stepLabel, onstep, onsetting,
		scaleUser, ruleShown, ownRange, compShown, canAnimate, animNo, animOn, ontoggle, contours, band, bandNo, lines, hasS, hasBands, hasFF, rawNo, rawHelp,
		turn, onturn, dirs, arr, onarr, nodal, isoNo, hasDisp, dispPhase, deform, autoScale, parallel, onparallel, grid, ongrid, undeformed, onundeformed,
		mode = $bindable(), frameAll = $bindable(), wireUser = $bindable(), fit = $bindable(), cmPick = $bindable(), cmRev = $bindable(), axes = $bindable(), tool = $bindable(),
		fieldKey = $bindable(), part = $bindable(), phase = $bindable(), playing = $bindable(), compUser = $bindable(), ruleUser = $bindable(), scalePick = $bindable(),
		contoursUser = $bindable(), rawField = $bindable(), bandOn = $bindable(), fieldLines = $bindable(), level = $bindable(), inset = $bindable(),
		cutaway = $bindable(), clipOn = $bindable(), clipAxis = $bindable(), clipFrac = $bindable(), sliceOn = $bindable(), sliceAxis = $bindable(), sliceFrac = $bindable(), isoOn = $bindable(), isoN = $bindable(), deformOn = $bindable(), deformUser = $bindable()
	}: {
		/** drawing of shapes; why it is not possible now; a tool was pressed */ drawing?: Drawing | null; drawNo?: string; ondraw?: (t: DrawTool) => void;
		s: Session; v: ViewState; /** the picture is a 2D one */ m2: unknown; /** a revolved body is shown */ rev: boolean; compact: boolean; /** the pane is so low that the toolbar takes one line, which scrolls sideways */ low: boolean; is3d: boolean; /** why what works on the solved body alone does nothing: the plot is on another dataset ('' = it is not) */ other: string;
		/** the 3D viewer is loaded */ has3d: boolean; /** preset the camera looks along; null after a free orbit */ camNow: CameraPreset | null;
		/** the view has a region of interest smaller than the model */ roi: boolean; mirrorNo: string; mirrored: boolean; mirrorTip: string; wire: boolean; onmirror: () => void;
		/** clicks select entities */ active: boolean; onlevel: (l: Level | 'off') => void; onlist: () => void; /** the picture has a camera of its own */ saved: boolean; onsavecam: () => void; onresetcam: () => void; ondropcam: () => void;
		cb: unknown; /** drawn plot group */ g2: unknown; grp: { id: string; type: string; label?: string } | null; plots: Array<{ id: string; label: string }>; /** its expression with the stored names */ stored?: string; /** quantity of the drawn plot group */ plotText: string; onplot?: ((id: string | null) => void) | undefined;
		cmUser: 'auto' | ColormapName; map: { cm: ColormapName; logOk: boolean } | null; shownExpr: string | null; sol: Solution | null; field: FieldData | null; drawable: boolean;
		exprName: string | null; fieldLabel: string; /** plain names of the fields */ words?: Readonly<Record<string, string>>; saveQuick: () => void; names: string[]; cx: { entries: string[]; groups: Map<string, unknown> }; entryKey: string; pair: unknown; onpart: () => void;
		/** what the steps are called */ stepWord: string; /** steps the picture can show */ stepsHere: number[]; /** step that is drawn */ stepShown: number; /** steps the plot names */ stepsNamed: number[]; stepLabel: (i: number) => string; onstep: (i: number) => void;
		/** lead to the setting of the drawn plot: a field of the item with the colours, 'contour' */ onsetting: (key: string) => void; scaleUser: ScaleMode; ruleShown: RangeRule; /** the plot states the ends of its range */ ownRange: boolean; compShown: number;
		canAnimate: boolean; /** why the shown quantity does not move over a period */ animNo: string; animOn: boolean; ontoggle: () => void; contours: boolean; band: { rel: number; tip: string } | null; bandNo: string; /** field lines the shown field has */ lines: { name: string; help: string } | null;
		hasS: boolean; hasBands: boolean; hasFF: boolean; rawNo: string; rawHelp: string;
		/** the section turned about the axis, and why it is not possible */ turn: { on: boolean; no: string }; onturn: () => void;
		/** periodic directions of the model, and the copies that are drawn */ dirs: number; arr: { on: boolean; counts: number[]; phase: ArrayPhase; stated: boolean; tip: string; error: string }; onarr: (v: { on: boolean; counts: number[]; phase: ArrayPhase }) => void;
		nodal: boolean; isoNo: string; hasDisp: boolean; dispPhase: number | null; deform: number; autoScale: number;
		parallel: boolean; onparallel: () => void; grid: boolean; ongrid: () => void; undeformed: boolean; onundeformed: () => void;
		mode: Mode; frameAll: boolean; wireUser: boolean; fit: number; cmPick: 'auto' | ColormapName; cmRev: boolean; axes: AxesMode; tool: 'none' | 'line' | 'point'; fieldKey: string; part: ComplexPart; phase: number; playing: boolean;
		compUser: number; ruleUser: RangeRule; scalePick: ScaleMode; contoursUser: boolean; rawField: boolean; bandOn: boolean; fieldLines: boolean; level: number; inset: 'none' | 'sparams' | 'farfield' | 'bands';
		cutaway: boolean; clipOn: boolean; clipAxis: 0 | 1 | 2; clipFrac: number; sliceOn: boolean; sliceAxis: 0 | 1 | 2; sliceFrac: number; isoOn: boolean; isoN: number; deformOn: boolean; deformUser: number | null;
	} = $props();

	/** px of the bar: the only thing the layout depends on */
	let w = $state(900);
	const KEPT = 'In the results it is a dataset of the model (tree: Results, Datasets): other plots, cuts and curves can read it. Switched off, what this button added goes again, unless it was changed or is used elsewhere.';
	const AXIS3 = ['x', 'y', 'z'] as const;
	const inResults = $derived(mode === 'results');
	/** why a control of the results does nothing */
	const none = $derived(!inResults ? 'results only' : !sol ? 'not computed' : '');
	const drawn = $derived(none || (drawable ? '' : 'this field is not drawn'));
	/** a control of the quick view whose value the drawn plot sets leads to that setting */
	const set = $derived(!!g2 && inResults);
	const compText = $derived.by(() => ((field?.components ?? 1) < 2 ? 'scalar' : compName(compShown)));
	const partText = $derived(/_im\b/.test(stored) ? 'Im' : /_abs\b/.test(stored) ? '|u|' : /_arg\b|^\s*arg\(/.test(stored) ? 'phase' : /_re\b/.test(stored) ? 'Re' : 'real');
	const SET = "set in the plot's settings, click to open";
	const only3 = $derived(!s.mesh ? 'no mesh' : !is3d ? '3D only' : '');
	const cut3 = $derived(only3 || (rev ? 'not on a revolved body' : other));
	const flat2 = $derived(m2 && !rev ? '' : s.mesh ? '2D only' : 'no mesh');
	const flat = $derived(flat2 || other);
	/** the division of the elements acts in 2D and on the cuts and moving surfaces of 3D bodies */
	const smoothNo = $derived(other || (!s.mesh ? 'no mesh' : rev ? 'not on a revolved body' : ''));
	const curves = $derived([['sparams', 'S-parameters', hasS], ['bands', 'Band diagram', hasBands], ['farfield', 'Far field', hasFF]] as const);
	const sw = $derived(s.pointSweep);
	const TURNED = 'The result in (r, z) turned about the axis.\nCut out: a quarter of the body (phi 270 to 360 deg) is removed, and the two section planes show the field inside. A field stored on element edges is drawn from averages at the nodes of the mesh, times its azimuthal factor: an approximation, for the picture only.';
	/** what the short tooltips leave out, one paragraph per control */
	const about = $derived([
		compact ? '' : 'Save as plot: adds the quick view to the model as a 2D plot group, in one step to undo. It stores field, component, step, range rule, colour map, log scale, contours and wireframe. Of a complex field it can store the real part, the imaginary part or the magnitude.',
		compact ? '' : `Cut line: press, drag and release on the picture. It adds a cut line dataset${shownExpr ? ` and a plot with the line graph of ${shownExpr}` : ''}. Cut point: a click adds a cut point dataset.`,
		'Contours: lines at the ticks of the colour bar.',
		'Axes: ticks along the model box in its length unit. Grid: lengths behind a 3D model. Undeformed: the outline before the load.',
		band?.tip ?? 'Band: lines at the value of a probe plus and minus a stated share, in the Play view of a model that has one.',
		mirrorTip, lines?.help ?? '',
		sw && !compact ? `Sweep: a point of the parametric sweep ${sw.studyId} (inner study ${sw.innerId}), ${sw.points.length} points over ${sw.axes.map((a) => a.param).join(', ')}. The picture, the colour bar, the probes and the results show this point.` : ''
	].filter(Boolean).join('\n'));
	const deg = $derived(Math.round((wrapPhase(phase) * 180) / Math.PI) % 360);
	/** names as in the expressions of the model (results/plot-ops.ts componentExpr); a tensor counts */
	const compName = (i: number) => { const n = field?.components ?? 0; return i < 0 ? 'magnitude' : (n > 3 ? '' : s.mesh?.axisym ? (n === 3 ? ['r', 'phi', 'z'] : ['r', 'z'])[i] : ['x', 'y', 'z'][i]) || String(i); };
</script>

<div class="bars" class:low class:narrow={w < 700 && !low} bind:clientWidth={w}>
	<div class="bar">
		<ToolGroup name="Mode" icon="surface">
			<Tool icon="polygon" name="Geometry" key="G" on={mode === 'geometry'} onclick={() => (mode = 'geometry')} />
			<Tool icon="mesh" name="Mesh" key="M" on={mode === 'mesh'} onclick={() => (mode = 'mesh')} />
			<Tool icon="surface" name="Results" key="R" on={mode === 'results'} onclick={() => (mode = 'results')} />
		</ToolGroup>
		<!-- the widths are those of the buttons with the word "Draw", so the row never runs over; between 500 and 542 px this group makes the room, as it hides the fewest -->
		<ToolGroup name="View" icon="camera" fold={w < 376 || (w >= 500 && w < 542)}>
			<Tool icon="fit" name="Zoom to fit" key="F" no={s.mesh ? '' : 'no mesh'} onclick={() => fit++} />
			<PopTool icon="camera" name="Camera" tip="direction, frame, saved view" no={s.mesh ? '' : 'no mesh'}
				help={`A direction looks at the middle of the model from the distance where it fits. The region of interest also sets the colour range. A saved camera belongs to this picture, and it opens like that.${v.picture ? '' : ' This plot is not saved in the model: its view lasts until the page closes.'}`}>
				<div class="pr" class:off={!!only3}><span>Direction</span><div class="cams">{#each CAMERA_PRESETS as p (p)}<button disabled={!!only3 || !has3d} class:on={!only3 && camNow === p} title={PRESET_TIP[p]} onclick={() => setCameraPreset(p)}>{p}</button>{/each}</div></div>
				<div class="pr" class:off={!roi}><span>Frame</span><div class="seg"><button disabled={!roi} class:on={roi && !frameAll} onclick={() => (frameAll = false)}>Region</button><button disabled={!roi} class:on={!roi || frameAll} onclick={() => (frameAll = true)}>Whole model</button></div></div>
				{#if !compact}<div class="pr" class:off={drawing?.dim !== 3 || !!drawNo}><span>Sketches</span><button disabled={drawing?.dim !== 3 || !!drawNo} class:on={drawing?.flat} onclick={() => drawing?.setFlat(!drawing.flat)}>Flat in the picture</button></div>{/if}
				{#if !compact}<div class="pr"><span>Saved view</span><div class="seg"><button disabled={rev || !!other} onclick={onsavecam}>Save</button><button disabled={!saved || rev || !!other} onclick={onresetcam}>Go back to it</button><button disabled={!saved || rev || !!other} onclick={ondropcam}>Remove</button></div></div>{/if}
			</PopTool>
			<Tool icon="wireframe" name="Wireframe" key="W" no={mode === 'mesh' ? 'always on for a mesh' : ''} on={wire} onclick={() => (wireUser = !wireUser)} />
		</ToolGroup>
		{#if !compact}
			<ToolGroup name="Select, hide and cut" icon="select" fold={w < 746} on={!!v.view?.elements || !!(v.shown && !v.shown.all)}>
				<SelectTools {v} no={rev ? 'not on a revolved body' : other || (s.mesh ? '' : 'no mesh')} {active} {onlevel} {mode} {is3d} {onlist} />
			</ToolGroup>
		{/if}
		<ToolGroup name="Shape of the plot" icon="slice" fold={w < 500} on={sliceOn || clipOn || (isoOn && !isoNo)}>
			<Tool icon="contour" name="Contours" tip={set ? SET : ''} no={flat || drawn || (!set && rawField && field?.space === 'DG0' ? 'off for raw cell values' : '')} on={contours} onclick={() => (set ? onsetting('contour') : (contoursUser = !contoursUser))} />
			<Tool icon="field-lines" name={lines?.name ?? 'Field lines'} no={flat || drawn || (set ? 'only in the quick view' : lines ? '' : 'none for this field')} on={fieldLines} onclick={() => (fieldLines = !fieldLines)} />
			<PopTool icon="section" name="Section" tip="cuts the body open" no={only3} on={clipOn} ontoggle={() => (clipOn = !clipOn)} help="The half of the space beyond the plane is cut away. Position: share of the box around the model.">
				{@render plane(clipAxis, (k) => (clipAxis = k), clipFrac, (x) => (clipFrac = x), 'section')}
			</PopTool>
			<PopTool icon="slice" name="Slice" tip="field on a plane" no={cut3 || drawn || (nodal ? '' : 'needs values at nodes')} on={sliceOn} ontoggle={() => (sliceOn = !sliceOn)} help="The field on a plane through the body. Position: share of the box around the model.">
				{@render plane(sliceAxis, (k) => (sliceAxis = k), sliceFrac, (x) => (sliceFrac = x), 'slice')}
			</PopTool>
			<PopTool icon="isosurface" name="Isosurfaces" no={cut3 || drawn || (nodal ? isoNo : 'needs values at nodes')} on={isoOn} ontoggle={() => (isoOn = !isoOn)} help="Evenly spaced levels inside the colour range.">
				<div class="pr"><span>Levels</span><input type="number" min="1" max="12" bind:value={isoN} aria-label="Number of isosurfaces" /></div>
			</PopTool>
			<PopTool icon="deformation" name="Deformation" no={only3 || none || (hasDisp ? '' : 'no displacement')} on={deformOn} ontoggle={() => (deformOn = !deformOn)}
				help={`Points are drawn at p + s u${dispPhase === null ? '' : `, with u taken at the phase ${fmt((dispPhase * 180) / Math.PI, 3)} deg (the one of the largest motion, unless a part is chosen)`}. Automatic: the largest movement of the period is 10 % of the diagonal of the moving bodies, s = ${fmt(autoScale)}.`}>
				<div class="pr"><span>Scale s</span><input type="number" value={fmt(deform, 3)} aria-label="Deformation scale" onchange={(e) => { const x = Number((e.currentTarget as HTMLInputElement).value); deformUser = Number.isFinite(x) && x >= 0 ? x : null; }} /></div>
				<div class="pr"><span></span><button class:on={deformUser === null} onclick={() => (deformUser = null)}>Automatic</button></div>
			</PopTool>
		</ToolGroup>
		{#if !compact}
			<ToolGroup name="Draw" icon="polyline" word="Draw" fold={w < 794} on={!!drawing?.tool}>
				<Tool icon="polyline" name="Draw an outline" tip="area or line" key="L" no={drawNo} on={drawing?.tool === 'line'} onclick={() => ondraw?.('line')} />
				<Tool icon="rect" name="Draw a rectangle" key="B" no={drawNo} on={drawing?.tool === 'rect'} onclick={() => ondraw?.('rect')} />
				<Tool icon="circle" name="Draw a circle" key="C" no={drawNo} on={drawing?.tool === 'circle'} onclick={() => ondraw?.('circle')} />
			</ToolGroup>
		{/if}
		<ToolGroup name="Copies and full body" icon="copies" fold={w < 866} on={arr.on || rev || turn.on || mirrored}>
			<PopTool icon="copies" name="Repeat cells" no={rev ? 'not on a revolved body' : !dirs ? 'no periodic sides' : inResults ? drawn : ''} on={arr.on} ontoggle={() => onarr({ ...arr, on: !arr.on })}
				help={`Copies of the periodic cell side by side. Floquet: from cell to cell the phase of the wave vector the solution was computed with. ${compact ? '' : `${KEPT} `}${arr.error || arr.tip}`}>
				{#each arr.counts as c, i (i)}<div class="pr"><span>{arr.counts.length > 1 ? ['First', 'Second', 'Third'][i] : 'Cells'}</span><input type="number" min="1" max="100" value={c} aria-label={`Copies, direction ${i + 1}`} onchange={(e) => { const x = Math.round(Number((e.currentTarget as HTMLInputElement).value)); if (x >= 1 && x <= 100) onarr({ on: true, phase: arr.phase, counts: arr.counts.map((y, j) => (j === i ? x : y)) }); }} /></div>{/each}
				<div class="pr"><span>Phase</span><select value={arr.phase} aria-label="Phase of the copies" onchange={(e) => onarr({ on: true, counts: arr.counts, phase: (e.currentTarget as HTMLSelectElement).value as ArrayPhase })}><option value="floquet">Floquet</option><option value="off">none</option><option value="stated" disabled={!arr.stated}>stated wave vector</option></select></div>
			</PopTool>
			{#if rev}
				<PopTool icon="dim-axisym" name="Revolve" on={true} help={TURNED}>{@render quarter()}</PopTool>
			{:else}
				<PopTool icon="dim-axisym" name="Revolve" tip="section turned about the axis" no={none || turn.no} on={turn.on} ontoggle={onturn} help={`The solved (r, z) section turned about the axis; per-cell values and jumps between materials stay as they are.\nCut out: a quarter of the body (phi 270 to 360 deg) is removed, and the two section planes show the field inside.\n${compact ? '' : KEPT}`}>{@render quarter()}</PopTool>
			{/if}
			<Tool icon="mirror" name="Mirror" tip="full body from the symmetric part" no={mirrorNo} on={mirrored} onclick={onmirror} />
		</ToolGroup>
		{#if !compact}
			<ToolGroup name="Add to the model" icon="cutline" fold={w < 890} on={tool !== 'none'}>
				<Tool icon="cutline" name="Cut line" tip={`drag on the picture`} no={flat || (mode === 'mesh' ? 'not on the mesh' : '')} on={tool === 'line'} onclick={() => (tool = tool === 'line' ? 'none' : 'line')} />
				<Tool icon="cutpoint" name="Cut point" tip="click on the picture" no={flat || (mode === 'mesh' ? 'not on the mesh' : '')} on={tool === 'point'} onclick={() => (tool = tool === 'point' ? 'none' : 'point')} />
			</ToolGroup>
		{/if}
		<ToolGroup name="More" icon="more">
			<PopTool icon="more" name="More" tip="axes, grid, projection" help={about}>
				<div class="pr" class:off={!!flat2}><span>Axes</span><div class="seg">{#each [['axes', 'Ticks'], ['scale', 'Bar'], ['none', 'None']] as const as [k, t] (k)}<button disabled={!!flat2} class:on={!flat2 && axes === k} onclick={() => (axes = k)}>{t}</button>{/each}</div></div>
				<div class="pr" class:off={!!cut3 || compact}><span>Grid</span><button disabled={!!cut3 || compact} class:on={grid} onclick={ongrid}>Lengths behind the model</button></div>
				<div class="pr" class:off={!!only3}><span>Projection</span><div class="seg"><button disabled={!!only3} class:on={!only3 && !parallel} onclick={() => parallel && onparallel()}>Perspective</button><button disabled={!!only3} class:on={!only3 && parallel} onclick={() => !parallel && onparallel()}>Parallel</button></div></div>
				<div class="pr" class:off={!!cut3 || !hasDisp || compact}><span>Undeformed</span><button disabled={!!cut3 || !hasDisp || compact} class:on={undeformed} onclick={onundeformed}>Outline</button></div>
				<div class="pr" class:off={!!bandNo}><span>Band</span><button disabled={!!bandNo} class:on={bandOn && !bandNo} onclick={() => (bandOn = !bandOn)}>{band ? `±${band.rel * 100} % of the probe` : 'At a probe value'}</button></div>
			</PopTool>
		</ToolGroup>
	</div>
	<div class="bar">
		<div class="vals">
			{#if !compact}
				<span class="tool" data-tip={inResults ? 'Plot' : 'Plot: results only'}><select class="s120" disabled={!inResults} aria-label="Plot" value={grp?.id ?? ''} onchange={(e) => onplot?.((e.currentTarget as HTMLSelectElement).value || null)}>
					<option value="">Quick view</option>
					{#if grp && !plots.some((p) => p.id === grp.id)}<option value={grp.id}>{grp.label ?? grp.id}</option>{/if}
					{#each plots as p (p.id)}<option value={p.id}>{p.label}</option>{/each}
				</select></span>
				<Tool icon="save-plot" name="Save as plot" tip="adds the quick view to the model" no={drawn || (g2 ? 'is saved' : exprName ? '' : `${fieldLabel || 'this part'} is no field of the solution`)} onclick={saveQuick} />
			{/if}
			{#if set}{@render lead('Field', plotText, 'expr', 120)}{@render lead('Component', compText, 'expr', 84)}{@render lead('Part of a complex field', partText, 'expr', 56)}{:else}
			<span class="tool" data-tip={none ? `Field: ${none}` : 'Field'}><select class="s120" disabled={!!none || !names.length} aria-label="Field" value={entryKey} onchange={(e) => (fieldKey = (e.currentTarget as HTMLSelectElement).value)}>
				{#if !cx.entries.length}<option value={entryKey}>field</option>{/if}
				{#each cx.entries as n (n)}<option value={n}>{words[n] ?? n}{cx.groups.has(n) ? ' (complex)' : ''}</option>{/each}
			</select></span>
			<span class="tool" data-tip={`Component${drawn ? `: ${drawn}` : (field?.components ?? 1) > 1 ? '' : ': the field is a scalar'}`}><select class="s80" disabled={!!drawn || (field?.components ?? 1) < 2} aria-label="Component" value={(field?.components ?? 1) < 2 ? 'none' : compShown} onchange={(e) => (compUser = Number((e.currentTarget as HTMLSelectElement).value))}>
				{#if (field?.components ?? 1) < 2}<option value="none">scalar</option>{:else}<option value={-1}>magnitude</option>{#each Array.from({ length: field!.components }, (_, i) => i) as i (i)}<option value={i}>{compName(i)}</option>{/each}{/if}
			</select></span>
			<PopTool icon="eigen" name="Part of a complex field" value={pair ? (part === 'inst' ? `${deg}°` : PART_LABEL[part]) : 'real'} width={56} no={drawn || (pair ? '' : 'the field is real')} help="The solution is u = Re + i Im with the time factor e^(+jωt). At an instant: Re(u e^(jφ)), φ = ωt. The phase is defined per component: with the component set to magnitude it is that of component 0. The magnitude of a vector is the norm over the components of the chosen part.">
				<div class="parts">{#each COMPLEX_PARTS as p (p)}<button class:on={part === p} onclick={() => { part = p; onpart(); if (p !== 'inst' && playing) playing = false; }}><span class="mono">{PART_LABEL[p]}</span><span class="dim">{p === 'inst' ? 'at an instant' : PART_TIP[p].split(' ')[0] === 'phase' ? 'phase' : PART_TIP[p].split(' |')[0]}</span></button>{/each}</div>
				<div class="pr" class:off={part !== 'inst' || animOn}><span>Phase {part === 'inst' ? `${deg}°` : ''}</span>{#if part === 'inst' && !animOn}<Slider min={0} max={360} step={1} value={deg} label="Phase" oninput={(x) => { playing = false; phase = (x * Math.PI) / 180; }} />{/if}</div>
			</PopTool>
			{/if}
			<PopTool icon="colour" name="Colours" tip="map, range, smoothing" no={cb ? '' : inResults ? drawn || 'no values drawn' : 'no values drawn'}
				help={`Automatic map: viridis, or balance symmetric about zero when both signs carry at least 5 % of the range.\nRange: smallest to largest value, or the 1st to 99th percentile by area (values outside take the end colours), over the region of interest when the view has one. Log: for values over more than two decades.\n${rawHelp} The probe always shows the exact value.\nSmoothing r: r² triangles per element, exact at their corners; in 3D on slices, isosurfaces and moving surfaces, less on large models.`}>
			{#snippet children(close)}
				{#if set}
					{@render row('Map', cmUser === 'auto' ? `auto (${map?.cm ?? 'viridis'})` : cmUser, 'colormap', close)}
					{@render row('Range', ownRange ? 'own ends' : ruleShown === 'robust' ? '1 to 99 %' : 'full', 'rule', close)}
					{@render row('Scale', scaleUser === 'log' ? 'log' : 'linear', 'log', close)}
				{:else}
				<div class="pr"><span>Map</span><select value={cmUser} aria-label="Colour map" onchange={(e) => (cmPick = (e.currentTarget as HTMLSelectElement).value as 'auto' | ColormapName)}><option value="auto">auto ({map?.cm ?? 'viridis'})</option>{#each COLORMAPS as c (c)}<option value={c}>{c}{CYCLIC.has(c) ? ' (cyclic)' : ''}</option>{/each}</select></div>
				<div class="pr" class:off={!!drawn}><span>Range</span><div class="seg"><button disabled={!!drawn} class:on={ruleShown === 'full'} onclick={() => (ruleUser = 'full')}>Full</button><button disabled={!!drawn} class:on={ruleShown === 'robust'} onclick={() => (ruleUser = 'robust')}>1 to 99 %</button></div></div>
				<div class="pr" class:off={!!drawn || !map?.logOk}><span>Scale</span><div class="seg"><button disabled={!!drawn || !map?.logOk} class:on={scaleUser !== 'log'} onclick={() => (scalePick = 'linear')}>Linear</button><button disabled={!!drawn || !map?.logOk} class:on={scaleUser === 'log'} onclick={() => (scalePick = 'log')}>Log</button></div></div>
				{/if}
				<div class="pr"><span>Direction</span><button class:on={cmRev} onclick={() => (cmRev = !cmRev)}>Reversed</button></div>
				<div class="pr" class:off={!!drawn || !!rawNo}><span>Elements</span><button disabled={!!drawn || !!rawNo} class:on={rawField} onclick={() => (rawField = !rawField)}>Raw values</button></div>
				<div class="pr" class:off={!!drawn || !!smoothNo}><span>Smoothing r</span><div class="seg">{#each [1, 2, 3, 4, 6] as l (l)}<button disabled={!!drawn || !!smoothNo} class:on={!smoothNo && level === l} onclick={() => (level = l)}>{l}</button>{/each}</div></div>
			{/snippet}
			</PopTool>
		</div>
		<div class="vals">
			<StepPick word={stepWord} have={none ? [] : stepsHere} now={stepShown} value={stepLabel} named={stepsNamed} no={none} gone={g2 ? '' : ': none'} more={sol?.steps?.kind === 'freq' && !none ? sol.steps.values.length - stepsHere.length : 0} onpick={onstep} />
			{#if !compact}
				<span class="tool" data-tip={sw ? `Point of the sweep: ${sw.done} of ${sw.points.length} solved` : 'Point of a sweep: no sweep solved'}><select class="s120" disabled={!sw} aria-label="Point of the sweep" value={!sw ? 0 : s.sweep ? s.active : -1} onchange={(e) => s.selectPoint(Number((e.currentTarget as HTMLSelectElement).value))}>
					{#if !sw}<option value={0}>sweep</option>
					{:else}
						{#if !s.sweep || s.active < 0 || s.status !== 'solving'}<option value={-1}>{sw.done ? 'model as written' : 'none solved yet'}</option>{/if}
						{#each sw.points as p (p.index)}<option value={p.index} disabled={!p.held && p.status !== 'solved'}>{p.label} ({p.index + 1}/{sw.points.length}){p.status === 'solved' ? (p.held ? '' : ' (solve again)') : ` ${p.status}`}</option>{/each}
					{/if}
				</select></span>
			{/if}
			<Tool icon="animate" name={animOn ? 'End the animation' : 'Animate'} key={animOn ? '' : 'Space'} tip={animNo ? `no movement over a period: ${animNo}` : ''} no={none || (canAnimate ? '' : animNo || 'nothing moves here')} on={animOn} onclick={ontoggle} />
			<PopTool icon="linegraph" name="Curves" tip="S-parameters, bands, far field" no={none || (hasS || hasBands || hasFF ? '' : 'none in this model')} on={inset !== 'none'} help="S-parameters of the ports against frequency, in dB or as a phase. Band diagram: frequencies of the modes along the path of wave vectors. Far field: scattering width in 2D against the angle, at the shown frequency.">
				{#snippet children(close)}{#each curves as [k, t, has] (k)}<button disabled={!has} class:on={inset === k} onclick={() => { inset = inset === k ? 'none' : k; close(); }}>{t}</button>{/each}{/snippet}
			</PopTool>
		</div>
	</div>
</div>

{#snippet plane(axis: number, setAxis: (k: 0 | 1 | 2) => void, at: number, setAt: (x: number) => void, what: string)}
	<div class="pr"><span>Axis</span><div class="seg">{#each AXIS3 as a, i (a)}<button class:on={axis === i} onclick={() => setAxis(i as 0 | 1 | 2)}>{a}</button>{/each}</div></div>
	<div class="pr"><span>Position {fmt(at, 2)}</span><Slider min={0} max={1} step={0.005} value={at} label={`Position of the ${what}`} oninput={setAt} /></div>
{/snippet}
{#snippet lead(name: string, text: string, key: string, width: number)}<span class="tool" class:fix={width < 60} data-tip={`${name}: ${SET}`}><button type="button" class="lead" data-setting={key} style:width="{width}px" aria-label={`${name}: ${text}, ${SET}`} onclick={() => onsetting(key)}><span>{text}</span></button></span>{/snippet}
{#snippet row(name: string, text: string, key: string, close: () => void)}<div class="pr"><span>{name}</span><button type="button" class="lead" aria-label={`${name}: ${text}, ${SET}`} data-tip={`${name}: ${SET}`} onclick={() => { close(); onsetting(key); }}><span>{text}</span></button></div>{/snippet}
{#snippet quarter()}<div class="pr"><span>Quarter</span><button class:on={cutaway} onclick={() => (cutaway = !cutaway)}>Cut out</button></div>{/snippet}

<style>
	.bars { display: flex; flex-direction: column; gap: 3px; width: 100%; pointer-events: none; }
	.bar { display: flex; gap: 6px; }
	.bar > :global(*) { pointer-events: auto; }
	.vals { display: flex; gap: 3px; min-width: 0; }
	.vals > :global(*) { pointer-events: auto; }
	select:disabled { color: color-mix(in srgb, var(--ink-3) 60%, transparent); opacity: 1; pointer-events: none; }
	.vals .tool { flex: 0 1 auto; min-width: 0; background: var(--bg); }
	.s120 { width: 120px; }
	.s80 { width: 84px; }
	.vals select { text-overflow: ellipsis; }
	.cams { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; }
	.cams button { padding: 0 2px; }
	.parts { display: flex; flex-direction: column; }
	.parts button { display: grid; grid-template-columns: 74px 1fr; text-align: left; border: 0; background: transparent; }
	.parts button:hover { background: var(--hover); }
	.parts button.on { background: var(--active); }
	.parts button.on .dim { color: inherit; }
	.low { flex-direction: row; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; pointer-events: auto; }
	.low .bar, .low .vals { flex: none; }
	/* a value that the plot sets: a press leads to its setting */
	button.lead { display: block; padding: 0 5px; text-align: left; color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.vals .tool > button.lead { flex: 0 1 auto; min-width: 0; }
	/* as wide as the button that stands here in the quick view */
	.vals .tool.fix { flex: none; }
	button.lead:hover { color: var(--ink); }
	/* narrow view: the values take two rows */
	.narrow .bar:last-child { flex-wrap: wrap; row-gap: 3px; }
	.narrow .vals { flex: 1 1 100%; }
	.narrow .vals .tool:has(select), .narrow .vals .tool:not(.fix):has(.lead) { flex: 1 1 60px; }
	.narrow .vals .tool > button.lead { flex: 1 1 100%; }
	.narrow .vals > :global(.steps) { flex: 1 1 140px; }
	.narrow .vals > :global(.steps .lst) { flex: 1 1 60px; }
	.narrow .vals > :global(.steps select) { width: 100%; }
	.narrow .vals select { width: 100%; }
</style>
