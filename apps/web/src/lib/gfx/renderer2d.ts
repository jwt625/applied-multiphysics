// SPDX-License-Identifier: GPL-3.0-or-later
// Ported from eo-modulator-atlas/app/src/lib/sim/renderer.ts at 0546007 (GPL-3.0-or-later). Changes: SI metres with a
// float32 origin per display mesh (refined display from post/field2d.ts, C2 tri3/tri6 meshes), perceptual colormaps
// only (gfx/colormaps.ts), arrows and the Canvas 2D fallback dropped for v0, mesh-keyed caches replaced by a cache per
// RefinedDisplay object, region colors and masks unchanged.
//
// WebGL2, one indexed draw call per layer. Layers: surface (color table fill), contour (iso-lines in the fragment
// shader at up to 64 levels, anti-aliased with fwidth), region (domain colors). Every layer is drawn on the refined
// lattice display (r^2 sub-triangles per element); the wireframe draws the parent elements from barycentrics.
// Values (DevLog-019): with element coefficients (`coef`, post/field2d.ts ElementCoef) the element's P2 basis is
// evaluated per fragment at the interpolated parent barycentrics (coefficients in an RGBA32F texture, fetched once
// per vertex from gl_VertexID / np and passed flat), then the colormap per fragment, so colour bands and contours
// follow the curved FE field inside each element; the lattice r then only shapes curved (tri6) element geometry.
// Without `coef`: one value per lattice point, linear inside sub-triangles (raw element view, mesh quality).
import { token } from '../ui/palette.ts';
import { colormapLut, type ColormapName } from './colormaps';
// Moving and repeated layers (lane array-and-animate, 2026-12-27): `wave` holds the complex components of the drawn
// quantity, `copies` the cells of a periodic array (translation and complex factor, one instance each), `move` a complex
// displacement. The shader forms the instantaneous components Re(f u e^(j phi)) first and the value (a component, a
// length, von Mises) from them, so a frame changes uniforms only. Outlines and arrows of such views are drawn here too.
import type { ElementCoef, RefinedDisplay } from '../post/field2d';

export type ScaleMode = 'linear' | 'log' | 'symlog';
export interface Range { min: number; max: number }

/** complex components (1 to 4 per lattice point, interleaved) and how the value is formed from them at an instant */
export type WaveMode = 'signed' | 'abs' | 'arg' | 'norm' | 'mises';
export interface Wave2D {
	re: Float32Array;
	im: Float32Array | null;
	nc: number;
	mode: WaveMode;
	/** the instant: value components are cs[0] Re - cs[1] Im (cos and sin of the phase, or an amplitude and 0) */
	cs: [number, number];
}
/** displacement: complex vector per point (re x, re y, im x, im y), drawn at scale s and the instant cs */
export interface Move2D { u: Float32Array; s: number; cs: [number, number] }
/** boundary segments and arrows drawn by WebGL (moving or repeated views; otherwise the SVG overlay draws them) */
export interface Strokes2D {
	kind: 'lines' | 'arrows';
	/** lines: x0, y0, x1, y1; arrows: x, y, Re v (world lengths), relative to c0 */
	seg: Float32Array;
	/** lines: displacement of both ends (re x, re y, im x, im y each); arrows: of the foot, then Im v and two zeros */
	u: Float32Array | null;
	c0: [number, number];
	copies: Float32Array | null;
	s: number;
	cs: [number, number];
	/** the instant of the arrow vectors */
	vcs?: [number, number];
	color: string;
	alpha: number;
	width: number;
}

export interface View2D {
	/** world point (m) at the canvas centre */
	cx: number;
	cy: number;
	/** CSS px per metre */
	scale: number;
}

export interface Layer2D {
	kind: 'surface' | 'contour' | 'region';
	disp: RefinedDisplay;
	/** one value per lattice point, element-major */
	values?: Float32Array | null;
	/**
	 * complex field (DevLog-052): `values` = Re and `values2` = Im at the lattice points, both interpolated linearly and
	 * combined per fragment: |u|, arg u (atan2, no seam smearing across the branch cut) or Re(u e^(j phase)) (the phase
	 * animation changes a uniform only). Not combined with `coef`.
	 */
	values2?: Float32Array | null;
	complex?: { mode: 'abs' | 'arg' | 'inst'; phase: number } | null;
	/** element coefficients for per-fragment evaluation (smooth view, DevLog-019); `values` stay required (range, raw) */
	coef?: ElementCoef | null;
	scale?: ScaleMode;
	range?: Range;
	colormap?: ColormapName;
	reverse?: boolean;
	levels?: number[];
	uniform?: string | null;
	regionColors?: string[];
	regionMask?: Uint8Array | null;
	wire?: boolean;
	wireColor?: string;
	/** contour line opacity (0..1, default 1) */
	opacity?: number;
	/**
	 * mirrored copies (symmetry display, DevLog-015): each copy reflects x by sx and y by sy (+1 / -1) and multiplies
	 * the value by `sign` (the field's parity under that reflection). Default: the layer as computed only.
	 */
	mirror?: Array<{ sx: number; sy: number; sign: number }>;
	/** complex components of the drawn value; replaces `values` and `coef` */
	wave?: Wave2D | null;
	/** cells of a periodic array: dx, dy (m), factor re, im per copy; not combined with `mirror` */
	copies?: Float32Array | null;
	/** displacement at the lattice points */
	move?: Move2D | null;
}

export interface DrawState2D { view: View2D; background: string; layers: Layer2D[]; strokes?: Strokes2D[] }

const MAX_LEVELS = 64;
/** 1x1 placeholder bound to the coefficient sampler when a layer has none */
const WARM_COEF: ElementCoef = { data: new Float32Array(4), width: 1, height: 1, K: 1, nc: 1, mag: false, a: 1, b: 0, psi: false, note: '' };

const VS = `#version 300 es
in vec2 aPos;
in vec2 aBary;
in vec4 aVal;
in vec4 aVal2;
in vec4 aU;
in vec4 aInst;
in float aReg;
uniform vec4 uParts;
uniform vec2 uUcs;
uniform float uUs;
uniform vec2 uScale;
uniform vec2 uOffset;
uniform float uValSign;
uniform int uCoefOn;
uniform int uNp;
uniform int uK;
uniform float uX0;
uniform highp sampler2D uCoef;
out vec4 vVal;
out vec4 vVal2;
out vec3 vBary;
out float vX;
flat out int vReg;
flat out vec4 vC[5];
void main() {
	vBary = vec3(aBary, 1.0 - aBary.x - aBary.y);
	// the copy's factor on the complex components (1, 0 for a single cell)
	vVal = (aInst.z * aVal - aInst.w * aVal2) * uValSign * uParts;
	vVal2 = (aInst.z * aVal2 + aInst.w * aVal) * uValSign * uParts;
	vReg = int(aReg + 0.5);
	vX = aPos.x + uX0;
	for (int k = 0; k < 5; k++) vC[k] = vec4(0.0);
	if (uCoefOn == 1) {
		int w = textureSize(uCoef, 0).x;
		int base = (gl_VertexID / uNp) * uK;
		for (int k = 0; k < 5; k++) {
			if (k >= uK) break;
			int i = base + k;
			vC[k] = texelFetch(uCoef, ivec2(i % w, i / w), 0);
		}
	}
	vec2 d = uUcs.x * (aInst.z * aU.xy - aInst.w * aU.zw) - uUcs.y * (aInst.z * aU.zw + aInst.w * aU.xy);
	gl_Position = vec4((aPos + aInst.xy + uUs * d) * uScale + uOffset, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
precision highp int;
in vec4 vVal;
in vec4 vVal2;
in vec3 vBary;
in float vX;
uniform int uCx;
uniform vec2 uCS;
flat in int vReg;
flat in vec4 vC[5];
uniform int uCoefOn;
uniform int uNc;
uniform int uMag;
uniform int uPsi;
uniform float uA;
uniform float uB;
uniform float uValSign;
uniform int uMode; // 0 region, 1 surface, 2 contour
uniform int uLog;
uniform float uMin;
uniform float uMax;
uniform sampler2D uLut;
uniform sampler2D uRegions;
uniform sampler2D uMask;
uniform int uUseMask;
uniform float uWire;
uniform vec3 uWireColor;
uniform int uNLevels;
uniform float uLevels[${MAX_LEVELS}];
uniform int uUniform;
uniform vec3 uUniformColor;
uniform float uOpacity;
out vec4 outColor;
float mapT(float v) {
	if (uLog == 2) {
		float a = abs(v);
		if (a < uMin) return 0.5;
		float u = min(1.0, (log2(a) - log2(uMin)) / (log2(uMax) - log2(uMin)));
		return 0.5 + 0.5 * sign(v) * u;
	}
	if (uLog == 1) {
		float a = abs(v);
		if (a <= 0.0) return -1.0;
		return (log2(a) - log2(uMin)) / (log2(uMax) - log2(uMin));
	}
	return (v - uMin) / (uMax - uMin);
}
vec3 lut(float t) { return texture(uLut, vec2(clamp(t, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, 0.5)).rgb; }
/** P2 basis at the parent barycentrics (L0, L1, L2) = (vBary.z, vBary.x, vBary.y), corners 0 1 2, mids 01 12 20 */
float fieldValue() {
	if (uCoefOn == 0) {
		if (uCx == 1) return sqrt(dot(vVal, vVal) + dot(vVal2, vVal2));
		if (uCx == 2) return atan(vVal2.x, vVal.x);
		if (uCx == 0) return vVal.x;
		vec4 w = uCS.x * vVal - uCS.y * vVal2;
		if (uCx == 4) return length(w);
		// von Mises of the instantaneous stress, components xx, yy, zz, xy
		if (uCx == 5) return sqrt(max(0.0, 0.5 * ((w.x - w.y) * (w.x - w.y) + (w.y - w.z) * (w.y - w.z) + (w.z - w.x) * (w.z - w.x)) + 3.0 * w.w * w.w));
		return w.x;
	}
	float L0 = vBary.z, L1 = vBary.x, L2 = vBary.y;
	float N[6] = float[6](L0 * (2.0 * L0 - 1.0), L1 * (2.0 * L1 - 1.0), L2 * (2.0 * L2 - 1.0), 4.0 * L0 * L1, 4.0 * L1 * L2, 4.0 * L2 * L0);
	float c[20] = float[20](vC[0].x, vC[0].y, vC[0].z, vC[0].w, vC[1].x, vC[1].y, vC[1].z, vC[1].w, vC[2].x, vC[2].y, vC[2].z, vC[2].w,
		vC[3].x, vC[3].y, vC[3].z, vC[3].w, vC[4].x, vC[4].y, vC[4].z, vC[4].w);
	float s = 0.0, f = 0.0;
	for (int q = 0; q < 3; q++) {
		if (q >= uNc) break;
		float v = 0.0;
		for (int k = 0; k < 6; k++) v += N[k] * c[6 * q + k];
		f = v;
		s += v * v;
	}
	if (uMag == 1) f = sqrt(s);
	float x = uA * f + uB;
	if (uPsi == 1) x *= vX;
	return x * uValSign;
}
void main() {
	if (uUseMask == 1 && texelFetch(uMask, ivec2(vReg, 0), 0).r < 0.5) discard;
	vec3 col;
	float alpha = 1.0;
	if (uMode == 1) {
		col = lut(mapT(fieldValue()));
	} else if (uMode == 2) {
		float t = mapT(fieldValue());
		float w = max(fwidth(t), 1e-7);
		float best = 0.0;
		float lev = 0.0;
		for (int i = 0; i < ${MAX_LEVELS}; i++) {
			if (i >= uNLevels) break;
			float d = abs(t - uLevels[i]) / w;
			float a = 1.0 - smoothstep(0.6, 1.4, d);
			if (a > best) { best = a; lev = uLevels[i]; }
		}
		if (best <= 0.01) discard;
		col = uUniform == 1 ? uUniformColor : lut(lev);
		alpha = best * uOpacity;
	} else {
		col = texelFetch(uRegions, ivec2(vReg, 0), 0).rgb;
	}
	if (uWire > 0.5) {
		float d = min(min(vBary.x, vBary.y), vBary.z);
		float fw = max(fwidth(d), 1e-6);
		float line = 1.0 - smoothstep(0.0, 1.2 * fw, d);
		float fade = clamp(((1.0 / 3.0) / fw - 1.5) / 3.0, 0.0, 1.0);
		col = mix(col, uWireColor, 0.8 * line * fade);
	}
	outColor = vec4(col, alpha);
}`;

/** Outline segments (6 vertices each) and arrows (shaft and two head strokes, 18 vertices), moved and repeated like the layers. */
const LINE_VS = `#version 300 es
in vec4 aSeg;
in vec4 aUa;
in vec4 aUb;
in vec4 aInst;
uniform vec2 uScale;
uniform vec2 uOffset;
uniform vec2 uPx;
uniform vec2 uUcs;
uniform vec2 uVcs;
uniform float uUs;
uniform float uW;
uniform int uArrow;
vec2 at(vec4 u, vec2 cs) { return cs.x * (aInst.z * u.xy - aInst.w * u.zw) - cs.y * (aInst.z * u.zw + aInst.w * u.xy); }
vec2 px(vec2 p) { return ((p + aInst.xy) * uScale + uOffset) * 0.5 * uPx; }
void main() {
	vec2 a, b;
	if (uArrow == 1) {
		vec2 foot = aSeg.xy + uUs * at(aUa, uUcs), v = at(vec4(aSeg.zw, aUb.xy), uVcs);
		vec2 p = px(foot), q = px(foot + v), d = q - p;
		float L = length(d);
		if (L < 0.5) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
		vec2 u = d / L, w = vec2(-u.y, u.x);
		float hl = min(6.0, 0.35 * L);
		int k = (gl_VertexID / 6) % 3;
		a = k == 0 ? p : q - hl * u + (k == 1 ? 0.5 : -0.5) * hl * w;
		b = q;
	} else {
		a = px(aSeg.xy + uUs * at(aUa, uUcs));
		b = px(aSeg.zw + uUs * at(aUb, uUcs));
	}
	int c = gl_VertexID % 6;
	vec2 e = b - a;
	float l = length(e);
	vec2 n = l > 0.0 ? vec2(-e.y, e.x) / l : vec2(0.0);
	vec2 p = ((c == 0 || c == 1 || c == 3) ? a : b) + n * uW * 0.5 * ((c == 0 || c == 2 || c == 4) ? 1.0 : -1.0);
	gl_Position = vec4(p / (0.5 * uPx), 0.0, 1.0);
}`;
const LINE_FS = `#version 300 es
precision mediump float;
uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor; }`;

export function hexToRgb(hex: string): [number, number, number] {
	const h = hex.replace('#', '');
	return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const rgb01 = (hex: string): [number, number, number] => hexToRgb(hex).map((v) => v / 255) as [number, number, number];

/** Colour coordinate t in [0, 1] of a value (same mapping as the shader). */
export function scaleT(v: number, mode: ScaleMode, r: Range): number {
	if (mode === 'log') return v > 0 ? (Math.log10(v) - Math.log10(r.min)) / (Math.log10(r.max) - Math.log10(r.min)) : -1;
	if (mode === 'symlog') {
		const a = Math.abs(v);
		if (a < r.min) return 0.5;
		return 0.5 + 0.5 * Math.sign(v) * Math.min(1, (Math.log10(a) - Math.log10(r.min)) / (Math.log10(r.max) - Math.log10(r.min)));
	}
	return (v - r.min) / (r.max - r.min);
}

function compile(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
	const prog = gl.createProgram()!;
	for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
		const sh = gl.createShader(type)!;
		gl.shaderSource(sh, src);
		gl.compileShader(sh);
		if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(sh)}`);
		gl.attachShader(prog, sh);
	}
	gl.linkProgram(prog);
	if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(prog)}`);
	return prog;
}

interface Entry { pos: WebGLBuffer; bary: WebGLBuffer; reg: WebGLBuffer; idx: WebGLBuffer; n: number; vals: Map<Float32Array, WebGLBuffer>; used: number }

export class Renderer2D {
	private gl: WebGL2RenderingContext;
	private prog: WebGLProgram;
	private vao: WebGLVertexArrayObject;
	private lutTex: WebGLTexture;
	private regTex: WebGLTexture;
	private maskTex: WebGLTexture;
	/** program and buffers of outlines and arrows, made at the first moving or repeated view */
	private stroke: { prog: WebGLProgram; vao: WebGLVertexArrayObject; u: Record<string, WebGLUniformLocation | null>; loc: Record<string, number> } | null = null;
	private strokeBufs = new Map<Float32Array, { b: WebGLBuffer; used: number }>();
	private inst: { of: Float32Array; b: WebGLBuffer } | null = null;
	private lutKey = '';
	private regKey = '';
	private entries = new Map<RefinedDisplay, Entry>();
	/** coefficient textures per ElementCoef object (at most 6, oldest dropped) */
	private coefs = new Map<ElementCoef, WebGLTexture>();
	private maxTex = 2048;
	private frame = 0;
	private u: Record<string, WebGLUniformLocation | null> = {};
	private loc: Record<string, number> = {};
	private cssW = 1;
	private cssH = 1;

	static create(canvas: HTMLCanvasElement): Renderer2D | null {
		const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: false, alpha: false });
		if (!gl) return null;
		try {
			return new Renderer2D(gl);
		} catch {
			return null;
		}
	}

	private constructor(gl: WebGL2RenderingContext) {
		this.gl = gl;
		this.prog = compile(gl, VS, FS);
		this.maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 2048;
		for (const n of ['uScale', 'uOffset', 'uMode', 'uLog', 'uMin', 'uMax', 'uLut', 'uRegions', 'uMask', 'uUseMask', 'uWire', 'uWireColor', 'uNLevels', 'uLevels', 'uUniform', 'uUniformColor', 'uValSign', 'uOpacity', 'uCoefOn', 'uNp', 'uK', 'uX0', 'uCoef', 'uNc', 'uMag', 'uPsi', 'uA', 'uB', 'uCx', 'uCS', 'uParts', 'uUcs', 'uUs'])
			this.u[n] = gl.getUniformLocation(this.prog, n);
		for (const n of ['aPos', 'aBary', 'aVal', 'aVal2', 'aReg', 'aU', 'aInst']) this.loc[n] = gl.getAttribLocation(this.prog, n);
		this.vao = gl.createVertexArray()!;
		const tex = () => {
			const t = gl.createTexture()!;
			gl.bindTexture(gl.TEXTURE_2D, t);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
			gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
			return t;
		};
		this.lutTex = tex();
		this.regTex = tex();
		this.maskTex = tex();
		gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
		gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
		this.warm();
	}

	/**
	 * One degenerate triangle per shader mode at creation (DevLog-015, audit S2): drivers that compile or JIT the
	 * program at its first draw (SwiftShader) do it here, at load, not when the first or a refined result arrives.
	 */
	private warm() {
		const gl = this.gl;
		this.uploadLut('viridis', false);
		this.uploadRegions([token('--bg')]);
		this.uploadMask(new Uint8Array(1));
		const buf = gl.createBuffer()!;
		gl.useProgram(this.prog);
		gl.bindVertexArray(this.vao);
		gl.bindBuffer(gl.ARRAY_BUFFER, buf);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(6), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(this.loc.aPos!);
		gl.vertexAttribPointer(this.loc.aPos!, 2, gl.FLOAT, false, 0, 0);
		for (const n of ['aBary', 'aVal', 'aVal2', 'aReg', 'aU', 'aInst']) gl.disableVertexAttribArray(this.loc[n]!);
		gl.vertexAttrib4f(this.loc.aInst!, 0, 0, 1, 0); gl.vertexAttrib4f(this.loc.aU!, 0, 0, 0, 0);
		const u = this.u;
		gl.uniform2f(u.uScale!, 1, 1); gl.uniform2f(u.uOffset!, 0, 0); gl.uniform1f(u.uValSign!, 1); gl.uniform1f(u.uOpacity!, 1);
		gl.uniform1i(u.uCoefOn!, 0); gl.uniform1i(u.uNp!, 1); gl.uniform1i(u.uK!, 2); gl.uniform1i(u.uNc!, 1);
		gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.coefTexture(WARM_COEF)); gl.uniform1i(u.uCoef!, 3);
		gl.uniform1f(u.uMin!, 0); gl.uniform1f(u.uMax!, 1); gl.uniform1i(u.uNLevels!, 0);
		[[u.uLut, this.lutTex], [u.uRegions, this.regTex], [u.uMask, this.maskTex]].forEach(([loc, tex], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, tex as WebGLTexture); gl.uniform1i(loc as WebGLUniformLocation, k); });
		for (const on of [0, 1]) { gl.uniform1i(u.uCoefOn!, on); for (const mode of [0, 1, 2]) { gl.uniform1i(u.uMode!, mode); gl.drawArrays(gl.TRIANGLES, 0, 3); } }
		gl.uniform1i(u.uCoefOn!, 0);
		gl.bindVertexArray(null);
		gl.deleteBuffer(buf);
	}

	isLost(): boolean {
		return this.gl.isContextLost();
	}

	info(): string {
		const gl = this.gl;
		const ext = gl.getExtension('WEBGL_debug_renderer_info');
		return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
	}

	resize(cssW: number, cssH: number, dpr: number): void {
		this.cssW = Math.max(1, cssW);
		this.cssH = Math.max(1, cssH);
		const c = this.gl.canvas as HTMLCanvasElement;
		const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
		if (c.width !== w || c.height !== h) {
			c.width = w;
			c.height = h;
		}
	}

	private entry(d: RefinedDisplay): Entry {
		let e = this.entries.get(d);
		if (!e) {
			const gl = this.gl;
			const buf = (data: ArrayBufferView, target: number = gl.ARRAY_BUFFER) => {
				const b = gl.createBuffer()!;
				gl.bindBuffer(target, b);
				gl.bufferData(target, data, gl.STATIC_DRAW);
				return b;
			};
			gl.bindVertexArray(this.vao);
			e = { pos: buf(d.pos), bary: buf(d.bary), reg: buf(d.reg), idx: buf(d.sub, gl.ELEMENT_ARRAY_BUFFER), n: d.sub.length, vals: new Map(), used: 0 };
			this.entries.set(d, e);
		}
		e.used = this.frame;
		return e;
	}

	private valueBuf(e: Entry, values: Float32Array): WebGLBuffer {
		const hit = e.vals.get(values);
		if (hit) return hit;
		const gl = this.gl;
		const buf = gl.createBuffer()!;
		gl.bindBuffer(gl.ARRAY_BUFFER, buf);
		gl.bufferData(gl.ARRAY_BUFFER, values, gl.STATIC_DRAW);
		if (e.vals.size >= 6) {
			const [k, old] = e.vals.entries().next().value!;
			gl.deleteBuffer(old);
			e.vals.delete(k);
		}
		e.vals.set(values, buf);
		return buf;
	}

	/**
	 * Texture of an ElementCoef, or null when it cannot be stored (the layer then draws its lattice values). The texel
	 * layout is linear (element e at texel e K), so the width can shrink to MAX_TEXTURE_SIZE (audit m2).
	 */
	private coefTexture(c: ElementCoef): WebGLTexture | null {
		const hit = this.coefs.get(c);
		if (hit) return hit;
		const gl = this.gl;
		const max = this.maxTex;
		let w = c.width, h = c.height, data = c.data;
		if (w > max) {
			const n = c.width * c.height;
			w = max;
			h = Math.ceil(n / w);
			if (h > max) return null;
			data = new Float32Array(4 * w * h);
			data.set(c.data);
		} else if (h > max) return null;
		const t = gl.createTexture()!;
		gl.bindTexture(gl.TEXTURE_2D, t);
		for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
		for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
		for (let k = 0; k < 8 && gl.getError() !== gl.NO_ERROR; k++) { /* clear stale errors */ }
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
		if (gl.getError() !== gl.NO_ERROR) { gl.deleteTexture(t); return null; }
		if (this.coefs.size >= 6) {
			const [k, old] = this.coefs.entries().next().value!;
			gl.deleteTexture(old);
			this.coefs.delete(k);
		}
		this.coefs.set(c, t);
		return t;
	}

	private release(e: Entry) {
		const gl = this.gl;
		for (const b of [e.pos, e.bary, e.reg, e.idx]) gl.deleteBuffer(b);
		for (const v of e.vals.values()) gl.deleteBuffer(v);
	}

	private evict(keep: Set<RefinedDisplay>) {
		if (this.entries.size <= 4) return;
		const old = [...this.entries.entries()].filter(([k]) => !keep.has(k)).sort((a, b) => a[1].used - b[1].used);
		while (this.entries.size > 4 && old.length) {
			const [k, e] = old.shift()!;
			this.release(e);
			this.entries.delete(k);
		}
	}

	private uploadLut(name: ColormapName, reverse: boolean) {
		const key = `${name}:${reverse}`;
		if (this.lutKey === key) return;
		const gl = this.gl;
		gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, colormapLut(name, reverse));
		this.lutKey = key;
	}

	private uploadRegions(colors: string[]) {
		const key = colors.join(',');
		if (key === this.regKey) return;
		const gl = this.gl;
		const n = Math.max(1, colors.length);
		const data = new Uint8Array(4 * n);
		colors.forEach((c, i) => {
			const [r, g, b] = hexToRgb(c);
			data.set([r, g, b, 255], 4 * i);
		});
		gl.bindTexture(gl.TEXTURE_2D, this.regTex);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
		this.regKey = key;
	}

	private uploadMask(mask: Uint8Array) {
		const gl = this.gl;
		const n = Math.max(1, mask.length);
		const data = new Uint8Array(4 * n);
		for (let i = 0; i < mask.length; i++) data[4 * i] = mask[i] ? 255 : 0;
		gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
	}

	draw(s: DrawState2D): void {
		const gl = this.gl;
		this.frame++;
		const c = gl.canvas as HTMLCanvasElement;
		gl.viewport(0, 0, c.width, c.height);
		const [br, bg, bb] = rgb01(s.background);
		gl.clearColor(br, bg, bb, 1);
		gl.clear(gl.COLOR_BUFFER_BIT);
		const sx = (2 * s.view.scale) / this.cssW, sy = (2 * s.view.scale) / this.cssH;
		const u = this.u;
		gl.useProgram(this.prog);
		gl.bindVertexArray(this.vao);
		gl.enable(gl.BLEND);
		gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
		const used = new Set<RefinedDisplay>();
		for (const L of s.layers) {
			const e = this.entry(L.disp);
			used.add(L.disp);
			const scalar = L.kind !== 'region';
			const nv = L.disp.nT * L.disp.np, W = scalar && L.wave && L.wave.re.length === nv * L.wave.nc && (!L.wave.im || L.wave.im.length === L.wave.re.length) ? L.wave : null;
			const vals = W ? W.re : scalar && L.values && L.values.length === nv ? L.values : null;
			if (scalar && !vals) continue;
			const bind = (buf: WebGLBuffer, name: string, size: number) => {
				gl.bindBuffer(gl.ARRAY_BUFFER, buf);
				gl.enableVertexAttribArray(this.loc[name]!);
				gl.vertexAttribPointer(this.loc[name]!, size, gl.FLOAT, false, 0, 0);
			};
			bind(e.pos, 'aPos', 2);
			bind(e.bary, 'aBary', 2);
			bind(e.reg, 'aReg', 1);
			const nc = W ? W.nc : 1;
			gl.uniform4f(u.uParts!, 1, nc > 1 ? 1 : 0, nc > 2 ? 1 : 0, nc > 3 ? 1 : 0);
			if (vals) bind(this.valueBuf(e, vals), 'aVal', nc);
			else {
				gl.disableVertexAttribArray(this.loc.aVal!);
				gl.vertexAttrib4f(this.loc.aVal!, 0, 0, 0, 0);
			}
			const vals2 = W ? W.im : vals && L.complex && L.values2 && L.values2.length === vals.length ? L.values2 : null;
			if (vals2) bind(this.valueBuf(e, vals2), 'aVal2', nc);
			else if (this.loc.aVal2! >= 0) {
				gl.disableVertexAttribArray(this.loc.aVal2!);
				gl.vertexAttrib4f(this.loc.aVal2!, 0, 0, 0, 0);
			}
			const mv = L.move && L.move.u.length === 4 * nv ? L.move : null;
			if (mv) bind(this.valueBuf(e, mv.u), 'aU', 4);
			else { gl.disableVertexAttribArray(this.loc.aU!); gl.vertexAttrib4f(this.loc.aU!, 0, 0, 0, 0); }
			gl.uniform1f(u.uUs!, mv ? mv.s : 0);
			gl.uniform2f(u.uUcs!, mv ? mv.cs[0] : 1, mv ? mv.cs[1] : 0);
			const cells = this.bindCopies(L.copies ?? null, this.loc.aInst!);
			const cxMode = W ? { signed: 3, abs: 1, arg: 2, norm: 4, mises: 5 }[W.mode] : vals2 ? (L.complex!.mode === 'abs' ? 1 : L.complex!.mode === 'arg' ? 2 : 3) : 0;
			gl.uniform1i(u.uCx!, cxMode);
			gl.uniform2f(u.uCS!, W ? W.cs[0] : Math.cos(L.complex?.phase ?? 0), W ? W.cs[1] : Math.sin(L.complex?.phase ?? 0));
			const r = L.range ?? { min: 0, max: 1 };
			gl.uniform1i(u.uMode!, L.kind === 'surface' ? 1 : L.kind === 'contour' ? 2 : 0);
			gl.uniform1i(u.uLog!, L.scale === 'log' ? 1 : L.scale === 'symlog' ? 2 : 0);
			gl.uniform1f(u.uMin!, r.min);
			gl.uniform1f(u.uMax!, r.max === r.min ? r.min + 1 : r.max);
			this.uploadLut(L.colormap ?? 'viridis', !!L.reverse);
			gl.activeTexture(gl.TEXTURE0);
			gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
			gl.uniform1i(u.uLut!, 0);
			if (L.regionColors) this.uploadRegions(L.regionColors);
			gl.activeTexture(gl.TEXTURE1);
			gl.bindTexture(gl.TEXTURE_2D, this.regTex);
			gl.uniform1i(u.uRegions!, 1);
			gl.uniform1i(u.uUseMask!, L.regionMask ? 1 : 0);
			gl.activeTexture(gl.TEXTURE2);
			if (L.regionMask) this.uploadMask(L.regionMask);
			gl.bindTexture(gl.TEXTURE_2D, this.maskTex);
			gl.uniform1i(u.uMask!, 2);
			gl.uniform1f(u.uWire!, L.wire ? 1 : 0);
			gl.uniform3fv(u.uWireColor!, rgb01(L.wireColor ?? token('--draw')));
			const lv = L.kind === 'contour' ? (L.levels ?? []).slice(0, MAX_LEVELS).map((l) => scaleT(l, L.scale ?? 'linear', r)) : [];
			gl.uniform1i(u.uNLevels!, lv.length);
			if (lv.length) gl.uniform1fv(u.uLevels!, Float32Array.from(lv));
			gl.uniform1i(u.uUniform!, L.uniform ? 1 : 0);
			gl.uniform3fv(u.uUniformColor!, rgb01(L.uniform ?? token('--ink')));
			gl.uniform1f(u.uOpacity!, L.opacity ?? 1);
			// per-fragment element basis (DevLog-019) when the layer carries coefficients for this element count
			let C = scalar && !W && L.coef && L.coef.width * L.coef.height >= L.disp.nT * L.coef.K ? L.coef : null;
			// unit 3 before a new coefficient texture is made: its upload would replace the mask on unit 2
			gl.activeTexture(gl.TEXTURE3);
			const ct = C ? this.coefTexture(C) : null;
			if (!ct) C = null;
			gl.uniform1i(u.uCoefOn!, C ? 1 : 0);
			gl.bindTexture(gl.TEXTURE_2D, ct ?? this.coefTexture(WARM_COEF));
			gl.uniform1i(u.uCoef!, 3);
			if (C) {
				gl.uniform1i(u.uNp!, L.disp.np); gl.uniform1i(u.uK!, C.K); gl.uniform1i(u.uNc!, C.nc); gl.uniform1i(u.uMag!, C.mag ? 1 : 0);
				gl.uniform1i(u.uPsi!, C.psi ? 1 : 0); gl.uniform1f(u.uA!, C.a); gl.uniform1f(u.uB!, C.b); gl.uniform1f(u.uX0!, L.disp.c0[0]);
			}
			gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e.idx);
			// one draw per mirrored copy: reflected transform (world x -> mx x) and the value times its parity
			for (const m of L.mirror ?? [{ sx: 1, sy: 1, sign: 1 }]) {
				gl.uniform2f(u.uScale!, sx * m.sx, sy * m.sy);
				gl.uniform2f(u.uOffset!, (m.sx * L.disp.c0[0] - s.view.cx) * sx, (m.sy * L.disp.c0[1] - s.view.cy) * sy);
				gl.uniform1f(u.uValSign!, m.sign);
				if (cells) gl.drawElementsInstanced(gl.TRIANGLES, e.n, gl.UNSIGNED_INT, 0, cells);
				else gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_INT, 0);
			}
		}
		for (const S of s.strokes ?? []) this.drawStrokes(S, s.view, sx, sy, c);
		gl.disable(gl.BLEND);
		gl.bindVertexArray(null);
		this.evict(used);
		for (const [k, x] of this.strokeBufs) if (x.used !== this.frame) { gl.deleteBuffer(x.b); this.strokeBufs.delete(k); }
	}

	/** Instance attribute (dx, dy, re, im per copy) at `loc`; returns the number of copies, 0 = one cell without instancing. */
	private bindCopies(a: Float32Array | null, loc: number): number {
		const gl = this.gl;
		if (!a || a.length < 4) { gl.disableVertexAttribArray(loc); gl.vertexAttrib4f(loc, 0, 0, 1, 0); return 0; }
		if (this.inst?.of !== a) {
			if (this.inst) gl.deleteBuffer(this.inst.b);
			this.inst = { of: a, b: gl.createBuffer()! };
			gl.bindBuffer(gl.ARRAY_BUFFER, this.inst.b);
			gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
		} else gl.bindBuffer(gl.ARRAY_BUFFER, this.inst.b);
		gl.enableVertexAttribArray(loc);
		gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
		gl.vertexAttribDivisor(loc, 1);
		return a.length / 4;
	}

	/** Buffer with each group of `size` floats repeated for the `rep` vertices of its stroke. */
	private strokeBuf(a: Float32Array, size: number, rep: number): WebGLBuffer {
		const gl = this.gl, hit = this.strokeBufs.get(a);
		if (hit) { hit.used = this.frame; return hit.b; }
		const n = a.length / size, out = new Float32Array(n * size * rep);
		for (let i = 0; i < n; i++) for (let r = 0; r < rep; r++) out.set(a.subarray(size * i, size * (i + 1)), size * (rep * i + r));
		const b = gl.createBuffer()!;
		gl.bindBuffer(gl.ARRAY_BUFFER, b);
		gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
		this.strokeBufs.set(a, { b, used: this.frame });
		return b;
	}

	private drawStrokes(S: Strokes2D, view: View2D, sx: number, sy: number, c: HTMLCanvasElement) {
		const gl = this.gl, n = S.seg.length / 4;
		if (!n) return;
		if (!this.stroke) {
			const prog = compile(gl, LINE_VS, LINE_FS), u: Record<string, WebGLUniformLocation | null> = {}, loc: Record<string, number> = {};
			for (const k of ['uScale', 'uOffset', 'uPx', 'uUcs', 'uVcs', 'uUs', 'uW', 'uArrow', 'uColor']) u[k] = gl.getUniformLocation(prog, k);
			for (const k of ['aSeg', 'aUa', 'aUb', 'aInst']) loc[k] = gl.getAttribLocation(prog, k);
			this.stroke = { prog, vao: gl.createVertexArray()!, u, loc };
		}
		const { prog, vao, u, loc } = this.stroke, rep = S.kind === 'arrows' ? 18 : 6, dpr = c.width / this.cssW;
		gl.useProgram(prog);
		gl.bindVertexArray(vao);
		const at = (k: string, b: WebGLBuffer | null, stride: number, off: number) => {
			if (!b) { gl.disableVertexAttribArray(loc[k]!); gl.vertexAttrib4f(loc[k]!, 0, 0, 0, 0); return; }
			gl.bindBuffer(gl.ARRAY_BUFFER, b);
			gl.enableVertexAttribArray(loc[k]!);
			gl.vertexAttribPointer(loc[k]!, 4, gl.FLOAT, false, stride, off);
		};
		at('aSeg', this.strokeBuf(S.seg, 4, rep), 16, 0);
		const ub = S.u && S.u.length === 8 * n ? this.strokeBuf(S.u, 8, rep) : null;
		at('aUa', ub, 32, 0);
		at('aUb', ub, 32, 16);
		const cells = this.bindCopies(S.copies, loc.aInst!);
		gl.uniform2f(u.uScale!, sx, sy);
		gl.uniform2f(u.uOffset!, (S.c0[0] - view.cx) * sx, (S.c0[1] - view.cy) * sy);
		// lengths in CSS px, as the SVG overlay has them
		gl.uniform2f(u.uPx!, this.cssW, this.cssH);
		gl.uniform2f(u.uUcs!, S.cs[0], S.cs[1]);
		gl.uniform2f(u.uVcs!, S.vcs?.[0] ?? S.cs[0], S.vcs?.[1] ?? S.cs[1]);
		gl.uniform1f(u.uUs!, S.s);
		gl.uniform1f(u.uW!, Math.max(S.width, 1 / dpr));
		gl.uniform1i(u.uArrow!, S.kind === 'arrows' ? 1 : 0);
		gl.uniform4f(u.uColor!, ...rgb01(S.color), S.alpha);
		if (cells) gl.drawArraysInstanced(gl.TRIANGLES, 0, n * rep, cells);
		else gl.drawArrays(gl.TRIANGLES, 0, n * rep);
	}

	dispose(): void {
		const gl = this.gl;
		for (const e of this.entries.values()) this.release(e);
		this.entries.clear();
		for (const t of [this.lutTex, this.regTex, this.maskTex, ...this.coefs.values()]) gl.deleteTexture(t);
		this.coefs.clear();
		for (const x of this.strokeBufs.values()) gl.deleteBuffer(x.b);
		if (this.inst) gl.deleteBuffer(this.inst.b);
		if (this.stroke) gl.deleteProgram(this.stroke.prog);
		gl.deleteProgram(this.prog);
		gl.getExtension('WEBGL_lose_context')?.loseContext();
	}
}
