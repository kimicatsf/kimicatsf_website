import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { Journal } from '../coast/saves.mjs';
import { FINISHES, medal, targets } from '../coast/core/club.mjs';
import { Circuit } from '../coast/core/ground.mjs';
import { Session, Replay } from '../coast/session.mjs';
import { challenge } from '../coast/core/tape.mjs';
import { testLap } from '../tools/coast/controls.mjs';

function area() {
  const values = new Map();
  return { values, getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
}
function flag(mode, options = {}) {
  const { time = 115, rank = 1, level = 0, id = 0, coach = false, clean = true } = options;
  const you = { rank, finish: time, peak: 53.1, best: time, path: 4100 };
  const lap = { clean, duration: time };
  const log = { laps: [lap], best: clean ? lap : null };
  const race = { mode, level, finished: true, you, leg: mode === 'nine' ? { id } : null };
  return { race, log, usedCoach: coach, target: race.leg ? { duration: 14.7 } : null };
}
test('awards use displayed milliseconds and driving milestones survive a reload', () => {
  const [, bronze, silver, gold] = targets(15.26041);
  assert.equal(bronze, 20.7);
  assert.equal(silver, 16.9);
  assert.equal(gold, 15.26);
  assert.deepEqual(
    [21.45, 20.7, 18, 16.9, 15.26049, 15.26051].map((s) => medal(s, 15.26041)),
    [0, 1, 1, 2, 3, 2],
  );
  const local = area(),
    j = new Journal(local);
  assert.equal(j.choose(5), false);
  assert.equal(j.choose(1), true);
  for (let i = 0; i < 9; i++) {
    const session = flag('nine', { id: i, time: 15 });
    session.race.finished = false;
    assert.equal(j.finish(session), null);
    session.race.finished = true;
    const run = j.finish(session);
    assert.equal(run.tier, 2);
    assert.equal(run, j.finish(session));
    assert.equal(j.medals, i + 1);
    assert.deepEqual(run.unlocked, i === 8 ? [5] : []);
  }
  const repeat = j.finish(flag('nine', { time: 16.4 }));
  assert.equal(repeat.pb, false);
  assert.equal(j.data.stamps[0], 2);
  assert.ok(j.choose(5));
  const reloaded = new Journal(local);
  assert.ok(reloaded.medals === 9 && reloaded.data.finishes === 10 && reloaded.scheme === 5);
  const podium = reloaded.finish(flag('prix'));
  assert.deepEqual(podium.unlocked, [2, 4]);
  assert.ok(podium.win);
  assert.ok(reloaded.data.wins === 1);
  assert.equal(reloaded.best({ mode: 'prix', level: 0 }).time, 115);
  assert.equal(reloaded.best({ mode: 'prix', level: 2 }), null);
  assert.equal(reloaded.best({ mode: 'prix', level: 0 }, true), null);
  assert.equal(FINISHES.length, 7);
});
test('the yarn livery requires a returned ball in a finished race and survives a reload', () => {
  const local = area();
  const book = new Journal(local);
  const s = flag('sprint', { rank: 4 });
  s.race.gp = true;
  const player = { returns: 0, blocks: 3 };
  s.race.items = { pockets: [player] };
  assert.deepEqual(book.finish(s).unlocked, [2]);
  assert.equal(book.choose(6), false);
  player.returns = 1;
  book.finish({ ...s, rewinds: 1 });
  assert.equal(book.choose(6), false);
  assert.deepEqual(book.finish({ ...s }).unlocked, [6]);
  assert.ok(book.choose(6));
  const again = new Journal(local);
  assert.equal(again.scheme, 6);
  assert.deepEqual(again.finish(s).unlocked, []);
});
test('practice contact cannot improve a clean record or grant a medal', () => {
  const j = new Journal(null),
    attempt = flag('nine', { clean: false, time: 12.4 });
  const finish = j.finish(attempt);
  assert.equal(finish.pb, false);
  assert.equal(j.medals, 0);
  assert.equal(j.best(attempt.race).time, 0);
  assert.equal(j.persistent, false);
});
test('corrupt or unavailable local storage leaves the whole game playable', () => {
  for (const source of [
    'null',
    '[]',
    '{',
    '{"scheme":55,"stamps":[4,-2,"0",false],"available":55,"stats":{"trial":{"races":"abc"}}}',
  ]) {
    const j = new Journal({
      getItem: () => source,
      setItem: () => {
        throw Error('full');
      },
    });
    assert.equal(j.medals, 0);
    assert.equal(j.scheme, 0);
    assert.equal(j.best({ mode: 'trial' }), null);
    assert.ok(j.finish(flag('sprint')).win);
    assert.equal(j.persistent, false);
    assert.equal(j.data.wins, 1);
  }
});
test('one trained lap can beat Sunny and return as a real ghost. A replay cannot earn it twice', async () => {
  const road = new Circuit();
  const bytes = gunzipSync(readFileSync(new URL('../coast/media/sunny.bin', import.meta.url)));
  const sunny = await challenge(road, bytes);
  const session = new Session(road, { mode: 'trial', target: sunny, rival: 1, braking: true });
  testLap(road, { session, ticks: 30, coach: true });
  const local = area(),
    j = new Journal(local);
  const report = j.finish(session);
  assert.ok(report.beaten && report.pb && report.ghost && report.clean);
  assert.deepEqual(report.unlocked, [2, 3]);
  assert.equal(j.finish(new Replay(session)), null);
  const next = new Journal(local);
  assert.equal(next.data.finishes, 1);
  assert.equal(next.readLap(false), null);
  const target = await challenge(road, next.readLap(true));
  assert.equal(target.duration, session.race.you.finish);
  assert.equal(next.best(session.race, true).time, target.duration);
  assert.equal(target.trace.clean, true);
});

test('Medals count once per section across road conditions with separate times and grades', () => {
  const local = area(),
    j = new Journal(local);
  for (let i = 0; i < 9; i++) {
    const run = flag('nine', { time: 16, id: i });
    run.race.wet = i % 2 === 0;
    const report = j.finish(run);
    assert.equal(report.tier, 2);
    assert.deepEqual(report.unlocked, i === 8 ? [5] : []);
  }
  const again = flag('nine', { time: 14.7, id: 0 });
  const solo = j.finish(again);
  assert.equal(solo.tier, 3);
  assert.ok(solo.pb);
  const read = new Journal(local);
  assert.equal(read.best({ leg: { id: 0 }, wet: true }).time, 16);
  assert.equal(read.best({ leg: { id: 0 } }).time, 14.7);
  assert.equal(read.medals, 9);
  assert.equal(read.grades(true).filter(Boolean).length, 5);
  assert.equal(read.grades(false).filter(Boolean).length, 5);
  assert.deepEqual(read.collection, [3, 2, 2, 2, 2, 2, 2, 2, 2]);
  assert.ok(read.data.available[5]);
});
test('A wet ghost can be saved next to the dry one without changing its commands or clearing our road', async () => {
  const road = new Circuit(),
    local = area(),
    j = new Journal(local);
  const runs = [];
  for (const wet of [false, true]) {
    const session = new Session(road, { mode: 'trial', wet });
    testLap(road, { session, ticks: 30 });
    const report = j.finish(session);
    assert.ok(report.clean && report.pb && report.ghost);
    const bytes = session.tape.ghost();
    assert.equal(bytes[6], Number(wet));
    const other = bytes.slice();
    other[6] = 7;
    await assert.rejects(challenge(road, other), /format/);
    runs.push({ wet, bytes, time: report.time });
  }
  const book = new Journal(local);
  for (const { wet, bytes, time } of runs) {
    assert.deepEqual(bytes, book.readLap(false, wet));
    assert.equal(book.best({ mode: 'trial', wet }).time, time);
    assert.equal(book.readLap(true, wet), null);
  }
  const target = await challenge(road, book.readLap(false, true));
  assert.equal(target.duration, runs[1].time);
  assert.throws(() => new Session(road, { mode: 'trial', target }), /surface/);
  const attempt = new Session(road, { mode: 'trial', target, wet: true });
  const water = attempt.race.sweep.water;
  const before = water.pages.slice();
  for (const tick of [1800, 7200, 15600, 120]) target.at(tick);
  assert.equal(water.time, 0);
  assert.deepEqual(water.pages, before);
});
