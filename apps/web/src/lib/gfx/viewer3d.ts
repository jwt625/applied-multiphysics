// SPDX-License-Identifier: GPL-3.0-or-later
// 3D viewer (DevLog-011 s.1.5): three.js r187 WebGLRenderer with WebGLNodesHandler, TSL field material
// (field-material.ts), damped orbit controls, render on demand. Drawables: the exterior surface (de-indexed triangle
// soup from the post worker), its wireframe, and cut layers (slices, isosurfaces). Values are per vertex in display
// units; region mode colours domains through a nearest-filtered categorical LUT. DevLog-019: the exterior of a tet10
// mesh (post/solid3d.ts `exterior`: each face as 4 consecutive sub-triangles through its mid-edge nodes) is drawn with
// the face's P2 basis evaluated per fragment (face barycentrics and the 6 face values as attributes); other surfaces
// interpolate linearly.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { WebGLNodesHandler } from 'three/addons/tsl/WebGLNodesHandler.js';
import { fieldMaterial, lineMaterial, lutTexture, makeUniforms, type FieldUniforms } from './field-material';
import { colormapLut, type ColormapName } from './colormaps';
import { drawHex, token } from '../ui/palette';
import { hexToRgb } from './renderer2d';
import { grabCanvas } from './capture';
import { realModeAt } from './motion';
import { ViewLayers, type Layers3D } from './layers3d';
import { RepeatSet, type Instant3D, type Repeat3D } from './repeat3d';

export interface Drawable { pos: Float32Array; val: Float32Array; disp: Float32Array | null; /** smooth unit normals per vertex (lighting); flat normals when absent */ nrm?: Float32Array | null; /** complex components behind the value, interleaved (gfx/wave.ts), and the imaginary part of the displacement: a repeated or moving field */ wave?: { re: Float32Array; im: Float32Array | null; nc: number } | null; dispIm?: Float32Array | null; /** made for all copies of the cell: drawn once, with the copies */ fixed?: boolean }
export type { Repeat3D, Instant3D } from './repeat3d';

/** True when a triangle soup is a sequence of tet10 face groups as solid3d `exterior` writes them: 4 sub-triangles
 *  (A ab ca) (ab B bc) (ca bc C) (ab bc ca), detected from the repeated mid-edge positions. */
export function p2Groups(pos: Float32Array): boolean {
	const n = pos.length / 3;
	if (!n || n % 12) return false;
	const eq = (i: number, j: number) => pos[3 * i] === pos[3 * j] && pos[3 * i + 1] === pos[3 * j + 1] && pos[3 * i + 2] === pos[3 * j + 2];
	for (let g = 0; g < n; g += 12)
		if (!(eq(g + 3, g + 1) && eq(g + 9, g + 1) && eq(g + 6, g + 2) && eq(g + 11, g + 2) && eq(g + 7, g + 5) && eq(g + 10, g + 5))) return false;
	return true;
}

/** P2 attributes of a surface (field-material opts.p2): per tet10 face group, or pa = pb = the vertex value. The
 *  attribute arrays are reused when the vertex count is unchanged (value updates, animation; audit m4). */
export function p2Fill(g: THREE.BufferGeometry, val: Float32Array, p2: boolean) {
	const n = val.length;
	const arr = (name: string) => {
		const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
		if (a && a.array.length === 3 * n) { a.needsUpdate = true; return a.array as Float32Array; }
		const b = new THREE.BufferAttribute(new Float32Array(3 * n), 3);
		g.setAttribute(name, b);
		return b.array as Float32Array;
	};
	const fb = arr('fb'), pa = arr('pa'), pb = arr('pb');
	if (p2 && n % 12 === 0) {
		// vertex order per face (solid3d exterior): (A ab ca) (ab B bc) (ca bc C) (ab bc ca)
		const B = [[1, 0, 0], [0.5, 0.5, 0], [0.5, 0, 0.5], [0.5, 0.5, 0], [0, 1, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [0, 0.5, 0.5], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]];
		for (let gi = 0; gi < n; gi += 12) {
			const a0 = val[gi]!, a1 = val[gi + 4]!, a2 = val[gi + 8]!, m01 = val[gi + 1]!, m12 = val[gi + 5]!, m20 = val[gi + 2]!;
			for (let k = 0; k < 12; k++) {
				const o = 3 * (gi + k);
				fb[o] = B[k]![0]!; fb[o + 1] = B[k]![1]!; fb[o + 2] = B[k]![2]!;
				pa[o] = a0; pa[o + 1] = a1; pa[o + 2] = a2;
				pb[o] = m01; pb[o + 1] = m12; pb[o + 2] = m20;
			}
		}
	} else
		for (let i = 0; i < n; i++) {
			const v = val[i]!, o = 3 * i;
			fb[o] = 1; fb[o + 1] = 0; fb[o + 2] = 0;
			pa[o] = pa[o + 1] = pa[o + 2] = v;
			pb[o] = pb[o + 1] = pb[o + 2] = v;
		}
}

export class Viewer3D {
	readonly renderer: THREE.WebGLRenderer;
	private scene = new THREE.Scene();
	private camera: THREE.PerspectiveCamera;
	/** parallel projection: the orbit stays on the perspective camera, this one follows it with the same size at the target */
	private ortho: THREE.OrthographicCamera | null = null;
	private parallel = false;
	/** view to come back to on a resize until the user moves the camera (null: the fitted one) */
	private home: { dir: [number, number, number]; target: [number, number, number]; zoom: number } | null = null;
	private layers: ViewLayers;
	/** uniforms of what neither moves nor is cut */
	private still: FieldUniforms = makeUniforms();
	private controls: OrbitControls;
	readonly u: FieldUniforms = makeUniforms();
	private lut: THREE.DataTexture;
	private regionLut: THREE.DataTexture | null = null;
	private surf: THREE.Mesh | null = null;
	private wire: THREE.LineSegments | null = null;
	private cuts: THREE.Mesh[] = [];
	private group = new THREE.Group();
	private raf = 0;
	private w = 1;
	private h = 1;
	onframe: ((ms: number) => void) | null = null;
	/** px at the top of the canvas that the toolbar covers: the model is framed below them */
	private roof = 0;
	private userMoved = false;
	private lastHalf: [number, number, number] | null = null;
	diag = 1;

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
		(this.renderer as unknown as { setNodesHandler(h: unknown): void }).setNodesHandler(new WebGLNodesHandler());
		this.renderer.setClearColor(token('--bg'), 1);
		this.camera = new THREE.PerspectiveCamera(35, 1, 1e-6, 1e6);
		this.camera.up.set(0, 0, 1);
		this.controls = new OrbitControls(this.camera, canvas);
		this.controls.enableDamping = true;
		this.controls.dampingFactor = 0.15;
		this.controls.addEventListener('change', () => this.request());
		this.controls.addEventListener('start', () => { this.userMoved = true; this.home = null; });
		this.scene.add(this.group);
		this.layers = new ViewLayers(this.group, this.u, this.still);
		this.lut = lutTexture(new Uint8Array(colormapLut('viridis')));
	}

	setColormap(name: ColormapName, reverse = false) {
		(this.lut.image.data as Uint8Array).set(colormapLut(name, reverse));
		this.lut.needsUpdate = true;
		this.request();
	}

	private geom(pos: Float32Array, val: Float32Array, disp: Float32Array | null): THREE.BufferGeometry {
		const g = new THREE.BufferGeometry();
		g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
		g.setAttribute('value', new THREE.BufferAttribute(val, 1));
		g.setAttribute('disp', new THREE.BufferAttribute(disp ?? new Float32Array(pos.length), 3));
		if (pos.length) g.computeBoundingSphere();
		return g;
	}

	/** Replace the data of a persistent geometry (same object, same attribute names). */
	private fill(g: THREE.BufferGeometry, pos: Float32Array, val: Float32Array, disp: Float32Array | null, nrm: Float32Array | null = null, lit = false) {
		const put = (name: string, arr: Float32Array, size: number) => {
			const a = g.getAttribute(name) as THREE.BufferAttribute | undefined;
			if (a && a.array.length === arr.length) { (a.array as Float32Array).set(arr); a.needsUpdate = true; }
			else g.setAttribute(name, new THREE.BufferAttribute(arr, size));
		};
		put('position', pos, 3);
		put('value', val, 1);
		put('disp', disp ?? new Float32Array(pos.length), 3);
		if (nrm && nrm.length === pos.length) put('normal', nrm, 3);
		else if (lit && pos.length) { g.deleteAttribute('normal'); g.computeVertexNormals(); }
		g.setDrawRange(0, pos.length / 3);
	}

	// materials are built once and reused: a TSL material compiles to GLSL on first use, which costs 100+ ms (audit S6)
	private matField: THREE.Material | null = null;
	private matRegion: THREE.Material | null = null;
	private matCut: THREE.Material | null = null;
	private matLine: THREE.Material | null = null;
	private materials() {
		this.regionLut ??= lutTexture(new Uint8Array(1024), true);
		this.matField ??= fieldMaterial(this.lut, this.u, { shade: true, normals: true, p2: true });
		this.matRegion ??= fieldMaterial(this.regionLut, this.ur, { shade: true, normals: true });
		this.matCut ??= fieldMaterial(this.lut, this.u, { shade: true, clip: false });
		this.matLine ??= lineMaterial(this.u, drawHex(), 0.32);
	}
	/** region view: domain index i maps to texel i of a 256-entry categorical LUT (own uniforms, range 0..255) */
	readonly ur: FieldUniforms = makeUniforms();

	/**
	 * Exterior surface with per-vertex values; `regionColors` switches to the categorical domain LUT. The Mesh and
	 * LineSegments objects persist and only their geometry is swapped: under WebGLNodesHandler a new render object
	 * rebuilds its node program (about 130 ms per object, measured as long tasks during drags; audit S6).
	 */
	setSurface(d: Drawable, regionColors: string[] | null, edges: Float32Array | null, edgeDisp: Float32Array | null) {
		this.materials();
		if (regionColors) {
			const bytes = this.regionLut!.image.data as Uint8Array;
			bytes.fill(90);
			regionColors.slice(0, 256).forEach((c, i) => bytes.set([...hexToRgb(c), 255], 4 * i));
			for (let i = 3; i < bytes.length; i += 4) bytes[i] = 255;
			this.regionLut!.needsUpdate = true;
			// clip and deformation follow the field uniforms
			this.ur.vmin.value = 0; this.ur.vmax.value = 255;
			this.ur.clipOn.value = this.u.clipOn.value; this.ur.clipN.value.copy(this.u.clipN.value); this.ur.clipD.value = this.u.clipD.value;
			this.ur.dscale.value = this.u.dscale.value;
		}
		const mat = regionColors ? this.matRegion! : this.matField!;
		if (!this.surf) { this.surf = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.surf.frustumCulled = false; this.group.add(this.surf); }
		this.surf.material = mat;
		this.fill(this.surf.geometry, d.pos, d.val, d.disp, d.nrm ?? null, true);
		this.surfP2 = p2Groups(d.pos);
		this.p2Attrs(this.surf.geometry, d.val);
		this.surf.visible = !this.repOn && this.surfOn && d.pos.length > 0;
		const E = edges ?? new Float32Array(0);
		if (!this.wire) { this.wire = new THREE.LineSegments(new THREE.BufferGeometry(), this.matLine!); this.wire.frustumCulled = false; this.group.add(this.wire); }
		this.fill(this.wire.geometry, E, new Float32Array(E.length / 3), edgeDisp);
		this.wire.visible = !this.repOn && this.wireOn && E.length > 0;
		this.request();
	}

	/** Update surface values (and displacement) without rebuilding the geometry. */
	updateSurface(val: Float32Array, disp: Float32Array | null) {
		if (!this.surf) return;
		const g = this.surf.geometry;
		const put = (name: string, arr: Float32Array, size: number) => {
			const at = g.getAttribute(name) as THREE.BufferAttribute | undefined;
			if (at && at.array.length === arr.length) { (at.array as Float32Array).set(arr); at.needsUpdate = true; }
			else g.setAttribute(name, new THREE.BufferAttribute(arr, size));
		};
		put('value', val, 1);
		if (disp) put('disp', disp, 3);
		this.p2Attrs(g, val);
		this.request();
	}

	/** the surface soup is grouped as tet10 faces (12 vertices each) */
	private surfP2 = false;
	/** per-fragment P2 on tet10 faces; false = raw (linear on the 4 sub-triangles of each face; audit m3) */
	private smooth = true;
	private lastVal: Float32Array | null = null;
	setSmooth(on: boolean) {
		if (on === this.smooth) return;
		this.smooth = on;
		this.rep?.smooth(on);
		if (this.surf && this.lastVal) this.p2Attrs(this.surf.geometry, this.lastVal);
		this.request();
	}
	private p2Attrs(g: THREE.BufferGeometry, val: Float32Array) {
		this.lastVal = val;
		p2Fill(g, val, this.smooth && this.surfP2);
	}

	// ---- copies of a periodic cell, and complex fields that move (repeat3d.ts): drawn instead of the single surface
	private rep: RepeatSet | null = null;
	private repOn = false;
	setRepeat(r: Repeat3D | null) {
		this.repOn = !!r;
		if (r) {
			this.materials();
			this.rep ??= new RepeatSet(this.group, this.lut, this.regionLut!, this.u, this.ur);
			this.rep.set(r, r.wave ? false : this.smooth && p2Groups(r.surface.pos));
		} else this.rep?.set(null, false);
		this.layers.copies(r?.inst ?? null, !!r?.wave);
		this.vis();
	}
	setInstant(a: Instant3D) { this.rep?.instant(a); this.layers.instant(a.csd); this.request(); }
	private vis() {
		if (this.surf) this.surf.visible = !this.repOn && this.surfOn && (this.surf.geometry.getAttribute('position')?.count ?? 0) > 0;
		if (this.wire) this.wire.visible = !this.repOn && this.wireOn && (this.wire.geometry.getAttribute('position')?.count ?? 0) > 0;
		this.cuts.forEach((c) => (c.visible = (!this.repOn || !!c.userData.fixed) && (c.geometry.getAttribute('position')?.count ?? 0) > 0));
		this.rep?.show(this.surfOn, this.wireOn);
		this.request();
	}

	setCuts(list: Drawable[]) {
		// pooled cut meshes (same reason as setSurface)
		this.materials();
		const L = list.filter((d) => d.pos.length);
		while (this.cuts.length < L.length) { const m = new THREE.Mesh(new THREE.BufferGeometry(), this.matCut!); m.frustumCulled = false; this.cuts.push(m); this.group.add(m); }
		this.cuts.forEach((c, i) => {
			c.geometry.dispose();
			c.geometry = i < L.length ? this.geom(L[i]!.pos, L[i]!.val, L[i]!.disp) : new THREE.BufferGeometry();
			c.userData.fixed = !!L[i]?.fixed;
			c.visible = (!this.repOn || !!L[i]?.fixed) && i < L.length;
		});
		this.request();
	}

	private surfOn = true;
	private wireOn = true;
	showSurface(on: boolean) { this.surfOn = on; this.vis(); }
	showWire(on: boolean) { this.wireOn = on; this.vis(); }

	setRange(min: number, max: number, logScale: boolean) {
		this.u.vmin.value = min;
		this.u.vmax.value = max === min ? min + 1 : max;
		this.u.log.value = logScale ? 1 : 0;
		this.request();
	}

	/** Section: discard the half space n . x > d (world = model coordinates relative to the mesh centre). */
	setClip(on: boolean, n: [number, number, number] = [1, 0, 0], d = 0) {
		this.u.clipOn.value = on ? 1 : 0;
		this.u.clipN.value.set(n[0], n[1], n[2]);
		this.u.clipD.value = d;
		this.ur.clipOn.value = on ? 1 : 0;
		this.ur.clipN.value.set(n[0], n[1], n[2]);
		this.ur.clipD.value = d;
		this.request();
	}

	/** faint bodies, highlights, outlines, arrows, grid (layers3d.ts) */
	setLayers(L: Layers3D) { this.layers.set(L); this.request(); }
	/** dark element edges for a surface in one light colour */
	setWireTone(dark: boolean) {
		this.materials();
		const t = this.matLine!.userData.tone as { color: { value: THREE.Color }; opacity: { value: number } };
		t.color.value.set(dark ? token('--bg') : drawHex()); t.opacity.value = dark ? 0.75 : 0.32;
		this.request();
	}
	setParallel(on: boolean) { this.parallel = on; this.request(); }
	/** the camera that draws */
	view(): THREE.Camera {
		const c = this.camera;
		if (!this.parallel) return c;
		const o = (this.ortho ??= new THREE.OrthographicCamera()), d = c.position.distanceTo(this.controls.target), h = d * Math.tan((c.fov * Math.PI) / 360), R = 4 * Math.max(d, this.diag);
		o.position.copy(c.position); o.quaternion.copy(c.quaternion);
		o.top = h; o.bottom = -h; o.right = h * c.aspect; o.left = -o.right; o.near = -R; o.far = R;
		if (c.view?.enabled) o.setViewOffset(c.view.fullWidth, c.view.fullHeight, c.view.offsetX, c.view.offsetY, c.view.width, c.view.height); else o.clearViewOffset();
		o.updateProjectionMatrix(); o.updateMatrixWorld();
		return o;
	}
	/** Ray through a point of the canvas (0..1 from the upper left), viewer frame. */
	ray(x: number, y: number): { o: [number, number, number]; d: [number, number, number] } {
		const c = this.view(), at = (z: number) => new THREE.Vector3(2 * x - 1, 1 - 2 * y, z).unproject(c);
		c.updateMatrixWorld();
		const a = this.parallel ? at(-1) : this.camera.position.clone(), d = at(0.5).sub(a).normalize();
		return { o: [a.x, a.y, a.z], d: [d.x, d.y, d.z] };
	}
	/** Points (3 per point, viewer frame) on the canvas: px x, px y, and the distance along the view (over 0: in front). */
	project(P: Float32Array): Float32Array {
		const c = this.view(), m = new THREE.Matrix4(), out = new Float32Array(P.length), v = new THREE.Vector3(), f = new THREE.Vector3(), o = c.position;
		c.updateMatrixWorld();
		c.getWorldDirection(f);
		m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
		for (let i = 0; i < P.length; i += 3) {
			v.set(P[i]!, P[i + 1]!, P[i + 2]!);
			out[i + 2] = (v.x - o.x) * f.x + (v.y - o.y) * f.y + (v.z - o.z) * f.z;
			v.applyMatrix4(m);
			out[i] = ((v.x + 1) / 2) * this.w; out[i + 1] = ((1 - v.y) / 2) * this.h;
		}
		return out;
	}

	setDeform(scale: number) { this.u.dscale.value = scale; this.ur.dscale.value = scale; this.request(); }

	setPhase(phase: number, animValue: boolean, magnitude = false) {
		// a magnitude of a real mode Re(u e^(i w t)) = u cos(w t) scales by |cos|
		const a = realModeAt(phase, magnitude);
		this.u.amp.value = a.shape;
		this.u.vamp.value = a.value;
		this.u.animValue.value = animValue ? 1 : 0;
		this.request();
	}

	resetPhase() { this.u.amp.value = 1; this.u.vamp.value = 1; this.u.animValue.value = 0; this.request(); }

	/** camera distance that fits a box of half extents `half` in the view */
	private fitDist(half: [number, number, number]): number {
		const r = Math.hypot(...half) || 1;
		// the narrower of the vertical and horizontal fields of view decides (phones are portrait)
		const t = Math.tan((this.camera.fov * Math.PI) / 360), vf = 2 * Math.atan((t * Math.max(1, this.h - this.roof)) / this.h), hf = 2 * Math.atan((t * this.w) / this.h);
		return (1.08 * r) / Math.sin(Math.min(vf, hf) / 2);
	}

	/** Fit the camera to a bounding box (relative to the mesh centre), isometric-like view. */
	fit(half: [number, number, number], keep = false) {
		this.lastHalf = half;
		if (keep && this.home) { this.diag = 2 * (Math.hypot(...half) || 1); this.lookAt(this.home); return; }
		this.home = null;
		this.userMoved = false;
		this.diag = 2 * (Math.hypot(...half) || 1);
		const dist = this.fitDist(half);
		this.place([dist * 0.62, -dist * 0.55, dist * 0.56], [0, 0, 0], dist);
	}

	private place(pos: [number, number, number], target: [number, number, number], dist: number) {
		this.camera.near = dist / 1000;
		this.camera.far = dist * 100;
		this.camera.position.set(target[0] + pos[0], target[1] + pos[1], target[2] + pos[2]);
		this.controls.target.set(target[0], target[1], target[2]);
		this.camera.updateProjectionMatrix();
		this.controls.update();
		this.request();
	}

	/** Camera along the unit direction `dir` from `target` (viewer frame) at the fit distance; a later resize keeps it. */
	look(dir: [number, number, number], target: [number, number, number]) {
		const dist = this.fitDist(this.lastHalf ?? [1, 1, 1]);
		this.userMoved = true;
		this.home = null;
		this.place([dir[0] * dist, dir[1] * dist, dir[2] * dist], target, dist);
	}

	/** Camera along `dir` at the fit distance over `zoom`, kept through a resize and a new model size until the user moves it. */
	lookAt(h: { dir: [number, number, number]; target: [number, number, number]; zoom: number }) {
		const n = Math.hypot(...h.dir) || 1, dist = this.fitDist(this.lastHalf ?? [1, 1, 1]) / h.zoom;
		this.home = h;
		this.userMoved = false;
		this.place([(h.dir[0] / n) * dist, (h.dir[1] / n) * dist, (h.dir[2] / n) * dist], h.target, dist);
	}
	/** size of the shown view relative to the fitted one */
	zoom(): number { return this.fitDist(this.lastHalf ?? [1, 1, 1]) / this.camera.position.distanceTo(this.controls.target); }

	/** Camera position and orbit target (viewer frame). */
	pose(): { pos: [number, number, number]; target: [number, number, number] } {
		const p = this.camera.position, t = this.controls.target;
		return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
	}

	setPose(pos: [number, number, number], target: [number, number, number]) {
		const d = Math.hypot(pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]);
		if (!(d > 0)) return;
		this.userMoved = true;
		this.home = null;
		this.place([pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]], target, d);
	}

	/** Screen directions (x right, y up; unit length in 3D projected) of the model x, y, z axes: the axis triad. */
	triad(): Array<[number, number, number]> {
		this.camera.updateMatrixWorld();
		const m = this.camera.matrixWorldInverse;
		return [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map((v) => {
			v.transformDirection(m);
			return [v.x, v.y, v.z] as [number, number, number];
		});
	}

	resize(w: number, h: number, dpr: number) {
		this.w = Math.max(1, w);
		this.h = Math.max(1, h);
		this.renderer.setPixelRatio(dpr);
		this.renderer.setSize(this.w, this.h, false);
		this.camera.aspect = this.w / this.h;
		this.centre();
		// the first fit may run before the canvas has its size: refit until the user moves the camera
		if (this.lastHalf && !this.userMoved) this.fit(this.lastHalf, true);
		this.request();
	}

	/** the target stands in the middle of the free area below the toolbar */
	private centre() {
		if (this.roof > 0) this.camera.setViewOffset(this.w, this.h, 0, -this.roof / 2, this.w, this.h);
		else this.camera.clearViewOffset();
		this.camera.updateProjectionMatrix();
	}

	/** The toolbar got another row or lost one: the model keeps clear of it, unless the user has moved the view. */
	setRoof(px: number) {
		if (px === this.roof) return;
		this.roof = px;
		this.centre();
		if (this.lastHalf && !this.userMoved) this.fit(this.lastHalf, true);
		this.request();
	}

	/** Render now and read the canvas back (screenshot tool). */
	grab(): { base64: string; width: number; height: number } | null {
		return grabCanvas(this.renderer.domElement, () => this.redraw());
	}
	redraw() { this.renderer.render(this.scene, this.view()); }

	request() {
		if (this.raf) return;
		this.raf = requestAnimationFrame(() => {
			this.raf = 0;
			const t0 = performance.now();
			const moving = this.controls.update();
			this.renderer.render(this.scene, this.view());
			this.onframe?.(performance.now() - t0);
			if (moving) this.request();
		});
	}

	private clearSurface() {
		for (const o of [this.surf, this.wire]) if (o) { this.group.remove(o); o.geometry.dispose(); }
		this.surf = null;
		this.wire = null;
	}

	dispose() {
		cancelAnimationFrame(this.raf);
		this.clearSurface();
		this.rep?.dispose();
		this.layers.dispose();
		this.setCuts([]);
		this.controls.dispose();
		for (const m of [this.matField, this.matRegion, this.matCut, this.matLine]) m?.dispose();
		this.lut.dispose();
		this.regionLut?.dispose();
		this.renderer.dispose();
		this.renderer.forceContextLoss();
	}
}
