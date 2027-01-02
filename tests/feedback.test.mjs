import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Feedback } from '../coast/feedback.mjs';
import { rolling } from '../tools/coast/measure.mjs';
import { RATE } from '../coast/core/step.mjs';

function sequence(options, v, pedal) {
  const { c, tick } = rolling(options, v, 3);
  const meter = new Feedback(),
    s = [];
  for (let i = 0; i < RATE * 2; i++) {
    tick(pedal);
    meter.tick(c);
    const { strong, weak, left, right } = meter;
    for (const value of [strong, weak, left, right]) assert.ok(value >= 0 && value <= 1);
    s.push({ strong, weak, left, right });
  }
  return s;
}
const mean = (seq, k) => seq.reduce((s, x) => s + x[k], 0) / seq.length;

test('the pedals report which end of the friction circle the driver has reached', () => {
  const brake = sequence({}, 105, { brake: 1 });
  const lock = sequence({ aids: { abs: false } }, 105, { brake: 1 });
  const go = sequence({ aids: { tc: false } }, 0, { throttle: 1 });
  assert.ok(brake.every((x) => x.right === 0));
  assert.ok(mean(brake, 'left') > 0.25 && mean(brake, 'left') < 0.61);
  assert.ok(mean(lock, 'left') > 0.69);
  let high = 0;
  for (let i = 1; i < brake.length; i++) if (brake[i].left > 0.61 && brake[i - 1].left <= 0.61) high++;
  assert.ok(high > 11 && high < 20);
  assert.ok(go.every((x) => x.left === 0));
  assert.ok(mean(go, 'right') > 0.3);
  assert.ok(mean(sequence({}, 0, { throttle: 1 }), 'right') < 0.25);
});

test('loose road is felt only while moving and a smooth cruise is quiet', () => {
  const dirt = sequence({ gravel: 1 }, 100, { throttle: 0.17 });
  const dry = sequence({}, 100, { throttle: 0.17 });
  assert.ok(sequence({ gravel: 1 }, 0, {}).every((x) => !x.weak && !x.strong && !x.left && !x.right));
  assert.ok(mean(dry, 'weak') < 0.01);
  assert.ok(mean(dirt, 'weak') > 0.06);
  assert.ok(mean(sequence({}, 105, { steer: 0.88 }), 'weak') > 0.12);
});

test('a one-tick body impact persists across a slow video frame, without editing the car', () => {
  const { c, tick } = rolling({}, 104);
  const meter = new Feedback();
  tick({});
  c.hit = 6.1;
  const copy = structuredClone(c);
  meter.tick(c);
  assert.deepEqual(c, copy);
  assert.ok(meter.strong > 0.9);
  c.hit = 0;
  for (let i = 0; i < 4; i++) meter.tick(c);
  assert.ok(meter.strong > 0.45);
  for (let i = 0; i < 36; i++) meter.tick(c);
  assert.ok(meter.strong < 0.015);
});

const fake = () => ({
  calls: [],
  stops: 0,
  effects: ['trigger-rumble', 'dual-rumble'],
  reset() {
    this.stops++;
    return Promise.resolve('complete');
  },
  playEffect(type, p) {
    this.calls.push({ type, ...p });
    return Promise.resolve('preempted');
  },
});
test('an actuator receives only bounded short bursts and stops on disable, switch and exit', () => {
  const a = fake(),
    b = fake();
  const A = { vibrationActuator: a },
    B = { vibrationActuator: b };
  const f = new Feedback();
  f.weak = 0.27;
  f.left = 0.74;
  for (let i = 0; i < 240; i++) f.send(A, 0.82, (1000 * i) / 240);
  assert.equal(a.calls.length, 40);
  assert.ok(
    a.calls.every(
      (x) => x.type === 'trigger-rumble' && x.leftTrigger > 0.5 && x.rightTrigger === 0 && x.duration < 83,
    ),
  );
  f.send(A, 0, 999);
  assert.equal(a.stops, 1);
  f.send(A, 1, 1010);
  f.send(B, 1, 1015);
  assert.equal(a.stops, 2);
  f.clear();
  f.clear();
  assert.equal(b.stops, 1);
  f.send(B, 1, 1090);
  assert.equal(b.calls.length, 1);
});

test('unsupported and rejected effects cannot spam calls or reject outside the frame', async () => {
  const a = fake(),
    b = fake(),
    f = new Feedback();
  const pad = { vibrationActuator: a };
  a.playEffect = function (type, data) {
    this.calls.push({ type, ...data });
    return Promise.reject(new Error('Unavailable'));
  };
  f.left = 0.8;
  f.send(pad, 1, 1);
  await Promise.resolve();
  f.send(pad, 1, 32);
  await Promise.resolve();
  for (let i = 80; i < 500; i += 32) f.send(pad, 1, i);
  assert.deepEqual(
    a.calls.map((x) => x.type),
    ['trigger-rumble', 'dual-rumble'],
  );
  assert.ok(a.calls[1].weakMagnitude > 0.15);
  assert.equal(a.calls[1].leftTrigger, undefined);
  b.effects = undefined;
  b.reset = () => {
    throw Error('gone');
  };
  f.send({ vibrationActuator: b }, 1, 530);
  assert.equal(b.calls[0].type, 'dual-rumble');
  f.send(null, 1, 540);
  f.send({}, 1, 590);
  f.clear();
});

test('collect, impact and a double swat stay off the pedal motors and ignore rival duels', () => {
  const { c } = rolling({}, 0);
  const cue = (type, i, who, age = 1) => {
    const driver = new Feedback();
    driver.tick(c, { ticks: age + 75, items: { events: [{ type, i, who, tick: 75 }] } });
    assert.equal(driver.left + driver.right, 0);
    return [driver.strong, driver.weak];
  };
  const hit = cue('hit', 0, 1);
  const launch = cue('cast', 0, 1);
  const pickup = cue('take', 0, -1);
  assert.ok(hit[0] > launch[0] && launch[0] > 0);
  assert.ok(!pickup[0] && pickup[1] > 0);
  assert.ok(cue('return', 0, 2)[1] > pickup[1]);
  assert.deepEqual(cue('return', 0, 2, 9), [0, 0]);
  assert.ok(cue('return', 0, 2, 16)[1] > 0);
  assert.deepEqual(cue('return', 0, 2, 22), [0, 0]);
  assert.deepEqual(cue('hit', 2, 1), [0, 0]);
});
