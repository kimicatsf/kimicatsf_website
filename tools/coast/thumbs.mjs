// Drive with actual touch events in the Chromium viewport. Other engines
// exercise the equivalent pointer-capture route and pressure tests.
import assert from 'node:assert/strict';
import { visit } from './browser.mjs';
import { open, ready, action, wait } from './menu.mjs';
const dual = !process.env.BROWSER || process.env.BROWSER === 'chromium';
const context = { hasTouch: true, deviceScaleFactor: 2 };
async function test(page) {
  await open(page);
  await page.waitForFunction(ready);
  const click = (id) => action(page, id);
  const gesture = page.touchscreen;
  const scene = (id) => wait(page, id);
  const mouse = page.mouse;
  const locator = (id) => page.locator('[data-drive="' + id + '"]:visible');
  const point = async (id, t = 0.5, b = 0.5) => {
    const a = await locator(id).boundingBox();
    return { x: a.x + a.width * t, y: a.y + a.height * b };
  };
  const values = () =>
    page.evaluate(() => {
      const { scene, controls: c, session: s, hud } = window.club;
      const { player: p } = s.race;
      return {
        scene,
        touched: hud.touch,
        pointers: c.pointers.size,
        throttle: p.throttle,
        brake: p.brake,
        hand: p.hand,
        gear: p.engine.gear,
        speed: p.speed,
        forward: p.u,
        steer: p.steer,
        s: s.race.time,
        controls: c.raw,
      };
    });
  await click('settings');
  await click('set-auto');
  await click('back');
  await click('sprint');
  await scene('race');
  assert.equal((await values()).touched, true);
  const sizes = [
    [320, 568],
    [360, 640],
    [390, 844],
    [844, 390],
    [568, 320],
    [510, 320],
    [667, 375],
    [390, 320],
    [375, 312],
    [414, 331],
    [768, 1024],
    [1024, 768],
    [780, 360],
  ];
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction((w) => window.club.hud.view.w === w, width);
    const lost = await page.evaluate(() =>
      [...window.club.dom.driving.querySelectorAll('button')]
        .filter((el) => {
          const r = el.getBoundingClientRect(),
            x = r.x + r.width / 2,
            y = r.y + r.height / 2;
          return (
            r.width < 34 ||
            r.height < 34 ||
            r.left < 0 ||
            r.right > innerWidth ||
            r.bottom > innerHeight ||
            !el.contains(document.elementFromPoint(x, y))
          );
        })
        .map((b) => b.dataset.drive || b.dataset.act),
    );
    assert.deepEqual(lost, [], 'Buttons clipped at ' + width + 'x' + height);
    const v = await page.evaluate(() => window.club.hud.view);
    if (width > height && width >= 390) {
      assert.ok(v.grid, 'No top row for start lights at ' + width);
      const x0 = v.left + 216 * v.size,
        x1 = v.end - (v.grid.skipTime ? 0 : 181 * v.size);
      assert.ok(x0 < v.grid.x - 144 * v.scale && v.grid.x + 144 * v.scale < x1, 'No clearance at ' + width);
      const { dialY, dialScale, bottom } = v;
      assert.ok(dialY + 36 * dialScale > bottom - 4, 'Dial over the car at ' + width);
    }
  }
  const left = await point('steer', 0.3),
    right = await point('steer', 0.84),
    brake = await point('brake'),
    gas = await point('throttle');
  const soft = await point('throttle', 0.5, 0.9);
  const trail = await point('brake', 0.5, 0.9);
  let stream;
  if (dual) {
    const client = await page.context().newCDPSession(page);
    stream = (type, ...points) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map((p, j) => ({ ...p, id: j + 1, radiusX: 6, radiusY: 6, force: 1 })),
      });
    await stream('touchStart', gas, left);
    await page.waitForFunction(() => window.club.controls.pointers.size === 2);
    await page.waitForFunction(() => window.club.controls.raw.steer < -0.35);
    await stream('touchMove', soft, right);
    await page.waitForFunction(() => window.club.controls.raw.steer > 0.5);
    await page.waitForFunction(() => Math.abs(window.club.controls.raw.throttle - 0.5) < 0.035);
    // Swipe across with matching pressure. Check the indicated travel
    // as well as what actually reached the input mixer.
    await stream('touchMove', trail, right);
    await page.waitForFunction(() => Math.abs(window.club.controls.raw.brake - 0.5) < 0.035);
    const crossed = await values();
    assert.equal(crossed.controls.throttle, 0);
    assert.ok(crossed.controls.steer > 0.5);
    const feedback = await locator('brake').evaluate((node) => [
      node.classList.contains('pressed'),
      Number(node.style.getPropertyValue('--input')),
    ]);
    assert.equal(feedback[0], true);
    assert.ok(Math.abs(feedback[1] - 0.5) < 0.035);
    assert.equal(await locator('throttle').evaluate((node) => node.classList.contains('pressed')), false);
    await stream('touchMove', soft, left);
    await page.waitForFunction(() => Math.abs(window.club.controls.raw.throttle - 0.5) < 0.035);
    assert.equal((await values()).controls.brake, 0);
    await stream('touchEnd');
    await page.waitForFunction(() => window.club.controls.pointers.size === 0);
    await stream('touchStart', gas);
  } else {
    await mouse.move(gas.x, gas.y);
    await mouse.down();
  }
  await page.waitForFunction(() => window.club.session.race.player.speed > 10, null, { timeout: 9000 });
  const moving = await values();
  if (dual) await stream('touchMove', brake);
  else await mouse.move(brake.x, brake.y);
  await page.waitForFunction(
    () => window.club.controls.raw.brake > 0.99 && window.club.controls.raw.throttle === 0,
  );
  await page.waitForFunction(() => window.club.session.race.player.speed < 0.6);
  const slow = await values();
  assert.ok(slow.s - moving.s < 2.7);
  if (dual) await stream('touchEnd');
  else await mouse.up();
  await page.waitForFunction(() => window.club.controls.pointers.size === 0);
  const reverse = await point('reverse');
  await gesture.tap(reverse.x, reverse.y);
  await page.waitForFunction(() => window.club.session.race.player.engine.gear === -1);
  if (dual) await stream('touchStart', gas);
  else {
    await mouse.move(gas.x, gas.y);
    await mouse.down();
  }
  await page.waitForFunction(() => window.club.session.race.player.u < -1);
  const back = await values();
  if (dual) await stream('touchCancel');
  else await mouse.up();
  await page.waitForFunction(() => window.club.controls.pointers.size === 0);
  const pause = await page.locator('[data-act="pause"]').boundingBox();
  await gesture.tap(pause.x + 11, pause.y + 13);
  await scene('paused');
  assert.equal((await values()).pointers, 0);
  console.log(
    dual ? 'Multitouch' : 'Pointer',
    sizes.length,
    'views, speed',
    moving.speed.toFixed(2),
    '→',
    slow.speed.toFixed(2),
    'm/s, reverse',
    back.forward.toFixed(2),
    'm/s',
  );
}
await visit(test, { file: 'race.html', width: 390, height: 844, context });
