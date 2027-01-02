// Integration pass on the deployable page. Feed the actual DOM controls,
// not a direct write into an item slot. Use the 120 Hz clock explicitly
// so the first pickup can be inspected before the second bank of pins.
import assert from 'node:assert/strict';
import { visit } from './browser.mjs';
import { open, ready, action, wait } from './menu.mjs';

async function boot(page) {
  await open(page);
  await page.waitForFunction(ready);
  await page.evaluate(() => {
    if (window.club.failed) throw Error('Failed to start race page');
    cancelAnimationFrame(window.club.frame);
  });
}
async function start(page, mode, touch) {
  await boot(page);
  await page.evaluate(
    async ({ mode, touch }) => {
      const g = window.club;
      Object.assign(g.p, { items: true, level: 0, touch: touch ? 'on' : 'off' });
      await g.launch(mode, 102010);
      g.dom.change.hidden = true;
      g.drive.draw(1 / 60, 1);
    },
    { mode, touch },
  );
  await wait(page, 'race');
}
const advance = (page, n = 1) =>
  page.evaluate((n) => {
    const g = window.club,
      r = g.session.race,
      p = r.items.pockets[0];
    for (let i = 0; i < (n || 1800); i++) {
      g.drive.liveStep();
      if (!n && p.next) break;
    }
    g.drive.draw(1 / 60, 1);
    const { throttle, steer, hand, fire, back } = g.controls.raw;
    const shot = r.items.objects.find((a) => !a.owner);
    return {
      held: p.held,
      fired: p.fired,
      parry: p.parry > r.ticks,
      impacts: r.you.impacts,
      next: p.next,
      speed: r.player.speed * 3.6,
      throttle,
      steer,
      hand,
      fire,
      back,
      dir: shot?.dir,
      pointers: g.controls.pointers.size,
    };
  }, n);

async function keyboard(page) {
  await start(page, 'sprint', false);
  await page.keyboard.down('w');
  const collected = await advance(page, 0);
  console.log('Keyboard', collected);
  assert.equal(collected.held, 1);
  assert.equal(collected.impacts, 0);
  assert.ok(collected.speed > 200);
  await page.keyboard.down('b');
  await page.keyboard.down('Space');
  const shot = await advance(page);
  assert.equal(shot.dir, -1);
  assert.equal(shot.fired, 1);
  assert.equal(shot.hand, 0);
  const held = await advance(page, 15);
  assert.equal(held.hand, 0);
  assert.equal(held.fire, false);
  assert.ok(!held.parry);
  await page.keyboard.up('Space');
  await page.keyboard.up('b');
  await page.keyboard.up('w');
  await page.keyboard.press('j');
  const counter = await advance(page);
  assert.ok(counter.parry);
  assert.equal(counter.throttle, 0);
  await page.keyboard.down('Shift');
  assert.equal((await advance(page)).hand, 1);
  await page.keyboard.up('Shift');
  assert.equal((await advance(page)).hand, 0);
  console.log('Space, J, rear shot and Shift OK');
}
const point = (box, id, dx = 0.5, dy = 0.5) => ({
  x: Math.round(box.x + box.width * dx),
  y: Math.round(box.y + box.height * dy),
  id,
  radiusX: 5,
  radiusY: 5,
  force: 1,
});
async function mobile(page) {
  const client = await page.context().newCDPSession(page);
  const send = (type, ...touchPoints) => client.send('Input.dispatchTouchEvent', { type, touchPoints });
  const rect = (key) => page.locator(`[data-drive="${key}"]:visible`).boundingBox();
  await start(page, 'prix', true);
  const steer = await rect('steer'),
    pedal = await rect('throttle'),
    button = await rect('fire');
  assert.ok(steer && pedal && button);
  const thumb = point(steer, 1),
    gas = point(pedal, 2, 0.5, 0.24);
  await send('touchStart', thumb, gas);
  const collected = await advance(page, 0);
  console.log('Touch', collected);
  assert.equal(collected.pointers, 2);
  assert.equal(collected.impacts, 0);
  assert.ok(collected.speed > 200);
  assert.equal(collected.held, 5);
  const up = { ...gas, y: Math.min(gas.y - 50, pedal.y - 22) };
  await send('touchMove', point(steer, 1, 0.68), up);
  await page.waitForFunction(() => window.club.controls.once.fire);
  const fired = await advance(page);
  assert.equal(fired.throttle, 1);
  assert.equal(fired.fired, 1);
  assert.ok(fired.steer > 0);
  assert.equal(fired.hand, 0);
  assert.equal(fired.pointers, 2);
  await send('touchMove', thumb, { ...up, y: up.y - 15 });
  const held = await advance(page, 4);
  assert.equal(held.throttle, 1);
  assert.equal(held.fire, false);
  assert.ok(!held.parry);
  await send('touchEnd');
  assert.equal((await advance(page)).pointers, 0);
  await send('touchStart', point(button, 4));
  await send('touchEnd');
  assert.ok((await advance(page)).parry);
  console.log('Two pointers, full throttle, steering, flick, button and swat OK');
}

const touch = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
await visit(keyboard);
if (!process.env.BROWSER || process.env.BROWSER === 'chromium') {
  for (const [width, height] of [
    [844, 390],
    [390, 844],
  ])
    await visit(mobile, { width, height, context: touch });
}
