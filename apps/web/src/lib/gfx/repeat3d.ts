// SPDX-License-Identifier: GPL-3.0-or-later
// Copies of the 3D view, and complex fields that move (lane array-and-animate, 2026-12-27). One geometry is drawn once
// per copy (instanced attributes `ioff` translation, `ifac` complex factor); the instant and the factor are applied in
// the shader, so an animation frame writes a few uniforms and uploads nothing. The meshes persist and only their
// geometry is refilled, as in viewer3d.ts (a new render object rebuilds its program).
import * as THREE from 'three';
import { fieldMaterial, lineMaterial, waveMaterial, waveUniforms, WAVE_MODES, type FieldUniforms } from './field-material';
import { p2Groups } from './divide';
import { p2Fill, type Drawable } from './viewer3d';
import { drawHex } from '../ui/palette';
import type { WaveMode } from './renderer2d';

export interface Repeat3D {
	/** dx, dy, dz, re, im, cos, sin per copy, in the viewer frame: x -> d + turn about z (x), factor re + j im */
	inst: Float32Array;
	surface: Drawable;
	region: boolean;
	edges: Float32Array;
	edgeDisp: Float32Array | null;
	edgeDispIm: Float32Array | null;
	cuts: Drawable[];
	/** the value and the displacement are complex: `surface.wave` */
	wave: boolean;
}
export interface Instant3D { mode: WaveMode; cs: [number, number]; csd: [number, number] }

export class RepeatSet {
	private w = waveUniforms();
	private mats: Record<string, THREE.Material> = {};
	private surf: THREE.Mesh;
	private wire: THREE.LineSegments;
	private cuts: THREE.Mesh[] = [];
	private last: Repeat3D | null = null;
	private group: THREE.Group;
	private make: Record<string, () => THREE.Material>;
	constructor(group: THREE.Group, lut: THREE.Texture, regionLut: THREE.Texture, u: FieldUniforms, ur: FieldUniforms) {
		this.group = group;
		this.make = {
			field: () => fieldMaterial(lut, u, { normals: true, p2: true, inst: true }),
			region: () => fieldMaterial(regionLut, ur, { normals: true, inst: true }),
			cut: () => fieldMaterial(lut, u, { clip: false, inst: true }),
			line: () => lineMaterial(u, drawHex(), 0.32, {}),
			wave: () => waveMaterial(lut, u, this.w, { normals: true }),
			waveCut: () => waveMaterial(lut, u, this.w, { clip: false }),
			waveLine: () => lineMaterial(u, drawHex(), 0.32, { wave: this.w })
		};
		this.surf = new THREE.Mesh(new THREE.InstancedBufferGeometry());
		this.wire = new THREE.LineSegments(new THREE.InstancedBufferGeometry());
		for (const o of [this.surf, this.wire]) { o.frustumCulled = false; o.visible = false; group.add(o); }
	}
	private mat(k: string): THREE.Material { return (this.mats[k] ??= this.make[k]!()); }

	private fill(o: THREE.Mesh | THREE.LineSegments, r: Repeat3D, d: Drawable, kind: 'surface' | 'cut' | 'line', p2: boolean) {
		// a fresh geometry on every data change: sizes and attribute sets differ between fields
		const g = new THREE.InstancedBufferGeometry(), n = d.pos.length / 3;
		const put = (name: string, a: Float32Array, size: number) => g.setAttribute(name, new THREE.BufferAttribute(a, size));
		if (d.index) g.setIndex(new THREE.BufferAttribute(d.index, 1));
		put('position', d.pos, 3);
		put('disp', d.disp ?? new Float32Array(3 * n), 3);
		if (kind === 'surface') { if (d.nrm && d.nrm.length === d.pos.length) put('normal', d.nrm, 3); else if (n) g.computeVertexNormals(); }
		if (r.wave) {
			put('dispi', d.dispIm ?? new Float32Array(3 * n), 3);
			if (kind !== 'line') {
				const W = d.wave, a = new Float32Array(4 * n), b = new Float32Array(4 * n), c = new Float32Array(4 * n), to = (k: number): [Float32Array, number] => [k < 4 ? a : k < 8 ? b : c, k % 4];
				if (W) for (let k = 0; k < Math.min(6, W.nc); k++) {
					const [x, i] = to(k), [y, j] = to(6 + k);
					for (let v = 0; v < n; v++) { x[4 * v + i] = W.re[W.nc * v + k]!; if (W.im) y[4 * v + j] = W.im[W.nc * v + k]!; }
				}
				put('wa', a, 4); put('wb', b, 4); put('wc', c, 4);
			}
		} else if (kind !== 'line') { put('value', d.val, 1); if (kind === 'surface') p2Fill(g, d.val, p2); }
		const m = r.inst.length / 7, off = new Float32Array(3 * m), fac = new Float32Array(2 * m), rot = new Float32Array(2 * m);
		for (let i = 0; i < m; i++) { off.set(r.inst.subarray(7 * i, 7 * i + 3), 3 * i); fac.set(r.inst.subarray(7 * i + 3, 7 * i + 5), 2 * i); rot.set(r.inst.subarray(7 * i + 5, 7 * i + 7), 2 * i); }
		g.setAttribute('ioff', new THREE.InstancedBufferAttribute(off, 3));
		g.setAttribute('irot', new THREE.InstancedBufferAttribute(rot, 2));
		if (r.wave) g.setAttribute('ifac', new THREE.InstancedBufferAttribute(fac, 2));
		g.instanceCount = m;
		o.geometry.dispose();
		o.geometry = g;
	}

	set(r: Repeat3D | null, p2: boolean) {
		this.last = r;
		if (!r) return;
		this.surf.material = this.mat(r.wave ? 'wave' : r.region ? 'region' : 'field');
		this.fill(this.surf, r, r.surface, 'surface', p2);
		this.wire.material = this.mat(r.wave ? 'waveLine' : 'line');
		this.fill(this.wire, r, { pos: r.edges, val: new Float32Array(0), disp: r.edgeDisp, dispIm: r.edgeDispIm }, 'line', false);
		while (this.cuts.length < r.cuts.length) { const m = new THREE.Mesh(new THREE.InstancedBufferGeometry()); m.frustumCulled = false; this.cuts.push(m); this.group.add(m); }
		r.cuts.forEach((d, i) => { this.cuts[i]!.material = this.mat(r.wave ? 'waveCut' : 'cut'); this.fill(this.cuts[i]!, r, d, 'cut', false); });
	}
	smooth(on: boolean) { const r = this.last; if (r && !r.wave) p2Fill(this.surf.geometry, r.surface.val, on && !r.surface.index && p2Groups(r.surface.pos)); }
	instant(a: Instant3D) { this.w.mode.value = WAVE_MODES.indexOf(a.mode); this.w.cs.value.set(...a.cs); this.w.csd.value.set(...a.csd); }
	show(surface: boolean, wire: boolean) {
		const r = this.last;
		this.surf.visible = !!r && surface && r.surface.pos.length > 0;
		this.wire.visible = !!r && wire && r.edges.length > 0;
		this.cuts.forEach((c, i) => (c.visible = !!r && i < r.cuts.length && r.cuts[i]!.pos.length > 0));
	}
	dispose() {
		for (const o of [this.surf, this.wire, ...this.cuts]) { this.group.remove(o); o.geometry.dispose(); }
		for (const m of Object.values(this.mats)) m.dispose();
	}
}
