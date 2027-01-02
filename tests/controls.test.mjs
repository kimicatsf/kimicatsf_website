import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rolling } from '../tools/coast/measure.mjs';
import { Circuit } from '../coast/core/ground.mjs';
import { Driver, deadzone } from '../coast/core/input.mjs';
import { testLap } from '../tools/coast/controls.mjs';
import { LOCK, RATE } from '../coast/core/step.mjs';

test('steering input is independent of line and progress, throttle and brake are separate axes', () => {
  assert.equal(deadzone(0.032), 0);
  assert.equal(deadzone(-1), -1);
  const driver = new Driver();
  const { c, tick } = rolling({}, 85, 3);
  for (let i = 0; i < RATE; i++) tick({ throttle: 0.17 });
  const snapshot = structuredClone(c);
  const left = new Driver();
  snapshot.frame = { s: 56, d: -6, fx: -1, fz: 0 };
  for (let i = 0; i < 23; i++) {
    const raw = { steer: 0.735, throttle: 0.442, brake: 0.952 };
    assert.deepEqual(driver.sample(c, raw), left.sample(snapshot, raw));
    assert.equal(driver.command.throttle, 0.442);
    assert.equal(driver.command.brake, 0.952);
    assert.ok(driver.command.rack > 0);
  }
  assert.equal(driver.sample(c, { steer: 1 }, 'wheel').rack, LOCK);
  assert.equal(driver.sample(c, { steer: -1 }, 'wheel').rack, -LOCK);
});

test('a short key tap gives fine movement and a sustained key reaches cornering load', () => {
  for (const gravel of [0, 1]) {
    const driver = new Driver();
    const { c, tick } = rolling({ gravel, aids: { esc: true } }, 115, 4);
    for (let i = 0; i < RATE; i++) tick(driver.sample(c, { keys: true, steer: i < 12 ? 1 : 0 }));
    assert.ok(c.z > 0.064 && c.z < 0.32, 'tap moved ' + c.z);
    let load = 0;
    for (let i = 0; i < RATE; i++) {
      tick(driver.sample(c, { keys: true, steer: 1 }));
      load = Math.max(load, c.rightG);
    }
    assert.ok(load > (gravel ? 0.58 : 1.19) && load < (gravel ? 0.69 : 1.4));
  }
});

test('stability control corrects a yaw impulse using the outside caliper and can be disabled', () => {
  function kick(esc, dir) {
    const { c, tick } = rolling({ aids: { esc } }, 124, 4);
    c.wu = -dir * 0.72;
    let corrected = 0;
    for (let i = 0; i < 2 * RATE; i++) {
      tick({});
      const [left, right] = c.wheels;
      if ((left.brakeTorque - right.brakeTorque) * dir > 22) corrected++;
      assert.equal(c.steer, 0);
      assert.equal(c.brake, 0);
    }
    return { lateral: Math.abs(c.z), corrected };
  }
  for (const side of [-1, 1]) {
    const raw = kick(false, side),
      sport = kick(true, side);
    assert.equal(raw.corrected, 0);
    assert.ok(sport.corrected >= 17 && sport.corrected < 32);
    assert.ok(sport.lateral > 1 && sport.lateral < raw.lateral * 0.79);
  }
});

test('finite-rate arrow keys can drive, turn and brake for the complete lap', () => {
  const result = testLap(new Circuit(), { ticks: 30 });
  assert.ok(result.time > 142 && result.time < 157 && result.peak > 185);
  assert.equal(result.hit, 0);
  assert.equal(result.off, 0);
  assert.ok(result.steers < 2 * result.time && result.pedals > 45);
});

test('releasing a real key follows the same ramp as a zero command from a keyboard driver', () => {
  for (const gp of [false, true])
    for (const speed of [40, 80, 110, 147, 201, 277]) {
      const d = new Driver(),
        sim = new Driver();
      const { c, tick } = rolling({ gp, aids: { esc: true } }, speed, speed < 80 ? 2 : speed < 125 ? 4 : 6);
      for (let i = 0; i < 120; i++) {
        const key = Number(i < 18) - Number(i >= 72 && i < 89);
        const a = d.sample(c, { keys: !!key, steer: key }),
          b = sim.sample(c, { keys: true, steer: key });
        assert.equal(a.rack, b.rack);
        tick(a);
      }
      d.sample(c, { keys: true, steer: 1 });
      d.sample(c, { steer: -0.53 });
      assert.equal(d.digital, false);
    }
});
