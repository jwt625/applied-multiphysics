# Ways a blind file gives the answer away

Collected from the leak checks of four rounds. Read each file as somebody who wants to guess. Examples here are made up.

**Numbers**
- The value itself in a locator, note, definition, comment, file name, model title or id, also with one or two digits only.
- The value in another unit: K and degC, inch and mm, frequency and period or wavelength, dB and ratio, strain and microstrain, angular frequency, rpm.
- Another spelling: `18,171`, `1.2 x 10^3`, "nine dips".
- Parameters the authors fitted to the target, and values derived from them.
- The mean, sum, difference or ratio of the graded values.

**Windows and ranges**
- A search window, plot range or sweep whose middle is the answer (`20 to 40` for 30). Take the whole physical range, or split it at a round value.
- A range, sweep or list of ungraded points that stops just before the answer.
- A material range that ends at the value that fits.
- Start value of a root or mode search; mesh or box size made for the answer; number of modes requested.

**Words**
- "peak", "small", "drops", "saturates": the shape of the result. The sign or direction of a trend.
- Remarks on agreement: "the authors' model is 5 % high", "a simple formula works well".
- Why a paper or point was chosen, dropped or not graded.
- Number of features ("the three dips").

**Limits**
- A limit written with the value it belongs to, or scaled by it: `+-0.3 (5 %)` gives the value. Allowed: a percentage alone or an absolute number alone.
- The reason of a limit that tells how far or to which side the authors' calculation was off.

**Other places**
- `NEXT-<n>.md`, a table of "which formula passes", the brief, a chat message.
- `materials/*.yaml` and `materials/observations/` when the paper's own result was collected there.
- The title of the paper. It cannot be hidden: tell the runner to write down what it knows.

**Must stay visible**
- Values the runner needs as calibration, marked as measured input and not graded.
- The place, frequency or temperature at which a graded value was taken.
- Averaging bands that define the graded quantity: note in the leak file what they tell.

**Complete?** For every graded target: definition, unit, position, reference plane, limit, mode rule, which attempt counts if several readings exist. The main run is fixed; each assumed input has value and range. A runner must not need a choice that depends on the answer.
