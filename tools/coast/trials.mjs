// Offline ghosts from the same keyboard and gamepad test driver. Each
// binary holds commands only. Verify it in a separate trial before saving.
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { Circuit } from '../../coast/core/ground.mjs';
import { Race } from '../../coast/core/race.mjs';
import { Tape, challenge } from '../../coast/core/tape.mjs';
import { clock } from '../../coast/core/timing.mjs';
import { testLap } from './controls.mjs';
const road = new Circuit();
const gp = !process.argv.includes('--classic');
const wet = process.argv.includes('--wet');
for (const [name, spec] of [
  ['sunny', { ticks: 30, grip: 0.674, power: 0.405, braking: 0.571, amp: 0.68, preview: 0.643, coach: true }],
  ['kiki', { ticks: 24, grip: 0.793, power: 0.62, braking: 0.651, amp: 0.739, preview: 0.59 }],
  ['oscar', { keys: false, ticks: 9, grip: 0.972, power: 0.81, braking: 0.746, preview: 0.5 }],
]) {
  const recording = new Tape(new Race(road, { mode: 'trial', gp, wet }));
  const stats = testLap(road, { ...spec, gp, wet, recording });
  const raw = recording.ghost();
  const check = await challenge(road, raw);
  if (
    !stats.time ||
    stats.hit ||
    stats.time !== check.duration ||
    !check.trace.clean ||
    check.tape.options.gp !== gp ||
    check.tape.options.wet !== wet
  )
    throw Error('Invalid trial ' + JSON.stringify(stats));
  const data = gzipSync(raw, { level: 9 });
  writeFileSync(
    new URL('../../coast/media/' + (gp ? 'gp-' : '') + name + (wet ? '-wet.bin' : '.bin'), import.meta.url),
    data,
  );
  console.log(name, clock(stats.time), clock(check.duration), stats.steers, stats.pedals, data.length);
}
