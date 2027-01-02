import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { launch, stop } from '../tools/coast/measure.mjs';
import { steps } from '../tools/coast/handling.mjs';
import { measure, samples } from '../tools/coast/grandprix.mjs';
import { Circuit } from '../coast/core/ground.mjs';
import { defaults, setup } from '../coast/core/options.mjs';
import { challenge, DYNAMICS, FORMULA_77 } from '../coast/core/tape.mjs';
import { keyFor } from '../coast/core/club.mjs';
import { Journal } from '../coast/saves.mjs';
import { Session } from '../coast/session.mjs';
const road = new Circuit();
const family = (name) =>
  gunzipSync(readFileSync(new URL('../coast/media/' + name + '.bin', import.meta.url)));
test('fresh events use the GP car and recover with the same tires and gearing', () => {
  for (const mode of ['sprint', 'prix', 'free', 'trial', 'nine']) {
    const options = setup(mode, defaults, 0);
    assert.equal(options.gp, true);
    if (mode === 'nine') continue;
    const s = new Session(road, options);
    const r = s.race;
    assert.ok(r.pack.every((c) => c.gp && c.wheels.every((w) => w.gp)));
    while (!r.live) s.tick({ throttle: 1 });
    assert.ok(r.reset());
    assert.ok(r.player.wheels.every((w) => w.gp));
    assert.equal(s.tape.options.gp, true);
    assert.equal(s.coach.plan.gp, true);
    assert.ok(r.drivers.every((d) => d.plan.gp));
  }
});

test('power, brakes and tire forces change in real SI units', () => {
  const gp = launch({ gp: true }),
    old = launch({});
  assert.ok(gp.hundred > 2 && gp.hundred < 2.9 && gp.hundred < old.hundred * 0.76);
  assert.ok(gp.terminal > 300 && gp.terminal < 354);
  assert.ok(stop({ gp: true }, 200).s < 0.71 * stop({}, 200).s);
  const grip = (v, gravel = 0) =>
    Math.max(...steps({ gp: true, v, gravel, count: 16, step: v < 30 ? 0.014 : 0.006 }).map((d) => d.g));
  const slow = grip(24),
    fast = grip(55),
    dirt = grip(24, 1);
  assert.ok(slow > 1.86 && fast > slow + 1 && dirt > 1 && dirt < 0.77 * slow);
});

test('carry speed through both hairpins on the same course without touching a wall', () => {
  const old = measure(road, samples.stick);
  const gp = measure(road, { ...samples.stick, gp: true });
  assert.equal(gp.hit, 0);
  assert.equal(gp.off, 0);
  assert.ok(gp.time > 0 && gp.time < old.time * 0.8);
  for (const turn of ['Fort Point', 'Bonita', 'Switchback', 'Finish bend']) {
    assert.ok(Number.isFinite(gp[turn]) && gp[turn] > old[turn] * 1.29, turn);
  }
  assert.ok(gp.peak > 280 && gp.peak < 335);
});

test('a GP ghost and a classic lap each keep their powertrain, including in a rolling start', async () => {
  for (const gp of [false, true]) {
    const data = family(gp ? 'gp-kiki' : 'kiki');
    assert.equal(data[7], gp ? DYNAMICS : FORMULA_77);
    const target = await challenge(road, data);
    assert.equal(target.tape.options.gp, gp);
    assert.equal(target.tape.ghost()[7], data[7]);
    for (const mode of ['trial', 'nine']) {
      const s = new Session(road, { ...setup(mode, defaults, 0), target, lesson: 6 });
      assert.equal(s.race.gp, gp);
      assert.equal(s.race.player.gp, gp);
      if (mode === 'nine') {
        assert.ok(s.race.rolling);
        while (!s.race.live) s.tick({});
        assert.ok(s.race.player.speed > 7);
      }
    }
  }
});

test('switching to GP keeps earned paint and separates old records', () => {
  const stored = new Map();
  const area = { getItem: (key) => stored.get(key), setItem: (key, v) => stored.set(key, v) };
  const old = { mode: 'trial', wet: false },
    fresh = { ...old, gp: true };
  stored.set(
    'kimi.coast.records.8',
    JSON.stringify({
      stats: { [keyFor(old, false)]: { races: 1, time: 150 } },
      available: [true, true, true],
      scheme: 2,
      distance: 4200,
    }),
  );
  const j = new Journal(area);
  assert.equal(j.scheme, 2);
  assert.equal(j.data.distance, 4200);
  assert.equal(j.best(fresh), null);
  assert.equal(j.best(old).time, 150);
  j.commit();
  assert.equal(new Journal(area).best(old).time, 150);
});
