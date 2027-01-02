import assert from 'node:assert/strict';
import { visit } from './browser.mjs';
import { open, ready, wait, action } from './menu.mjs';
import { Session } from '../../coast/session.mjs';
import { Circuit } from '../../coast/core/ground.mjs';
import { testLap } from './controls.mjs';
import { samples } from './grandprix.mjs';
import { RUN_UP } from '../../coast/core/rewind.mjs';

const road = new Circuit(),
  session = new Session(road, { mode: 'trial', gp: true }),
  inputs = [];
testLap(road, { session, ...samples.keys, report: (_, cmd) => inputs.push(cmd) });
const at = 12330;

async function check(page) {
  const tap = (id) => action(page, id);
  await open(page);
  await page.waitForFunction(ready);
  const initial = await page.evaluate(
    async (raw) => {
      const g = window.club;
      g.p.reduced = true;
      g.p.rival = 1;
      await g.launch('trial');
      cancelAnimationFrame(g.frame);
      for (const item of raw) g.session.tick(item);
      g.drive.draw(1 / 60, 1);
      return JSON.stringify(g.journal.data);
    },
    inputs.slice(0, at),
  );
  await page.keyboard.press('t');
  await wait(page, 'replay');
  await page.evaluate(() => {
    const g = window.club;
    g.frame = requestAnimationFrame(g.animate);
  });
  const cursor = () => page.evaluate(() => Math.round(window.club.review.cursor));
  assert.equal(await cursor(), at - 600);
  await tap('rewind');
  assert.equal(await cursor(), at - 1200);
  await page.keyboard.press('Period');
  assert.equal(await cursor(), at - 1199);
  await tap('angle');
  await tap('back');
  await wait(page, 'paused');
  assert.deepEqual(
    await page.evaluate(() => {
      const { session: s, drive } = window.club;
      return [s.tape.count, s.rewinds, drive.venue.session === s];
    }),
    [at, 0, true],
  );
  await tap('retry-bend');
  await wait(page, 'replay');
  const slider = page.locator('[data-input=reel]');
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [1220, 735],
  ]) {
    await page.setViewportSize({ width, height });
    const box = await slider.boundingBox();
    await page.mouse.click(box.x + box.width * 0.61, box.y + box.height * 0.5);
    const delta = await page.evaluate(() => window.club.review.fraction);
    assert.ok(Math.abs(delta - 0.61) < 0.023);
  }
  await tap('play');
  await page.waitForTimeout(230);
  await tap('play');
  await page.waitForFunction(() => !window.club.review.playing);
  await page.evaluate(() => cancelAnimationFrame(window.club.frame));
  await page.keyboard.press('Comma');
  const goal = await cursor();
  await tap('take-over');
  await wait(page, 'race');
  const result = await page.evaluate(
    ({ goal, raw }) => {
      const g = window.club,
        live = g.session,
        n = live.remaining;
      if (live.tape.count !== goal - n) throw Error('Wrong start time');
      for (let i = 0; i < n; i++) {
        live.tick({ brake: 1, reset: true, reverse: true });
        if (i % 24 === 0) g.drive.draw(1 / 60, 1);
      }
      const stamp = live.tape.count;
      for (const item of raw) live.tick(item);
      g.drive.race(0.008, performance.now());
      g.results();
      g.frame = requestAnimationFrame(g.animate);
      return {
        goal: stamp,
        n,
        flags: live.rewinds,
        finish: g.report.time,
        count: live.log.now.count,
        data: JSON.stringify(g.journal.data),
        ghost: g.report.ghost,
        practice: g.report.rewinds,
      };
    },
    { goal, raw: inputs.slice(goal) },
  );
  assert.deepEqual(result, {
    n: RUN_UP,
    goal,
    flags: 1,
    finish: session.race.you.finish,
    count: session.log.now.count,
    data: initial,
    ghost: false,
    practice: 1,
  });
  await wait(page, 'results');
  assert.match(await page.locator('.podium h2').textContent(), /Practice/);
  assert.equal(await page.locator('[data-act=cards]').count(), 0);
  console.log(
    'Preview, cancellation, three sizes and takeover',
    goal,
    'of',
    at,
    'ticks. Matched',
    result.finish,
    's, records untouched',
  );
}
await visit(check);
