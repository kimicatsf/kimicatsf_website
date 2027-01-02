import assert from 'node:assert/strict';
import test from 'node:test';
import { Circuit } from '../coast/core/ground.mjs';
import { place } from '../coast/core/rig.mjs';
import { defaults, setup } from '../coast/core/options.mjs';
import { Race } from '../coast/core/race.mjs';
import { RATE } from '../coast/core/step.mjs';
import { keyFor } from '../coast/core/club.mjs';
import {
  collect,
  incoming,
  lock,
  YARN,
  ZOOM,
  GUARD,
  MILK,
  PULSE,
  LASER,
  BELLS,
} from '../coast/core/pickups.mjs';
import { raceItemsTick, use } from '../coast/core/items.mjs';
import { Session } from '../coast/session.mjs';

const road = new Circuit();
function race(mode = 'sprint') {
  return new Race(road, setup(mode, defaults, 0));
}
// Stationary fixtures exercise intersections of attack volumes separately
// from the chassis integration. The final test runs the full physics loop.
function grid(...spots) {
  const r = race();
  r.ticks = 1;
  r.pack.forEach((c, i) => {
    if (spots[i]) {
      const [s, d = 0] = spots[i];
      place(c, road, s, d, 29);
      r.reports[i].station = c.frame.s;
      c.staged = false;
    } else c.ghost = true;
  });
  return r;
}
function next(r, n) {
  for (let j = 0; j < n; j++) {
    raceItemsTick(r, false);
    r.ticks++;
  }
}
function fire(r, i, kind) {
  const p = r.items.pockets[i];
  p.held = kind;
  assert.ok(use(r, i));
  assert.equal(p.held, 0);
}
test('weapons are opt-out on a grid and disabled in solo events', () => {
  for (const mode of ['sprint', 'prix']) {
    const r = race(mode),
      clean = new Race(road, setup(mode, { ...defaults, items: false }, 0));
    assert.equal(r.items.pockets.length, r.pack.length);
    assert.equal(clean.items, null);
    assert.notEqual(keyFor(r), keyFor(clean));
    assert.ok(!use(r, 0));
  }
  for (const mode of ['free', 'trial', 'nine']) assert.equal(race(mode).items, null);
});

test('choice follows the lane, is private to each car and cannot be farmed in reverse', () => {
  const r = grid([BELLS[0], -4], [BELLS[0], 0], [BELLS[0], 4]);
  for (let i = 0; i < 3; i++) {
    const p = r.items.pockets[i],
      gate = p.gate;
    const t = r.reports[i];
    t.distance = gate.at + 0.1;
    collect(r, i, t.distance - 1);
    assert.equal(p.held, gate.row[i]);
    assert.equal(p.next, 1);
    assert.equal(p.collected, 1);
    p.held = 0;
    collect(r, i, t.distance - 1);
    assert.equal(p.held, 0);
  }
  assert.equal(r.items.pockets[3].next, 0);
});
test('a ball homes over the seam and a well timed swat returns it to the sender', () => {
  const r = grid([road.length - 8], [21]);
  assert.equal(lock(r, 0, YARN), 1);
  fire(r, 0, YARN);
  assert.equal(incoming(r, 1).shot.owner, 0);
  for (let j = 0; j < 180; j++) {
    if (incoming(r, 1)?.seconds < 0.24) {
      assert.ok(use(r, 1));
      break;
    }
    next(r, 1);
  }
  next(r, 4 * RATE);
  const [a, b] = r.items.pockets;
  assert.equal(b.returns, 1);
  assert.equal(b.taken, 0);
  assert.equal(a.taken, 1);
  assert.equal(b.hits, 1);
});
test('bubble intercepts one strike and the recovery window prevents stunlock', () => {
  const r = grid([1280], [1304], [1306]);
  fire(r, 1, GUARD);
  fire(r, 0, PULSE);
  next(r, 55);
  const [a, b, c] = r.items.pockets;
  assert.equal(a.hits, 1);
  assert.equal(b.shield, 0);
  assert.equal(b.blocks, 1);
  assert.equal(c.taken, 1);
  assert.ok(r.pack[2].snag > 0);
  fire(r, 0, PULSE);
  next(r, 73);
  assert.equal(c.taken, 1);
  next(r, RATE * 4);
  assert.equal(r.pack[2].snag, 0);
});
test('Red Dot covers multiple cars in one lane and can fire behind the leader', () => {
  const r = grid([1498, 1], [1540, 1], [1598, 1], [1560, -3]);
  assert.equal(lock(r, 0, LASER), 1);
  fire(r, 0, LASER);
  next(r, 137);
  assert.deepEqual(
    r.items.pockets.slice(0, 4).map((p) => p.taken),
    [0, 1, 1, 0],
  );
  assert.deepEqual(
    r.items.events.filter((e) => e.type === 'hit').map((e) => e.combo),
    [1, 2],
  );
  fire(r, 2, LASER);
  assert.equal(r.items.objects[0].dir, -1);
  next(r, 126);
  assert.equal(r.items.pockets[0].taken, 1);
});
test('milk stays on the racing surface, can be dodged, and a purr clears it', () => {
  const r = grid([2210, 2], [2206, -2]);
  fire(r, 0, MILK);
  next(r, RATE);
  assert.equal(r.items.pockets[1].taken, 0);
  assert.equal(r.items.objects.length, 1);
  fire(r, 1, PULSE);
  next(r, RATE);
  assert.equal(r.items.objects.length, 0);
  fire(r, 0, MILK);
  place(r.pack[1], road, 2206, 2, 25);
  next(r, RATE);
  assert.equal(r.items.pockets[1].kind, MILK);
  assert.ok(r.pack[1].slick > 0);
  assert.equal(r.items.pockets[0].taken, 1);
  assert.equal(r.items.pockets[0].kind, PULSE);
});
test('boost adds measurable acceleration through the throttle and respects brake and recovery', () => {
  const run = (jet, cmd) => {
    const r = grid([910]);
    r.firstThrottle = true;
    if (jet) fire(r, 0, ZOOM);
    for (let i = 0; i < 80; i++) r.tick(cmd);
    return r;
  };
  const pushed = run(true, { throttle: 1 });
  assert.ok(pushed.player.speed > run(false, { throttle: 1 }).player.speed + 2);
  const brake = { brake: 1 };
  assert.equal(run(true, brake).player.speed, run(false, brake).player.speed);
  assert.ok(pushed.reset());
  assert.equal(pushed.player.jet, 0);
  assert.equal(pushed.items.pockets[0].energy, 0);
  assert.ok(!use(pushed, 0));
});
test('hold the rear view to shoot back from the middle of the pack', () => {
  for (const kind of [LASER, YARN]) {
    const r = grid([18], [55], [road.length - 16]);
    const p = r.items.pockets[0];
    p.held = kind;
    assert.equal(lock(r, 0, kind), 1);
    assert.equal(lock(r, 0, kind, true), 2);
    raceItemsTick(r, true, true);
    assert.equal(r.items.objects[0].dir, -1);
    next(r, RATE * 3);
    assert.equal(r.items.pockets[1].taken, 0);
    assert.equal(r.items.pockets[2].taken, 1);
    const empty = grid([38], [54]);
    empty.items.pockets[0].held = kind;
    raceItemsTick(empty, true, true);
    next(empty, 2 * RATE);
    assert.equal(empty.items.pockets[1].taken, 0);
  }
});

test('recorded launch, swats, opponents and pickups survive keyframes, seeking and rejoining', () => {
  const s = new Session(road, setup('sprint', defaults, 0)),
    r = s.race;
  const fired = [];
  for (let i = 0; i < RATE * 13 + r.duration; i++) {
    const p = r.items.pockets[0];
    const drive = r.live ? r.drivers[0].run(r.player, r.pack) : { throttle: 1 };
    const fire = (!!p.held && r.ticks === p.since + 39) || r.ticks === 7 * RATE;
    if (fire) fired.push(i);
    s.tick({ ...drive, steer: (drive.rack ?? 0) / 0.36, wheel: true, fire, back: fire });
  }
  assert.ok(fired.length > 1);
  assert.ok(r.items.pockets[0].fired);
  assert.ok(r.items.pockets.slice(1).some((p) => p.fired));
  const cursor = s.tape.player();
  cursor.seek(s.tape.count - 2);
  cursor.seek(r.duration + 6 * RATE);
  const finish = cursor.seek(s.tape.count);
  assert.deepEqual(finish.items, r.items);
  assert.deepEqual(finish.pack, r.pack);
  const first = fired[0],
    cmd = {};
  s.tape.input(first, cmd, {});
  assert.ok(cmd.fire && cmd.rear);
  assert.equal(cmd.hand, 0);
  s.tape.input(first + 1, cmd, {});
  assert.ok(!cmd.fire && !cmd.rear);
  const cut = first + 30;
  const wanted = structuredClone(cursor.seek(cut).items);
  s.rejoin(cut);
  while (s.runUp) s.tick({ fire: true });
  assert.deepEqual(r.items, wanted);
  assert.ok(s.tape.edited);
});
