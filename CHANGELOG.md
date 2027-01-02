# Changelog

One entry per release of the site, newest first. Several changes go into one release; until then they stand under "Unreleased". Each entry starts with a short summary; the list below it names what is new, changed and fixed. The version is shown on the [About page](https://multiphys.app/about).
Second number: large additions, such as a new kind of physics or study. Third number: small features, new example models and corrections. The first number becomes 1 when the model format is declared stable.

## Unreleased

- Fixed: a link with changes to an example could put a change on another entry when the example had changed since. New links name the entry itself. An older link is used only when it is certain which entries it means; otherwise the page says so and shows the example without its changes.
- New: the page says when an example has changed since a link was made, and when a link is not complete. Before, such a link was left out without a word.
- Fixed: a saved model keeps its Undo when a newer version of the site checks models differently. Before, Undo could start anew.
- Fixed: changes of an example that do not fit it after an update are kept in the browser until you open them as a model of your own or throw them away. Before, the next change took their place.
- New: a model from a newer version of the site is refused with a plain message that says what to do.

## 0.3.21 - 2027-01-01

The page no longer hangs on a plot of a value that is the same everywhere. Models that could not be built to the end by hand now can.

- Fixed: a direction, such as the x, y or z of a crystal, can be taken out again by emptying its boxes. An emptied box stays empty and is listed as not filled in; before, it became 0 and the model could not be solved.
- Fixed: the cut and the propagation of a crystal can be chosen one after the other. Before, each was grey because the other was missing.
- New: a cut plane through a revolved section can be added from Datasets in axisymmetric models.
- Fixed: surface, slice, volume and the other plots can be added to a solved vibration mode. They start with the size of the movement.
- Fixed: the length of a vector, such as `solid.u.norm`, is accepted in plots and evaluations. Before, it was drawn but marked as an error.
- Fixed: an item in a plot or evaluation group that is switched off can be switched on and off by itself.
- Fixed: the page no longer hangs on a curve that is constant up to rounding. It is drawn as a flat line.
- Fixed: the button that opens the 1D plot no longer covers the solver notes under the picture.

## 0.3.20 - 2027-01-01

The new address https://multiphys.app/ shows the site directly.

- Fixed: multiphys.app led to multiphys.app/applied-multiphysics/, and links to the former address stayed there. Both now lead to the page at multiphys.app.

## 0.3.19 - 2027-01-01

The site has its own address: https://multiphys.app/. Links to the former address lead to the same page there.

- Changed: the site moved from outside5sigma.com/applied-multiphysics to multiphys.app. The name stays.
- Models, settings and keys that your browser kept at the former address do not come along: a browser keeps them for each address apart.

## 0.3.18 - 2027-01-01

A page left open says when a new version is out and refreshes everything at the press of a button. "What is new" shows the last larger updates you have missed, up to four, and so does the About page.

- New: a page that stays open says when a new version of the site is out, with "Refresh" and "Later". Refresh loads the page, its stored files and the part that works without a connection in the new version; models, settings and what you have seen stay. Results have to be computed again, and the question says so; it waits for the end of a run. "Later" keeps it quiet until the next version or the next visit.
- New: "What is new" shows the last larger updates you have missed, up to four, each on its own page and from old to new. Two buttons, the arrow keys and a swipe turn the pages, "Newest" goes to the last. Opened from Help it has all four, and the About page shows them too. Films are loaded when their page is opened.

## 0.3.17 - 2027-01-01

A result of a wave or an oscillation has one name, and plots of formulas move over the period. After an update the site says once what is new.

- Changed: a complex result is one quantity, such as `solid.sxx`, `solid.u.x` or `ac.p`, and no longer two entries for its real and imaginary part. A plot draws the real part. `real()`, `imag()`, `abs()`, `arg()` and `conj()` give the others. The list of names has one entry for each quantity and says so.
- New: `arg()` in formulas, the phase in radians.
- New: the animation over the phase works for formulas, such as the pressure in a solid `-(solid.sxx + solid.syy + solid.szz)/3`. Sums of fields turn with the phase. Products, squares and ratios are computed from the real fields at 32 instants of the period, with one colour range as soon as all are computed; slices, isosurfaces and arrows go along.
- A formula that counts with amplitudes, such as the mean over a period `ac.p*conj(ac.p)/2`, stands still. So does a root or logarithm of something that turns negative during the period. The Animate button gives the reason.
- New: a short note under the formula of a plot where its picture is easily misread: a product, a root of squares in place of `.norm`, a field that has an imaginary part only, and the fields of a waveguide mode along the guide.
- Fixed: `imag()`, `abs()` and `arg()` of the fields, the permittivity and the index of a mode with loss, and of a frequency with decay, use the imaginary part that is stored under another name (`eps_r_im`, `ExIm`, `fIm_0`). Before, `imag(eps_r)` gave 0. The plain name stays the real part, and the field of such a mode now moves with both parts.
- Fixed: the fields of a waveguide mode along the guide, `Ez` and `Hz`, are out of step with `Ex`, by a quarter period in a guide without loss. `real()`, `imag()`, `arg()` and `conj()` now count with that, so that `0.5*real(Ey*conj(Hz) - Ez*conj(Hy))` is the power across the guide, zero without loss; the animation follows it too. The plain name shows the same as before, which is the imaginary part.
- Changed: a period that runs goes on when you choose another frequency. On narrow screens the bar of the animation takes a second line and no longer cuts off its words.
- Fixed: the mean temperature beside a periodic one can be used at every frequency, as in `ht.T + ht.T_mean`. Before, it was there at the first one only.
- Changed: a maximum, an integral, a value at a point or a table of a complex result ends with a message that names `abs()` and `real()`.
- Fixed: two plots of "Sound that changes from a lithium niobate strip into a silicon strip" show the bent shape. Before, they could not read the displacement.
- Names that end in `_re`, `_im` or `_abs` keep working in model files and links, with the same numbers.
- New: after an update, "What is new" shows once what the new version brought, with up to three short silent films. Nothing is blocked: going on with a click, a scroll, a key or another page closes it and does its work at once. It does not come over a running solve or in Play. A first visitor gets one line of it in the first step of the guide and the whole box after the last step. Help opens it at any time.

## 0.3.16 - 2027-01-01

The first visit after an update shows the new version, and it works.

- Fixed: on the first visit after an update the site showed the page stored from the visit before. For somebody who had been here only once it did not work until it was loaded again. Pages now come from the server, and from the store only without a connection. The very first update to this version can still show the old page once.

## 0.3.15 - 2027-01-01

Many large models are solved faster and with less memory: single solves of 2D waves, eddy currents and large 3D solids, and antennas in 3D. Frequency sweeps of 3D antennas, launchers and waveguides are 2.1 to 5 times as fast. You can set how much memory the page may use. Powers and gain of sweeps that combine a few solved frequencies were less accurate before and are corrected.

Times and memory before and now were measured one after the other on the same computer.

- New: Settings has a limit for the memory of the page: automatic, 2, 4, 8, 12 or 16 GB. Automatic is half of the memory your browser reports, at least 1 GB and at most 4 GB, and 2 GB where it reports none; on phones and tablets never more than 2 GB. More memory lets a sweep solve up to four frequencies at once. One solve has limits of its own, so a high limit does not mean that every model fits.
- New: a frequency sweep of a 3D wave that would need more than the limit is solved in a way that takes less memory, and a note says so. The curled horn antenna stays below 2 GB that way.
- New: where the program can estimate that a run needs more memory than the limit, it asks before the long part begins. "Compute anyway" goes on. With `solver: auto` the limit is part of the choice: where the direct solver does not fit and the iterative one does, the iterative one is taken and a note says so.
- Changed: the equations are eliminated in a better order, which the program finds from the equations themselves. Times of one solve, before and now: slanted end of a guide in 2D (172,000 unknowns) 3.1 and 1.7 s, ring resonator beside a guide 1.0 and 0.7 s, current crowding in a coil 0.5 and 0.35 s, half-wave dipole antenna 7.1 and 3.0 s (memory 1.0 and 0.7 GB).
- Changed: large systems of equations are solved in 32 bit numbers where that is faster, and the answer is corrected with the equations in 64 bit, so the results stay as accurate. Where the correction does not succeed, the program solves in 64 bit. With the better order, before and now: piezoelectric cube 7.8 and 4.4 s, 1.1 and 0.8 GB; heat flow in a chip on an interposer 1.0 and 0.8 s, 0.57 and 0.41 GB. `precision: double` in the settings of a stationary, eigenfrequency, band structure, mode or frequency study asks for 64 bit, also where the graphics processor would solve; time studies do not have this setting. In a sweep of a 3D wave only the first guess taken from earlier fields stays in 32 bit, and the solution is found from there in 64 bit.
- Changed: small models take about as long as before. The filter of two coplanar resonators takes longer for one frequency, 2.6 s instead of 2.3 s.
- Changed: each frequency of a 3D wave sweep starts from the fields solved before it, and mesh and factors are used again. All frequencies together, one or two solved at once, before and now: coax to rectangular waveguide 145 and 29 s, half-wave dipole 47 and 11 s, coax to round flat guide 65 and 16 s, bow-tie antenna 284 and 89 s, flat guide with a round tube 78 and 38 s, slot antenna 189 and 75 s, curled horn antenna 353 and 137 s.
- Changed: a sweep of a frequency solves several frequencies at once where memory allows. Results kept of other studies count into the memory of the page.
- Fixed: the tapered slot antenna, the two pattern filters and the filter of two coplanar resonators solve some frequencies in full and combine the others from these fields. The combined ones were checked by their reflection and transmission only, and powers and gain could be off. Now each combined field is checked in the equations of its own frequency, and the frequency is solved in full where it does not meet them. Tapered slot antenna at 4.5 GHz: power through the open faces 0.798 W of 1 W sent in, before 0.821 W; largest directivity 7.62 dBi, before 7.58 dBi, and largest realized gain 6.68 dBi, before 6.66 dBi. At 5 GHz: directivity 6.01 dBi, before 6.03 dBi. The corrected sweep of this antenna solves all 19 frequencies and takes 121 s, before 362 s with 17 solved. With 11 close frequencies of the same antenna, the combined ones agree with full solves to 4.2e-7 in reflection and to 4.3e-5 in gain, directivity and power.
- Fixed: an error in the list of modes or frequencies of a line plot, when another result took the place of the one shown.

## 0.3.14 - 2027-01-01

A first visit starts with a short guide through the site, and every page has a help menu and a settings menu.

- New: a short guide on the first visit, in six steps. A welcome says what the site does, with three short silent films; then: open an example, Compute, look at the result, change a value, make a model of your own. A small speech bubble stands near the button or card it speaks of and scrolls away with it. Nothing is blocked: a click elsewhere does its work and moves the guide on, Skip ends it. While a step is in sight, hover texts stay away. Visitors who have settings or models stored here do not get it.
- New: help in the header of every page, also with the key "?": first steps, mouse, touch and keys, links, and "Show the guide again".
- New: settings of the whole app in the header of every page: conditions in the pictures of Play on or off, and a reset of panel sizes, hidden panels and folded sections.
- New: on the examples page, the last row of a section fades into the page where "Expand" has more examples to show. The card under the mouse is clear.
- Changed: on a phone the header shows the mark without the name, to make room for the two buttons.

## 0.3.13 - 2027-01-01

Building a model by hand: choices are greyed only for their own reasons, bodies can go by any of their names, and the solver says what it did in plain words.

- Fixed: the last choice that a shape or a study still needs is no longer refused for what another entry lacks, such as the axis of a cylinder in a model without a study. A choice is refused only for what it breaks itself.
- Fixed: the check before a solve compares the bodies themselves. A body picked under its own name in one list and under the name of its layer in another no longer counts as having no heat capacity or conductivity. For the modes of a waveguide, a name that stands for several bodies is checked body by body.
- Fixed: a parameter with the value 0 takes a slider range. One end typed alone stays, and the line below says that the other is needed. Text that is no number is said too.
- New: the bodies whose elements a view keeps can be chosen as soon as it has a condition, and go with it when the condition is emptied.
- Changed: notes and messages of the solver say what was done in plain words, without names of source files, functions or options of the code. Warnings about the mesh name its settings as the form does.
- Fixed: a very slender solid, such as a beam 400 times as long as thick, was now and then solved on the slower main processor by chance. Results were right either way. Repeated runs of any model could also differ in digits far behind those that count.
- Changed: the same large 3D solid gives exactly the same result every time it is solved on the graphics processor.

## 0.3.12 - 2027-01-01

Building a model by hand: the page warns before a mesh that is too large, and lists, names and messages read as in the model tree.

- New: before the mesh of a 3D model is built, its number of elements is estimated, with every refinement and without what is cut out. Above 3 million the picture takes a size of its own, and Compute asks first: "Compute anyway" goes on. A sweep solves its other points and offers the same for those that are too large. What was allowed stays allowed until the model is changed. A mesh that cannot be built at all is said with its number and the limit. Before, changing a length from mm to um could fill the memory of the page.
- New: a name typed into a selection that fits nothing is in the list of what is missing, and "drop it" takes it away.
- New: settings such as azimuthal orders, angles and the copies of an array say on hover what to type, and the columns of a table can be chosen.
- Changed: physics, studies and couplings have one name everywhere, in menus, forms, the model tree and messages. The name used in a file is shown on hover.
- Changed: messages name the entry and its field, not a place in a file.
- Changed: a surface added to a plot that has one already is the one that is drawn; the other is switched off. One Undo takes both back.
- Changed: a new cut point starts without a place. Before, it had one that was not chosen.
- Changed: a list is shown as it is typed, such as "16 s, 32 s", and a formula with a unit as two fields.
- Changed: a parameter name that exists already is refused while it is typed.
- Fixed: in the list of bodies, faces and edges Enter takes a row for a finer mesh, and Enter again drops it. Before, the new mesh took the keys away from the list, and the second Enter ended the choice.
- Fixed: one number typed for the direction of the camera made the model invalid. The others are now 0.
- Fixed: deleting an extrusion or a turned body also takes the names of its layers and parts out of selections.
- Fixed: the line below the picture about flat bodies that lie in each other names the bodies as the model tree does.

## 0.3.11 - 2027-01-01

The results of all studies of a model stay side by side: compute one after the other, then compare them in plots and tables.

- New: the results of every solved study of the open model stay side by side. Computing one study no longer throws another away: "Compute this study" after a sweep keeps the sweep. A plot opened again shows the field of its own study, and a line plot over two studies draws both. The study is named beside the picture and the table.
- New: after a sweep, plots, tables and evaluations of the study it repeats are shown for the chosen point again, always with the label of that point. Once that study is computed by itself, they show its own results; choosing a point of the sweep shows the point, and "model as written" goes back.
- New: fields of studies that are not shown have a limit in memory that follows the device. Beyond it the fields of the study not used for longest are dropped. Its numbers and tables stay, the plot says that its fields were dropped, and its button computes them again.
- New: a table over several studies also shows the rows of a study whose fields were dropped.
- Changed: an edit of one study marks only that study, and sweeps over it, as out of date. The Sweep tab has that mark too.
- Fixed: after a change of an evaluation (expression, unit, selection, dataset, or a parameter that only evaluations name), a sweep could go on showing values of the old one. Now every value is read again. Where the fields are gone there is no value, and the table and plot say that the study has to be computed again. Undo brings the old values back.
- Fixed: in a table over a sweep with a column for the frequency (or another step), every row showed the frequency of the chosen point. Each row now has its own.
- Fixed: the message of a failed sweep stays when the results of another study are shown.

## 0.3.10 - 2027-01-01

Larger 3D solid models under a steady load or heat are now solved on the graphics processor of your computer: three examples run 1.9 to 2.5 times as fast.

- New: a stationary study of a 3D solid with more than about 10,000 unknowns is solved on the graphics processor. Whole run on one computer (Apple M4 Pro), before and after: hot-arm actuator 1338 and 693 ms, flexure gripper 1049 and 445 ms, folding table 2312 and 917 ms.
- Every answer is checked in 64 bit before it is shown, and a note gives the error to expect. Without a usable graphics processor, or when the check fails, the main processor solves the model as before, and a note says why.

## 0.3.9 - 2027-01-01

A new model with a crystal or a poled ceramic starts with the usual direction of the material, and says it in words.

- Changed: a new model with a poled ceramic or a crystal starts with its usual direction: the polarisation or the c axis through the plate (along z in 3D, along y in a section), silicon as a (100) wafer with <110> along x. Waveguide modes in lithium niobate and lithium tantalate start x-cut, with the c axis along x in the section. Before, a piezoelectric material was poled along x without a word, and its electrodes were at the two ends. They are now on the two large faces. Saved models stay as they are.
- New: the direction stands in words on the start page and in the form of the material, such as "Polarisation along z", with a list to change it. A material of the library chosen later brings its usual direction along.
- Fixed: the words for the direction of a crystal are the ones that are solved, also with a stiffness of your own, with the angles of a piezoelectric coupling, and where studies take the entries of different physics. "Average over all directions" is offered only for a solid that is solved with it. A solid, a field or a coupling added or taken away later keeps the one direction of the material.
- Fixed: the rows of the list of bodies, faces and edges are reached with Tab and the arrow keys; Enter takes or drops one. In the list for a finer mesh Enter takes one only; drop it with a click.
- New: "List with a filter" under "more" beside a selection, and "List" below the picture, open all bodies, faces and edges with a filter; a click on a row takes it or drops it.
- Changed: "show all" beside a name that is not clear opens the whole list. Before, "all 40" added all 40 faces.
- Fixed: a name typed as it is shown, such as "air.bottom#3 in layer port_1", was cut at the blanks.
- New: "Own values" in the list of materials on the start page, for a material that is not in the library.
- New: a material shows the values to fill in before any physics has its body, and in a model that has no study yet.
- Changed: a new average, integral, largest or smallest value starts without a body when there are several. Before, the first body was in it, and another one that was added was averaged along with it. A new edge dataset starts empty in the same way.
- Changed: whatever is greyed says why as soon as the pointer is on it, and on a tap. Where sketches are switched off, the reason says what to delete.
- Changed: another parameter chosen in a sweep brings its own value and unit, not those of the one before.
- Fixed: a name that a face and a line share, typed for a finer mesh, was taken as the line, and Compute stopped later. A finer mesh now takes the face. Where both are possible the field asks, and the entry says which one it is.
- Fixed: a mesh that cannot be built is in the list of what is missing before Compute.
- Fixed: a body is not added twice to a selection, also under another name.
- Fixed: emptying the library field of a material takes the library material away. Before, it stayed without a word.
- Fixed: a single cylinder is solved with a finer mesh on its faces, and with the growth and smallest size of the mesh. Before, Compute left them out.
- Fixed: "same in all directions" for a material value with different components gives a field for the one value.

## 0.3.8 - 2027-01-01

After a sweep, a changed evaluation no longer leaves values of the old one in the table.

- Fixed: when a sweep was shown as "model as written", without one of its points, and the expression, unit or selection of an evaluation was then changed, the table and the sweep tab kept the values of the old evaluation. They are now read again at every point. Where the fields of a point are not in memory, a value that needs them stays empty until the point is shown.

## 0.3.7 - 2027-01-01

Building a model by hand has fewer dead ends: start from an empty model, delete a body together with the places that use it, and see and choose bodies that still lie in each other.

- New: "Empty model" on the start page: the chosen dimension and physics, without an example body, material or values.
- New: deleting a body or another entry that selections use offers "Delete and take it out of 3 selections", one step and one Undo. Where something cannot be taken out, the message names the place as the model tree does.
- New: bodies that lie in each other while a model is being built are all drawn, the part they share is marked, and each can be chosen: a second click takes the one behind. Before, one of them was missing, or there was no picture at all. Names typed for a shape that is not drawn yet are kept.
- New: the list "more" of a selection has the bodies, faces and edges by name, and a shape clicked in the model tree is taken while a selection is being filled.
- New: "7 bodies hidden, show all" in the picture of the geometry and the mesh.
- Changed: a selection keeps the keyboard after Enter, so names can be typed one after the other. While a selection is being filled in the picture, letters no longer hide bodies or change the view.
- Changed: a body that consists of several parts can be taken by its own name; parts that are added later belong to it.
- Fixed: a face of an extruded or turned body chosen for a finer mesh no longer stops Compute.
- Fixed: choosing a symmetry with fewer components for a material value says which ones it leaves out.
- Fixed: a stiffness that is not set no longer stands out as missing when Young's modulus and Poisson's ratio are given.
- Fixed: on a phone, Rename in the menu of a row shows the model tree while the name is typed.

## 0.3.6 - 2027-01-01

In models with more than one study, every table and plot now shows the results of its own study. Before, it could show those of the study solved last.

- Fixed: results of one study no longer stand in for those of another. After a sweep and then a single solve of the same model (or the other way round), a table could show the numbers, and a plot the field, of the study that was solved last. Now a table, plot, evaluation or answer of the agent shows values of its own study only. Where that study has no results it says so and offers to compute it.
- Changed: a single solve is not counted as one point of a sweep, and the shown point of a sweep is not counted as the result of the study it repeats.

## 0.3.5 - 2027-01-01

More of a model can be set by clicking, without typing brackets or braces: doping, crystal axes, values that depend on direction, leaning walls. The camera and the hidden parts of a picture can be saved in the model.

- New: lists in the settings have fields for each entry: doping, absorbing layers, circuit elements, values per region, and crystal axes as three numbers. Even or odd fields at a mirror, dispersion per material, and the number or values of contour lines are choices.
- New: a material value that depends on direction has a small table: choose the symmetry, then type each component and the unit.
- New: "Saved view" in the settings of Geometry, Mesh and each 2D or 3D plot: save the camera, go back to it, type its values, take hidden parts back, or remove it all. "Save the camera" is also in the right-click menu of these rows.
- New: leaning walls and moved levels of an extrusion have fields and a table of positions.
- New: sources and assumptions can point to more places, such as all conditions of a physics or the size of a refinement, and every kind of origin is in the list.
- Changed: a material, condition or plot can have the same name as a layer of an extrusion. Two entries still cannot share a name.
- Fixed: a material value with a component left out is shown as not filled in yet, not as an error about another symmetry.

## 0.3.4 - 2026-12-31

Fields for formulas and results offer a list of names that work there, and the first solve of a new model can be kept as plots and a table with one click. Sources and notes are forms. New example: heat pulses in a superconducting thermometer chip, which is far from the published simulation and says so.

- New model: heat pulses in the superconducting thermometer chip at 20 mK (Carlson et al. 2026). It starts from the chip at rest; 1 pJ of heat then appears in the gold absorber or in the silicon under the sensor. Compared with the simulation in the paper, it misses by far: a hit in the silicon gives about 40 times the signal of an event in the absorber, in the paper about 4 % of it. The cause is not known, and the paper does not state how long an event lasts. A run takes about 40 s.
- New: fields for a result expression have a list of what they can read: the results of each physics with plain words and units, position and time, parameters, functions. The button in the field or Ctrl+Space opens it, and typing narrows it by name or by words such as "stress". It offers only names that have a value on the dataset of the field; before Compute those that the study is sure to give. A parameter with the name of a result is not offered there, because the result would be read or the expression refused.
- New: fields that take a formula offer the parameters with their values, and the functions, in the same way: dimensions, conditions, material values, table cells, sweeps and the parameters themselves.
- New: after the first solve of a study without plots, a row under the picture offers "Keep as plot and table". One click keeps the shown picture as a plot, adds a plot of each other solved physics, and a table of the main numbers with the largest and smallest value of the shown quantity. Over time, frequency or a sweep a line plot comes too where a number exists for each step. A curve that lies exactly on another one is left out of it and stays in the table. Of an eigenvalue study the table has the frequency or effective index of every solved mode and its other values, such as Q, TE share and group index, each under the number of its mode; the size of a mode's field is left out, since it is only normalised; of a band structure it has the lowest and highest frequency of the first six bands. One Undo takes all of it back. The entry also stands in the menus of Plots and Evaluations, and the agent can use it.
- Evaluations that are added after a sweep get their values at its points without a new run. The largest and smallest values of points that are no longer in memory follow when the point is shown.
- The table of an evaluation that stands on a sweep has a row for each point instead of the shown point only.
- Fixed: "Save the quick view" in a 3D model made a 2D plot group; now it makes a 3D one.
- New: sources, assumptions and open points of a model are forms instead of code. One row per entry, a click opens its fields; entries can be added, changed, copied and deleted, each with one Undo. A source leads to the value it belongs to, and web addresses and DOIs are links. "+" and the right-click menu of the three rows in the tree add an entry, also in a model that has none yet.
- The agent can add and change sources, assumptions and open points in one operation each.

## 0.3.3 - 2026-12-31

Shapes are drawn with the mouse in 2D models and sketches, repeated with a count and a step, or imported from points, SVG and DXF. Points and layers are typed in tables, and selected shapes have handles to drag.

- New: the points of an outline, the layers of an extrusion and the points of a band path are tables instead of code. Cells take numbers with units or formulas; Tab and Enter work as in a spreadsheet, and rows copied from a spreadsheet are pasted in one step. The row under the pointer lights up in the picture, and the other way round. Conditions stay on their edges when rows are added, moved or deleted.
- New: outlines, rectangles and circles are drawn in the Geometry view of 2D models and of the sketches of 3D models. Clicks snap to points, edges, axes and a grid; length and angle can be typed at the pointer, also as formulas. Esc leaves without a trace, one Undo takes back one shape. The tools also stand first in the menu of Geometry, and whatever can be made in a model is now in the right-click menu of its row in the tree.
- New: a selected shape has handles. They change a plain value or the parameter behind it; where a formula stands, they are grey and say why. One drag is one Undo, also with a pause in it, and Esc breaks it off.
- New: a shape can be repeated. The shape "array" in the model file takes a shape, a number of copies and a step, each a number or a formula, so a grating with 60 periods in place of 30 is one changed value. It works for 2D shapes, sketches of layers, boxes, cylinders and rows of rows. Materials and conditions can name all copies at once or one of them; when the number shrinks, the check names each selection that points to a copy that is gone.
- New: "Repeat" beside a selected shape makes a row of copies, with fields for count and step and a handle on the step. A selection takes one copy or all of them.
- New: "Import outline" in the geometry takes points, SVG paths, or DXF polylines, circles and closed chains of lines and arcs, pasted or from a file. It asks for the unit, shows the outline before it is taken and lists what was left out. One import takes up to 500 outlines.
- New: a sketch of a 3D model that no layer uses is named in the messages; a click leads to the layers.
- New: 2D electromagnetic waves have the setting "permittivity: low-frequency", as 3D has. A band structure then takes the permittivity of a library material instead of asking for a typed one. Results of existing models are unchanged.
- The agent can change the rows of a table and add a shape with its dimensions in one operation.
- In windows narrower than about 1500 px the buttons for copies and the full body are folded into one button, to make room for drawing.
- A 2D band structure from the start page uses the low-frequency permittivity of the library, so silicon needs no typed value.
- Moving the pointer over the names of a long selection no longer holds up the page: 604 faces took up to 0.19 s for each name, now less than 0.05 s.
- Fixed: in models with many cut faces, such as the transducer whose fingers grow wider, the field of a selection said that valid faces name no part of the geometry, and its names could not be read.
- Fixed: the message about a count that is no whole number showed a stray 1 after the number.
- Fixed: shapes that are not finished no longer empty the picture when many others follow, or when there are two of them. Only they, and shapes made from them, are left out and named.

## 0.3.2 - 2026-12-31

A new model starts on a page with four short steps: space, physics, material and study. Bodies and faces are picked by a click in the picture, and one list names what a model still needs. New example: a superconducting thermometer on a silicon chip at 20 mK.

- New: the Workbench opens with a start page instead of the plate with a hole. Four short steps choose the space (2D, axisymmetric or 3D), the physics with its couplings, the material and the study; "Create model" then opens a complete model with a simple shape, example sizes and conditions. "New" opens the same page; "Copy" beside it makes a copy of the open model.
- New: a material that lacks a value, or has it for another range only, can be chosen for every physics and study. The list beside Compute names each missing value with its unit before the run, and each line leads to the field where it is typed.
- New: bodies, faces and edges for materials, physics, conditions and mesh refinements are chosen by a click in the picture. A new or copied entry asks for them at once; a second click at the same place takes the part behind, a box takes several, and one click on a body can take all its outside faces that no other condition has. The field shows the names, each with a cross, and offers "All", the rest, or the same as another entry. Works with touch.
- New: the picture shows the geometry as soon as a shape has its dimensions, without a mesh size, materials or physics. Shapes that are not finished are left out and named; no message covers the picture any more.
- New: a number beside Compute says how much the chosen study still needs. It opens one list, and each line leads to its field in one click. The list also finds a body without a material, a material the library does not have or only has for a given temperature, a selection that names nothing in the picture, and a solid that nothing holds.
- New model: a superconducting thermometer on a silicon chip at 20 mK (Carlson et al. 2026), compared with the simulation in the paper. Neither the printed joint nor a perfect one matches both heat and temperatures; both cases are shown with their misses.
- The library material of an entry is found by typing its name, formula or usual name instead of from a long list.
- Fields that are not filled in yet are amber instead of red. Red is for what is wrong.
- Choices that cannot work are grey with the reason: options such as plane stress in a 3D model, and shapes that cannot be combined.
- The form of a material shows the values that the physics of the model will need, also before any body is chosen. A new deformation starts with the displacement of the solid.
- The agent can fill a selection with one operation.
- Heat: the heat capacity may depend on the temperature, from the materials library or as a formula, as the conductivity already could. The stored heat is counted exactly also when the heat capacity changes a hundredfold within one time step, as it does close to absolute zero.
- A time study of heat can start from the solution of a steady study of the same model ("startFrom" in its settings) instead of a stated temperature. The steady study is solved first by itself.
- "Save in plot" no longer leaves a false name: in a name with a frequency, time or parameter value the new value takes the place of the old one; a name that tells another mode is replaced. The button then says "Save and rename". One Undo takes back both.
- The horn with curled ridges has thinner cells right above and below its board, 1 mm instead of 3 mm, because its slot is only 0.5 mm wide: the reflection at 4 GHz is -14.2 dB instead of -17.5 dB. A separate, finer run is the measure of its error. The sweep takes up to 1.95 GB of a page, before 1.7 GB. Compared again, the gain agrees within 10 % at all nine frequencies; the reflection does at two, and the cause is stated.
- Where the limit of a temperature difference is absolute, such as 0.5 mK, the table and the accuracy tag show how far off it is in that unit ("off 15.8 mK") instead of a percentage. This is so for the superconducting thermometer; levels, limits and results are unchanged.
- Fixed: a selection with several names of a wrong kind can be repaired one name at a time, and a physics or another entry may have the same name as the model.
- Fixed: "Save in plot" wrote one mode into all curves of a plot that draws several modes, frequencies or times, and kept their old names. Such a plot now keeps its curves, and the button leads to the setting of each curve.

## 0.3.1 - 2026-12-30

Silicon in six lithium niobate models lies as in a usual SOI wafer, which moves most of their frequencies by 1 to 9 %. Rubber with contact solves faster and says why when a setup cannot be solved. Clicks in 3D pictures read the value that is seen.

- New: in a piezoelectric model the solid can list the orientation of a crystal by itself (`crystals`), apart from the orientation that the coupling gives to the others. Before, such a model stopped with a message.
- Silicon in the six models of lithium niobate with silicon lies as in the film of a usual chip, with <110> along the device. Before, its cube axes lay along the edges of the model. The frequencies move by 1 to 9 %, except for the films at 100 GHz, whose peak stays:
  - Bender: bending tones 4 to 5 % higher (4.87 instead of 4.65 MHz), swinging sideways 9 % lower, the free end moves 2.4 % further at 1 V.
  - Transducer on a silicon plate: conductance peak at 1.62 instead of 1.77 GHz; the frequencies of the model and its plots follow.
  - Transducer cell: the wave of the fingers at 5.66 instead of 5.59 GHz, its largest conductance 0.38 instead of 0.51 mS.
  - Silicon strip on fingers: waves 1 to 3 % away; the second wave of the strip now lies above the first of the ridge.
  - Sound into a silicon strip: the share that goes on stays within 0.3 points.
- Rubber now stops with a reason instead of a wrong or misleading result: a study that steps the friction (it was kept constant without a word), a wall that is itself a rubber body, two rubber bodies in one physics, a wall that starts inside the rubber, a bulk modulus below the shear modulus, a cell folded at its corner.
- Rubber ring in a groove: the comparison is finished without levels, because in the other calculation the lid passes through the ring without touching it.
- Folding table: the braces start at the axis of the top bar, 8.65 mm lower than before, as in the original table; the middle sags 16.5 instead of 16.1 mm. The cause of the remaining difference from the other calculation is found: the thin wall of a leg gives way where a low bar meets it, which solid bars with firm joints leave out.
- The file name of a saved animation over a sweep holds the mode, frequency or time that was chosen.
- Fixed: rubber without friction could take minutes, because a round ring turns freely and its contact did not settle. The ring in the groove at 0.05 mm of travel needs about a third of the iterations; forces are the same within 0.1 %.
- Fixed: a click on a 3D picture of a formula, such as the length of a vector, now gives its value at that place. Before, nothing was read.
- Fixed: where a 3D picture shows only slices or surfaces of equal value, a click reads the slice that is seen, not the hidden outside of the body.
- Fixed: small dark dots in slices through bodies with round walls. They were narrow gaps between cells with curved and with straight sides.
- Fixed: on a phone, a line plot or far field with a list of modes or frequencies was wider than the screen.
- Fixed: curves of one quantity at several modes became one curve drawn several times, with the names of the old modes, when another mode was chosen. It is now drawn once.

## 0.3.0 - 2026-12-29

New physics: rubber at large deformation, pressed against rigid walls with friction, with a first model of a ring in a groove. The plots of a model can step through its modes, frequencies and times. Silicon in six models has the stiffness of the crystal.

- New physics: rubber at large deformation in 2D cross-sections (plane strain), pressed against rigid walls, with friction. Law of Mooney and Rivlin, nearly incompressible.
- New model: a rubber ring pressed into a groove by a lid, with the stress in the ring, the pressure on its surface and the force against the travel of the lid.
- A stationary study can follow a path: a parameter takes its values one after the other, and every step starts from the one before.
- New: the list of modes, frequencies or times above a plot also works for the saved plots of a model, in 2D, 3D and for curves along a line. Arrows beside it, or the keys [ and ], go to the previous and the next one. This changes only what is shown; "Go back" returns to the saved one, "Save in plot" keeps the new one.
- New: the settings of plots, datasets and evaluations call this choice Mode, Frequency or Time and list the numbers from 1 with their values, instead of "steps" counted from 0. The model file is unchanged.
- New: a click on the field, the component or the colours of a saved plot opens the setting that holds them, and marks it.
- Silicon follows "What is the Young's Modulus of Silicon?" (Hopcroft, Nix and Kenny 2010): six models now use the stiffness of the crystal, which depends on the direction, instead of an average, and say how the crystal lies: the silicon plate, the channel, the guide on its vibration shield, both beams with holes and the die in the moulded package. Vibration frequencies move by up to 13 %. The materials page has the values of the paper for the usual directions and for polysilicon.
- Three more rebuilt models show how closely they agree with another solver: the folding table, the stretched film with a ring in a tube, whose largest difference has a known cause, and the lithium niobate beam with a cavity. The five models of silicon with the stiffness of the crystal show it again, compared with the stiffness of the other calculation.
- The table of modes counts from 1, like the lists.
- Fixed: three models of lithium niobate with silicon said that the silicon has one stiffness for all directions; they use that of the crystal. Their results are the same.

## 0.2.25 - 2026-12-29

Two new models: a silicon guide that widens, and a thin glass fibre glued to a silicon taper. Six more models show how closely they agree with another solver, and the bow-tie and horn antennas have finer cells. Large driven 3D wave models need less memory.

- New model: a silicon guide that widens from 500 to 600 nm, with the light that goes through as one wave, for five widths of the end.
- New model: a thin glass fibre glued to a silicon taper, with the share of the light that arrives in the silicon, against the width of the tip.
- The bow-tie antenna has finer cells at the strips, the sectors and beside the metal; the comparison with another solver improves: radiated power and largest gain within 10 % at every frequency, the reflection at nine of eleven.
- Star coupler: the cause of the difference to the other calculation is known and stated, weak waves of the metal box that it sends back at the input. The horn with curled ridges is compared again on its finer cells.
- Six more rebuilt models show how closely they agree with another solver: the bent steel strip, the lithium niobate block between rows of blocks, the disk on two tethers, the resonator in a shell under water, the widening silicon guide and the fibre at a silicon taper.
- New: library values that depend on the frequency are read at the frequency of the study, and at each frequency of a wave study with several. For modes they are read at the search frequency, and a note says so. A value stated in the model still wins.
- The horn with curled ridges has finer cells at its feed and two layers of cells in the board: the reflection at 4 GHz is -17.5 dB instead of -19.8 dB.
- Driven 3D waves with the iterative solver need less memory, with the same results: the finer horn takes at most 1.7 GB of a page, also during its sweep; before, one frequency took 2.1 GB.
- Sweeps of large 3D wave models keep one point in memory instead of three; another point is solved again when it is chosen.
- Standing waves in 3D with the iterative solver: thin, flat cells no longer slow it down.
- Fixed: the gain plot of the tapered slot antenna could show the result of its other study; it now says that its own is not solved.
- Fixed: a table column of the tethered silicon guide was always empty; it is gone.

## 0.2.24 - 2026-12-29

Six new models: three resonators of lithium niobate, one of them in a shell under water, a stretched film across an air tube, a folding table and a bent steel strip. Twenty-one models show how closely they agree with another solver. The examples page loads with less than half of the requests.

- New model: a plastic table on steel tubes that sags by 16 mm under 20 kg.
- New model: a stretched plastic film with a steel ring across an air tube, which lets all sound pass at 254 Hz and hardly any at 387 Hz.
- New model: a tapered steel strip bent to an arc, and its ten lowest tones against the bending radius.
- New model: a lithium niobate resonator on a thin link inside an empty silica shell under water, with its sharp resonance near 2.1 GHz.
- New model: a lithium niobate disk between two metal layers, held by two tethers: the current from 4 to 4.35 GHz and the motion at its peaks.
- New model: a lithium niobate block between two rows of four smaller blocks that keep its sound in: four tones between 1.7 and 2.4 GHz and how long they last.
- The examples page loads faster: pictures of the cards come when they are about to be seen, and the browser keeps them until their model changes.
- Twenty-one more rebuilt models show how closely they agree with another solver, quantity by quantity, with the cause where it is known. For the line current in a medium with an index by angle the page says why the other calculation is no reference. The cantilever between two metal films has one quantity more, its quality factor.
- Solids driven at given frequencies: a surface can be under tension (`tension`), as in a stretched film or a drum skin, alone or with air on both sides.
- Solids driven at given frequencies: `stress` in the settings of the solid says which stress fields are kept; without them a sweep of 30 frequencies in 3D needs far less memory.
- Better: when a material of the library lacks a value for the run, the message says why: no temperature, frequency or wavelength is given, the data do not reach that far, or the library does not hold the value.
- Ports for sound in solids: the check of the power also counts voltages and forces, and a port between two bodies, on a face that another port has, or on air alone is refused with the reason. The power of the wave that comes in is given in W/m in 2D, like the results.
- Waves in 3D: models with a small part of high index, such as a silicon guide in glass, are solved in fewer steps; some that stopped without a result now reach one.
- Fixed: a line plot that waits for a study that has not run no longer breaks the page of a model with several such curves.
- Fixed: the stress plot of the lithium niobate bender on silicon was empty.

## 0.2.23 - 2026-12-28

Nineteen new models: transducers and guides for sound in lithium niobate and silicon, a transducer under water, light and sound in graded media, a quantum particle in a complex potential, and two on heat. New in the program: ports for sound in solids, a free equation in the plane, layer stacks bent to an arc, and notes when a condition leaves out part of a side.

- New model: a hot copper rod with seven aluminium plates in still air, and how much heat it loses against the distance of the plates.
- New model: one cell of a silicon nanobeam with elliptical holes: its gap for light against the length of the hole, and the vibrations in which all cells move alike.
- New model: a lithium niobate film on a silicon film between two electrodes, 90 to 105 GHz: the current, and the thickness resonance of the part between the electrodes.
- New model: thirty aluminium fingers with growing distance on a lithium niobate film: a transducer for a wide band, 3.3 to 5.7 GHz.
- New model: a sound wave that goes from a lithium niobate strip into a silicon strip through an overlap of 1 um, with the power in each of the eight waves that leave.
- New model: two lithium niobate blocks of slightly different size, wired side by side to one source.
- New model: a transducer of six fingers on lithium niobate that feeds waves into a silicon plate, with its conductance from 1.5 to 2.2 GHz.
- New model: six rubber letters in a glass plate that is warmed by 20 K, and the stress they put into the glass.
- New model: the levels of a quantum particle in a complex potential, which stay real above a certain power and meet in pairs below it.
- New model: a light beam meets a black strip, and a bright line runs along the middle of its shadow.
- New model: a line current in a medium whose refractive index depends on the direction, with waves squeezed on one side and stretched on the other.
- New model: a sound source in air whose density and speed of sound fall with height, for five strengths of the gradient.
- New model: a lithium niobate ridge on sapphire that guides five waves of sound, with their speed over the wavelength.
- New model: one period of a lithium niobate transducer on a silicon plate, with its waves and its admittance.
- New model: a lithium niobate line beside a shield against sound, with the three waves that cannot leave it.
- New model: a thin lithium niobate plate with metal strips under water: sound clings to it below 0.55 GHz and leaves as two slanted beams above.
- New model: a silicon strip that lies on metal fingers over a lithium niobate ridge and hangs free between them, with its vibrations near 1.6 GHz.
- New model: metal fingers over a lithium niobate ridge on sapphire: the waves that hold to the ridge near 4 GHz, and the voltage they put on the finger.
- New model: a silicon guide held on one side through five blocks that keep its vibrations near 5 GHz in, with the quality factors.
- The material settings and the solver notes say which stiffness a solid uses: that of the crystal, with the directions of its axes in the model, or an average from E and nu.
- The number of cells through a layer can be a parameter or a formula, as long as the result is a whole number.
- Formulas accept a number with its unit as in "0 um - w/2", without brackets. Units down to atto, such as aC and aF.
- Lithium niobate cantilever between two metal films: the loss now sits in the moving mass of the crystal. The end moves 0.35 instead of 0.33 um per volt at the stretching tone, the quality factor is 1680.
- New: Compute tells when a mirror plane, a metal wall, an open side, a port or a repeating side leaves out a stretch of the same flat outer side, with the name to add.
- New: Compute tells when a metal wall chosen by a numbered side name closes the way between two regions of the model.
- Faster: heat flow with a conductivity given as a formula of the temperature.
- New: ports for sound in solids, also piezoelectric. The waves of an end face are computed, leave the model without reflection, and one of them can come in: power and phase of every wave that leaves.
- The bender of lithium niobate on silicon now says that its silicon is a crystal with its cube axes along the beam; the numbers are unchanged.
- New physics: a free equation in the plane with complex coefficients, `-div(c grad u) + a u = E d u`, solved for its levels E.
- Lines that a plot hides are now also hidden in pictures of mirrored results.
- A layer stack can be bent to an arc (`bend` of the extrude feature): a strip drawn flat becomes a piece of a ring, with the width drawn along the arc.
- Open flat side of a fluid beside a solid: `order: 2` returns less of a wave that arrives at a slant, 3 % of its amplitude instead of 17 % at 45 degrees.
- Fixed: in the two models of a silicon carbide microdisk the metal wall below the disk now also covers the foot of the pedestal. No result changes.
- Corrected: modes of a piezoelectric cell whose potential does not repeat, at a wavevector: the free constant of the potential was counted as a mode, so a list could be called incomplete although it was whole, and the search was repeated for nothing. The potential shown has a mean of zero.

## 0.2.22 - 2026-12-28

Seventeen new models: magnets and coils, two antenna and guide transitions, lithium niobate benders, sound in silicon, guided light, and two electric circuits. New in the program: electric circuits over frequency, sound and vibrations that leak into an absorbing region or into a fluid, and media that follow a formula of the position. Twenty-one more models show how closely they agree with another solver.

- New model: a cable between two very small capacitors, with its first four resonances and a peak only 73 Hz wide.
- New model: two resonators joined by a capacitor, which ring at two frequencies instead of one.
- New model: a tapered slot antenna on a circuit board, 2 to 6.5 GHz: reflection over frequency, the field in the plane of the copper at one moment of the period, and the gain over all directions.
- New model: a lithium niobate bender on silicon, with the movement of its free end from 100 Hz to 10 MHz.
- New model: a lithium niobate cantilever between two metal films, with its 20 lowest tones and its answer to a voltage near the stretching tone.
- New model: a round current loop beside a straight line, and their mutual inductance against the radius of the loop.
- New model: six tubes inside each other, in turn permeable and field-expelling, that carry the field of a ring from one end to the other.
- New model: a can of high permeability in three current rings: how much field comes in through its open end, and against the permeability of the metal.
- New model: two disc magnets that attract each other, with the field between them and the force against distance.
- New model: two coils of 1734 turns with a thin permeable disc between them, and their inductances against its permeability.
- New model: sound in an even silicon plate, folded into a small cell, with its bands and four kinds of plate waves.
- New model: an empty round channel in silicon whose wall guides seven waves of sound near 5 GHz.
- New model: one cell of a hanging silicon beam with wavy sides and holes, with its light and its vibrations.
- New model: a flat metal line drawn as a ladder, two rails and 85 rungs in a snake of six turns: how the current divides between the rails, and the resistance against the width of the lines.
- New model: a fan-shaped metal sheet takes the wave out of a metal guide at 100 GHz and hands it to a coplanar line on a chip.
- New model: two lithium niobate ridges cut apart by an open gap, with their two waves and the share of the light in the gap from 30 to 500 nm.
- New model: a glass rod with a thin silicon coat, whose waves go round the rod in whole numbers of periods, against the thickness of the coat.
- Waves in the plane, light and sound: media whose refractive index, or density and speed of sound, follow a formula of the position; a line current as a source of light; a beam that enters through an open side; absorbing layers in the shape of a ring.
- New physics: electric circuits over frequency, with resistors, inductors, capacitors, sources and uniform lines. The drawing shows the voltages.
- Reduced frequency sweeps of 3D waves keep fields up to 400 MB: those that plots and evaluations name, the first, the last and an even choice between them; a note names the frequencies. S and powers are there for every frequency.
- Layer stacks along x or y can have sides that repeat (periodic conditions); before, only stacks along z.
- Level maps of a stack: where a layer gets much wider or narrower in one direction, it now takes more cells along its height instead of being refused, and a note says how many.
- Modes of an open solid or piezoelectric body at a wavevector: an absorbing layer now works together with repeating sides, so a wave that leaks has a frequency, a decay and a Q. New condition `damped-density`: an absorbing region of any shape.
- A solid and the fluid beside it can repeat sideways together, with a wavevector: driven, and as modes with their loss into the fluid, also for piezoelectric solids. New condition `periodic` for `acoustics`.
- Waves in 3D: the magnetic field of standing waves, of periodic cells and of a plane wave on a body, and the electric and magnetic energy density (`We`, `Wm`). An integral of these gives the share of the energy in a part, also in a layer that is far thinner than the rest.
- The permittivity can be read in expressions as `eps_r`, in 3D and in 2D.
- Standing waves in 3D with several materials: the electric field at a material border keeps one value on each side. Before, plots and integrals took the mean of both.
- Slices of standing waves and vibrations get a colour range from what they show. Before, they were one flat colour until a range was set by hand.
- A plot of a standing wave or vibration with a range set by hand shows the values in their unit, also on a mirrored model.
- Plots of a mirrored, revolved or repeated model open with the saved camera of the plot, and a mirrored mode has the same scale as the solved part.
- A page that was open while a new version of the site came out says so when a part of it is no longer there, and a button loads it again. Changes to the model stay.
- Sixteen models are rated against another solver, quantity by quantity. Most quantities lie within 10 %; those of the magnets, the coils, the ladder line and the lithium niobate bender on silicon lie within 1 %. Further off, each with its cause where one is known: reflected power of the silicon guide between metal guides and of the tapered slot antenna, the field across the opening of that antenna, the power far from the band of the coplanar filter, and the pull on the aluminium alone of the silicon combs.
- Five more models are rated against another solver: the plate waves in silicon, the sound along a channel and the wavy silicon beam lie within 1 %, the two circuits within 0.1 %.
- The lithium niobate strips with end electrodes say that no result of the other calculation is there to compare with.
- Fixed: a name used twice, for example by a plot and by a physics, silently removed all results. Compute now stops and names both places.
- Fixed: an evaluation at several points shows every value under the picture, not "not evaluated". More than six points are left to the table.
- Fixed: electrostatics with given potentials only: the potential is found under its name `V`, so the first picture is no longer empty.
- Fixed: a slice of a logarithm or root of a field in a 3D body drew nothing where the field passes below zero between nodes; an expression that cannot be drawn now says why above the picture.

## 0.2.21 - 2026-12-28

Seventeen new models, most of them for microwaves and millimetre waves: closed cavities, coplanar lines and a filter, a silicon guide between metal guides, probe pads and other small capacitances, combs pulled together by a voltage, and a lithium niobate beam that holds light and vibration. New in the engine: ports for coplanar lines, the force of a static field on a body, permanent magnets, crystals in any direction and repeating sides in electrostatics.

- New model: a microwave band-pass filter of two quarter-wave coplanar resonators on silicon in a metal box, 11.5 mm long with gaps of 4 um.
- New model: a wave goes from a metal guide through a silicon tip into a silicon guide on thin side arms, and back into a metal guide, 80 to 110 GHz.
- New model: one cell of a silicon guide for millimeter waves on thin side arms, with its bands along the guide.
- New model: a flat microwave cavity with a silicon plate and a chip that carries two metal pads, with its waves and the capacitance between the pads.
- New model: a metal-coated silicon block that rings above 100 GHz and is held by four thin tethers, which its waves cannot enter.
- New model: a microwave cavity made with a drill only, from two rows of blind holes that overlap in one block of metal.
- New model: a loop-gap resonator, a slotted metal tube in a can, that keeps a quarter of its electric energy in the slot.
- New model: a quarter-wave coaxial cavity whose frequency a thin dielectric rod lowers, with the frequency over the depth of the rod.
- New model: the standing waves of an empty box of the size of a microwave oven, 25 of them near 2.4 GHz.
- New model: two probe pads side by side on silicon, with the capacitance between them against their distance.
- New model: two small pads that hang 3 um above a silicon chip; the chip carries the field from one to the other and triples their stray capacitance.
- New model: the bare pin of a coax connector in front of two pads, with the capacitance against the distance.
- New model: three lithium niobate strips of which only the ends of the outer two carry electrodes, with the field that reaches the middle of the one between them.
- New model: two silicon combs with aluminium on top, and the force with which a voltage pulls their fingers together.
- New model: a hanging lithium niobate beam of seven cells that get shorter towards the middle, with one wave of light and one vibration held there. Half the beam is solved, the pictures show all of it.
- New model: a coplanar line between two ports that span both of its gaps, with the reflection against the impedance of the ports.
- New model: the open end of a coaxial line with a longer pin, a capacitor at 1 GHz and an antenna that sends out almost half of the power at 40 GHz.
- Lumped ports for coplanar lines: one port can span the two gaps on both sides of a strip (setting `gaps: 2`), with one voltage and the sum of the two currents.
- A lumped port whose faces lie apart along its voltage is now refused, with the setting that makes it a port of two gaps.
- Capacitances can be shown and typed in femtofarad (fF).
- Vibrations of half a piezoelectric body are solved without an electrode too. The potential is held only where a constant is free.
- Force of a magnetic or electric field on a body, as a condition that only adds a result: in the plane per metre, along the axis of round models, and in 3D for electric fields. Checked against closed forms and against the change of energy with a small shift.
- Electrostatics: a crystal with two permittivities may lie in any direction in 3D bodies too; before, in 2D sections only.
- Electrostatics: the potential can repeat between two opposite sides, so that one cell stands for an endless row, in 2D sections and in 3D. The force on a body counts across such a side.
- Permanent magnets: a condition with remanence and direction, for flat and round models, together with the permeability of the material. Checked against closed forms and against a current sheet with the same effect.
- Eight new microwave models are rated against another solver, quantity by quantity. Two quantities are further off than 10 %: the reflection of the coplanar line, where the other calculation has one cell across the gaps, and the power that the open coaxial end does not reflect, where its open wall stands too close. All others lie within 10 %.
- Fixed: the turned copy of half a body shows x and y components, and moves the right way for waves that change sign with the half turn.
- Fixed: the inductance matrix of round coils is also given when one of the coils carries no current.

## 0.2.20 - 2026-12-28

Six new models: a heated lithium niobate plate on thin tethers, aluminium strips on sapphire, a lithium niobate drum, a beam with a crystal turned over in half of each period, a gripper cut from one sheet, and a sapphire lens for sound in water. Half a body can now stand for the whole when a half turn maps it onto itself, and the material library has values for sapphire and the heat capacity of lithium niobate.

- New model: a sapphire lens that focuses sound of 100 MHz in water to a spot 7 um wide.
- New model: a gripper cut from one acrylic sheet, whose thin necks bend instead of hinges: a pull of 1 N on the ring closes the jaws by 0.8 mm.
- New model: a lithium niobate beam whose crystal is turned over in half of every period, against the same beam of one crystal.
- New model: a lithium niobate drum, 4 um wide and 100 nm thick, whose tones the piezoelectric effect raises and whose threefold crystal splits one pair of tones.
- New model: aluminium strips on sapphire that a force pushes up and down in turn, with the motion from 4.5 to 6 GHz and the two waves that the strips hold at the surface.
- New model: a lithium niobate plate on two thin tethers that one microwatt warms by 37 K, in steady state and after a heat pulse.
- The six new models are rated against another solver, quantity by quantity. Two quantities of the heat pulse are further off than 10 %, because the other calculation took large time steps; all others lie within 10 %.
- Materials: heat capacity of lithium niobate, density of sapphire and its full elastic stiffness with the sign of C14 explained, each with source and place.
- Light in a closed box may hold a crystal with two refractive indices, turned in any direction. Before, this worked in periodic cells only.
- Half a body can stand for the whole when a half turn maps the body onto itself, for light and for vibrations with or without the piezoelectric effect: the periodic condition with m = 0 or 1 on the cut through the axis. An array of two copies draws the whole.
- Piezoelectric bodies without any electrode can now be solved for their free vibrations; until now this was refused.

## 0.2.19 - 2026-12-28

Models with many frequencies, times or modes need less memory on the page once they are solved: 1.4 to 1.7 GB instead of 2.3 to 2.5 GB for the lithium niobate film over 64 frequencies. Slices are also drawn on mirrored, repeated and revolved bodies.

- Models with many frequencies, times or modes need much less memory on the page once they are solved: a plot takes only the fields it shows, not a second copy of the whole solution.
- Slices are drawn on mirrored, repeated and revolved bodies too, and move with the field.
- Fixed: a plot of a table over a sweep showed a single point after the study was solved once. It now says that the sweep is not solved, with the button that solves it.
- Finer cells for the slanted, coated guide end: the power that leaves at the right and the top is now 2 % below its value with ever smaller cells, before 4 %.
- The slanted guide end is rated again on its finer cells; the reason for the quantity that is still further off now names the cells inside the guide.
- The cell of a lithium niobate beam with its bands of light and of vibrations is rated against another solver, quantity by quantity.
- The lithium niobate beam with light and vibrations has a second sweep: the two lowest light waves at the edge of the zone for five periods of the cell, with the gap between them that makes a mirror along a beam.

## 0.2.18 - 2026-12-28

Seven new models: a chaotic microwave billiard, two unlike silicon guides that exchange light, a flat microwave guide crossed by a tube, a coaxial line into a round flat guide, a slanted and coated guide end, three wires in a tube, and one cell of a lithium niobate beam with its bands of light and of vibrations. Examples with a sweep now open at the values that the model states.

- New model: section of three parallel wires in a metal tube at 1 THz, with the three waves on the wires and seven waves of the tube.
- New model: the slanted, coated end of an optical guide, with the light that comes back against the thickness of the coating.
- New model: one cell of a hanging lithium niobate beam with wavy sides, elliptical holes and leaning walls, solved twice: bands of light with the light line, and 16 bands of its vibrations with the piezoelectric effect.
- New model: a flat microwave guide crossed by a round tube in which waves of this frequency cannot travel; the crossing still returns 45 % of the power.
- New model: a coaxial line that feeds a flat round guide through a pin with two steps, with the power sent back from 90 to 110 GHz.
- New model: a chaotic microwave billiard, a flat metal box in the shape of a triangle with a round cut. Its 300 lowest modes keep apart from each other as the levels of random matrices do.
- New model: two silicon guides of different width that exchange light at one width of the narrow one, with the index and the share of the power over the width.
- The six new models that were rebuilt from earlier calculations (chaotic billiard, two unlike silicon guides, crossed guides, coaxial feed, slanted guide end, three wires) are rated against another solver, quantity by quantity.
- 13 examples with a sweep open with the picture at the values that the model states. Before, the first Compute solved the whole sweep and showed its last point, such as a guide on a slab of 0.7 um in a model of 0.1 um. The sweep is a study of its own to press.
- Three examples whose title names a curve open with that curve: the reflection spectrum of the Bragg mirror, the bend loss of the silicon wire over the radius, and the current of the silicon diode over the bias.
- New plot "Mode Spacings": histogram of the distances between neighbouring frequencies of an eigen study, next to the curves for independent levels and for random matrices.
- Searches for more than 100 modes take less time.
- Fixed: the two curves of bend loss over the radius in the silicon wire bend showed a single point; they now show the whole sweep.
- Fixed: the first picture of the coil with current crowding is named "100 kHz" and now shows 100 kHz; it showed 1000 kHz, the last point of the sweep.

## 0.2.17 - 2026-12-28

Plots now grow while a study over frequency solves, point by point, and every line plot can be zoomed. The first Compute of an example opens the plot shown on its card, and the model tree marks the plot in view.

- Studies at several frequencies or angles show their line plot while they solve, with a point for each frequency as soon as it is done. A field in view comes back when the run is over. The Convergence tab has a point for each direct solve: the relative residual after it.
- The axes of a plot follow its points while they come in. Convergence plots zoom in on the values; a threshold far outside of them is an arrow at the edge.
- Zoom in every line plot, as on the Materials page: drag a box or along one axis, wheel over an axis, two fingers on a phone; double click shows all. While a study solves, a part you chose stays as new points come in.
- Line plots over frequency have their axis in kHz, MHz, GHz or THz.
- Fixed: a crystal solved with its full stiffness no longer gets a note that Young's modulus and Poisson's ratio are missing.
- The first Compute opens the plot shown on the card of the example, with the same study, step, view and parts. A plot or study picked before, and a plot named by a link, still win.
- The model tree selects the plot that a solve brings into view, opens the rows above it and scrolls to it. A row picked during the run stays, and nothing changes while you type.
- Six examples got the picture of their card as a saved plot, such as the temperature across a heated wire and the potential along a pn junction.

## 0.2.16 - 2026-12-28

Models rebuilt from earlier calculations now show how well they agree with another solver, quantity by quantity. The thermal plate in Play takes a heater on each of its four edges. The solvers for bands of light and of piezoelectric cells take turned crystals and cells without charge on their sides.

- 33 models that were rebuilt from earlier calculations are now rated against another solver. The library shows for each compared quantity whether it lies within 0.1 %, 1 % or 10 % or is further off, and how many of its points lie in each level. The values of the other solver are not published. Quantities that are further off state the cause where it is known. These models now have the example type "Another solver" instead of "No reference"; a rebuilt model whose comparison is not finished says so.
- Play, thermal plate: an optional heater on each of the four edges, each with its own temperature, start and length. A part of every edge next to each corner (5 %) stays free, so two heaters never meet. Links made before still open; a heated part that came nearer than 5 % to a corner now ends there.
- Fixed: dragging a handle that sets two values at once (the marked point or the start of a heater) is one step for Undo, not one for every position on the way.
- Bands of light in crystals with two refractive indices, such as lithium niobate, in 3D periodic cells: the crystal can be turned in any direction.
- Sloped walls: elliptical holes can lean, and a wall can run between an outline and the same outline scaled in x and y.
- Periodic piezoelectric cells: a choice to let only the motion repeat, with no charge on the sides of the cell.
- 3D waves of light: a mesh cell that a curved side turns over now stops the run with its place; before, it went unseen. No published model has such a cell.

## 0.2.15 - 2026-12-28

Three new models: two planar microwave filters, one of square pixels and one with rounded outlines, and a lithium niobate plate in water that turns sound into a voltage. New in the solvers: solids in a fluid at given frequencies, and frequency sweeps from a few full solutions. Sketches can take a pattern of pixels.

- New model: a lithium niobate plate of 1 um in water that a sound wave hits; the voltage between its two strips, its motion and the scattered sound from 2.2 to 2.6 GHz.
- Two models of a planar microwave filter with two ports, 10 to 30 GHz: a metal pattern of 16 x 16 pixels, and one with rounded outlines. Each has reflection and transmission over frequency and the field at one frequency.
- Vibration at given frequencies of a solid in a fluid, with or without the piezoelectric effect, in 2D and 3D: all fields in one solve, a plane sound wave as drive, electrodes that are open or connected, absorbing layers or, in 3D, an open sphere around the fluid, and the power that leaves. Checked against a plate between two half spaces of water, spheres in a sound wave and reciprocity.
- New sketch part "pixels": a pattern drawn as rows of 0 and 1, with a rule for pixels that touch only at a corner: joined through the point, bridged, or cut apart.
- Frequency sweep of driven 3D waves from a few full solutions (setting "sweep: reduced"): in the two filters 6 to 8 of 41 frequencies are solved, the others are combined from them and checked. For models with lumped ports, walls and simple open faces. The setting "sweepFields: false" keeps S parameters and powers of a list of frequencies without the fields, which saves memory.

## 0.2.14 - 2026-12-28

Corrects field pictures of driven 3D waves that were wrong in 0.2.13: the microstrip pair to waveguide, the slot antenna, the curled horn and the star coupler. Five new models: a silicon photonic crystal beam, two lithium niobate films that block vibration, a film resonator, and an optical fibre with a weight against vibration. New in the solvers: bands of light in 3D periodic cells, bands of piezoelectric cells, and sloped side walls.

- New model: one cell of a silicon photonic crystal beam for millimetre waves, with its band diagram, the light line and two of its waves.
- Two models: a row and a grid of lithium niobate blocks on thin links with sloped walls, each with a frequency range in which no wave travels through the film.
- A model of a lithium niobate film resonator: two electrodes hang above a free film and drive its thickness vibration at 6.58 GHz, with admittance and motion over frequency.
- A model of an optical fibre with a silica weight that keeps vibration away: at 1 kHz 3 to 4 % of the power of a bending wave passes; near 6.5 kHz the weight itself bends and lets the wave through.
- Bands and modes of electromagnetic waves in 3D periodic cells: one to three pairs of sides carry the phase of the wavevector, the other sides are electric or magnetic walls. The search counts the modes below its last frequency, so that a missing one is reported. Materials without loss only.
- Sloped side walls by angle: in a layer stack, any wall of a part can lean by its own angle, as etched walls do. The sketch gives the outline at the top or at the bottom of the layer.
- Bands of piezoelectric cells: the band study now also solves a solid and the electric field in and around it together, in 2D and 3D. Large 3D cells need much less time per wavevector than the study of a single one.
- Vibration of very soft bodies, such as a thin fibre at 1 kHz, driven at given frequencies: the solve is no longer refused because of rounding; a note gives the error of the displacement.
- Direct and iterative solvers need less memory, with the same numbers: the page of the horn with curled ridges takes 1.7 GB at its peak instead of 2.0 GB.
- Fixed: maps of driven 3D waves showed values at the wrong corners of the mesh cells since 0.2.13. For the electric field this concerned models with two materials: the pictures of the microstrip pair to waveguide, the slot antenna, the curled horn and the star coupler. For the magnetic field it concerned the maps of all driven 3D models that have them. S-parameters, impedances, gain and radar cross sections were right. The power shares of the star coupler change by less than 0.000001.
- Fixed: pictures of the potential of piezoelectric bodies painted the metal, where no potential is solved, in the top colour after Compute with the first study. Seen in the lithium niobate plate cells and transducers.

## 0.2.13 - 2026-12-28

Seven new models: four antennas and wave parts in 3D, the radar echo of a pickup truck, and two lithium niobate parts that bend under a voltage. Searches for modes and the voltage steps of semiconductors now show their convergence while they run. Every solved physics of a model has a saved plot, except where the plot would show nothing.

- Five models: a slot antenna fed by a microstrip, a bow-tie antenna fed by a pair of strips, a horn with curled ridges on a circuit board, a star coupler of silicon for 100 GHz, and the radar echo of a pickup truck made of flat plates.
- Two models: a folded lithium niobate bender, 20 arms in series that move its end by 56 nm at 1 V, and a small lithium niobate mirror that two folded benders tilt.
- Convergence of mode searches: vibration, cavity and waveguide modes and bands now draw one curve per mode while they are searched, down to the tolerance, against the number of vectors tried. Beyond 12 modes the others share a curve.
- Convergence of semiconductor models: the voltage steps on the way to the bias, with a cross where one failed and was halved, and the search for start values.
- Convergence plots end at their last point once the run is over. "Not reached" is in the legend only when it happened, and its cross is white, unlike any curve.
- New saved plots for solved physics that had none, in 28 models: the electric potential beside the motion of piezoelectric bodies, the temperature behind the light of heated guides, further modes, and direct against alternating current.
- Models with a plane wave open on the total field at one moment, then show the scattered field and the size. Their maps leave out the absorbing layer, where the field has no meaning.
- Lumped ports can cover a part of a face, given by its corners, for feeds with sloping sides between strips of different width.
- Layered 3D bodies can be stacked along x or y, so that the drawing is the side view of the body.
- Leaning walls in layered 3D bodies: the levels between layers can be shifted and tilted, for pyramids, tapers and bodies made of flat plates.
- 3D waves: a warning when the cells of neighbouring layers differ much in height, with what to change, and one when a material ends inside the absorbing layer.
- Preview pictures on the example cards drawn again where the drawing had changed.
- Fixed: the first view of a model after Compute follows its first plot, also when that shows the size of a movement. The lithium niobate block with two strips opened on the electric potential instead of its motion.
- Fixed: a search for modes that ended above its tolerance did not always say so. Resonances with an absorbing layer, bands, port modes and slender solids now have a note. The searches behind the spread of Q go on longer when they are not done; of the example models this concerns one, the dielectric ring in air, whose frequencies and Q stay the same.

## 0.2.12 - 2026-12-28

A click on a large picture of the examples page and one press on Compute now lead to exactly that picture. The Play views explain what they model and let you choose edge conditions and shapes freely. Slices through 3D fields are smooth, and stress at a boundary between two materials shows its real value on both sides.

- Examples page: a click on one of the large pictures and one press on Compute now lead to that picture in the workbench: the same study, field, bodies, view and colours, and it moves as the picture does. Each large picture is a saved plot of its model with a plain name.
- A study that solves several physics shows its solver steps in the model tree, such as optical modes, mechanical modes and coupling rates of the GaAs microdisk. Each step opens its own settings, and the progress list has the same names.
- New saved plots: the mechanical breathing mode of the GaAs microdisk and its light on the whole disk, the potential of the lithium niobate block, the current in the hot-arm actuator, the temperature under the dies of the package, and coil, egg, disk cavity and beam as whole bodies.
- On a phone the picture opens by itself once a solve is done.
- Animation: "Turn the view" swings the camera around any 3D picture. A link remembers what was playing.
- 3D plots of a revolved cross-section can keep a camera and show only some of the bodies.
- Play views: an "i" beside the title says what is modelled: sizes, every boundary condition with its present value, material, where the main number is read and what it is compared with. A condition under the pointer is marked in flat models. The conditions also stand beside their edges and can be switched off.
- Heat-spreading plate: each edge can be held at a temperature, cooled by air or insulated, and a part of the bottom edge can be heated on its own, with both ends draggable. The heat through every edge is listed. Six settings to start from.
- Cylindrical cavity: radius and height change independently. Modes have their names, the chosen one is followed when their order changes, and a chart shows all of them over the height. The full section is drawn.
- Plate with a hole: elliptical holes and a second load. Helmholtz coil: free distance, unequal or opposite currents, and the field along the axis as a curve. Room: named modes. Rib waveguide: free width, height and wavelength.
- Play views: plain names for settings, fields and results; the main number stands in the side panel and no longer covers the picture. A reference is shown only while it holds for the present settings.
- Slices and isosurfaces of 3D fields follow the solution inside each cell, instead of going straight from corner to corner. Facets and star shapes are gone; creases that remain between cells belong to the mesh. The same holds for moving surfaces and for cut planes of datasets. "Smoothing r" in the colour settings now also acts in 3D, and "Raw values" shows the undivided cells.
- Fixed: at the boundary between two materials, a stress or another value that jumps kept only the mean of both sides on 3D surfaces and slices. Both sides are now drawn with their own value, so the colour range of such plots can change.
- Mode plots whose colour is a vector length written out, such as sqrt(u.x^2 + u.y^2 + u.z^2), can play one period, as the first choice of the animation bar. The colour follows the instant and is zero at the neutral position.
- Fixed: a line plot opened before the first Compute of a study stays in view when the study is solved. The field took its place.

## 0.2.11 - 2026-12-28

While a solve iterates, the graphics panel now shows how it converges, and a finished study can be solved again on finer meshes to see how far its values are settled. Three new models show waves in rows and rings of springy arms. Lists of vibration and waveguide modes are now checked for missing modes.

- Convergence: the graphics panel shows the error against the iteration of nonlinear and iterative solves while they run, then the result. A result curve that grows with a sweep, such as S parameters over frequency, comes to the front with its first point. The convergence plot stays in a tab of that panel, with the tolerance and a mark where it was not reached, and the time steps of a time study. The points can be saved as a table.
- Mesh convergence, in the same tab under Mesh: solve a finished study again on finer meshes and see how any of its values settles, against element size or unknowns, with the order, the extrapolated value and the error that is left, or the reason why there is none. Memory and time are estimated before the start; meshes that need more than 2 GB are left out.
- Fixed: a value whose change grows as the mesh gets finer no longer gets an order of convergence and an extrapolated value; the reason is given instead.
- Three models: two wave machines for 3D printing, with arms on a thin spine and with upright springy arms, and a ring of 24 springy arms.
- A body that repeats around an axis can be solved as one sector, with the number of waves around the ring. The 3D view draws all sectors, also while they move.
- Fixed: a list of vibration or waveguide modes could lack a mode when others had nearly the same frequency or index, for example in soft periodic bodies, square guides or two equal guides. The next mode then stood in its place, so a band or mode number could be wrong.
- Lists of modes of solids, closed cavities and guides without losses are now checked by an independent count. Where it fails or cannot be made, the graphics view and the table of modes say that a mode may be missing. Guides with losses have no such count; a second search checks them.
- Mode searches with this complete count take longer, most of all for large models.
- Fixed: square guides with losses could stop with an error.
- Fixed: on coarse meshes, a solid with fluid could list a mode that is none or a wrong frequency. A mode that does not satisfy the equations is no longer accepted: the search is repeated, and the list is marked if that does not help.
- Fixed: thick loose bodies between closed fluids were refused as too slender.
- Sweeps of large models need less memory: as many points at once as fit, by the size of the mesh.
- Views of a cell drawn as several copies aim at the middle of all copies.
- The z component of a vector can be drawn on all copies of a sector.

## 0.2.10 - 2026-12-27

A new examples page with moving pictures of solved models, and models built from scratch in the browser. New physics: driven electromagnetic waves in 3D with ports and far field, and transducers for surface and plate waves on lithium niobate. Long solves now say how much time is left.

- Examples page: a banner with three coupled models, moving pictures of their fields and their main results, and meshes of other models drawn as fine lines behind it. In every other section one model stands large beside the cards, with its numbers and facts. The sections have large icons.
- Every study has its own Compute button, in the model tree and in its settings. Fixed: a study chosen in the model tree was not the one that Compute solved, and the settings of a study said "solved" when another one was.
- Model Builder and Settings: one button opens everything, and closes everything once all is open.
- Time left: a sweep says how long it still takes from its second finished point on, and so does one solve over several frequencies, directions, wavevectors or time steps. It is shown in the Progress tab and beside "computing". A range means that the steps differ much; solves without countable steps show nothing.
- Driven electromagnetic waves in 3D: frequency study with ports (rectangular, coaxial, computed on the section, lumped), S-parameters also for a stated impedance, losses, absorbing layers, incident plane waves, and the far field with directivity, gain and radar cross section.
- Three models: a coaxial line and a microstrip pair, each to a WR-10 waveguide, and a half-wave dipole.
- 3D bodies turned about an axis from a sketch.
- Models of 3D waves open on one frequency, with a picture of the field. The sweep is chosen in the list of studies, which states its time, and opens on its curve.
- The check of a model says when a part of a layer sketch is used up by a difference.
- Ports inside an absorbing layer of a 3D wave model are refused. A computed port that ends in the field of its line is named, with the size of the error.
- Curves of evaluated values carry their label in the legend; a long one is shortened, the whole text shows on hover.
- New model: choose the space, the physics, the couplings and the study, and start from there. No size, material or value is filled in; what is missing is listed. Also a copy of the open model, or a model file from the computer.
- Your models are kept in this browser after every change and are listed under Yours in the model picker, with download, rename and delete. They are not sent anywhere. A dot on the download button says that there is no file of the newest state yet.
- A link to a model of your own holds the whole model.
- Parameters are one table: name, value or formula, unit, slider, text and range. Enter in the last row goes on to the next one.
- Materials have a form for the library material and for own values, each with where it comes from. It lists the values that the physics on the material reads.
- Model tree: every block of a model has its row, also while it is empty. Parameters, couplings, mesh size and refinements, and studies are added, copied, renamed and deleted there. A new name of a parameter follows into every formula.
- Entries move up and down in their list. Shapes and boundary conditions can be switched off: they stay in the model and are left out of the geometry and the solve.
- An unfinished entry stays in the model. The geometry is drawn without it, and a solve that needs it stops and lists what is missing.
- A study that solves two physics without the coupling that could join them says so.
- Vectors have one box per component, lists take plain text such as 1, 2, 5 GHz, and a formula in any of them is kept.
- Fixed: the view kept the former picture when a new geometry could not be drawn, and did not follow a new shape of another size.
- Fixed: a sweep over several values was reported as one point; new evaluations in models with several physics had a wrong name.
- A model that was deleted in another tab stays open where it is still shown, says so and can be kept again.
- A second link to a model, pasted into the same tab, opens. Changes that are saved nowhere are asked about first.
- Messages name what is switched off in the solved study.
- A reload keeps text typed in the YAML tab and changes of an example.
- Length and other boxes take a bare number in the unit they state, and a single point such as [1 mm, 2 mm].
- A name in a selection that fits nothing is answered with the names that do. Unions, differences, studies and couplings list what they can use.
- A new plot or evaluation takes the solution by itself.
- Parameters show where their value comes from, and the source can be stated there.
- Another value for a parameter or an own material value asks for its origin again instead of keeping the former source.
- Each plane of a mirror has boxes of its own for point and normal.
- Fixed: stating a source or a text marked the result as out of date.
- Piezoelectric solids: sides of a cell that repeat, with a wavevector; absorbing layers; terminals with a phase; stress of a driven solid.
- Four models on lithium niobate: a surface wave cell with two strips, plate wave cells with two and four phases, and a transducer that sends surface waves one way.
- A transducer for plate waves: sixteen strips on a narrow lithium niobate plate, in 3D, send a wave to one side. Animate shows it run.
- Thin 3D slices: a pair of repeating ends can hold everything uniform between them. All three displacements stay, for 4/3 of the unknowns of a 2D model. The one-way transducer uses it, with its motion along the strips. Loads, supports and electrodes that change through the slice are refused before the run.
- Every driven run with absorbing layers in a solid checks how far the result depends on them. A note says at which frequencies, and by how much.
- Stress of a driven solid can be limited to chosen components, which saves memory in 3D.
- Accuracy: values in dB are compared as the power they stand for, and a measured value smaller than its own uncertainty has no level. The table and the card say so.
- Accuracy: a result compared twice counts once, and a zero that a model assumes has no accuracy. In the table of the open model the error of a temperature counts from its surroundings, as on the card.
- The two thin nitride strips are checked with a second independent method.
- Fixed: a 3D plot of a stress at one moment of a vibration was drawn on the shape of another moment, also on mirrored bodies. Mirrored and revolved bodies now keep the deformation scale that the plot states.
- Fixed: the animation of a vibration mode began where the previous animation had ended. It now begins at the still picture.

## 0.2.9 - 2026-12-27

Accuracy at a glance: every compared example shows how close it is to its reference, in four colours. Results can be repeated, revolved or mirrored to the whole body and then cut, plotted and evaluated.

- Every compared model shows how accurate it is: how many of its values are within 0.1 % (green), 1 % (yellow) and 10 % (orange) of the reference, and by how much the others are off (red). The hover card lists the simulated value, the reference and the error; the "i" beside the filters states the rule.
- More models are compared: with formulas, exact solutions and published values. A model that is not says why.
- The library filter for the result is now a filter for the accuracy, by the worst value of a model.
- Result datasets build on each other: an array, a mirror or a revolution, then cut planes, cut lines, points, plots and evaluations on the whole body.
- One click for what usually goes together: repeat periodic cells, revolve an axisymmetric section, mirror to the full body. A second click takes it away again.
- Cut planes through 3D and revolved bodies are drawn, and results say whose values they show where a cut lies on the border of two materials.
- Copies that would overlap are refused, also where curved bodies overlap by a thin strip. If the mesh is too coarse to tell overlap from touching, a note says so.
- A revolved model with a region of interest, such as the Helmholtz coil, is framed and coloured there, not at its air box.
- The bar of a running animation takes one line, also on small screens.
- 3D models are framed below the toolbar and the animation bar, so that nothing covers them in low windows.
- Cut planes through strongly curved 3D cells are about nine times faster; a revolved body with a very fine section appears in about 2 s.
- Three models show it: the field along five glass wedges, a cut beside the axis of an egg, a wave along five beam cells.

## 0.2.8 - 2026-12-27

A clearer interface: one colour per meaning, a toolbar whose controls stay in place, and a menu on every row of the model tree. Shapes are drawn undeformed unless a plot asks for the bend.

- New colours, each with one meaning: blue for what is selected, green for compute and solved, red for errors, beige for attention, aqua for running, yellow for what is picked in the view.
- The toolbar above the view keeps every control at the same place in all modes, before and after a solve. What does not apply is grey and says why. Icons replace words; the name appears after one second, or at once with the keyboard.
- Model tree: the add button stands right after the name. Every row has a menu with the same entries, by right click, the "..." button, Shift+F10 or a long press. New in it: copy a part of the model as YAML.
- Play has a list of all its views in the header.
- Selected faces and edges are yellow between dark lines, visible on every field.
- 3D plots and meshes are drawn undeformed unless the plot asks for the bent shape; vibration and warpage plots of the library do.
- The automatic deformation is smaller where it was too strong: at most 10 % of the moving body, at every moment of a vibration. The animation of a driven vibration starts from the shape in the still picture.
- Band diagrams, S-parameters and far fields stand beside or above the picture instead of on it, also on phones.
- Outlines and mesh lines follow curved shapes.
- Revolve is offered for more results of axisymmetric models, and keeps jumps between materials sharp.
- Axis labels are shorter and no longer cut off or drawn over the model.
- Eigenmodes keep their sign from one solve to the next on the same mesh.
- Fixed: some modes scaled to 1 showed very large numbers on the colour bar; rounding noise now reads 0.

## 0.2.7 - 2026-12-27

Repair of an error page that could lose a model being edited.

- Fixed: adding a material, a physics or a dataset while its folder was selected, or undoing a deletion there, ended in an error page and lost the model.

## 0.2.6 - 2026-12-27

More for 2D waves: ports driven together, several directions of a plane wave in one study, and two new models.

- 2D waves: ports driven together, each with its power and phase; one study over several directions of a plane wave; scattering through an absorbing circle, with its accuracy stated.
- Two models: a silicon splitter used in both directions, and two thin wires under a glass disc.
- Ports beside absorbing layers drive and count guided waves only. A guide without a guided wave is refused in a clear message.
- Fixed: two copies of one curved side could leave a very thin mesh cell at their common corner.

## 0.2.5 - 2026-12-27

A new 3D viewer: select and hide parts, cut meshes open, save views, and draw slices, isosurfaces and arrows.

- Viewer: select bodies, faces, edges and points, one by one or with a box; hide them, show only them, or keep the rest as an outline; a list of all entities.
- Meshes can be cut open by whole elements, along an axis or by a condition.
- Views are saved with a picture of the model and travel with a shared link. Five library models open with such a view.
- 3D plots draw slices, isosurfaces and arrows, also on copies of a periodic cell, and the outline of the undeformed shape.
- Radiation patterns in 3D from a table over two angles.
- Grid, parallel projection, section and saved camera of 3D views are in one menu.
- Fixed: animated vibration modes in 3D, coloured by magnitude, bent to one side only; they now swing to both sides.

## 0.2.4 - 2026-12-27

Results that move and repeat: periodic cells side by side, animations of waves and sweeps, axisymmetric results as 3D bodies, and GIF export.

- Periodic results can be drawn as several cells side by side, in 2D and 3D, each with the phase of the wave that was solved.
- Animation: oscillation of any field driven at a frequency, solved steps, wave vectors of a band, points of a sweep, and a load raised from zero.
- Axisymmetric results can be revolved with a quarter cut out, also while they move.
- One loop of an animation can be saved as a GIF.

## 0.2.3 - 2026-12-27

Examples compared with another solver get their own type.

- Models compared with another solver are now found under the example type "Another solver".

## 0.2.2 - 2026-12-27

The settings panel becomes a tree with named groups, so that only what is set takes up space.

- The Settings panel is a tree: named groups that fold with one click or the keyboard, closed groups say what is set, and the panel remembers what was open.
- Material settings start with the values the model uses; overrides are grouped by kind.
- Library values are shown at the temperature of the material, not always at 293.15 K.
- Fixed: a value typed into an empty group was lost, and optional switches could not be set to off.

## 0.2.1 - 2026-12-27

Waveguide studies can keep guided modes only; two thin silicon nitride models show it.

- Waveguide mode studies can keep guided modes only, and stop with a clear message when the guide has none.
- Two models of a thin silicon nitride strip in oxide, one with the thickness of the top oxide as a parameter.

## 0.2.0 - 2026-12-27

New kinds of study: models driven at a frequency, band diagrams of elastic solids and plane waves on periodic cells, with seven example models. First release with a version number, a tag and this changelog.

- Models driven at a frequency: temperature under a periodic heat source, and piezoelectric solids with voltage, charge, current and admittance per electrode, resistors, capacitors and inductors attached.
- Periodic faces and band diagrams for elastic solids, in 2D and 3D.
- Plane-wave ports on periodic 2D cells: reflection and transmission by diffraction order, at any angle.
- Colour map of a result over two swept parameters.
- Seven models: periodic heating of an egg, two anti-reflection layers, a surface wave cell, a slow strip that guides sound, a beam with blocks, a lithium niobate block with two strips.
- Egg white and egg yolk in the materials library.
- A study type that a physics does not solve is refused; before, some returned the static result.
- Releases have version numbers, this changelog and tags.

## 0.1.0 - 2026-11-06

- First version; changes up to 2026-12-27 were released without a new number.
