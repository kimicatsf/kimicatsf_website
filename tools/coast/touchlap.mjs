// A full race-clock lap through the visible touch UI of the shipped
// page. Two touches stay down for the entire drive. As on a phone,
// dispatch, hit testing, pointer capture, event merging, travel, pedal
// handover and pressure all affect the car. Runs on desktop Chromium.
// This measures interaction and physics, not phone GPU performance.
import assert from 'node:assert/strict';
import { Circuit } from '../../coast/core/ground.mjs';
import { Line, pace } from '../../coast/core/line.mjs';
import { clamp } from '../../coast/core/math.mjs';
import { METRICS } from '../../coast/core/formula.mjs';
import { RATE } from '../../coast/core/step.mjs';
import { axisFor, previewLine } from './controls.mjs';
import { open, ready, wait } from './menu.mjs';
import { visit } from './browser.mjs';

const width = Number(process.env.W) || 844,
  height = Number(process.env.H) || 390;
const road = new Circuit();
const plan = pace(new Line(road, 0.77), { gp: true, grip: 0.81, braking: 0.67, power: 0.7 });
const frame = {},
  look = {},
  speed = {};

function point(rect, xt, yt, id) {
  return {
    x: Math.round(rect.x + rect.width * xt),
    y: Math.round(rect.y + rect.height * yt),
    id,
    radiusX: 6,
    radiusY: 6,
    force: 1,
  };
}

async function drive(page) {
  const tap = (name) => page.locator(`[data-act="${name}"]:visible`).first().tap({ timeout: 7000 });
  const rect = (pad) => page.locator(`[data-drive="${pad}"]:visible`).boundingBox();
  const client = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
  await open(page);
  await page.waitForFunction(ready);
  await tap('events');
  await tap('select-trial');
  await page.waitForFunction(() => window.club.previewLap?.time > 0);
  await tap('begin');
  await wait(page, 'race');
  const steer = await rect('steer');
  const pedals = { throttle: await rect('throttle'), brake: await rect('brake') };
  console.dir({ width, height, steer, pedals });
  await send('touchStart', point(steer, 0.5, 0.5, 1), point(pedals.throttle, 0.5, 0.16, 2));
  await page.waitForFunction(() => window.club.controls.pointers.size === 2);
  const start = Date.now();
  let pedal = 'throttle',
    pivot = 0;
  const steps = [],
    axes = new Set(),
    gas = new Set(),
    brakes = new Set();
  let off = 0,
    swaps = 0,
    next = 0,
    peak = 0,
    loose = 0;
  while (true) {
    const o = await page.evaluate(() => {
      const g = window.club,
        r = g.session.race,
        c = r.player,
        { s, d, half } = c.frame;
      const loose = c.wheels.every((w) => w.ground.gravel > 0.5);
      const { x, z, vx, vz, speed, F } = c;
      return {
        x,
        z,
        vx,
        vz,
        speed,
        F: { x: F.x, z: F.z },
        frame: { s, d, half, loose },
        time: r.time,
        live: r.live,
        done: r.finished,
        pads: g.hud.touch,
        pointers: g.controls.pointers.size,
        raw: g.controls.raw,
      };
    });
    if (o.done) break;
    const t = Date.now() - start;
    assert.ok(t < 220000, 'Touch driver timed out');
    assert.ok(o.pads);
    assert.equal(o.pointers, 2);
    if (!o.live) {
      await page.waitForTimeout(32);
      continue;
    }
    if (pivot) steps.push(t - pivot);
    pivot = t;
    const { s, half, d } = o.frame;
    if (Math.abs(d) + 0.5 * METRICS.width > half) off++;
    if (o.frame.loose) loose++;
    peak = Math.max(peak, o.speed * 3.6);
    if (o.time >= next) {
      console.log(
        o.time.toFixed(2),
        's',
        Math.round(s),
        'm',
        Math.round(3.6 * o.speed),
        'km/h',
        off,
        'shoulder samples',
      );
      next += 20;
    }
    plan.line.at(s, frame);
    const { k, maxK, throttle, brake } = previewLine(
      o,
      plan,
      frame,
      0.595,
      Math.round(0.091 * RATE),
      look,
      speed,
    );
    const turn = axisFor(clamp(k / maxK, -1, 1));
    const left = point(steer, 0.5 + 0.5 * Math.sign(turn) * (0.047 + 0.803 * Math.abs(turn)), 0.5, 1);
    if (o.raw.throttle > 0 && o.raw.throttle < 1) gas.add(o.raw.throttle);
    if (o.raw.brake > 0 && o.raw.brake < 1) brakes.add(o.raw.brake);
    axes.add(o.raw.steer);
    const to = pedal === 'throttle' ? (brake > 0.11 ? 'brake' : pedal) : throttle > 0.13 ? 'throttle' : pedal;
    // The initial press sets the anchor. When changing pedals this
    // right thumb crosses the gap, still captured by its original pad.
    const pressure = to === 'throttle' ? throttle : brake;
    if (to !== pedal) swaps++;
    pedal = to;
    const right = point(pedals[pedal], 0.5, 0.16 + 0.8 * (1 - pressure), 2);
    await send('touchMove', left, right);
    await page.waitForTimeout(44);
  }
  await send('touchEnd');
  await wait(page, 'results');
  const result = await page.evaluate(() => {
    const g = window.club;
    const r = g.session.race;
    return {
      time: r.you.finish,
      hits: r.you.impacts,
      coach: g.session.usedCoach,
      valid: !!g.journal.readLap(false),
      pointers: g.controls.pointers.size,
    };
  });
  steps.sort((a, b) => a - b);
  console.dir({
    ...result,
    peak,
    off,
    loose,
    swaps,
    axisSteps: axes.size,
    throttleSteps: gas.size,
    brakeSteps: brakes.size,
    moves: steps.length + 1,
    intervals: [0.5, 0.95, 0.99, 1].map((p) => steps[Math.floor(p * (steps.length - 1))]),
  });
  assert.equal(result.pointers, 0);
  assert.equal(result.hits, 0);
  assert.equal(result.coach, false);
  assert.ok(result.valid && result.time > 90 && result.time < 132);
  assert.ok(steps.length > 700 && peak > 230 && loose > 120);
  assert.ok(swaps >= 8 && axes.size > 45 && gas.size > 12 && brakes.size > 7);
}
await visit(drive, {
  width,
  height,
  type: 'chromium',
  context: { hasTouch: true, deviceScaleFactor: Number(process.env.DPR) || 3 },
});
