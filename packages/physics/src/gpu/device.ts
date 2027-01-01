// SPDX-License-Identifier: GPL-3.0-or-later
// One WebGPU device per worker for the solvers. Only what they need is typed here, so that the package needs no WebGPU
// types. In Node there is no device unless a test gives one (setGpuSource): results of the evaluation set are made on
// the processor.

export interface GBuffer { size: number; destroy(): void; mapAsync(mode: number): Promise<void>; getMappedRange(): ArrayBuffer; unmap(): void }
type Obj = object;
interface Pass { setPipeline(p: Obj): void; setBindGroup(i: number, g: Obj): void; dispatchWorkgroups(x: number, y?: number): void; end(): void }
interface Encoder { beginComputePass(): Pass; copyBufferToBuffer(a: GBuffer, ao: number, b: GBuffer, bo: number, n: number): void; finish(): Obj }
export interface GDevice {
  limits: Record<string, number>;
  queue: { writeBuffer(b: GBuffer, o: number, d: ArrayBufferLike, s: number, n: number): void; submit(c: Obj[]): void };
  createBuffer(o: { size: number; usage: number }): GBuffer;
  createShaderModule(o: { code: string }): Obj;
  createComputePipeline(o: Obj): { getBindGroupLayout(i: number): Obj };
  createComputePipelineAsync(o: Obj): Promise<{ getBindGroupLayout(i: number): Obj }>;
  createBindGroup(o: Obj): Obj;
  createCommandEncoder(): Encoder;
  pushErrorScope(k: string): void; popErrorScope(): Promise<{ message: string } | null>;
  lost: Promise<{ reason?: string; message: string }>;
  addEventListener?(k: string, f: (e: { error: { message: string } }) => void): void;
  destroy(): void;
}
interface Adapter { limits: Record<string, number>; info?: { isFallbackAdapter?: boolean; architecture?: string; description?: string; vendor?: string }; isFallbackAdapter?: boolean; requestDevice(o: Obj): Promise<GDevice> }

const MAP_READ = 1, COPY_SRC = 4, COPY_DST = 8, UNIFORM = 64, STORAGE = 128;

/** A prepared step: pipeline, buffers, size */
export interface Op { p: Obj; g: Obj; x: number; y: number }
/** groups of 64 for n numbers; the kernels read their number as g.x + g.y * 16384 */
export const groupsOf = (n: number): [number, number] => { const w = Math.ceil(n / 64); return w <= 256 ? [w, 1] : [256, Math.ceil(w / 256)]; };

/** The device went away or reported an error: the caller goes back to the processor. */
export class GpuFault extends Error {}

export class Kit {
  readonly device: GDevice;
  readonly name: string;
  private pipes = new Map<string, { getBindGroupLayout(i: number): Obj }>();
  private fault: string | null = null;
  bytes = 0; peak = 0;
  constructor(device: GDevice, name = '') {
    this.device = device; this.name = name;
    device.addEventListener?.('uncapturederror', (e) => { this.fault ??= e.error.message; });
    void device.lost.then((i) => { this.fault = `lost: ${i.message || i.reason || ''}`; this.gone?.(new GpuFault(this.fault)); });
  }
  private gone: ((e: Error) => void) | null = null;
  get ok(): boolean { return this.fault === null; }
  check(): void { if (this.fault !== null) throw new GpuFault(this.fault); }

  pipe(code: string): { getBindGroupLayout(i: number): Obj } {
    let p = this.pipes.get(code);
    if (!p) { p = this.device.createComputePipeline({ layout: 'auto', compute: { module: this.device.createShaderModule({ code }), entryPoint: 'main' } }); this.pipes.set(code, p); }
    return p;
  }
  /** compiles kernels beside the pictures of the page; one by one at their first use they held a picture back by 0.36 s */
  async prepare(codes: readonly string[]): Promise<void> {
    try { await Promise.all(codes.filter((c) => !this.pipes.has(c)).map(async (code) => { this.pipes.set(code, await this.device.createComputePipelineAsync({ layout: 'auto', compute: { module: this.device.createShaderModule({ code }), entryPoint: 'main' } })); })); } catch (e) { throw new GpuFault((e as Error).message); }
  }
  op(code: string, bufs: readonly GBuffer[], size: readonly [number, number?]): Op {
    const p = this.pipe(code);
    return { p, g: this.device.createBindGroup({ layout: p.getBindGroupLayout(0), entries: bufs.map((buffer, binding) => ({ binding, resource: { buffer } })) }), x: size[0], y: size[1] ?? 1 };
  }
  submit(ops: readonly Op[], copy?: (e: Encoder) => void): void {
    const e = this.device.createCommandEncoder();
    if (ops.length) { const c = e.beginComputePass(); let last: Obj | null = null; for (const o of ops) { if (o.p !== last) c.setPipeline((last = o.p)); c.setBindGroup(0, o.g); c.dispatchWorkgroups(o.x, o.y); } c.end(); }
    copy?.(e); this.device.queue.submit([e.finish()]);
  }
  /** waits for a buffer to be readable; a lost device or 30 s of silence is a fault */
  async map(b: GBuffer): Promise<void> {
    this.check();
    let t: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([b.mapAsync(1), new Promise<never>((_, no) => { this.gone = no; t = setTimeout(() => no(new GpuFault('no answer for 30 s')), 30_000); })]);
    } catch (e) { throw e instanceof GpuFault ? e : new GpuFault((e as Error).message); } finally { clearTimeout(t); this.gone = null; }
  }
  buffer(size: number, usage: number): GBuffer { this.bytes += size; this.peak = Math.max(this.peak, this.bytes); return this.device.createBuffer({ size, usage }); }
}

/** The buffers of one solve, freed together. */
export class Store {
  readonly kit: Kit;
  private list: GBuffer[] = [];
  bytes = 0;
  constructor(kit: Kit) { this.kit = kit; }
  private add(b: GBuffer): GBuffer { this.list.push(b); this.bytes += b.size; return b; }
  /** `data`: its bytes, or a size in bytes */
  make(data: ArrayBufferView | number): GBuffer {
    const n = typeof data === 'number' ? data : data.byteLength, b = this.add(this.kit.buffer(Math.max(16, Math.ceil(n / 4) * 4), STORAGE | COPY_SRC | COPY_DST));
    if (typeof data !== 'number') this.write(b, data);
    return b;
  }
  write(b: GBuffer, d: ArrayBufferView): void {
    // in parts: one call copies all it is given once more
    const P = 2 ** 26; for (let o = 0; o < d.byteLength; o += P) this.kit.device.queue.writeBuffer(b, o, d.buffer, d.byteOffset + o, Math.min(P, d.byteLength - o));
  }
  /** parameters of a step: n, then up to three numbers */
  params(n: number, ...f: number[]): GBuffer {
    const a = new ArrayBuffer(16); new Uint32Array(a)[0] = n; f.forEach((v, i) => { new Float32Array(a)[i + 1] = v; });
    const b = this.add(this.kit.buffer(16, UNIFORM | COPY_DST)); this.write(b, new Uint8Array(a)); return b;
  }
  reader(bytes: number): GBuffer { return this.add(this.kit.buffer(Math.max(16, Math.ceil(bytes / 4) * 4), MAP_READ | COPY_DST)); }
  free(): void { for (const b of this.list) { this.kit.bytes -= b.size; b.destroy(); } this.list = []; this.bytes = 0; }
}

// ------------------------------------------------------------------------------------------------ the device of this worker

/** Gives a device, or the reason in plain words why there is none. */
export type GpuSource = () => Promise<{ device: GDevice; name?: string } | { why: string }>;

const NEED = ['maxBufferSize', 'maxStorageBufferBindingSize'];
const browser: GpuSource = async () => {
  const gpu = (globalThis as { navigator?: { gpu?: { requestAdapter(o: Obj): Promise<Adapter | null> } } }).navigator?.gpu;
  if (!gpu) return { why: 'this browser does not let the solver use the graphics processor' };
  const a = await gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!a) return { why: 'the browser found no graphics processor' };
  if (a.info?.isFallbackAdapter ?? a.isFallbackAdapter) return { why: 'the browser only imitates a graphics processor here' };
  const device = await a.requestDevice({ requiredLimits: Object.fromEntries(NEED.map((k) => [k, a.limits[k]!])) });
  return { device, name: [a.info?.vendor, a.info?.architecture].filter(Boolean).join(' ') };
};

let source: GpuSource | null = null, kit: Promise<Kit | string> | null = null;
/** For tests and benchmarks in Node; null: what the browser offers. */
export function setGpuSource(s: GpuSource | null): void { source = s; kit = null; }
/** whether a run here may ask for a device at all: a page or a worker of one, or a source was given */
export const gpuPossible = (): boolean => source !== null || ('WorkerGlobalScope' in globalThis) || ('window' in globalThis);

/** The device, or why there is none. After a fault the next call asks again, at most three times. */
let asked = 0;
export async function gpuKit(): Promise<Kit | string> {
  if (kit) { const k = await kit; if (typeof k === 'string' || k.ok) return k; kit = null; }
  if (asked++ >= 3 && !source) return 'the graphics processor failed several times';
  return (kit = (async () => { try { const d = await (source ?? browser)(); return 'why' in d ? d.why : new Kit(d.device, d.name); } catch { return 'the graphics processor did not start'; } })());
}
/** no further solve on this device (it failed its check) */
export function refuseGpu(why: string): void { kit = Promise.resolve(why); }
