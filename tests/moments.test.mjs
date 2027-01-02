import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { MOMENTS, atFrame, momentAt, filmRange, screenRun, filmHeader } from '../coast/core/moments.mjs';
import { playable } from '../coast/moments.mjs';
import { decode, BYTES, INTERVAL } from '../coast/core/tape.mjs';
import { preferences } from '../coast/core/options.mjs';
import { RUN_UP } from '../coast/core/rewind.mjs';
import { Circuit } from '../coast/core/ground.mjs';
import { Session, Replay } from '../coast/session.mjs';
import { Journal } from '../coast/saves.mjs';

const road = new Circuit();
const inputs = (m) =>
  gunzipSync(readFileSync(new URL('../coast/media/moment-' + m.id + '.bin', import.meta.url)));
const load = (m) =>
  new Session(road, {
    mode: m.mode,
    seed: m.seed,
    level: m.level ?? 0,
    gp: !!m.gp,
    items: !!m.items,
    wet: m.wet,
    scheme: m.scheme,
  });
test('only a named film and a bounded whole picture index can request a drive', () => {
  assert.equal(atFrame(0), 2);
  for (const m of MOMENTS)
    assert.deepEqual(momentAt('#drive=' + m.id + '.' + m.frame), { reel: m, frame: m.frame });
  for (const s of [
    '#drive=wet.99999',
    '#drive=Onboard.1',
    '#drive=wet.-2',
    '#drive=trial.0',
    '#drive=sprint.3x',
    '#drive=wet.1.4',
    '#drive=../wet.2',
    '#drive=wet.120&x=y',
    '#drive=wet.2%00',
    '#drive=unknown.0',
    '',
  ])
    assert.equal(momentAt(s), null, s);
});
test('surface, command format and run length are verified before a recording can be used', async () => {
  const m = MOMENTS[1],
    bytes = inputs(m),
    s = load(m);
  await assert.rejects(screenRun(s, m, bytes.subarray(0, -1)), /recording/);
  await assert.rejects(screenRun(load(MOMENTS[0]), m, bytes), /recording/);
  bytes[6] ^= 1;
  await assert.rejects(screenRun(s, m, bytes), /recording/);
  assert.equal(s.tape.count, 0);
});
const state = (r) => ({
  t: r.ticks,
  flyby: r.flyby,
  sheet: r.sweep.water?.time,
  order: r.order.map((d) => [d.rank, d.distance, d.station]),
  items: r.items,
  pack: r.pack.map((c) => [
    c.x,
    c.y,
    c.z,
    c.u,
    c.v,
    c.steer,
    c.engine,
    c.wheels.map((w) => [w.spin, w.q, w.load, w.fx, w.fy, w.abs, w.water, w.coating, w.temp]),
  ]),
});
function handover(source, view, at, p) {
  view.seek(at);
  const s = playable(source, p);
  s.rejoin(at);
  assert.equal(s.remaining, RUN_UP);
  assert.equal(s.tape.count, at - RUN_UP);
  assert.ok(!s.window);
  for (let i = 0; i < RUN_UP; i++) s.tick({ steer: -1, throttle: 0, brake: 1, keys: true });
  assert.equal(s.remaining, 0);
  assert.equal(s.rewinds, 1);
  assert.deepEqual(state(s.race), state(view.race));
  assert.deepEqual(s.race.player.aids, { abs: p.abs, tc: p.tc, auto: p.auto, esc: p.esc });
  assert.ok(s.tape.edited);
  assert.throws(() => s.tape.ghost(), /practice/);
  return s;
}
for (const m of MOMENTS)
  test(
    'take over ' + m.id + ' from the grid, a cut, and the finish without changing the original',
    async () => {
      const bytes = inputs(m);
      const source = await screenRun(load(m), m, bytes);
      const view = new Replay(source);
      const original = source.log.now.values.slice();
      const frames = source.tape.pages.map(({ view }) => new Uint8Array(view.buffer).slice());
      const p = preferences({ tc: false, esc: false, abs: false, auto: false, steering: 'direct' });
      const at = filmRange(source, m.frame);
      assert.equal(at, atFrame(m.frame));
      const s = handover(source, view, at, p);
      for (let i = 0; i < INTERVAL + 63; i++) s.tick({ brake: 1, keys: true });
      assert.ok(s.race.player.speed < view.race.player.speed);
      if (s.race.live) {
        assert.ok(s.window && s.window.end - s.window.from <= 120 * 18);
        s.rejoin(at);
        for (let i = 0; i < RUN_UP; i++) s.tick({});
        assert.deepEqual(state(s.race), state(view.race));
      }
      assert.deepEqual(source.log.now.values, original);
      assert.ok(source.history.full);
      for (let i = 0; i < frames.length; i++)
        assert.deepEqual(new Uint8Array(source.tape.pages[i].view.buffer), frames[i]);
      const next = handover(source, view, filmRange(source, 0), preferences({}));
      assert.equal(next.race.ticks, 0);
      const last = filmRange(source, 100000);
      const end = handover(source, view, last, preferences({}));
      const controls = new DataView(bytes.buffer, bytes.byteOffset + filmHeader(m).length);
      const cmd = {};
      for (let j = last; j < m.count; j++) {
        decode(end.race.player.aids, cmd, controls, j * BYTES, !!m.items);
        end.tape.advance(end.race, cmd);
        end.log.tick(end.race);
      }
      assert.ok(end.race.finished);
      assert.equal(end.race.you.finish, m.time);
      const book = new Journal(null),
        previous = structuredClone(book.data);
      const report = book.finish(end);
      assert.equal(report.rewinds, 1);
      assert.equal(report.pb, false);
      assert.deepEqual(book.data, previous);
    },
  );
