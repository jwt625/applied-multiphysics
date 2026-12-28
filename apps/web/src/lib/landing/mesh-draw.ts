// SPDX-License-Identifier: GPL-3.0-or-later
// Draws meshes as lines with WebGL (DevLog-090): the triangles go to the depth buffer only, a little back, then the element
// edges, so that what lies behind the body is hidden. Lines never add up: the brighter one counts, and no pixel gets
// brighter than the colour asked for. Null where there is no WebGL 2 or only one that the processor computes.
import type { Lines, View } from './mesh-lines';

// lens: f, dist, near, far; box: w, h and the middle of the body, px
const CAM = `uniform vec3 size, right, up, dir; uniform vec4 lens, box;
vec4 put(vec3 q) { vec3 p = (2.0 * q - 1.0) * size; float z = lens.y - dot(dir, p);
	return vec4((2.0 * box.z / box.x - 1.0) * z + 2.0 * lens.x / box.x * dot(right, p), (1.0 - 2.0 * box.w / box.y) * z + 2.0 * lens.x / box.y * dot(up, p), ((lens.w + lens.z) * z - 2.0 * lens.w * lens.z) / (lens.w - lens.z), z); }`;
const BODY = `#version 300 es
in vec3 a; ${CAM}
void main() { gl_Position = put(a); }`;
const NONE = `#version 300 es
precision highp float; void main() {}`;
const LINE = `#version 300 es
in vec3 a, b; uniform float reach; ${CAM}
out vec2 at; flat out float len;
void main() { vec4 A = put(a), B = put(b); vec2 p = A.xy / A.w * box.xy / 2.0, q = B.xy / B.w * box.xy / 2.0, d = q - p; len = length(d); d = len > 1e-4 ? d / len : vec2(1, 0);
	bool end = gl_VertexID > 1; float side = (gl_VertexID & 1) == 0 ? -reach : reach; vec4 C = end ? B : A;
	at = vec2(end ? len + reach : -reach, side);
	gl_Position = vec4(((end ? q + d * reach : p - d * reach) + vec2(-d.y, d.x) * side) * 2.0 / box.xy * C.w, C.zw); }`;
// reach: half of the width and half a pixel, over which the edge fades
const INK = `#version 300 es
precision highp float; in vec2 at; flat in float len; uniform vec3 ink, back; uniform float reach, show; out vec4 o;
void main() { float d = length(vec2(at.x - clamp(at.x, 0.0, len), at.y)); o = vec4(mix(back, ink, show * clamp(reach - d, 0.0, 1.0)), 1); }`;

export interface Drawer {
	/** gives a mesh to the graphics card under a name */
	add(id: string, m: Lines): void;
	has(id: string): boolean;
	/** draws meshes over each other, each as strong as `show` 0..1 says; the views and the width of a line in px of the canvas */
	draw(list: ReadonlyArray<{ id: string; view: View; show: number }>, wide: number): void;
	/** gives back the graphics card: a page has only a few of these */
	free(): void;
}
const rgb = (hex: string): [number, number, number] => { const n = parseInt(hex.trim().slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export function drawer(c: HTMLCanvasElement, ink: string, back: string): Drawer | null {
	const g = c.getContext('webgl2', { alpha: false, antialias: false, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' });
	if (!g) return null;
	const end = () => g.getExtension('WEBGL_lose_context')?.loseContext();
	const info = g.getExtension('WEBGL_debug_renderer_info');
	if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER)))) { end(); return null; }
	const program = (vs: string, fs: string) => {
		const p = g.createProgram()!, at = new Map<string, WebGLUniformLocation | null>();
		for (const [t, s] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]] as const) { const x = g.createShader(t)!; g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); g.deleteShader(x); }
		g.bindAttribLocation(p, 0, 'a'); g.bindAttribLocation(p, 1, 'b'); g.linkProgram(p);
		return g.getProgramParameter(p, g.LINK_STATUS) ? { p, u: (n: string) => { if (!at.has(n)) at.set(n, g.getUniformLocation(p, n)); return at.get(n)!; } } : null;
	};
	const body = program(BODY, NONE), line = program(LINE, INK);
	if (!body || !line) { end(); return null; }
	const held = new Map<string, { half: readonly number[]; body: WebGLVertexArrayObject; n: number; line: WebGLVertexArrayObject; m: number }>(), I = rgb(ink), B = rgb(back);
	const camera = (p: NonNullable<typeof body>, half: readonly number[], v: View) => {
		g.useProgram(p.p);
		g.uniform3fv(p.u('size'), half); g.uniform3fv(p.u('right'), v.right); g.uniform3fv(p.u('up'), v.up); g.uniform3fv(p.u('dir'), v.dir);
		g.uniform4f(p.u('lens'), v.f, v.dist, v.near, v.far); g.uniform4f(p.u('box'), c.width, c.height, v.x, v.y);
	};
	return {
		add(id, m) {
			const buf = (target: number, data: Uint16Array) => { g.bindBuffer(target, g.createBuffer()); g.bufferData(target, data, g.STATIC_DRAW); };
			const va = g.createVertexArray()!, vl = g.createVertexArray()!, ends = new Uint16Array(4 * m.seg.length);
			g.bindVertexArray(va); buf(g.ARRAY_BUFFER, m.pos); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.UNSIGNED_SHORT, true, 6, 0); buf(g.ELEMENT_ARRAY_BUFFER, m.tri);
			// one line is one instance: its two ends, each filled up to four numbers
			for (let i = 0; i < m.seg.length; i++) for (let k = 0; k < 3; k++) ends[4 * i + k] = m.pos[3 * m.seg[i]! + k]!;
			g.bindVertexArray(vl); buf(g.ARRAY_BUFFER, ends);
			for (const k of [0, 1]) { g.enableVertexAttribArray(k); g.vertexAttribPointer(k, 3, g.UNSIGNED_SHORT, true, 16, 8 * k); g.vertexAttribDivisor(k, 1); }
			g.bindVertexArray(null);
			held.set(id, { half: m.half, body: va, n: m.tri.length, line: vl, m: m.seg.length / 2 });
		},
		has: (id) => held.has(id),
		draw(list, wide) {
			g.viewport(0, 0, c.width, c.height);
			g.colorMask(true, true, true, true); g.clearColor(...B, 1); g.clear(g.COLOR_BUFFER_BIT);
			g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.blendEquation(g.MAX); g.blendFunc(g.ONE, g.ONE); g.polygonOffset(2, 4);
			for (const { id, view, show } of list) {
				const h = held.get(id);
				if (!h) continue;
				g.depthMask(true); g.clear(g.DEPTH_BUFFER_BIT); g.colorMask(false, false, false, false); g.disable(g.BLEND); g.enable(g.POLYGON_OFFSET_FILL);
				camera(body, h.half, view); g.bindVertexArray(h.body); g.drawElements(g.TRIANGLES, h.n, g.UNSIGNED_SHORT, 0);
				g.depthMask(false); g.colorMask(true, true, true, true); g.enable(g.BLEND); g.disable(g.POLYGON_OFFSET_FILL);
				camera(line, h.half, view); g.uniform1f(line.u('reach'), wide / 2 + 0.5); g.uniform1f(line.u('show'), show); g.uniform3fv(line.u('ink'), I); g.uniform3fv(line.u('back'), B);
				g.bindVertexArray(h.line); g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, h.m);
			}
			g.bindVertexArray(null);
		},
		free() { held.clear(); end(); }
	};
}
