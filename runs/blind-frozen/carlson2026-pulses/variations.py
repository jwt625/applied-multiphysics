# How the graded quantities move over the input variations. Run in this folder: python3 -I variations.py
import json, os
R = lambda s: {r['id']: r for r in map(json.loads, open(f'results/{s}.jsonl'))} if os.path.exists(f'results/{s}.jsonl') else {}
main, vary, rng, layer = R('main'), R('vary'), R('range'), R('layer')
def row(name, a, c, G):
    return {'name': name, 'n5_ratio': c['peak_pW'] / a['peak_pW'], 'n10_absorber_pW': a['peak_pW'], 'chip_pW': c['peak_pW'], 'absorber_1e_ms': a['t_1e_ms'], 'chip_peak_at_us': c['t_peak_ms'] * 1e3, 'counted_energy': a['counted'], 'Tmax_chip_mK': c['Tmax_mK'], 'G_W_per_K': G, 'steps': a['steps']}
rows = [row('main', main['printed absorber'], main['printed chip'], layer['printed']['G'])]; missing = []
for n in ['event 1 us', 'event 50 us', 'energy 0.5 pJ', 'energy 1.5 pJ', 'absorber 30 um', 'absorber 60 um']:
    a, c = vary.get(f'printed | {n} | absorber'), vary.get(f'printed | {n} | chip')
    rows.append(row(n, a, c, layer['printed']['G'])) if a and c else missing.append(n)
for t in ['7.2 ms', '9.2 ms']:
    a, c = rng.get(f'printed {t} absorber'), rng.get(f'printed {t} chip')
    rows.append(row(f'decay {t}', a, c, layer[f'printed {t}']['G'])) if a and c else missing.append(f'decay {t}')
json.dump({'rows': rows, 'missing': missing}, open('VARIATIONS.json', 'w'), indent=1)
m = rows[0]; L = [f"{'variation':16}{'n5 ratio':>9}{'%':>8}{'n10 pW':>9}{'%':>8}{'chip pW':>9}{'%':>8}{'1/e ms':>8}{'chip peak us':>13}{'energy':>8}{'hottest mK':>11}{'G W/K':>12}"]
p = lambda r, k: 100 * (r[k] / m[k] - 1)
for r in rows: L.append(f"{r['name']:16}{r['n5_ratio']:9.2f}{p(r,'n5_ratio'):8.1f}{r['n10_absorber_pW']:9.2f}{p(r,'n10_absorber_pW'):8.1f}{r['chip_pW']:9.1f}{p(r,'chip_pW'):8.1f}{r['absorber_1e_ms']:8.3f}{r['chip_peak_at_us']:13.2f}{r['counted_energy']:8.4f}{r['Tmax_chip_mK']:11.1f}{r['G_W_per_K']:12.4e}")
if missing: L.append('missing: ' + ', '.join(missing))
open('VARIATIONS.txt', 'w').write('\n'.join(L) + '\n'); print('\n'.join(L))
