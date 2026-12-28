// SPDX-License-Identifier: GPL-3.0-or-later
// Field material for the 3D viewer, written in TSL and rendered by WebGLRenderer through WebGLNodesHandler (three r187;
// evidence in DevLog-011 s.4.1). Pattern from advanced-packaging-atlas app/src/lib/sim/graphics/FieldLayer.ts at
// fe39985 (GPL-3.0-or-later): 256x1 LUT texture, linear or log scale, deformation p + s u in the vertex stage, flat
// shading from screen-space derivatives. Changes: TSL instead of GLSL; clipping by an explicit Discard (three's
// clipping planes do not apply under the handler); an animation amplitude cos(phase) on displacement and, for
// eigenmodes, on the value (Re(u e^{i phase}) of a real mode). DevLog-019: with opts.p2 the value is the P2 basis of
// the parent face evaluated per fragment (attributes fb = face barycentrics, pa = corner values, pb = mid-edge values
// 01 12 20; viewer3d.ts builds them for tet10 exterior faces, and for other surfaces pa = pb = the vertex value, which
// reduces to linear interpolation), then the LUT per fragment.
import * as THREE from 'three';
import { LineBasicNodeMaterial, MeshBasicNodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, abs, atan, attribute, clamp, cross, dFdx, dFdy, dot, float, log, max, mix, normalView, normalize, pow, sqrt, positionLocal, positionView, positionWorld, select, texture, transformNormalToView, uniform, varying, vec2, vec3, vec4, modelViewProjection, screenSize } from 'three/tsl';

export interface FieldUniforms {
	vmin: { value: number };
	vmax: { value: number };
	log: { value: number };
	dscale: { value: number };
	/** animation amplitude of the displacement: cos(phase), with its sign */
	amp: { value: number };
	/** animation amplitude of the value: cos(phase), or |cos(phase)| for a magnitude */
	vamp: { value: number };
	animValue: { value: number };
	clipOn: { value: number };
	clipN: { value: THREE.Vector3 };
	clipD: { value: number };
	opacity: { value: number };
}

export function makeUniforms(): FieldUniforms {
	return {
		vmin: uniform(0), vmax: uniform(1), log: uniform(0), dscale: uniform(0), amp: uniform(1), vamp: uniform(1), animValue: uniform(0),
		clipOn: uniform(0), clipN: uniform(new THREE.Vector3(1, 0, 0)), clipD: uniform(0), opacity: uniform(1)
	} as unknown as FieldUniforms;
}

type N = ReturnType<typeof float>;
type V3 = ReturnType<typeof vec3>;
/** a vector turned about z with its copy: instanced attribute `irot` = (cos, sin), (1, 0) for a copy that is only shifted */
function turnCopy(v: V3): V3 { const r = attribute('irot', 'vec2'); return vec3(r.x.mul(v.x).sub(r.y.mul(v.y)), r.y.mul(v.x).add(r.x.mul(v.y)), v.z) as unknown as V3; }

/** One material per drawable; uniforms are shared so a range or clip change is one uniform write. */
/**
 * Lighting (DevLog-015, R4 s.5.4): a luminance modulation of the LUT colour, so the colormap stays readable. View space:
 * a key light from the upper left front and a weak fill from the lower right (Lambert), a hemisphere ambient, a small
 * Blinn specular from the key, and darkening at grazing view angles that outlines silhouettes. Normals: the smooth
 * per-vertex `normal` attribute (opts.normals) or the flat face normal from screen-space derivatives; face-forwarded so
 * sections and back faces are lit too.
 */
function lit(base: N, normals: boolean, turned = false): N {
	const V = normalize(positionView.negate());
	const n0 = normals ? normalize(turned ? varying(transformNormalToView(turnCopy(attribute('normal', 'vec3') as unknown as V3))) : normalView) : normalize(cross(dFdx(positionView), dFdy(positionView)));
	const n = select(dot(n0, V).lessThan(0), n0.negate(), n0);
	const L1 = normalize(vec3(-0.42, 0.55, 0.72)), L2 = normalize(vec3(0.6, -0.3, 0.5));
	const d1 = max(dot(n, L1), float(0)), d2 = max(dot(n, L2), float(0));
	const light = float(0.4).add(n.y.mul(0.08)).add(d1.mul(0.5)).add(d2.mul(0.14));
	const H = normalize(L1.add(V));
	const spec = pow(max(dot(n, H), float(0)), float(56)).mul(0.2);
	const rim = pow(float(1).sub(abs(dot(n, V))), float(3));
	return clamp(base.mul(light).mul(float(1).sub(rim.mul(0.45))).add(spec), float(0), float(1)) as unknown as N;
}

/** position on the colormap, 0 to 1 */
function lutAt(lut: THREE.Texture, U: Record<keyof FieldUniforms, N>, v: N): N {
	const tLin = v.sub(U.vmin).div(U.vmax.sub(U.vmin));
	const tLog = log(max(v, float(1e-30))).sub(log(U.vmin)).div(log(U.vmax).sub(log(U.vmin)));
	const t = clamp(select(U.log.greaterThan(0.5), tLog, tLin), float(0), float(1));
	return texture(lut, vec2(t.mul(255 / 256).add(0.5 / 256), 0.5)).rgb as unknown as N;
}

/** `inst`: the drawable is repeated, copy translations in the instanced attribute `ioff`. */
export function fieldMaterial(lut: THREE.Texture, u: FieldUniforms, opts: { shade?: boolean; clip?: boolean; normals?: boolean; p2?: boolean; inst?: boolean } = {}): MeshBasicNodeMaterial {
	const U = u as unknown as Record<keyof FieldUniforms, N>;
	// pushed back slightly so edge lines lying on the surface do not z-fight with it
	const m = new MeshBasicNodeMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
	const amp = mix(float(1), U.vamp, U.animValue);
	let raw: N = attribute('value', 'float') as unknown as N;
	if (opts.p2) {
		const fb = attribute('fb', 'vec3'), pa = attribute('pa', 'vec3'), pb = attribute('pb', 'vec3');
		const Nc = vec3(fb.x.mul(fb.x.mul(2).sub(1)), fb.y.mul(fb.y.mul(2).sub(1)), fb.z.mul(fb.z.mul(2).sub(1)));
		const Nm = vec3(fb.x.mul(fb.y), fb.y.mul(fb.z), fb.z.mul(fb.x)).mul(4);
		raw = dot(Nc, pa).add(dot(Nm, pb)) as unknown as N;
	}
	const v = raw.mul(amp);
	const base = lutAt(lut, U, v as unknown as N);
	const shade = opts.shade ?? true;
	m.colorNode = Fn(() => {
		if (opts.clip ?? true) If(U.clipOn.greaterThan(0.5).and(dot(positionWorld, U.clipN as never).greaterThan(U.clipD)), () => { Discard(); });
		return shade ? lit(base, !!opts.normals, !!opts.inst) : base;
	})();
	m.opacityNode = U.opacity as unknown as N;
	const at = positionLocal.add(attribute('disp', 'vec3').mul(U.dscale).mul(U.amp));
	m.positionNode = opts.inst ? turnCopy(at as unknown as V3).add(attribute('ioff', 'vec3')) : at;
	return m;
}

/** The instant of a complex solution: `cs` = (cos, sin) for the value, `csd` for the displacement, mode of gfx/wave.ts. */
export interface WaveUniforms { mode: { value: number }; cs: { value: THREE.Vector2 }; csd: { value: THREE.Vector2 } }
export const waveUniforms = (): WaveUniforms => ({ mode: uniform(0), cs: uniform(new THREE.Vector2(1, 0)), csd: uniform(new THREE.Vector2(1, 0)) }) as unknown as WaveUniforms;
export const WAVE_MODES = ['signed', 'abs', 'arg', 'norm', 'mises'] as const;

/** displaced position in a copy: offset + turn(x + s Re(f u e^(j phi))), u = disp + j dispi, f = factor of the copy */
function wavePosition(U: Record<keyof FieldUniforms, N>, w: WaveUniforms): N {
	const f = attribute('ifac', 'vec2'), c = w.csd as unknown as ReturnType<typeof vec2>, r = attribute('disp', 'vec3'), i = attribute('dispi', 'vec3');
	const a = c.x.mul(f.x).sub(c.y.mul(f.y)), b = c.x.mul(f.y).add(c.y.mul(f.x));
	return turnCopy(positionLocal.add(r.mul(a).sub(i.mul(b)).mul(U.dscale).mul(U.amp)) as unknown as V3).add(attribute('ioff', 'vec3')) as unknown as N;
}

/**
 * Repeated complex field (same combination as gfx/wave.ts waveValue): up to 6 components, real parts r0..r5 and
 * imaginary parts i0..i5 in the attributes wa = r0..r3, wb = r4 r5 i0 i1, wc = i2..i5. Per fragment: factor of the copy,
 * then the instant, then the value (a component, a length, von Mises of sxx syy szz syz sxz sxy).
 */
export function waveMaterial(lut: THREE.Texture, u: FieldUniforms, w: WaveUniforms, opts: { clip?: boolean; normals?: boolean } = {}): MeshBasicNodeMaterial {
	const U = u as unknown as Record<keyof FieldUniforms, N>;
	const m = new MeshBasicNodeMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
	const a = attribute('wa', 'vec4'), b = attribute('wb', 'vec4'), c = attribute('wc', 'vec4'), f = attribute('ifac', 'vec2');
	const re = [a.x, a.y, a.z, a.w, b.x, b.y], im = [b.z, b.w, c.x, c.y, c.z, c.w], cs = w.cs as unknown as ReturnType<typeof vec2>, mode = w.mode as unknown as N;
	const R = re.map((r, k) => f.x.mul(r).sub(f.y.mul(im[k]!))), I = re.map((r, k) => f.x.mul(im[k]!).add(f.y.mul(r)));
	const S = R.map((r, k) => cs.x.mul(r).sub(cs.y.mul(I[k]!)));
	const sq = (x: typeof S) => x.reduce((q, y) => q.add(y.mul(y)) as typeof q, float(0) as unknown as (typeof S)[0]);
	const d = (i: number, j: number) => { const x = S[i]!.sub(S[j]!); return x.mul(x).mul(0.5); }, sh = S.slice(3).map((x) => x.mul(x).mul(3));
	const mises = sqrt(max(d(0, 1).add(d(1, 2)).add(d(2, 0)).add(sh[0]!).add(sh[1]!).add(sh[2]!), float(0)));
	const v = select(mode.lessThan(0.5), S[0]!, select(mode.lessThan(1.5), sqrt(sq(R).add(sq(I))), select(mode.lessThan(2.5), atan(I[0]!, R[0]!), select(mode.lessThan(3.5), sqrt(sq(S)), mises))));
	const base = lutAt(lut, U, v as unknown as N);
	m.colorNode = Fn(() => {
		if (opts.clip ?? true) If(U.clipOn.greaterThan(0.5).and(dot(positionWorld, U.clipN as never).greaterThan(U.clipD)), () => { Discard(); });
		return lit(base, !!opts.normals, true);
	})();
	m.opacityNode = U.opacity as unknown as N;
	m.positionNode = wavePosition(U, w) as never;
	return m;
}

/** Wireframe material with the same deformation and clip. */
export function lineMaterial(u: FieldUniforms, color: number, opacity = 0.35, inst: { wave?: WaveUniforms; /** px of the canvas the line is moved by on the screen */ shift?: readonly [number, number] } | null = null): LineBasicNodeMaterial {
	const U = u as unknown as Record<keyof FieldUniforms, N>;
	const lm = new LineBasicNodeMaterial({ transparent: true, depthWrite: false });
	const col = uniform(new THREE.Color(color)), op = uniform(opacity);
	lm.userData.tone = { color: col, opacity: op };
	lm.colorNode = Fn(() => {
		If(U.clipOn.greaterThan(0.5).and(dot(positionWorld, U.clipN as never).greaterThan(U.clipD)), () => { Discard(); });
		return col;
	})();
	lm.opacityNode = op as never;
	const at = positionLocal.add(attribute('disp', 'vec3').mul(U.dscale).mul(U.amp));
	lm.positionNode = inst?.wave ? (wavePosition(U, inst.wave) as never) : inst ? at.add(attribute('ioff', 'vec3')) : at;
	if (inst?.shift) {
		const clip = modelViewProjection as unknown as ReturnType<typeof vec4>, px = vec2(inst.shift[0] * 2, inst.shift[1] * 2).div(screenSize);
		lm.vertexNode = vec4(clip.xy.add(px.mul(clip.w)), clip.z, clip.w) as never;
	}
	return lm;
}

/** 256x1 RGBA8 LUT texture (sRGB bytes). */
export function lutTexture(bytes: Uint8Array, nearest = false): THREE.DataTexture {
	const t = new THREE.DataTexture(bytes, bytes.length / 4, 1, THREE.RGBAFormat);
	t.colorSpace = THREE.SRGBColorSpace;
	t.magFilter = t.minFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
	t.needsUpdate = true;
	return t;
}

/** One colour over a surface (faint bodies, highlighted entities): same clip and deformation as the field. `through`: also behind other surfaces. */
export function flatMaterial(u: FieldUniforms, color: { value: THREE.Color }, opts: { opacity: number; shade?: boolean; through?: boolean; wave: WaveUniforms }): MeshBasicNodeMaterial {
	const U = u as unknown as Record<keyof FieldUniforms, N>, solid = opts.opacity >= 1;
	const m = new MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: !solid, depthWrite: solid, depthTest: !opts.through, polygonOffset: true, polygonOffsetFactor: solid ? -1 : -0.5, polygonOffsetUnits: -1 });
	const c = color as unknown as N;
	m.colorNode = Fn(() => {
		If(U.clipOn.greaterThan(0.5).and(dot(positionWorld, U.clipN as never).greaterThan(U.clipD)), () => { Discard(); });
		return opts.shade ? lit(c, false) : c;
	})();
	m.opacityNode = float(opts.opacity);
	m.positionNode = wavePosition(U, opts.wave) as never;
	return m;
}
export const colorUniform = (hex: string): { value: THREE.Color } => uniform(new THREE.Color(hex)) as unknown as { value: THREE.Color };
