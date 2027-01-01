// Stage 1 on this branch: the frozen model and script, four coarse solves, against the frozen lines.
import { readFileSync } from 'node:fs';
import { run, LEVELS } from '../carlson2026/lib.ts';
const old = new Map(readFileSync(new URL('../carlson2026/results/levels.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((r) => [r.id, r]));
for (const [id, p] of [['printed-full', { cutout: 0, ideal_joint: 0 }], ['ideal-full', { cutout: 0, ideal_joint: 1 }]] as const) {
  const n = await run(p, LEVELS.coarse, 'runs/blind-frozen/carlson2026/model-frozen.yaml'), o = old.get(`${id} coarse`)!;
  const seven = (v: number): number => Number(v.toPrecision(7)), pairs: Array<[number, number]> = [[n.P, o.P], ...Object.keys(o.T).map((k) => [n.T[k]!, o.T[k]] as [number, number]), ...o.points.map((v: number, i: number) => [n.points[i]!, v] as [number, number])];
  console.log(id, 'values', pairs.length, 'different in seven digits:', pairs.filter(([a, b]) => seven(a) !== b).length, 'heat', seven(n.P), 'frozen', o.P);
}
