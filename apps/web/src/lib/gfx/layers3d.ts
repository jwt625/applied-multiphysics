// SPDX-License-Identifier: GPL-3.0-or-later
// What a view adds to the 3D picture (DevLog-086): faint bodies, highlighted, selected and hovered entities, outlines,
// arrows and the length grid. Each layer keeps its mesh and gets new geometry (a new render object rebuilds its
// program); a layer that was never used costs nothing.
import { token } from '../ui/palette.ts';
import * as THREE from 'three';
import { colorUniform, flatMaterial, lineMaterial, waveUniforms, type FieldUniforms } from './field-material';

export interface Shape { /** vertices, m in the viewer frame */ pos: Float32Array; disp?: Float32Array | null; /** imaginary part of the displacement of a moving shape */ dispIm?: Float32Array | null; /** drawn for all copies of the cell already */ once?: boolean }
/** surfaces and lines of a view; an absent layer is not drawn */
export interface Layers3D {
	faint?: Shape | null;
	/** highlighted entities of the view, solid */
	mark?: Shape | null;
	markColor?: string;
	select?: Shape | null;
	hover?: Shape | null;
	/** line pairs: outline of left-out parts, of the undeformed body, selected and hovered edges */
	outline?: Shape | null;
	rest?: Shape | null;
	markLines?: Shape | null;
	selectLines?: Shape | null;
	hoverLines?: Shape | null;
	/** outline of what bodies share that lie in each other */
	sharedLines?: Shape | null;
	/** arrows as solid cones and shafts */
	arrows?: Shape | null;
	grid?: Shape | null;
}
type Key = Exclude<keyof Layers3D, 'markColor'>;
/** picked in the view: selected, under the cursor, marked */
export const pickColor = () => token('--pick'), hoverColor = () => token('--pick'), markColor = pickColor;

/** A picked line is one yellow pixel between dark ones, which hold it against every colour of a field: the same line in dark, moved by one and two pixels */
const EDGE: ReadonlyArray<readonly [number, number]> = [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 0], [-1, 0], [0, 1], [0, -1]];

export class ViewLayers {
	private edges = new Map<Key, THREE.LineSegments[]>();
	private objs = new Map<Key, THREE.Mesh | THREE.LineSegments>();
	private group: THREE.Group;
	private u: FieldUniforms;
	/** the undeformed body and the grid stand still and are never cut */
	private still: FieldUniforms;
	private markColor = colorUniform(markColor());
	/** the instant of a moving shape; arrows are made for one instant */
	private w = waveUniforms();
	private one = waveUniforms();
	/** dx, dy, dz, re, im, cos, sin per copy of the cell, as in repeat3d.ts */
	private inst: Float32Array | null = null;
	constructor(group: THREE.Group, u: FieldUniforms, still: FieldUniforms) { this.group = group; this.u = u; this.still = still; }

	private make(k: Key): THREE.Mesh | THREE.LineSegments {
		const u = this.u, hex = (c: string) => new THREE.Color(c).getHex(), line = (c: string, o: number, w = u) => new THREE.LineSegments(new THREE.BufferGeometry(), lineMaterial(w, hex(c), o, { wave: this.w }));
		const face = (c: { value: THREE.Color }, opts: Omit<Parameters<typeof flatMaterial>[2], 'wave'>, w = this.w) => new THREE.Mesh(new THREE.BufferGeometry(), flatMaterial(u, c, { ...opts, wave: w }));
		switch (k) {
			case 'faint': return face(colorUniform(token('--faint')), { opacity: 0.14 });
			case 'mark': return face(this.markColor, { opacity: 1, shade: true });
			case 'select': return face(colorUniform(pickColor()), { opacity: 0.45, through: true });
			case 'hover': return face(colorUniform(hoverColor()), { opacity: 0.28 });
			case 'arrows': return face(colorUniform(token('--ink')), { opacity: 1, shade: true }, this.one);
			case 'outline': return line(token('--outline'), 0.55);
			case 'rest': return line(token('--outline'), 0.5, this.still);
			case 'grid': return line(token('--faint'), 0.28, this.still);
			case 'markLines': return line(markColor(), 1);
			case 'selectLines': return line(pickColor(), 1);
			case 'hoverLines': return line(hoverColor(), 1);
			case 'sharedLines': return line(token('--crit'), 1);
		}
	}
	set(L: Layers3D) {
		if (L.markColor) this.markColor.value.set(L.markColor);
		for (const k of ['grid', 'faint', 'rest', 'outline', 'mark', 'arrows', 'select', 'hover', 'markLines', 'selectLines', 'hoverLines', 'sharedLines'] as const) {
			const s = L[k] ?? null;
			let o = this.objs.get(k);
			if (!o) {
				if (!s?.pos.length) continue;
				o = this.make(k);
				o.frustumCulled = false;
				// see-through layers after the solid ones, lines last
				o.renderOrder = k === 'faint' ? 2 : k === 'select' || k === 'hover' ? 4 : k.endsWith('Lines') ? 6 : k === 'mark' || k === 'arrows' ? 1 : 3;
				if (k.endsWith('Lines')) (o.material as THREE.Material).depthTest = false;
				this.objs.set(k, o);
				if (k.endsWith('Lines')) {
					const dark = new THREE.Color(token('--pick-edge')).getHex();
					const es = EDGE.map((shift) => { const m = lineMaterial(this.u, dark, 0.8, { wave: this.w, shift }), e = new THREE.LineSegments(o!.geometry, m); e.frustumCulled = m.depthTest = false; e.renderOrder = 5; return e; });
					this.edges.set(k, es);
					this.group.add(...es);
				}
				this.group.add(o);
			}
			if (o.userData.shape === s) continue;
			o.userData.shape = s;
			o.visible = !!s?.pos.length;
			for (const e of this.edges.get(k) ?? []) e.visible = o.visible;
			if (!s) continue;
			this.fill(o, k, s);
		}
	}
	private fill(o: THREE.Mesh | THREE.LineSegments, k: Key, s: Shape) {
		const g = new THREE.InstancedBufferGeometry(), I = this.inst && k !== 'grid' && !s.once ? this.inst : Float32Array.of(0, 0, 0, 1, 0, 1, 0), n = I.length / 7, off = new Float32Array(3 * n), fac = new Float32Array(2 * n), rot = new Float32Array(2 * n);
		for (let i = 0; i < n; i++) { off.set(I.subarray(7 * i, 7 * i + 3), 3 * i); fac.set(I.subarray(7 * i + 3, 7 * i + 5), 2 * i); rot.set(I.subarray(7 * i + 5, 7 * i + 7), 2 * i); }
		g.setAttribute('position', new THREE.BufferAttribute(s.pos, 3));
		g.setAttribute('disp', new THREE.BufferAttribute(s.disp ?? new Float32Array(s.pos.length), 3));
		g.setAttribute('dispi', new THREE.BufferAttribute(s.dispIm ?? new Float32Array(s.pos.length), 3));
		g.setAttribute('ioff', new THREE.InstancedBufferAttribute(off, 3));
		g.setAttribute('irot', new THREE.InstancedBufferAttribute(rot, 2));
		g.setAttribute('ifac', new THREE.InstancedBufferAttribute(fac, 2));
		g.instanceCount = n;
		o.geometry.dispose();
		o.geometry = g;
		for (const e of this.edges.get(k) ?? []) e.geometry = g;
	}
	/** every shape once per copy of the cell; factors count for a complex displacement only */
	copies(inst: Float32Array | null, wave: boolean) {
		const I = inst && !wave ? inst.map((x, i) => (i % 7 === 3 ? 1 : i % 7 === 4 ? 0 : x)) : inst;
		if (!wave) this.w.csd.value.set(1, 0);
		if (I?.join() === this.inst?.join()) return;
		this.inst = I;
		for (const [k, o] of this.objs) if (o.userData.shape?.pos.length) this.fill(o, k, o.userData.shape as Shape);
	}
	instant(csd: readonly [number, number]) { this.w.csd.value.set(csd[0], csd[1]); }
	dispose() {
		for (const e of [...this.edges.values()].flat()) { this.group.remove(e); (e.material as THREE.Material).dispose(); }
		this.edges.clear();
		for (const o of this.objs.values()) { this.group.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); } this.objs.clear();
	}
}
