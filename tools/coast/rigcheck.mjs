// Exercise the visible calibration steps with a nonstandard wheel and a
// separate set of pedals. Then drive a full lap via those measured axes.
// The existing menu defaults, Gamepad reader and live physics stay intact.
import assert from 'node:assert/strict';
import { visit } from './browser.mjs';
import { ready, open, action, wait } from './menu.mjs';
const init = () => {
  const device = (index, id, axes) => ({
    index,
    id,
    axes,
    connected: true,
    mapping: '',
    buttons: Array.from({ length: 8 }, () => ({ value: 0, pressed: false })),
  });
  window.rim = device(1, 'Separate steering', [0, 0.03, 1]);
  window.pedals = device(3, 'Pedals', [1, 0, -1]);
  window.rig = [null, window.rim, null, window.pedals];
  Object.defineProperty(navigator, 'getGamepads', { value: () => window.rig });
};
await visit(
  async (page) => {
    page.setDefaultTimeout(8500);
    const tap = (name) => action(page, name);
    const state = (name) => wait(page, name);
    const scan = (step) => page.waitForFunction((x) => window.club.wheels?.capture?.step === x, step);
    const put = async (parts) =>
      await page.evaluate(async (obj) => {
        if ('turn' in obj) window.rim.axes[1] = obj.turn;
        if ('throttle' in obj) window.pedals.axes[2] = obj.throttle;
        if ('brake' in obj) window.pedals.axes[0] = obj.brake;
        if ('button' in obj) {
          const b = window.rim.buttons[obj.button];
          b.value = obj.n;
          b.pressed = !!obj.n;
        }
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      }, parts);
    const excursion = async (key, x, y, next) => {
      await put({ [key]: x });
      await page.waitForFunction(() => !!window.club.wheels.capture?.best);
      await put({ [key]: y });
      if (next) await scan(next);
      else await page.waitForFunction(() => window.club.wheels.capture === null);
    };
    const optional = async (name, index) => {
      await tap('bind-' + name);
      await scan(name);
      await put({ button: index, n: 1 });
      await put({ button: index, n: 0 });
      await page.waitForFunction(() => window.club.wheels.capture === null);
    };
    const neutral = { throttle: -1, turn: 0.03, brake: 1 };
    await open(page);
    await page.waitForFunction(ready);
    await tap('controls');
    await tap('hardware');
    await state('hardware');
    await tap('calibrate');
    await scan('left');
    await excursion('turn', 0.89, 0.03, 'right');
    await excursion('turn', -0.96, 0.03, 'throttle');
    await excursion('throttle', 0.95, -1, 'brake');
    await excursion('brake', -0.56, 1);
    await optional('downshift', 0);
    await optional('fire', 2);
    await optional('upshift', 1);
    await optional('pause', 5);
    await optional('camera', 6);
    await tap('apply-setup');
    await state('controls');
    await tap('inputs');
    await state('inputs');
    const reading = (k, t) =>
      page.waitForFunction(
        ([a, b]) => document.querySelector('[data-amount="' + a + '"]')?.textContent === b,
        [k, t],
      );
    await put({ turn: 0.46, brake: 0.22, throttle: -0.025 });
    await reading('brake', '50%');
    await reading('steer', 'L 50%');
    await reading('throttle', '50%');
    await page.keyboard.down('w');
    await page.keyboard.down('d');
    await reading('steer', 'R 100%');
    await reading('throttle', '100%');
    await page.keyboard.up('w');
    await page.keyboard.up('d');
    await reading('steer', 'L 50%');
    await reading('throttle', '50%');
    await put(neutral);
    await reading('steer', '0%');
    await reading('brake', '0%');
    await reading('throttle', '0%');
    await page.reload();
    await open(page);
    await page.waitForFunction(ready);
    await page.waitForFunction(() => window.club.controls.wheel.armed);
    // Keep the pedal down while entering. Only the next press starts
    // the sequence, and moving within the dead band cannot double tap.
    await tap('garage');
    await state('garage');
    await put({ throttle: 0.91 });
    await tap('pounce');
    const lights = (goal) => page.waitForFunction((s) => window.club.pit?.root.dataset.start === s, goal);
    await lights('rest');
    await put({ throttle: -0.765 });
    await lights('rest');
    await put(neutral);
    await put({ throttle: -0.4 });
    await lights('red');
    await put({ throttle: -0.73 });
    await put({ throttle: 0.3 });
    await lights('red');
    await put(neutral);
    await lights('out');
    await put({ throttle: 0.24 });
    await lights('score');
    const score = await page.evaluate(() => window.club.pit.game.points);
    assert.deepEqual(score, [1, 0]);
    await put(neutral);
    await tap('back');
    await state('garage');
    await tap('back');
    await state('home');
    await tap('sprint');
    await state('race');
    await put({ button: 6, n: 1 });
    await put({ button: 6, n: 0 });
    assert.equal(await page.evaluate(() => window.club.p.seat), 'low');
    await put({ button: 5, n: 1 });
    await state('paused');
    await put({ button: 5, n: 0 });
    await put({ button: 5, n: 1 });
    await state('race');
    await put({ button: 5, n: 0 });
    await put({ throttle: 0.95 });
    await page.waitForFunction(() => window.club.session.race.player.speed > 4);
    await put({ button: 2, n: 1 });
    await page.waitForFunction(() => {
      const r = window.club.session.race;
      return r.items.pockets[0].cool > r.ticks;
    });
    await put({ button: 2, n: 0 });
    await page.evaluate(() => (window.rig[3] = null));
    await state('paused');
    await page.evaluate(() => (window.rig[3] = window.pedals));
    await page.waitForFunction(() => window.club.controls.wheel.attached);
    assert.equal(await page.evaluate(() => window.club.controls.wheel.armed), false);
    await put(neutral);
    await page.waitForFunction(() => window.club.controls.wheel.armed);
    await tap('quit');
    await tap('abandon');
    await state('home');
    const lap = await page.evaluate(async () => {
      const { Wheel } = await import('/tools/coast/capture/tester.mjs');
      const game = window.club;
      game.p.rival = 'solo';
      await game.launch('trial');
      cancelAnimationFrame(game.frame);
      const r = game.session.race;
      const tester = new Wheel(r);
      let error = 0,
        analog = 0,
        braking = 0;
      for (let j = 0; j < 195 * 120 && !r.finished; j++) {
        const sample = tester.read();
        const pedal = (x) => (x ? 0.021 + 0.958 * x : 0);
        const steering = sample.steer || 0;
        window.rim.axes[1] =
          0.03 + (steering ? (steering > 0 ? -0.99 : 0.86) * (0.004 + 0.994 * Math.abs(steering)) : 0);
        window.pedals.axes[0] = 1 - 1.56 * pedal(sample.brake);
        window.pedals.axes[2] = -1 + 1.95 * pedal(sample.throttle);
        game.controls.poll();
        const raw = game.controls.read();
        for (const prop of ['steer', 'brake', 'throttle'])
          error = Math.max(error, Math.abs(raw[prop] - (sample[prop] || 0)));
        if (raw.wheel) analog++;
        if (raw.brake > 0.1) braking++;
        game.drive.liveStep();
      }
      game.frame = requestAnimationFrame(game.animate);
      return {
        gp: r.gp,
        ticks: game.session.tape.count,
        time: r.you.finish,
        impacts: r.you.impacts,
        maxError: error,
        analog,
        braking,
        mode: game.session.steering,
      };
    });
    assert.equal(lap.mode, 'sport');
    assert.ok(lap.maxError < 1e-12);
    // This lap takes less time in the GP car. Require a wheel sample at
    // every tick, including the time waiting for the lights to go out.
    assert.equal(lap.gp, true);
    assert.ok(
      lap.time > 103 && lap.time < 108 && lap.analog === lap.ticks && lap.braking > 1290,
      JSON.stringify(lap),
    );
    assert.equal(lap.impacts, 0);
    console.log('Two devices, paddles, disconnect and full lap', lap);
    await state('results');
    await page.keyboard.press('Escape');
    await state('home');
    await tap('controls');
    await tap('hardware');
    await tap('forget-setup');
    await tap('forget');
    assert.equal(await page.evaluate(() => window.club.controls.wheel.setup), null);
  },
  { init },
);
