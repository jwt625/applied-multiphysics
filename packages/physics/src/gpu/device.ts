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

/**
 * The device went away, reported an error or gave no good answer: the caller goes back to the processor. `message` is for
 * the user; `raw`, the text of the browser, goes to the log only. Without `raw` the solver itself gave up.
 */
export class GpuFault extends Error {
  readonly raw: string | undefined;
  constructor(message: string, raw?: string) { super(message); this.raw = raw; }
}
/** an error the browser reported, in plain words */
export const reported = (raw: string): GpuFault => new GpuFault(/memory|allocat/i.test(raw) ? 'it ran out of memory' : 'it reported an error', raw);
/** the text of an error for the console of the browser, where it helps to find the cause */
export const toLog = (raw: string | undefined): void => { if (raw) console.warn(`graphics processor: ${raw}`); };

/** ms without an answer of a working device after which it counts as gone; the work handed over at once takes about 15 ms */
const ANSWER = 30_000;
/**
 * ms for adapter and device together. Measured 2027-01-01 in a worker of Chrome without a window, 12 fresh starts on an Apple M4 Pro
 * with other jobs running: 1.6 to 15.7. The limit is about 300 times the longest, for slower computers (not measured).
 */
const START = 5_000;
/** p, or the error of `late` after `ms`, or the reason of a stop, whichever comes first */
async function within<T>(p: Promise<T>, ms: number, late: () => Error, signal?: AbortSignal | null): Promise<T> {
  p.catch(() => {}); signal?.throwIfAborted();
  let t: ReturnType<typeof setTimeout> | undefined, stop: (() => void) | undefined;
  try {
    return await Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(late()), ms); if (signal) { stop = () => no(signal.reason as Error); signal.addEventListener('abort', stop); } })]);
  } finally { clearTimeout(t); if (stop) signal!.removeEventListener('abort', stop); }
}

export class Kit {
  readonly device: GDevice;
  readonly name: string;
  private pipes = new Map<string, { getBindGroupLayout(i: number): Obj }>();
  private fault: GpuFault | null = null;
  bytes = 0; peak = 0;
  constructor(device: GDevice, name = '') {
    this.device = device; this.name = name;
    device.addEventListener?.('uncapturederror', (e) => { this.fault ??= reported(e.error.message); });
    void device.lost.then((i) => { this.fault ??= new GpuFault('it stopped working during the solve', `lost: ${i.message || i.reason || ''}`); for (const no of this.waits) no(this.fault); });
  }
  /** the waits under way: a lost device ends them all */
  private waits = new Set<(e: Error) => void>();
  /** it left a question without an answer: it is not asked again in this worker */
  silent = false;
  get ok(): boolean { return this.fault === null; }
  check(): void { if (this.fault !== null) throw this.fault; }

  pipe(code: string): { getBindGroupLayout(i: number): Obj } {
    let p = this.pipes.get(code);
    if (!p) { p = this.device.createComputePipeline({ layout: 'auto', compute: { module: this.device.createShaderModule({ code }), entryPoint: 'main' } }); this.pipes.set(code, p); }
    return p;
  }
  /** Every wait for the device: ends with its answer, its loss, the stop of the run, or as a fault after ANSWER ms. */
  async wait<T>(p: Promise<T>, signal?: AbortSignal | null): Promise<T> {
    p.catch(() => {}); this.check();   // after a fault no second wait
    const quiet = (): Error => { this.silent = true; return (this.fault ??= new GpuFault(`it gave no answer for ${ANSWER / 1000} s`, '')); };
    let no!: (e: Error) => void; const gone = new Promise<never>((_, n) => { no = n; }); gone.catch(() => {}); this.waits.add(no);
    try { return await within(Promise.race([p, gone]), ANSWER, quiet, signal); } finally { this.waits.delete(no); }
  }
  /** compiles kernels beside the pictures of the page; one by one at their first use they held a picture back by 0.36 s */
  async prepare(codes: readonly string[], signal?: AbortSignal | null): Promise<void> {
    try { await this.wait(Promise.all(codes.filter((c) => !this.pipes.has(c)).map(async (code) => { this.pipes.set(code, await this.device.createComputePipelineAsync({ layout: 'auto', compute: { module: this.device.createShaderModule({ code }), entryPoint: 'main' } })); })), signal); } catch (e) { signal?.throwIfAborted(); throw e instanceof GpuFault ? e : reported((e as Error).message); }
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
  /** buffers under way to the processor. They are destroyed after that: earlier, the GPU of Node ends the process now and then */
  readonly mapping = new Map<GBuffer, Promise<void>>();
  /** waits for a buffer to be readable */
  async map(b: GBuffer, signal?: AbortSignal | null): Promise<void> {
    this.check();
    const p = b.mapAsync(1), done = (): void => { this.mapping.delete(b); }; this.mapping.set(b, p); p.then(done, done);
    try { await this.wait(p, signal); } catch (e) { signal?.throwIfAborted(); throw e instanceof GpuFault ? e : reported((e as Error).message); }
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
  free(): void { for (const b of this.list) { this.kit.bytes -= b.size; const end = (): void => b.destroy(), p = this.kit.mapping.get(b); if (p) p.then(end, end); else end(); } this.list = []; this.bytes = 0; }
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

/** asks for the device; one that comes after the limit is given back */
async function start(): Promise<Kit | string> {
  const asking = (source ?? browser)(); let late = false;
  asking.then((d) => { if (late && 'device' in d) d.device.destroy(); }, () => {});
  try { const d = await within(asking, START, () => { late = true; return new GpuFault(''); }); return 'why' in d ? d.why : new Kit(d.device, d.name); } catch (e) { toLog((e as Error).message); return late ? `the graphics processor gave no answer for ${START / 1000} s` : 'the graphics processor did not start'; }
}
/** The device, or why there is none. After a fault the next call asks again, at most three times; after a silence never. */
let asked = 0;
export async function gpuKit(signal?: AbortSignal | null): Promise<Kit | string> {
  if (kit) { const k = await stopped(kit, signal); if (typeof k === 'string' || k.ok) return k; if (k.silent) return 'the graphics processor left an earlier solve without an answer'; kit = null; }
  if (asked++ >= 3 && !source) return 'the graphics processor failed several times';
  return stopped((kit = start()), signal);
}
/** p, which ends by itself, or the reason of a stop */
async function stopped<T>(p: Promise<T>, signal?: AbortSignal | null): Promise<T> {
  if (!signal) return p;
  signal.throwIfAborted(); let stop!: () => void;
  try { return await Promise.race([p, new Promise<never>((_, no) => { stop = () => no(signal.reason); signal.addEventListener('abort', stop); })]); } finally { signal.removeEventListener('abort', stop); }
}
/** no further solve on this device (it failed its check) */
export function refuseGpu(why: string): void { kit = Promise.resolve(why); }
