import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Portrait, portraits, lockLimit, headLimit } from '../coast/view/portrait.mjs';
import { ratios } from '../coast/view/photograph.mjs';
import { MAX_LEAN } from '../coast/core/bobble.mjs';
import { METRICS } from '../coast/core/formula.mjs';
import { Lens } from '../coast/view/camera.mjs';
import { PerspectiveCamera } from '../coast/vendor/engine.mjs';
import { Circuit } from '../coast/core/ground.mjs';
import { Exhibit, LOOKS } from '../coast/view/exhibit.mjs';
import { LID, COCKPIT, KITTEN, NOSE } from '../coast/core/options.mjs';
import { compose, projected, shiftFrame } from '../coast/view/framing.mjs';
const road = new Circuit();
const rig = (aspect) =>
  new Lens(
    { camera: new PerspectiveCamera(51, aspect, 0.1, 3000), film: { cut: true }, conditions: 'fog' },
    road,
  );

test('pan and tilt put the hero on the specified point including roll and an off-axis horizon', () => {
  for (const a of [0.48, 1, 1.42, 2, 2.47]) {
    const lens = rig(a);
    for (const x of [0.28, 0.67])
      for (const y of [0.38, 0.56])
        for (const roll of [-0.12, 0.04]) {
          lens.pos.set(783.27, 7.8, 78.1);
          lens.aim.set(788.554, 6.31, 81.25);
          lens.u.set(0.02, 1, 0.009);
          const plane = compose(lens, 36, x, y, roll);
          const actual = lens.aim.clone().applyMatrix4(lens.stage.camera.matrixWorldInverse);
          const p = lens.aim.clone().project(lens.stage.camera);
          assert.ok(Math.abs((1 + p.x) * 0.5 - x) < 1e-8);
          assert.ok(Math.abs((1 - p.y) * 0.5 - y) < 1e-8);
          assert.ok(Math.abs(plane + actual.z) < 1e-8);
        }
  }
});

test('the default orbit keeps the single-seater clear of the controls from phone to ultrawide', () => {
  const exhibit = new Exhibit(road);
  const cars = exhibit.session.sample();
  let shift = 0,
    size = 0;
  for (const aspect of [320 / 714, 0.926, 1.08, 1.48, 1.778, 2.372, 3.84]) {
    const lens = rig(aspect);
    const mobile = aspect < 1.06;
    exhibit.panel(false);
    exhibit.frame(lens, cars, 123, 1 / 60, {});
    const v = projected(lens, cars[0]);
    assert.ok(v.x - v.width * 0.5 > (mobile ? 0.04 : 0.36), JSON.stringify(v));
    assert.ok(v.x + v.width * 0.5 < 0.951);
    for (let i = 0; i < 30; i++)
      for (const lift of [-0.2, 0.66, 1.85, 4.06]) {
        exhibit.panel(true);
        exhibit.orbit = (i * Math.PI) / 15;
        exhibit.lift = lift;
        const result = exhibit.frame(lens, cars, 123, 1 / 60, {});
        const b = projected(lens, cars[0]);
        shift = Math.max(
          shift,
          Math.abs(b.x - (mobile ? 0.5 : 0.668)),
          Math.abs(b.y - (mobile ? 0.432 : 0.494)),
        );
        size = Math.max(
          size,
          Math.abs(1 - Math.max(b.width / (mobile ? 0.832 : 0.557), b.height / (mobile ? 0.365 : 0.546))),
        );
        assert.ok(result.plane > 3 && result.cards > 0);
        assert.ok(lens.stage.camera.fov > 0 && lens.stage.camera.fov < 154);
        const g = road.project(lens.pos.x, lens.pos.z, cars[0].frame.s, {});
        assert.ok(Math.abs(g.d) < 8.77 && lens.pos.y > road.surface(g, g.d) + 0.152);
      }
  }
  assert.ok(shift < 0.007, shift.toString());
  assert.ok(size < 0.017, size.toString());
});

test('the garage is isolated from live physics and supports a motionless visit', () => {
  const e = new Exhibit(road, 3);
  const lens = rig(1.88);
  const c = e.session.race.player;
  const point = [c.x, c.y, c.z];
  for (let i = 0; i < LOOKS.length; i++) {
    e.panel(true, i);
    const n = e.session.sample();
    e.frame(lens, n, 0, 1 / 60, { reduced: true });
    const matrix = lens.stage.camera.matrixWorld.clone();
    e.tick(0.033, true);
    const snap = e.frame(lens, n, 0.033, 0.033, { reduced: true });
    assert.deepEqual(lens.stage.camera.matrixWorld.elements, matrix.elements);
    assert.ok(snap.plane > 0 && Number.isFinite(snap.plane));
  }
  const initial = c.lucky.roll;
  e.pet(1);
  for (let i = 0; i < 5; i++) e.tick(1 / 60);
  assert.ok(c.lucky.roll > 0.06);
  for (let i = 0; i < 180; i++) e.tick(1 / 60);
  assert.ok(Math.abs(c.lucky.roll - initial) < 0.0002 && Math.abs(c.lucky.ws) < 0.001);
  assert.deepEqual([c.x, c.y, c.z], point);
  assert.equal(e.session.tape.count, 0);
});

import { IDLE, LAUNCH_RPM, MAX_RPM, torqueAt } from '../coast/core/power.mjs';
import { curves } from '../coast/core/bench.mjs';
import { DT, RATE, step } from '../coast/core/step.mjs';
import { makeCar, place } from '../coast/core/rig.mjs';
import { figures, garage } from '../coast/ui/garage.mjs';
import { Journal } from '../coast/saves.mjs';
import { FINISHES } from '../coast/core/club.mjs';

test('the engine sheet is derived from torque at the crank and the actual mass', () => {
  const { peak, boost, trace } = curves(true);
  assert.equal(peak.rpm, 6151);
  assert.equal(boost.rpm, 5000);
  assert.equal(trace[0].rpm, IDLE);
  assert.equal(trace.at(-1).rpm, MAX_RPM);
  for (let n = IDLE; n <= MAX_RPM; n++) {
    const t = torqueAt(n, true);
    assert.ok(t <= boost.torque);
    assert.ok(t * n * (Math.PI / 30) <= peak.watts + 0.0001);
  }
  assert.deepEqual(figures(true), { hp: '670 hp', twist: '618 lb-ft', mass: '1,521 lb' });
  assert.deepEqual(figures(false), { hp: '500 kW', twist: '838 Nm', mass: '690 kg' });
});
test('garage revs match a car on the grid at every tick, then wind down without moving the display car', () => {
  const e = new Exhibit(road);
  e.panel(true);
  const test = e.test,
    c = test.car;
  const start = [c.x, c.y, c.z, ...c.wheels.map((w) => w.spin)];
  const active = place(makeCar({}, true), road, road.start, 0);
  active.staged = true;
  let highest = 0,
    ticks = 0;
  for (let i = 0; i < RATE * 3; i++) {
    const throttle = i < RATE ? 1 : i < RATE * 1.5 ? 0 : i < RATE * 2 ? 0.25 : 0.5;
    test.advance(DT, throttle, () => ticks++);
    step([active], road, [{ throttle }]);
    assert.ok(Math.abs(c.engine.rpm - active.engine.rpm) < 1e-6);
    highest = Math.max(highest, c.engine.rpm);
    assert.equal(c.engine.clutch, 0);
  }
  assert.ok(highest > LAUNCH_RPM && highest < LAUNCH_RPM + 125);
  assert.equal(ticks, RATE * 3);
  for (let i = 0; i < 6 * 29; i++) test.advance(1 / 29, 0);
  assert.equal(c.engine.rpm, IDLE);
  assert.equal(test.gain, 0);
  assert.deepEqual([c.x, c.y, c.z, ...c.wheels.map((w) => w.spin)], start);
});
test('a preview does not alter the active finish or unlock a race reward', () => {
  const journal = new Journal(null);
  const g = { journal, p: { sky: 'day', muted: false }, look: 0 };
  for (const finish of FINISHES) {
    g.paint = finish.id;
    const screen = garage(g);
    assert.ok(screen.includes(finish.story));
    assert.equal(screen.match(/data-paint=/g).length, FINISHES.length);
    assert.equal(screen.includes('data-act="earn"'), !journal.data.available[g.paint]);
    assert.equal(screen.includes('data-act="fit"'), !!journal.data.available[g.paint]);
    assert.equal(journal.scheme, 0);
  }
});

test('the garage identifies the Formula drivetrain that the player actually drives', () => {
  for (const imperial of [false, true]) {
    const screen = garage({
      journal: new Journal(null),
      p: { sky: 'day', muted: true, imperial },
      look: 0,
      technical: true,
      paint: 0,
    });
    assert.match(screen, /Rear-wheel drive/);
    assert.match(screen, /6-speed sequential/);
    for (const x of Object.values(figures(imperial))) assert.ok(screen.includes(x));
  }
});

test('turning the removable helmet keeps the vehicle orbit and the actual driver undisturbed', () => {
  const e = new Exhibit(road);
  const car = e.session.race.player;
  e.panel(true);
  e.drag(0.14, 0.17);
  e.dolly(0.14);
  const orbit = [e.orbit, e.lift, e.zoom];
  const initial = [car.x, car.y, car.z, car.steer];
  e.panel(true, LID);
  const fresh = [e.turn, e.tilt, e.macro];
  e.drag(-0.73, 0.59);
  e.dolly(1.2);
  const rotated = [e.turn, e.tilt, e.macro];
  for (const aspect of [0.463, 1.6, 2.08]) {
    const lens = rig(aspect);
    const shot = e.frame(lens, e.session.sample(), 1, 1 / 60, { reduced: true });
    assert.ok(Number.isFinite(shot.helmetTurn) && !shot.cockpit && shot.plane > 0);
  }
  assert.ok(rotated.every((v, i) => v !== fresh[i]));
  assert.deepEqual([car.x, car.y, car.z, car.steer], initial);
  e.panel(true, 0);
  assert.deepEqual([e.orbit, e.lift, e.zoom], orbit);
  e.panel(true, LID);
  assert.deepEqual([e.turn, e.tilt, e.macro], rotated);
  e.reset();
  assert.deepEqual([e.turn, e.tilt, e.macro], fresh);
  assert.deepEqual([e.orbit, e.lift, e.zoom], orbit);
});

test('the close lens shifts its composition without rotating the image plane', () => {
  for (const aspect of [320 / 810, 0.867, 1, 1.29, 2.18, 3.62]) {
    const lens = rig(aspect);
    lens.pos.set(1442, 127, 84.391);
    lens.aim.set(1442.333, 126.937, 84.128);
    lens.u.set(0, 1, 0);
    const cam = lens.stage.camera;
    const reference = lens.aim.clone().sub(lens.pos).normalize();
    for (const [x, y] of [
      [0.5, 0.5],
      [0.5, 0.389],
      [0.679, 0.49],
    ]) {
      const d = shiftFrame(lens, 47, x, y, 0.021);
      assert.ok(d > 0.35);
      const target = lens.aim.clone().project(cam);
      assert.ok(Math.abs(2 * x - 1 - target.x) < 1e-9);
      assert.ok(Math.abs(1 - 2 * y - target.y) < 1e-9);
      assert.ok(target.unproject(cam).distanceTo(lens.aim) < 1e-8);
      assert.ok(cam.getWorldDirection(target).distanceTo(reference) < 1e-9);
    }
    lens.apply(53);
    assert.equal(cam.projectionMatrix.elements[8], 0);
    assert.equal(cam.projectionMatrix.elements[9], 0);
  }
});
test('parking leaves the same steering rate, inner wheel angle and caster as a direct rack command', () => {
  const e = new Exhibit(road);
  const car = e.test.car;
  const running = place(makeCar(), road, car.frame.s, car.frame.d, 0);
  const pose = [car.x, car.y, car.z, ...car.wheels.map((w) => w.spin)];
  running.staged = true;
  e.panel(true, COCKPIT);
  assert.equal(car.steer, 0);
  for (const rack of [0.36, -0.36, 0.23, 0]) {
    e.rack = rack;
    for (let i = 0; i < 40; i++) {
      e.tick(DT);
      step([running], road, [{ rack }]);
      assert.equal(car.steer, running.steer);
      for (let j = 0; j < 2; j++) {
        const w = car.wheels[j],
          tire = running.wheels[j];
        assert.ok(Math.abs(w.steer - tire.steer) < 0.0001);
        assert.ok(Math.abs(w.camber - tire.camber) < 0.012);
      }
    }
  }
  assert.deepEqual([car.x, car.y, car.z, ...car.wheels.map((w) => w.spin)], pose);
  assert.equal(e.session.tape.count, 0);
  e.panel(true, NOSE);
  e.rack = 0.36;
  e.tick(0.092);
  assert.ok(car.steer > 0);
  e.panel(true, KITTEN);
  assert.equal(car.steer, 0);
  e.panel(false);
  assert.equal(car.steer, 0.143);
});

test('studio steering and head poses survive a lens change without moving the live car', () => {
  const e = new Exhibit(road, 5);
  for (let look = 0; look < LOOKS.length; look++) {
    e.panel(true, look);
    const saved = structuredClone(e.test.car);
    const p = new Portrait(e);
    assert.equal(p.exposure, 0);
    assert.equal(p.car.steer, saved.steer);
    assert.notEqual(p.car.wheels[0], e.test.car.wheels[0]);
    assert.notEqual(p.car.lucky, e.test.car.lucky);
    const mode = p.mode;
    for (const side of [-1, 1]) {
      p.adjust('column', side * lockLimit);
      p.adjust('lean', -side * headLimit);
      p.adjust('nod', side * headLimit);
      p.change(p.modes.find((m) => m !== mode));
      p.pose();
      assert.equal(p.car.steer, side * METRICS.rack);
      const [l, r] = p.car.wheels;
      assert.equal(Math.sign(l.steer), side);
      assert.ok(l.steer < r.steer);
      assert.equal(p.nod, side * headLimit);
      assert.ok(Math.abs(p.lean) < 4 && Math.abs(p.lean) > 2);
      assert.ok(Math.hypot(p.car.lucky.roll, p.car.lucky.pitch) <= MAX_LEAN);
      assert.ok(Math.abs(p.car.lucky.roll - (p.lean * Math.PI) / 180) < 1e-10);
      p.drag(0.23, 0.085);
      p.pose();
      assert.deepEqual(structuredClone(e.test.car), saved);
    }
    p.reset();
    p.pose();
    assert.equal(p.mode, mode);
    assert.ok(Math.abs(p.car.steer - saved.steer) < 1e-8);
    assert.equal(e.session.tape.count, 0);
  }
});

test('all nine still-life camera positions hold focus through the iris at each of the five print sizes', () => {
  const e = new Exhibit(road);
  const seen = new Set();
  for (const look of [0, LID, COCKPIT]) {
    e.panel(true, look);
    const p = new Portrait(e);
    for (const mode of p.modes) {
      seen.add(mode);
      p.change(mode);
      assert.equal(p.shotName, portraits[mode]);
      for (let i = 0; i < ratios.length; i++) {
        p.shape = i;
        const lens = rig(p.aspect);
        const { stage } = lens;
        const { camera } = stage;
        p.aperture = 1;
        p.pose();
        const central = p.frame(lens, p.pack, p.instant, 0);
        assert.equal(central.external, true);
        assert.equal(central.stop, 2);
        assert.ok(central.plane > camera.near && central.plane < 10);
        assert.ok(p.mm > 5 && p.mm < 300);
        assert.ok(camera.fov > 5 && camera.fov < 140);
        const focus = camera.position
          .clone()
          .set(0.1 * p.plane, 0.033 * p.plane, -p.plane)
          .applyMatrix4(camera.matrixWorld);
        const target = focus.clone().project(camera);
        const center = camera.position.clone();
        for (const count of [0, 1, 11, 14, 23]) {
          stage.film.plate = { count };
          const shot = p.frame(lens, p.pack, p.instant, 0);
          assert.equal(shot.stop, 0);
          assert.ok(center.distanceTo(camera.position) > 1e-7);
          assert.ok(target.distanceTo(focus.clone().project(camera)) < 1e-8);
        }
      }
    }
  }
  assert.deepEqual([...seen].sort(), Object.keys(portraits).sort());
});
