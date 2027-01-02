import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Bay, blast } from '../coast/sound/bay.mjs';
import { FRONT, REAR } from '../coast/core/formula.mjs';
import { FINAL, TEETH, PINION } from '../coast/core/power.mjs';
import { Race } from '../coast/core/race.mjs';
import { use } from '../coast/core/items.mjs';
import { YARN, GUARD } from '../coast/core/pickups.mjs';
import { Circuit } from '../coast/core/ground.mjs';
import { Stream } from '../coast/sound/stream.mjs';
import { switchSound } from '../coast/sound/switches.mjs';
import { Motor } from '../coast/sound/kernel.mjs';
import {
  Snapshot,
  DECK,
  SOUNDS,
  WEATHER,
  WORDS,
  TOYS,
  vehicleAt,
  wheelAt,
} from '../coast/sound/snapshot.mjs';

const code = new WebAssembly.Module(readFileSync(new URL('../coast/media/audio.wasm', import.meta.url)));
const newBus = (rate = 48000) => new Motor(code, rate);
function constant(rpm, load = 1, rate = 48000, view = {}) {
  const bus = newBus(rate);
  const race = new Race(new Circuit(), { mode: 'trial' });
  const c = race.player;
  c.engine.rpm = rpm;
  c.throttle = c.engine.load = c.engine.boost = load;
  bus.state.set(new Snapshot().take(race, view));
  return bus;
}
function render(bus, duration = 1) {
  const n = Math.round(bus.rate * duration),
    l = new Float32Array(n),
    r = new Float32Array(n);
  bus.play(l, r);
  return { l, r };
}
function power(x) {
  return x.reduce((s, v) => s + v * v, 0) / x.length;
}
// Single-bin measurement. The narrow peak at the firing frequency should
// follow 2 * rpm / 60 regardless of device sample rate.
function strength(x, hz, rate) {
  const step = (2 * Math.PI * hz) / rate;
  let a = 0,
    b = 0;
  for (let i = 0; i < x.length; i++) {
    a += Math.cos(i * step) * x[i];
    b += Math.sin(i * step) * x[i];
  }
  return (2 * (a * a + b * b)) / (x.length * x.length);
}
test('the checked-in mix runs without imports and accepts non-standard output lengths', () => {
  assert.equal(WebAssembly.Module.imports(code).length, 0);
  const bus = constant(5900);
  assert.equal(bus.state.length, WORDS);
  const clock = bus.api.memory.buffer;
  const l = new Float32Array(2054),
    r = new Float32Array(2054);
  l.fill(2);
  r.fill(2);
  bus.play(l, r, 1, 2053);
  for (const out of [l, r]) {
    assert.equal(out[0], 2);
    assert.equal(out[2053], 2);
    assert.ok(out.subarray(1, 2053).every((v) => Math.abs(v) <= 1));
  }
  bus.api.reset(bus.rate);
  const check = render(bus, 2052 / bus.rate);
  assert.deepEqual(l.subarray(1, 2053), check.l);
  assert.deepEqual(r.subarray(1, 2053), check.r);
  assert.equal(bus.api.memory.buffer, clock);
});
test('valve timing in audio follows actual crank speed across output formats', () => {
  for (const rate of [24000, 44100, 48000, 96000]) {
    for (const rpm of [3900, 6720]) {
      const bus = constant(rpm, 1, rate);
      const x = render(bus).l.subarray(rate / 2);
      const hz = rpm / 30,
        peak = strength(x, hz, rate);
      assert.ok(peak > power(x) * 0.15);
      assert.ok(peak > strength(x, hz + 12, rate) * 35);
      assert.ok(peak > strength(x, hz - 12, rate) * 35);
    }
  }
});
test('the final drive and selected pair follow rear wheel speed even if the fronts lock', () => {
  // A bench test at fixed crank rpm. Split rear wheel speed across
  // the differential, then stop the rears and turn just the fronts.
  // Subtracting the runs isolates the two mesh tones in the final mix.
  const shaft = 67;
  const measure = (rate, gear, rear, front = 0) => {
    const race = new Race(new Circuit(), { mode: 'trial' });
    const c = race.player;
    Object.assign(c.engine, { rpm: 5630, gear, load: 1, boost: 1, clutch: 330 });
    c.throttle = 1;
    const spin = (shaft * 2 * Math.PI) / FINAL;
    const wheel = [front, front, 0.84 * rear, 1.16 * rear];
    for (let i = 0; i < wheel.length; i++) c.wheels[i].spin = wheel[i] * spin;
    const bus = newBus(rate);
    bus.state.set(new Snapshot().take(race, { seat: 'driver', effects: 0, ambient: 0 }));
    assert.ok(Math.abs(bus.state[vehicleAt(0) + 10] - shaft * rear * 2 * Math.PI) < 0.00005);
    return render(bus).l.subarray(rate / 2);
  };
  for (const rate of [16000, 48000]) {
    for (const gear of [-1, 1, 4, 6]) {
      const car = measure(rate, gear, 1);
      const fromFront = measure(rate, gear, 0, 1);
      const only = car.map((v, i) => v - fromFront[i]);
      for (const teeth of [TEETH[Math.max(gear, 0)], PINION]) {
        const f = teeth * shaft;
        const powerAt = (f) => strength(only, f, rate);
        const peak = powerAt(f);
        const others = Math.max(powerAt(f + 6), powerAt(f - 6), powerAt(f + 10), powerAt(f - 10));
        assert.ok(peak > power(car) * 0.00019 && peak > others * 100, `gear ${gear}, ${f} Hz at ${rate}`);
      }
    }
  }
});
test('a closed throttle at the same rpm changes the combustion sound', () => {
  const coast = render(constant(6240, 0)).l;
  const driven = render(constant(6240)).l;
  assert.ok(power(driven) > power(coast) * 4);
});
test('the two ears and all five driving perspectives stay distinct', () => {
  const tracks = ['chase', 'low', 'hood', 'bumper', 'driver'].map((seat) =>
    render(constant(5740, 1, 48000, { seat })),
  );
  for (const { l, r } of tracks) {
    assert.ok(power(l.map((a, i) => a - r[i])) > power(l) * 0.0009);
  }
  for (const a of tracks)
    for (const b of tracks)
      if (a !== b) {
        assert.ok(power(a.l.map((x, i) => x - b.l[i])) > power(a.l) * 0.034);
      }
});
test('multiple physics ticks retain limiter duty, road contact and the strongest impact', () => {
  const r = new Race(new Circuit(), { mode: 'prix' }),
    snap = new Snapshot();
  const c = r.player;
  for (let i = 0; i < 4; i++) {
    c.engine.revCut = i === 1;
    c.engine.load = i === 1 ? 0 : 1;
    c.hit = i === 2 ? 4 : 0.5;
    c.wallHit = i === 2 ? -1 : 1;
    c.scrape = i === 2 ? 17 : 2;
    c.wheels[3].dq = i === 0 ? -2 : 1;
    snap.tick(r);
  }
  const a = snap.take(r);
  assert.ok(a.every(Number.isFinite));
  assert.equal(a[7], 7);
  const k = vehicleAt(0);
  assert.equal(a[k + 1], 0.75);
  assert.equal(a[k + 8], 0.25);
  assert.equal(a[k + 21], 4);
  assert.equal(a[k + 22], 17);
  assert.equal(a[k + 24], -1);
  assert.equal(a[wheelAt(3) + 7], 2);
  const b = snap.take(r);
  assert.equal(b[k + 21], 0);
  assert.equal(b[k + 22], 0);
});

function tireState({
  corner = 0,
  slip = 0,
  loose = 0,
  swept = 0,
  kerb = 0,
  load = 3700,
  velocity = 26.1,
} = {}) {
  const bus = constant(3000, 0);
  bus.state[vehicleAt(0) + 16] = 0;
  bus.state[1] = 0;
  for (let i = 0; i < 4; i++) bus.state[wheelAt(i) + 3] = 0;
  const k = wheelAt(corner);
  bus.state[k] = velocity / (corner < 2 ? FRONT : REAR).roll;
  bus.state[k + 1] = slip;
  bus.state[k + 2] = Math.min(1, slip / 0.052 / velocity);
  bus.state[k + 3] = load;
  bus.state[k + 4] = loose;
  bus.state[k + 6] = kerb;
  bus.state[k + 12] = slip;
  bus.state[k + 14] = swept;
  bus.state[k + 17] = velocity;
  bus.state[k + 19] = load * slip;
  return bus;
}
function band(x, lo, hi) {
  let total = 0;
  for (let f = lo; f <= hi; f += 9) total += strength(x, f, 48000);
  return total;
}
test('tread resonance follows saturation, disappears at lift-off and gives lateral information', () => {
  const left = render(tireState({ slip: 5 }));
  const right = render(tireState({ corner: 3, slip: 5 }));
  const loose = render(tireState({ slip: 5, loose: 1 }));
  const lifted = render(tireState({ slip: 5, load: 0 }));
  const straight = render(tireState());
  assert.ok(power(left.l) > 1.5 * power(left.r));
  assert.ok(power(right.r) > 1.5 * power(right.l));
  const high = band(left.l, 890, 1260);
  assert.ok(high > band(loose.l, 890, 1260) * 3);
  assert.ok(high > band(straight.l, 890, 1260) * 17);
  assert.ok(power(lifted.l) < 1e-10);
});
test('fewer stones strike the floor on the swept line', () => {
  const untouched = render(tireState({ loose: 1 }));
  const cleared = render(tireState({ loose: 1, swept: 1 }));
  assert.ok(band(untouched.l, 1770, 4470) > band(cleared.l, 1770, 4470) * 2);
});
test('rib frequency matches the modeled 87 cm pitch of the kerb', () => {
  for (const velocity of [26.1, 43.5]) {
    const strike = render(tireState({ velocity, kerb: 1 })).l;
    const f = Math.round(velocity / 0.87);
    assert.ok(strength(strike, 2 * f, 48000) > 20 * strength(strike, 2 * f + 9, 48000));
  }
});
test('a single collision decays even if the graphical frame is held', () => {
  const bus = tireState({ load: 0 });
  const at = vehicleAt(0);
  bus.state[at + 21] = 21;
  bus.state[at + 24] = 1;
  bus.state[at + 25] = 3;
  const { l, r } = render(bus, 1.7);
  assert.ok(power(r) > power(l));
  assert.ok(power(r.subarray(0, 4800)) > power(r.subarray(-4800)) * 200);
  assert.ok(r.every((x) => Math.abs(x) < 1));
});

function passAt(steps, screen) {
  const bus = newBus(),
    snap = new Snapshot(),
    race = new Race(new Circuit(), { mode: 'free' }),
    c = race.player;
  c.vx = c.speed = 50;
  c.vy = c.vz = c.y = c.F.z = 0;
  c.F.x = 1;
  c.z = 5;
  c.engine.rpm = 6000;
  c.engine.load = c.engine.boost = c.throttle = 1;
  const view = {
    external: true,
    camera: { position: { x: 0, y: 0, z: 0 }, right: { x: 1, y: 0, z: 0 } },
    effects: 0,
    ambient: 0,
    terrain: screen,
  };
  const l = new Float32Array(4 * bus.rate),
    r = new Float32Array(l.length);
  for (let i = 0; i < 480; i++) {
    c.x = (i / 120 - 2) * 50;
    race.ticks = i;
    snap.tick(race);
    if (i % steps === 0) {
      bus.state.set(snap.take(race, view));
      bus.play(l, r, i * 400, (i + steps) * 400);
    }
  }
  return { l, r };
}
test('the emitted note at 180 km/h moves from left to right and follows propagation time', () => {
  for (const step of [1, 4, 6]) {
    const { l, r } = passAt(step);
    for (const sign of [-1, 1]) {
      const from = sign === -1 ? 24000 : 144000;
      const x = l.subarray(from, from + 24000),
        y = r.subarray(from, from + 24000);
      if (sign === -1) assert.ok(power(x) > 2.4 * power(y));
      else assert.ok(power(y) > 2.4 * power(x));
      const hz = (200 * 343) / (343 + 50 * sign);
      const mic = sign === -1 ? x : y;
      assert.ok(strength(mic, hz, 48000) > power(mic) * 0.31);
      assert.ok(strength(mic, hz, 48000) > 30 * strength(mic, 200, 48000));
    }
  }
});
test('a high ridge interrupts the path from track to microphone', () => {
  const free = passAt(2),
    hill = passAt(2, { at: () => 6 });
  assert.ok(power(free.l.subarray(24000, 48000)) > 17 * power(hill.l.subarray(24000, 48000)));
});
test('the chasing microphone travels with the field, with no Doppler on a parallel car', () => {
  const race = new Race(new Circuit(), { mode: 'sprint' }),
    snap = new Snapshot();
  for (let tick = 0; tick < 150; tick++) {
    race.ticks = tick;
    for (let i = 0; i < race.pack.length; i++) {
      const c = race.pack[i];
      c.x = tick / 3;
      c.z = i * 3;
      c.vz = c.vy = c.y = 0;
      c.vx = 40;
    }
    snap.tick(race);
  }
  const values = snap.take(race);
  for (let i = 1; i < race.pack.length; i++) {
    assert.ok(Math.abs(values[vehicleAt(i) + 14]) < 0.001);
  }
});

function decay(tunnel, street) {
  const bus = constant(6345);
  bus.state[12] = 0.26;
  bus.state[13] = 0.18;
  bus.state[14] = tunnel;
  bus.state[15] = street;
  bus.state[28] = 19.9;
  bus.state[30] = 11;
  bus.state[31] = 16;
  bus.state[5] = 0;
  render(bus, 0.9);
  bus.state[vehicleAt(0) + 16] = 0;
  return render(bus, 2.8);
}
test('a shut-off motor decays faster on the coast than inside Oscar Tunnel', () => {
  const hill = decay(0, 0),
    city = decay(0, 1),
    bore = decay(1, 0);
  const tail = ({ l }) => power(l.subarray(9600, 19800));
  assert.ok(tail(hill) < tail(city) * 0.5);
  assert.ok(tail(city) < tail(bore) * 0.5);
  assert.ok(power(bore.l.subarray(-4800)) < 1e-6);
  assert.ok(power(bore.r.subarray(-4800)) < 1e-6);
});
test('an open portal passes direct sound, a cliff blocks it', () => {
  const road = new Circuit(),
    s = new Snapshot();
  const race = new Race(road, { mode: 'free' }),
    vehicle = race.player;
  const mic = road.at(2444, 0);
  const origin = road.at(2418, 0);
  vehicle.x = origin.px;
  vehicle.y = origin.h + 0.6;
  vehicle.z = origin.pz;
  road.at(2418, 0, vehicle.frame);
  const camera = { position: { x: mic.px, y: mic.h + 1, z: mic.pz }, right: vehicle.R };
  const view = { camera, external: true, terrain: { at: () => -10 } };
  const a = s.take(race, view);
  assert.equal(a[14], 1);
  assert.ok(a[vehicleAt(0) + 20] < 0.05);
  view.terrain.at = () => mic.h + 10;
  assert.ok(s.take(race, view)[vehicleAt(0) + 20] > 0.95);
});

const samples = gunzipSync(readFileSync(new URL('../coast/media/ambience.bin', import.meta.url)));
test('the bleachers wrap cleanly to the left of the car, even after a reset', () => {
  const race = new Race(new Circuit(), { mode: 'sprint' });
  const state = new Snapshot().take(race, { climate: 'day', effects: 0 });
  assert.ok(state[16] > 0 && state[17] < -0.38);
  assert.throws(() => new Motor(code, 48000, samples.subarray(1)));
  const bus = new Motor(code, 44100, samples);
  bus.state.set(state);
  for (let i = 0; i < race.pack.length; i++) bus.state[vehicleAt(i) + 16] = 0;
  const { l, r } = render(bus, 6.1);
  assert.ok(power(l) > power(r) * 1.51);
  assert.ok(power(l.subarray(44100 * 6)) > 0.000005);
  const start = 44100 * 6;
  assert.ok(Math.abs(l[start] - l[start - 1]) < 0.045);
  bus.api.reset(bus.rate);
  const repeated = render(bus, 6.1);
  assert.ok(l.every((v, i) => v === repeated.l[i] && r[i] === repeated.r[i]));
});
test('only fog uses the south and midspan sequence with independent propagation delays', () => {
  const road = new Circuit(),
    race = new Race(road, { mode: 'free' });
  const snap = new Snapshot();
  const { south } = new Bay(road);
  for (const t of [-80, 0, 40, 80]) {
    for (let k = 0; k < 40; k++) {
      assert.equal(blast(t + k + 0.5), +(k % 20 < 2));
      assert.equal(blast(t + k + 0.5, true), +(k === 9 || k === 12));
    }
  }
  race.ticks = Math.round((5.973 + 0.39) * 120);
  const position = { ...south },
    view = { external: true, camera: { position }, climate: 'fog' };
  assert.ok(snap.take(race, view)[20] > 0);
  position.x += 343;
  assert.equal(snap.take(race, view)[20], 0);
  race.ticks += 120;
  assert.ok(snap.take(race, view)[20] > 0);
  assert.equal(snap.take(race, { ...view, climate: 'day' })[20], 0);
});
test('approach triggers the grip bell, and only disturbed gulls call', () => {
  const road = new Circuit(),
    race = new Race(road, { mode: 'free' }),
    s = new Snapshot();
  const c = race.player;
  const p = { x: c.x - 18 * c.R.x, y: c.y + 1.7, z: c.z - 18 * c.R.z };
  const view = { climate: 'day', bells: [p], flock: [{ ...p, live: true, group: 0 }] };
  c.speed = 25;
  const first = s.take(race, view);
  assert.equal(first[26], 0);
  assert.equal(first[24], 0);
  race.ticks += 30;
  const bell = s.take(race, view);
  assert.ok(bell[26] > 0 && bell[27] < -0.78);
  assert.equal(bell[24], 0);
  race.flights[0] = race.time;
  race.ticks += 46;
  const call = s.take(race, view);
  assert.ok(call[24] > 0.8 && call[25] < -0.85);
  assert.ok(call[SOUNDS + 2] > 0);
  race.ticks += 120 * 7;
  c.speed = 0;
  const clear = s.take(race, view);
  assert.equal(clear[24], 0);
  assert.equal(clear[26], 0);
});
test('the start signal changes at lights out and never sounds on a camera cut', () => {
  const bus = constant(3100, 0.9);
  const f = bus.state;
  f[29] = 1;
  f[2] = 1;
  f[1] = 0;
  f[vehicleAt(0) + 16] = 0;
  f[5] = 0;
  render(bus, 0.1);
  f[5] = 1;
  const one = render(bus, 0.09).l;
  f[5] = 3;
  f[11]++;
  assert.ok(power(render(bus, 0.1).l) < 0.000001);
  f[5] = 0;
  const go = render(bus, 0.28).l;
  assert.ok(strength(one, 768, 48000) > 0.00053);
  assert.ok(strength(go, 1197, 48000) > 0.0013);
  assert.ok(power(render(bus, 0.083).r.subarray(950)) < 0.000001);
});

test('seven loaded engines share headroom through a shift without folding the stereo image', () => {
  const race = new Race(new Circuit(), { mode: 'prix' });
  for (const c of race.pack) {
    c.engine.rpm = 7440;
    c.throttle = c.engine.load = c.engine.boost = 1;
  }
  const snap = new Snapshot();
  const state = snap.take(race, { climate: 'fog' });
  for (let i = 0; i < 7; i++) {
    const k = vehicleAt(i);
    state[k + 16] = 1.2;
    state[k + 18] = 5 + i * 0.25;
    state[k + 17] = i % 2 ? -0.74 : 0.85;
    state[k + 21] = 11;
  }
  const snapFrame = state.slice();
  for (let i = 0; i < 7; i++) {
    const k = vehicleAt(i);
    state[k + 4] = 4;
    state[k + 5] = 1;
    state[k + 6] = state[k + 7] = 1;
    state[k + 26] = 0.093;
  }
  for (const rate of [16000, 44100, 96000]) {
    const bus = new Motor(code, rate, samples);
    bus.state.set(snapFrame);
    const first = render(bus, 0.34);
    bus.state.set(state);
    const shot = render(bus, 1.21);
    for (const { l, r } of [first, shot]) {
      assert.ok(power(l) > 0.001 && power(r) > 0.001);
      assert.ok(power(l.map((v, i) => v - r[i])) > 0.0001);
      for (const signal of [l, r]) assert.ok(signal.every((x) => Math.abs(x) < 0.945));
    }
    bus.state[0] = 0;
    assert.equal(power(render(bus, 0.05).l), 0);
  }
});

test('engine and effects faders isolate slipping tires on a competitor and on the player', () => {
  const race = new Race(new Circuit(), { mode: 'sprint' });
  const snap = new Snapshot();
  for (const c of race.pack) {
    c.engine.rpm = 5650;
    c.throttle = c.engine.load = 1;
    c.speed = 21;
    for (const w of c.wheels) {
      w.load = 2460;
      w.scrub = 5;
      w.utilization = 1;
      w.spin = 64;
    }
  }
  const level = (source, engine, effects) => {
    const b = newBus();
    const pos = race.player;
    const view = {
      engine,
      effects,
      ambient: 0,
      climate: 'day',
      external: source === 1,
      camera: { position: { x: pos.x + 3, y: pos.y + 1, z: pos.z } },
    };
    b.state.set(snap.take(race, view));
    for (let i = 0; i < race.pack.length; i++) if (i !== source) b.state[vehicleAt(i) + 16] = 0;
    if (source) b.state[vehicleAt(0) + 18] = 200;
    return power(render(b, 0.58).l.subarray(4800));
  };
  for (const k of [0, 1]) {
    assert.ok(level(k, 0, 0) < 1e-10);
    assert.ok(level(k, 1, 0) > 0.000001);
    assert.ok(level(k, 0, 1) > 0.000001);
  }
});

test('watchdog, pause and a fast restart ramp between coherent stereo buffers', () => {
  for (const n of [128, 1024]) {
    const bus = constant(5340);
    const state = bus.state.slice();
    const link = new Stream(bus);
    const l = new Float32Array(n),
      r = l.slice();
    const block = () => {
      link.play(l, r);
      return power(l) + power(r);
    };
    assert.equal(block(), 0);
    link.read(state);
    for (let t = 0; t < 48000 * 0.12; t += n) block();
    assert.equal(link.level, 1);
    assert.ok(block() > 0.001);
    for (let t = 0; t < 48000 * 0.16; t += n) block();
    assert.equal(block(), 0);
    link.read(state);
    for (let t = 0; t < 48000 * 0.08; t += n) block();
    assert.ok(block() > 0.001);
    link.read(0);
    state[vehicleAt(0)] = 4700;
    link.read(state);
    state[vehicleAt(0)] = 6529;
    link.read(state);
    for (let t = 0; t < 48000 * 0.07; t += n) block();
    assert.ok(block() > 0.001);
    assert.equal(link.level, 1);
    assert.deepEqual(bus.state, state);
    link.read(null);
    for (let t = 0; t < 48000 * 0.025; t += n) block();
    assert.equal(block(), 0);
  }
});
test('short switch cues taper at both ends and reproduce exactly', () => {
  for (const key of ['close', 'confirm', 'shutter', 'tick', 'lock', 'open', 'foil']) {
    const x = switchSound(key, 44100);
    assert.ok(x.length < 0.28 * 44100 && power(x) > 0.00002);
    assert.equal(Math.abs(x[0]) + Math.abs(x.at(-1)), 0);
    assert.ok(x.every((v) => Math.abs(v) < 0.57));
    assert.deepEqual(x, switchSound(key, 44100));
  }
  assert.equal(switchSound('purr', 44100), null);
  const purr = gunzipSync(readFileSync(new URL('../coast/media/purr.bin', import.meta.url)));
  assert.equal(purr[0], 128);
  assert.equal(purr.at(-1), 128);
  assert.ok(purr.length > 7200);
});

test('replay transport resamples both channels continuously across unequal block boundaries', () => {
  for (const ratio of [2, 4]) {
    let counter = 0;
    const stream = new Stream({
      rate: 48000,
      state: new Float32Array(3),
      play(l, r, from = 0, to = l.length) {
        for (let i = from; i < to; i++) {
          l[i] = ++counter;
          r[i] = -counter * 2;
        }
      },
    });
    stream.read(ratio);
    let at = 0;
    for (const n of [1, 128, 1, 337, 1024, 3, 8195, 1, 2, 3, 1]) {
      const l = new Float32Array(n),
        r = l.slice();
      stream.render(l, r);
      for (let i = 0; i < n; i++) {
        const x = ++at / ratio;
        assert.equal(l[i], x);
        assert.equal(r[i], -2 * x);
      }
      assert.equal(counter, Math.ceil(at / ratio));
    }
    stream.read(1);
    const prev = counter,
      l = new Float32Array(128);
    stream.render(l, l.slice());
    assert.equal(l[0], prev + 1);
    assert.equal(l.at(-1), prev + 128);
  }
});

test('a passing car creates a gust at broadside, never on its own camera rig', () => {
  const road = new Circuit();
  const race = new Race(road, { mode: 'trial' });
  const c = race.player;
  const snap = new Snapshot();
  const camera = { position: { x: c.x, y: c.y + 0.51, z: c.z + 3 } };
  for (let tick = 0; tick < 120; tick++) {
    race.ticks = tick;
    c.x = camera.position.x + (50 * (tick - 119)) / 120;
    c.speed = c.vx = 50;
    c.vz = c.vy = 0;
    snap.tick(race);
  }
  const run = (x) => {
    const bus = constant(5100);
    const raw = snap.take(race, { camera, external: true, cameraVelocity: { x, y: 0, z: 0 }, engine: 0 });
    bus.state.set(raw);
    return { v: raw[vehicleAt(0) + 28], wind: power(render(bus, 0.36).l.subarray(6200)) };
  };
  const fixed = run(0),
    track = run(50);
  assert.equal(fixed.v, 50);
  assert.equal(track.v, 0);
  assert.ok(fixed.wind > 3 * track.wind, JSON.stringify({ fixed, track }));
});

test('passing the market then the wharf changes the side and distance of the cheering', () => {
  const road = new Circuit(),
    bay = new Bay(road);
  function hear(s, facing = 1) {
    const f = road.at(s, 0);
    const mic = { x: f.px, y: f.h + 1.22, z: f.pz, rx: -f.fz * facing, rz: f.fx * facing, ry: 0 };
    const channel = new Float32Array(WORDS);
    bay.cheer(mic, { time: 5, player: { speed: 21 } }, channel);
    return { gain: channel[16], pan: channel[17] };
  }
  const east = hear(2085),
    pier = hear(2231),
    reverse = hear(2231, -1);
  assert.equal(hear(1770).gain, 0);
  assert.ok(east.pan > 0.25 && pier.pan < -0.25);
  assert.ok(east.gain < hear(883).gain && pier.gain > 0.51);
  assert.equal(pier.gain, reverse.gain);
  assert.equal(pier.pan, -reverse.pan);
});

test('radial and propeller share the shaft speed and the scenery fader', () => {
  for (const rate of [44100, 48000]) {
    const bus = newBus(rate);
    const state = bus.state;
    state[0] = state[1] = state[29] = 1;
    state[SOUNDS + 7] = 0.818;
    state[SOUNDS + 8] = -0.83;
    state[SOUNDS + 9] = 34;
    render(bus, 0.35);
    const { l, r } = render(bus);
    assert.ok(power(l) > power(r) * 2);
    for (const order of [2, 4.5]) {
      assert.ok(strength(l, 34 * order, rate) > 0.15 * power(l));
    }
    state[1] = 0;
    assert.ok(power(render(bus, 0.8).l.subarray(-2400)) < 1e-7);
  }
});

test('Rain is stereo and local to the camera. The underpass stops helmet impacts and ambience scales the sky', () => {
  const rain = (rate, ambient = 1, opening = 1) => {
    const bus = constant(0, 0, rate, { seat: 'driver', engine: 0, effects: 0, ambient });
    bus.state[WEATHER] = 1;
    bus.state[WEATHER + 1] = opening;
    return render(bus, 0.7);
  };
  for (const rate of [24000, 44100, 48000, 96000]) {
    const { l, r } = rain(rate);
    assert.ok(l.every(Number.isFinite) && r.every(Number.isFinite));
    assert.ok(power(l) > 0.000023 && power(l) < 0.003);
    assert.ok(power(l.map((x, i) => x - r[i])) > power(l) * 0.19);
  }
  assert.equal(power(rain(48000, 0).l), 0);
  assert.equal(power(rain(48000, 1, 0).l), 0);
});
test('wind moves the impact sound to the windward ear while a fixed microphone only hears the rain bed', () => {
  function tapping(side, flow = 0, onboard = 1, rate = 48000) {
    const bus = constant(0, 0, rate, { seat: 'driver', engine: 0, effects: 0, ambient: 1 });
    const f = bus.state;
    f[WEATHER] = 1;
    f[WEATHER + 1] = 1;
    f[10] = onboard;
    f[DECK] = flow;
    f[DECK + 1] = side;
    const { l, r } = render(bus, 1.22);
    return [l, r].map((x) => power(x.subarray(rate / 4)));
  }
  for (const rate of [16000, 48000]) {
    const [left, right] = tapping(-14, 0, 1, rate);
    const [l, r] = tapping(14, 0, 1, rate);
    assert.ok(left > right * 1.46 && r > l * 1.46);
    const near = tapping(0, 44, 1, rate);
    const far = tapping(0, 44, 0, rate);
    assert.ok(near.every((v, i) => v > far[i] * 6));
    assert.deepEqual(far, tapping(0, 0, 0, rate));
  }
});

test('Each loaded wheel displaces water. Airborne tires and stationary tread do not hiss', () => {
  const race = new Race(new Circuit(), { mode: 'free', wet: true });
  const snap = new Snapshot();
  const c = race.player;
  Object.assign(c.wheels[0], { water: 1.45, load: 0 });
  Object.assign(c.wheels[1], { water: 0.747, load: 2920 });
  const f = snap.take(race);
  assert.equal(f[WEATHER], 1);
  assert.equal(f[WEATHER + 3], 0);
  assert.ok(Math.abs(f[WEATHER + 4] - 0.747) < 1e-6);
  const sweep = (mm, velocity) => {
    const run = (wet) => {
      const bus = constant(0, 0, 48000, { engine: 0, ambient: 0 });
      const a = bus.state;
      a[WEATHER] = 1;
      a[WEATHER + 3] = wet;
      a[wheelAt(0) + 17] = velocity;
      a[wheelAt(0)] = velocity / FRONT.roll;
      return render(bus, 0.41);
    };
    const a = run(mm),
      b = run(0);
    const rms = (k) => power(a[k].map((x, i) => x - b[k][i]).subarray(8000));
    return [rms('l'), rms('r')];
  };
  const [l, r] = sweep(0.56, 38);
  assert.ok(l > r * 2 && r > 0);
  assert.ok(sweep(0.16, 38)[0] < l);
  assert.ok(sweep(0.56, 23)[0] < l);
  assert.equal(sweep(1, 0)[0], 0);
});

test('six different item sounds play once per id and respect the effects fader', () => {
  const race = new Race(new Circuit(), { mode: 'sprint', gp: true, items: true });
  const snap = new Snapshot(),
    view = { engine: 0, ambient: 0 };
  race.ticks = 1;
  for (const c of race.pack) c.staged = false;
  const silence = newBus();
  silence.state.set(snap.take(race, view));
  const dry = render(silence, 0.15).l;
  const outputs = [];
  for (let kind = 1; kind <= 6; kind++) {
    race.items.pockets[0].held = kind;
    assert.ok(use(race, 0));
    const bus = newBus();
    bus.state.set(snap.take(race, view));
    assert.equal(bus.state[TOYS], 1);
    assert.equal(bus.state[TOYS + 9], kind + 1);
    assert.equal(bus.state[TOYS + 10], 1);
    const { l } = render(bus, 0.15);
    assert.ok(power(l.map((v, i) => v - dry[i])) > 1e-5, kind);
    assert.ok(l.every((v) => Number.isFinite(v) && Math.abs(v) < 1));
    const muted = newBus();
    muted.state.set(snap.take(race, { ...view, effects: 0 }));
    assert.equal(power(render(muted, 0.15).l), 0);
    for (const sound of outputs) assert.ok(power(sound.map((x, i) => l[i] - x)) > 1e-5);
    outputs.push(l);
    race.ticks += 24;
  }
  // A stale packet repeated by a slow frame must not retrigger a voice.
  const tick = newBus();
  const state = tick.state;
  state[0] = 1;
  state[2] = 1;
  state[TOYS + 8] = 218;
  state[TOYS + 9] = 1;
  state[TOYS + 10] = 1;
  assert.ok(power(render(tick, 0.13).l) > 1e-5);
  render(tick, 0.41);
  assert.ok(power(render(tick, 0.13).l) < 1e-8);
  state[TOYS + 8]++;
  assert.ok(power(render(tick, 0.13).l) > 1e-5);
});

test('incoming yarn sounds a warning in the car until the driver raises a shield', () => {
  const r = new Race(new Circuit(), { mode: 'sprint', items: true });
  const snap = new Snapshot();
  r.ticks = 10;
  r.player.staged = r.pack[5].staged = false;
  r.items.pockets[5].held = YARN;
  assert.ok(use(r, 5));
  const input = snap.take(r);
  assert.ok(input[TOYS + 3] > 0 && input[TOYS + 3] <= 1);
  assert.notEqual(input[TOYS + 4], 0);
  r.items.pockets[0].held = GUARD;
  assert.ok(use(r, 0));
  assert.equal(snap.take(r)[TOYS + 3], 0);
  assert.ok(snap.take(r)[TOYS + 2] > 0);
  const clean = new Race(r.road, { mode: 'trial' });
  assert.ok(
    snap
      .take(clean)
      .slice(TOYS)
      .every((v) => v === 0),
  );
});
