// One full standing-start Time Trial. Generate discrete key states at
// 200 ms intervals on Node. Drive the shipped game with DOM key
// transitions on the same physics ticks, leaving its real RAF, clock,
// graphics settings, dashboard, ghost and audio running. WET=1 runs a
// six-car Sprint instead. Read a virtual controller once per real
// animation frame, so the exact line and finish time vary with load.
import assert from 'node:assert/strict';
import { Circuit } from '../../coast/core/ground.mjs';
import { BYTES } from '../../coast/core/tape.mjs';
import { Session } from '../../coast/session.mjs';
import { testLap } from './controls.mjs';
import { samples } from './grandprix.mjs';
import { open, ready, action } from './menu.mjs';
import { visit } from './browser.mjs';

function keys() {
  const road = new Circuit();
  const session = new Session(road, { mode: 'trial', level: 0, gp: true });
  const seq = [];
  let braking = 0;
  session.stepHooks.push((r) => {
    if (r.live && r.player.brake > 0.3) braking++;
  });
  const summary = testLap(road, {
    session,
    ...samples.keys,
    report(r, input) {
      const bits =
        (input.throttle ? 1 : 0) | (input.brake ? 2 : 0) | (input.steer < 0 ? 4 : input.steer > 0 ? 8 : 0);
      seq.push(bits);
    },
  });
  assert.ok(summary.time > 104 && summary.time < 109);
  assert.equal(summary.hit, 0);
  seq.push(0);
  // Keep the complete eight-byte commands, including steering, gear
  // changes and aids. The key transitions must reproduce this exact tape.
  const commands = session.tape.pages.map((p) => Buffer.from(p.view.buffer).toString('base64'));
  return { seq, summary: { ...summary, braking, commands, ticks: session.tape.count } };
}

const wet = process.env.WET === '1';
const { seq, summary } = wet ? { seq: null, summary: {} } : keys();
const quality = process.env.QUALITY || 'auto';
const seat = process.env.SEAT || 'chase';
const sky = process.env.SKY || (wet ? 'dusk' : 'fog');
const measure = process.env.GPU === '1';
const touch = process.env.TOUCH === '1';
const fence = process.env.FENCE === '1';

async function trial(page) {
  await open(page);
  await page.waitForFunction(ready);
  await action(page, 'events');
  if (!wet) {
    await action(page, 'select-trial');
    await page.waitForFunction(() => window.club.previewLap?.time > 0, null, { timeout: 12500 });
  }
  await runLap(page);
  if (process.env.REPEAT === '1') {
    // Retain the same game, browser and WebGL context, including the
    // actual frame-time history that Auto uses on the next start.
    await page.evaluate(() => window.measurement.restore());
    await runLap(page);
  }
}

async function runLap(page) {
  await page.evaluate(
    async ({ seq, quality, seat, sky, wet, measure, fence, touch }) => {
      const g = window.club;
      const kit = wet ? await import('/tools/coast/capture/tester.mjs') : null;
      const pad = wet ? new kit.TestPad() : null;
      if (wet) {
        pad.connect();
        g.p.steering = 'wheel';
      }
      Object.assign(g.p, { quality, seat, sky, wet });
      // Keep both pads on screen throughout a touch-layout check.
      // The programmed lap still uses keys or the simulated gamepad.
      if (touch) g.p.touch = 'on';
      g.drive.apply();
      await g.launch(wet ? 'sprint' : 'trial', 77);
      const { session: s, drive: d } = g;
      const keys = ['KeyW', 'KeyS', 'KeyA', 'KeyD'];
      let current = 0;
      const hits = (window.measurement = {
        edges: 0,
        frames: [],
        cost: [],
        levels: new Set(),
        dropped: 0,
        braking: 0,
        cornering: 0,
        pressure: 0,
        peak: 0,
        decel: 0,
        speed: 0,
        raster: new Set(),
        pads: new Set(),
        areas: { seal: [], dirt: [] },
        timer: null,
        gpu: [],
        pending: [],
        discarded: 0,
        painted: 0,
        completed: [],
        backlog: [],
        waiting: [],
      });
      const press = () => {
        const next = seq[s.tape.count] || 0;
        for (let i = 0; i < keys.length; i++) {
          const mask = 1 << i;
          if ((next ^ current) & mask) {
            const code = keys[i];
            window.dispatchEvent(
              new KeyboardEvent(next & mask ? 'keydown' : 'keyup', {
                code,
                key: code.slice(-1).toLowerCase(),
                bubbles: true,
                cancelable: true,
              }),
            );
            hits.edges++;
          }
        }
        current = next;
      };
      s.stepHooks.push(() => {
        const r = s.race;
        if (r.finished && !hits.finishTick) hits.finishTick = s.tape.count;
        if (!wet) press();
        if (r.live) {
          // A digital key goes all the way to one. The virtual driver
          // uses light trigger pressure on water and a linear steering
          // axis. Check the deceleration too, excluding the grid hold.
          if (r.player.brake > (wet ? 0.04 : 0.3)) hits.braking++;
          if (Math.abs(r.player.steer) > (wet ? 0.012 : 0.04)) hits.cornering++;
          if (r.ticks > 30 && r.player.speed > 8) {
            hits.pressure += r.player.brake;
            hits.peak = Math.max(hits.peak, r.player.brake);
            hits.speed = Math.max(hits.speed, r.player.speed);
            if (r.player.brake > 0.04) hits.decel = Math.max(hits.decel, -r.player.forwardG);
          }
        }
      });
      const originalPoll = g.controls.poll;
      const originalRun = d.run;
      hits.restore = () => {
        if (pad) pad.move({});
        g.controls.poll = originalPoll;
        d.run = originalRun;
      };
      if (wet) {
        const driver = new kit.Wheel(s.race, { wait: 78 });
        const poll = g.controls.poll.bind(g.controls);
        g.controls.poll = () => {
          pad.move(driver.read());
          hits.edges++;
          poll();
        };
      } else press();
      const run = d.run.bind(d);
      const gl = d.venue.stage.renderer.getContext();
      const timer = measure && gl.getExtension('EXT_disjoint_timer_query_webgl2');
      hits.timer = !!timer;
      // Sample every tenth frame. Only read a result once the GPU has
      // completed it. A change in its clock invalidates pending queries.
      const collect = () => {
        const pending = hits.pending;
        if (!pending.length) return;
        const invalid = gl.getParameter(timer.GPU_DISJOINT_EXT);
        while (pending.length && (invalid || gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE))) {
          const q = pending.shift();
          if (invalid) hits.discarded++;
          else hits.gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
          gl.deleteQuery(q);
        }
      };
      // Check completion without waiting or reading pixels. Fences run
      // only in this measurement harness. Mark every draw and sample as
      // often as the game's display callback. Report throughput after
      // draining the queue. It is not the screen's presentation rate.
      const retire = () => {
        const queue = hits.waiting;
        while (queue.length) {
          const sync = queue[0];
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.TIMEOUT_EXPIRED) break;
          if (status === gl.WAIT_FAILED) throw Error('Unable to read a frame fence');
          gl.deleteSync(queue.shift());
          hits.completed.push(performance.now());
        }
      };
      if (fence) hits.retire = retire;
      let prev;
      d.run = (ms) => {
        const start = performance.now(),
          active = g.scene === 'race' && s.race.live;
        if (fence) retire();
        if (timer) collect();
        const station = s.race.player.frame.s;
        const query =
          active && timer && hits.frames.length % 10 === 0 && hits.pending.length < 16
            ? gl.createQuery()
            : null;
        if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
        const before = d.venue.stage.count;
        const called = performance.now();
        run(ms);
        const took = performance.now() - called;
        if (query) {
          gl.endQuery(timer.TIME_ELAPSED_EXT);
          hits.pending.push(query);
        }
        if (!active) return;
        if (d.venue.stage.count > before) {
          hits.painted++;
          if (fence) {
            const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (!sync) throw Error('Unable to put a fence after the draw');
            hits.backlog.push(hits.waiting.length);
            hits.waiting.push(sync);
          }
        }
        const tag = station >= s.race.road.gravel ? 'dirt' : 'seal';
        if (prev !== undefined) hits.areas[tag].push(start - prev);
        prev = start;
        hits.pads.add(!!g.hud?.touch);
        hits.raster.add(`${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`);
        hits.frames.push(start);
        hits.cost.push(took);
        hits.levels.add(d.venue.stage.quality);
        hits.dropped = d.clock.dropped;
      };
    },
    { seq, quality, seat, sky, wet, measure, fence, touch },
  );
  await page.waitForFunction(() => ['lost', 'results', 'paused'].includes(window.club.scene), null, {
    timeout: 265000,
    polling: 250,
  });
  if (fence)
    await page.waitForFunction(
      () => {
        const m = window.measurement;
        m.retire();
        return !m.waiting.length;
      },
      null,
      { timeout: 5000 },
    );
  const { commands, ...end } = await page.evaluate(() => {
    const g = window.club,
      hits = window.measurement;
    const { frames, cost } = hits;
    const n = frames.length;
    const elapsed = frames.at(-1) - frames[0];
    const step = frames
      .slice(1)
      .map((v, i) => v - frames[i])
      .sort((a, b) => a - b);
    const spread = (a) => [0.5, 0.95, 0.99, 1].map((k) => +a[Math.floor((a.length - 1) * k)]?.toFixed(2));
    return {
      scene: g.scene,
      commands: g.session.race.wet
        ? null
        : g.session.tape.pages.map((p) => btoa(String.fromCharCode(...new Uint8Array(p.view.buffer)))),
      ticks: hits.finishTick,
      rollOut: g.session.tape.count - hits.finishTick,
      mobile: g.mobile,
      compact: g.drive.venue.stage.compact,
      targetHz: g.drive.budget.target,
      smoothRun: g.drive.budget.stableRun,
      sharpened: g.drive.budget.sharp,
      pads: [...hits.pads],
      raster: [...hits.raster],
      areas: Object.fromEntries(
        Object.entries(hits.areas).map(([key, a]) => [key, spread(a.sort((x, y) => x - y))]),
      ),
      painted: hits.painted,
      completed: hits.retire
        ? {
            n: hits.completed.length,
            fps: +((hits.completed.length * 1000) / (hits.completed.at(-1) - frames[0])).toFixed(2),
            priorOutstanding: spread(hits.backlog.sort((a, b) => a - b)),
            // Polling at animation-frame boundaries adds up to one
            // display interval. Include renderer CPU time and queueing.
            msToObservation: spread(hits.completed.map((v, i) => v - frames[i]).sort((a, b) => a - b)),
          }
        : null,
      gpu: hits.timer
        ? { count: hits.gpu.length, ms: spread(hits.gpu.sort((x, y) => x - y)), discarded: hits.discarded }
        : null,
      time: g.session?.race.you.finish,
      hits: g.session?.race.you.impacts,
      coach: g.session?.usedCoach,
      rank: g.session.race.you.rank,
      wet: g.session.race.wet,
      gp: g.session.race.gp,
      items: !!g.session.race.items,
      valid: g.session.race.wet ? g.session.log.now.clean : !!g.journal.readLap(false),
      pedals: hits.braking,
      steering: hits.cornering,
      brakeSeconds: hits.pressure / 120,
      peakBrake: hits.peak,
      brakingG: hits.decel,
      topKmh: hits.speed * 3.6,
      audio: g.audio.kind,
      edges: hits.edges,
      levels: [...hits.levels],
      n,
      frames: spread(step),
      cost: spread(cost.sort((a, b) => a - b)),
      fps: +(((n - 1) * 1000) / elapsed).toFixed(2),
      late: step.filter((t) => t > 25).length,
      dropped: hits.dropped,
      err: g.drive.venue.stage.renderer.getContext().getError(),
    };
  });
  console.dir({ quality, seat, sky, expected: summary.time, ...end }, { depth: 4 });
  assert.equal(end.scene, 'results');
  assert.equal(end.wet, wet);
  assert.equal(end.gp, true);
  assert.equal(end.items, wet);
  assert.equal(end.painted, end.n);
  if (fence) assert.equal(end.completed.n, end.painted);
  if (touch) {
    assert.deepEqual(end.pads, [true]);
    if (quality === 'auto') assert.equal(end.compact, true);
  }
  if (wet) {
    assert.ok(end.time > 112 && end.time < 142);
    assert.ok(end.pedals > 700);
  } else {
    assert.equal(end.time, summary.time);
    assert.equal(end.pedals, summary.braking);
    assert.equal(end.ticks, summary.ticks);
    // The live player coasts through the flag for the finish shot.
    // Match the entire tape up to the actual crossing.
    const bytes = (parts) =>
      Buffer.concat(parts.map((item) => Buffer.from(item, 'base64'))).subarray(0, end.ticks * BYTES);
    const observed = bytes(commands),
      target = bytes(summary.commands);
    assert.equal(observed.length, end.ticks * BYTES);
    assert.ok(
      observed.equals(target),
      'Live commands first differ at tick ' +
        Math.floor(observed.findIndex((a, i) => a !== target[i]) / BYTES),
    );
    assert.ok(end.rollOut >= 220 && end.rollOut <= 229);
    console.log(end.ticks, 'live commands match the simulated lap byte for byte');
  }
  assert.equal(end.hits, 0);
  assert.equal(end.coach, false);
  assert.ok(end.valid && end.steering > 2800 && end.edges > 120);
  assert.ok(end.brakeSeconds > 1.6 && end.peakBrake > 0.12 && end.brakingG > 0.44 && end.topKmh > 130);
  assert.equal(end.err, 0);
}
await visit(trial, {
  file: 'race.html',
  context: { hasTouch: touch, deviceScaleFactor: Number(process.env.DPR) || 1 },
  width: Number(process.env.W) || 1920,
  height: Number(process.env.H) || 1080,
});
