# Summary of the main runs and their checks, from results/*.jsonl. Run in this folder: python3 -I summary.py
import json
R = lambda s: {r['id']: r for r in map(json.loads, open(f'results/{s}.jsonl'))}
layer, main, checks = R('layer')['printed'], R('main'), R('checks')
def pair(S, i):
    a, c = S[f'{i} absorber'], S[f'{i} chip']
    return {'n5_ratio': c['peak_pW'] / a['peak_pW'], 'n10_absorber_pW': a['peak_pW'], 'chip_pW': c['peak_pW'], 'n6_absorber_1e_ms': a['t_1e_ms'],
            'absorber_peak_at_ms': a['t_peak_ms'], 'chip_peak_at_ms': c['t_peak_ms'], 'chip_1e_ms': c['t_1e_ms'], 'counted_energy': a['counted'],
            'closure_absorber': a['closure'], 'closure_chip': c['closure'], 'balance_worst': max(a['E_error'], c['E_error']), 'steps': a['steps'], 'nodes': a['nodes']}
rows = {'main': pair(main, 'printed'), 'fine steps': pair(checks, 'printed fine steps'), 'fine mesh': pair(checks, 'printed fine mesh'), 'layers 20 um': pair(checks, 'printed layers 20 um')}
rel = lambda k, n: 100 * (rows[n][k] / rows['main'][k] - 1)
out = {'joint': 'printed (5.3 W/(m2 K)); ideal joint not graded', 'G_W_per_K': layer['G'], 'T_src_mK': layer['T_src'] * 1e3, 'runs': rows,
       'change_percent': {n: {k: rel(k, n) for k in ('n5_ratio', 'n10_absorber_pW', 'chip_pW', 'n6_absorber_1e_ms')} for n in list(rows)[1:]},
       'no_event_largest_change_pW': checks['printed no event']['peak_pW']}
json.dump(out, open('RESULTS.json', 'w'), indent=1)
L = [f"feedback layer {layer['G']:.4e} W/K, source {layer['T_src']*1e3:.2f} mK", f"{'run':14}{'n5 ratio':>10}{'n10 pW':>10}{'chip pW':>10}{'1/e ms':>9}{'peak abs ms':>13}{'peak chip ms':>14}{'energy':>9}{'closure a':>11}{'closure c':>11}{'balance':>10}"]
for n, r in rows.items(): L.append(f"{n:14}{r['n5_ratio']:10.3f}{r['n10_absorber_pW']:10.3f}{r['chip_pW']:10.1f}{r['n6_absorber_1e_ms']:9.3f}{r['absorber_peak_at_ms']:13.4f}{r['chip_peak_at_ms']:14.5f}{r['counted_energy']:9.4f}{r['closure_absorber']:11.4f}{r['closure_chip']:11.4f}{r['balance_worst']:10.1e}")
L.append('change from the main run, %')
for n, c in out['change_percent'].items(): L.append(f"{n:14}{c['n5_ratio']:10.2f}{c['n10_absorber_pW']:10.2f}{c['chip_pW']:10.2f}{c['n6_absorber_1e_ms']:9.2f}")
L.append(f"no event, 160 ms: largest change of the signal {out['no_event_largest_change_pW']:.1e} pW")
open('SUMMARY.txt', 'w').write('\n'.join(L) + '\n'); print('\n'.join(L))
