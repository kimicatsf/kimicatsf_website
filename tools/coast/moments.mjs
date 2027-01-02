// Bake only the commands used in the films. Regenerate with --write.
// Supply --logs <capture directory> to match every tenth of a second
// against the original rendered gameplay, including the grid sequence.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { gzipSync, gunzipSync } from 'node:zlib';
import { Tape, BYTES } from '../../coast/core/tape.mjs';
import { Race } from '../../coast/core/race.mjs';
import { Circuit } from '../../coast/core/ground.mjs';
import { MOMENTS, filmHeader } from '../../coast/core/moments.mjs';
import { deadzone } from '../../coast/core/input.mjs';
import { Session } from '../../coast/session.mjs';
import { TestPad, Wheel } from './capture/tester.mjs';
import { testLap } from './controls.mjs';

const source = { sprint: 'Sprint', wet: 'BlueHour', onboard: 'Onboard', yarn: 'Grand_Prix' };
const logs = process.argv.indexOf('--logs');
const road = new Circuit();
function stick() {
  const trace = [];
  testLap(road, {
    keys: false,
    ticks: 8,
    grip: 0.93,
    power: 0.83,
    braking: 0.76,
    preview: 0.531,
    recording: new Tape(new Race(road, { mode: 'trial' })),
    report: (_, raw) => trace.push(raw),
  });
  return trace;
}
const only = process.argv.indexOf('--only');
if (only >= 0 && !MOMENTS.some((m) => m.id === process.argv[only + 1])) throw Error('Unknown recording');
for (const m of MOMENTS) {
  if (only >= 0 && process.argv[only + 1] !== m.id) continue;
  const s = new Session(road, {
    mode: m.mode,
    wet: m.wet,
    level: m.level ?? 0,
    gp: !!m.gp,
    items: !!m.items,
    seed: m.seed,
    steering: m.mode === 'trial' ? 'sport' : 'wheel',
  });
  const { tape, race: r } = s;
  const log =
    logs < 0
      ? null
      : JSON.parse(readFileSync(join(process.argv[logs + 1], source[m.id] + '.json'), 'utf8')).log;
  const pad = new TestPad();
  const pilot = m.mode === 'sprint' ? new Wheel(r, { wait: 78, skill: m.items ? 2 : 1 }) : null;
  const trace = pilot ? null : stick();
  let samples = 0;
  for (let i = 0; i < m.count + 1 && !r.finished; i++) {
    pad.move(pilot ? pilot.read() : trace[i]);
    const { axes, buttons } = pad.pad;
    s.tick({
      steer: deadzone(axes[0], 0.093, 0.985),
      throttle: deadzone(buttons[7].value, 0.025, 1),
      brake: deadzone(buttons[6].value, 0.025, 1),
      reverse: buttons[3].pressed,
      fire: buttons[0].pressed,
      back: buttons[1].pressed,
    });
    if (log && i % 12 === 1) {
      const c = r.player;
      const row = log[samples++];
      assert.deepEqual(
        [
          Math.floor(i / 2),
          r.time,
          c.frame.s,
          c.speed,
          c.steer,
          c.brake,
          c.throttle,
          c.engine.gear,
          c.engine.rpm,
          r.you.rank,
          r.you.toNext,
          r.you.toPrev,
        ].map((t) => (Number.isFinite(t) ? t : null)),
        row,
        m.id + ' at tick ' + (i + 1),
      );
    }
  }
  console.log(m.id, tape.count, r.you.finish, r.you.rank, 'log samples', samples);
  assert.equal(tape.count, m.count);
  assert.equal(r.you.finish, m.time);
  assert.ok(s.log.now.clean);
  const header = filmHeader(m);
  const data = new Uint8Array(header.length + m.count * BYTES);
  data.set(header);
  let offset = header.length;
  for (const { view } of tape.pages) {
    const count = Math.min(data.length - offset, view.byteLength);
    data.set(new Uint8Array(view.buffer, view.byteOffset, count), offset);
    offset += count;
  }
  assert.equal(offset, data.length);
  const file = new URL('../../coast/media/moment-' + m.id + '.bin', import.meta.url);
  if (process.argv.includes('--write')) writeFileSync(file, gzipSync(data, { level: 9 }));
  assert.ok(gunzipSync(readFileSync(file)).equals(data));
  console.log('Verified', file.pathname.split('/').at(-1), readFileSync(file).length, 'bytes');
}
