// node meshonly.ts <yaml>...: spec check and mesh size, no solve
import { readFileSync } from 'node:fs';
import { parseYaml, validateSpec } from '../../../../packages/spec/src/index.ts';
import { prepareRun } from '../../../../packages/physics/src/index.ts';
import { loadEngine } from '../../../../packages/eval/src/repro/model.ts';
const reg = ((await loadEngine()) as any).registry;
for (const f of process.argv.slice(2)) { const spec = parseYaml(readFileSync(f, 'utf8')).data as any; let v: any; try { v = validateSpec(spec, reg.specRegistry ?? reg); } catch (e) { v = String(e); } const c = await prepareRun({ spec, studyId: 'pulse' } as any) as any; console.log(f.split('/').pop(), 'nodes', c.mesh.nodes.length / 3, 'dof', c.plan?.dof, JSON.stringify(v?.issues ?? v?.errors ?? v).slice(0, 600)); }
