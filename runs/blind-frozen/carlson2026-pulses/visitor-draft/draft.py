import re,sys
m=open('runs/blind-frozen/carlson2026-pulses/model.yaml').read(); st=open('sims/tes-chip-steady.yaml').read()
G,Ts=sys.argv[1],sys.argv[2]
head='''# Heat pulses in the chip of tes-chip-steady: energy left in the gold absorber or in the silicon under the sensor, after
# M. Carlson, R. Jain, R. Fitzgerald, D. Schmidt, G. O'Neil, J. Nobles, D. Becker, IEEE Trans. Appl. Supercond. 2026,
# doi 10.1109/tasc.2026.3766672 (chip CSPEC06).
# Assumed: dimensions read from the drawings of the paper; energy of 1 pJ; power as t exp(-t/t_p) with t_p = 5 us; ribbons join the
# pads without resistance.
# The feedback layer on the sensor stands for bias power and electro-thermal feedback. Its conductance was set so that the absorber
# event falls to 1/e in the 8.2 ms read from a plot of the paper; the source temperature then puts the sensor at 92 mK.
# Stand-in layers as in tes-chip-steady. This is the coarse version of the frozen run in runs/blind-frozen/carlson2026-pulses.
'''
body=m.replace('title: "Chip with a superconducting thermometer: heat pulses"','title: "Heat pulses in a superconducting thermometer chip"')
body=re.sub(r'description: "Run model of the blind.*?"\n','description: "@@DESC@@"\n',body)
body=re.sub(r'G_fb: \{value: 1e-7','G_fb: {value: '+G,body); body=re.sub(r'T_src: \{value: 100,','T_src: {value: '+Ts+',',body)
body=body.replace('E_abs: {value: 1, unit: pJ,','E_abs: {value: 1, unit: pJ, range: [0, 1.5],').replace('E_chip: {value: 0, unit: pJ,','E_chip: {value: 0, unit: pJ, range: [0, 1.5],').replace('t_p: {value: 5, unit: us,','t_p: {value: 5, unit: us, range: [1, 50],')
body=body.replace("settings: {start: 0 s, stop: 20 ms, dt: 1 us, growth: 1.15, dtMax: 1 ms, method: bdf2, startFrom: steady}","settings: {start: 0 s, stop: 20 ms, @@STEPS@@, method: bdf2, startFrom: steady}")
body=body[:body.index('mesh:\n  size:')]+'''mesh:
  size: {hmax: @@H@@, grading: @@GR@@}
  refine:
    - {select: ['dom:tes'], h: @@HS@@}
    - {select: ['dom:hit_c', 'dom:hit_a'], h: 0.1 mm}
views:
  geometry: {camera: {from: [-0.45, -1, 0.95], zoom: 1.25}}
  mesh: {camera: {from: [-0.45, -1, 0.95], zoom: 1.25}}
results:
  datasets:
    - {id: sol, type: solution, data: pulse}
  evaluations:
    - id: sig
      label: "Heat into the sensor"
      data: sol
      steps: all
      items:
        - {id: P_s, type: average, expr: G_fb*(T_src - ht.T), unit: pW, over: ['bnd:tes.film.top#1'], label: "heat into the sensor"}
    - id: temps
      label: "Temperatures"
      data: sol
      steps: all
      items:
        - {id: T_s, type: average, expr: ht.T, unit: mK, over: ['dom:tes.film'], label: "sensor, mean"}
        - {id: T_a, type: average, expr: ht.T, unit: mK, over: ['dom:abs_o.ribbon', 'dom:hit_a.ribbon', 'dom:abs_o.body', 'dom:hit_a.body'], label: "absorber, mean"}
        - {id: T_g, type: average, expr: ht.T, unit: mK, over: ['dom:gpad.film'], label: "square pad, mean"}
        - {id: T_si, type: average, expr: ht.T, unit: mK, over: ['dom:dev.deep', 'dom:dev.mid', 'dom:dev.upper'], label: "silicon, mean"}
  tables:
    - {id: tbl_sig, from: sig}
    - {id: tbl_T, from: temps}
  plots:
    - id: signal
      type: plot1d
      label: "Heat into the sensor over time"
      items: [{id: P_t, type: tablegraph, table: tbl_sig}]
    - id: T_time
      type: plot1d
      label: "Mean temperatures over time"
      items: [{id: T_t, type: tablegraph, table: tbl_T}]
    - id: T_chip
      type: plot3d
      label: "Temperature 0.1 ms after the event"
      data: sol
      steps: {values: [0.0001], unit: s}
      view: {camera: {from: [-0.45, -1, 0.95], zoom: 1.25}, axes: false}
      items: [{id: T_all, type: surface, expr: ht.T, unit: mK}]
'''
prov=[l for l in st[st.index('provenance:'):st.index('assumptions:')].splitlines()]
src='source: "Carlson et al. 2026, doi 10.1109/tasc.2026.3766672"'
new=['    params.c_si: {basis: paper_model_input, %s, locator: "Table I", date: 2026-12-30, note: "value of the simulation in the paper"}'%src,
'    params.c_au: {basis: paper_model_input, %s, locator: "Table I", date: 2026-12-30, note: "value of the simulation in the paper"}'%src]
for k,n in [('rho_si','assumed: handbook value at room temperature; the paper prints none'),('rho_au','assumed: handbook value at room temperature; the paper prints none'),('G_fb','calibrated here: absorber event falls to 1/e in 8.2 ms, read from a plot of the paper'),('T_src','follows from the steady state: sensor mean at 92 mK'),('E_abs','assumed: the paper states no energy for its pulse figure'),('E_chip','assumed: 0 or the energy of the chip hit'),('t_p','assumed: the paper calls the pulse short and gives no time'),('a_hit','modelling choice'),('c_layer','modelling choice'),('A_free','face of the sensor beside the contact, from the drawn sizes')]:
    new.append('    params.%s: {basis: user, date: 2026-12-30, note: "%s"}'%(k,n))
ass='''assumptions:
  - {text: "Dimensions of pads, ribbons and absorber are read from the drawings of the paper, within about 0.03 mm", paths: [geometry]}
  - {text: "Bias power and electro-thermal feedback are one linear layer on the free face of the sensor, calibrated with one decay time read from the paper", paths: [physics.ht.bcs.feedback]}
  - {text: "Energy of 1 pJ, spread over a small volume and released within about 20 us; the paper states neither for its pulse figure", paths: [physics.ht.bcs.event_a, physics.ht.bcs.event_c]}
  - {text: "Ribbons join the square pad and the attachment pads without resistance; the small pad at the back right is not linked to the bath", paths: [physics.ht]}
  - {text: "All other surfaces are insulated", paths: [physics.ht.bcs]}
'''
out=head+body+'\n'.join(prov+new)+'\n'+ass
for k,v in zip(('STEPS','H','GR','HS'),sys.argv[3:7]): out=out.replace('@@%s@@'%k,v)
out=out.replace('@@DESC@@',open(sys.argv[8]).read().strip() if len(sys.argv)>8 else 'draft')
open(sys.argv[7],'w').write(out)
