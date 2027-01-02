import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { visit } from './browser.mjs';
import { action, wait, open, ready } from './menu.mjs';
import { Circuit } from '../../coast/core/ground.mjs';
import { Session } from '../../coast/session.mjs';
import { testLap } from './controls.mjs';
import { samples } from './grandprix.mjs';

const road = new Circuit();
const drive = new Session(road, { mode: 'trial', gp: true });
const inputs = [];
testLap(road, { session: drive, ...samples.keys, report: (_, command) => inputs.push(command) });

async function check(page) {
  const tap = (id) => action(page, id);
  const scene = (id) => wait(page, id);
  await open(page);
  await page.waitForFunction(ready);
  await page.evaluate(async (raw) => {
    const g = window.club;
    g.p.reduced = true;
    g.p.rival = 2;
    await g.launch('trial');
    cancelAnimationFrame(g.frame);
    for (const x of raw) g.session.tick(x);
    g.drive.race(0.01, performance.now());
    g.drive.clock.reset();
    g.frame = requestAnimationFrame(g.animate);
  }, inputs);
  await scene('results');
  const { finish, n } = await page.evaluate(() => {
    const g = window.club;
    return { finish: g.report.time, n: g.session.log.now.count };
  });
  assert.equal(finish, drive.race.you.finish);
  assert.equal(n, drive.log.now.count);
  await tap('data');
  await scene('data');
  const state = () =>
    page.evaluate(() => {
      const { desk: d } = window.club;
      return {
        f: d.position,
        section: d.lesson.id,
        at: d.d,
        where: d.current.s,
        gear: d.current.gear,
        clock: d.indexAtPoint,
        target: d.note.point,
        selected: d.frame.input.getAttribute('aria-valuetext'),
        unit: d.frame.cells[0][0].textContent,
        channel: d.channel,
        zoom: d.zoom,
      };
    });
  const original = await state();
  assert.equal(original.at, original.target);
  assert.match(original.selected, /Speed .+ mph.+Throttle.+Brake/);
  await tap('zoom-section');
  const slider = page.locator('[data-input="point"]');
  const move = async (value) => {
    const r = await slider.boundingBox();
    const x = r.x + value * r.width;
    await page.mouse.click(x, r.y + r.height * 0.25);
  };
  for (const [width, height] of [
    [390, 844],
    [667, 375],
    [1260, 750],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(120);
    for (const pos of [0.18, 0.68]) {
      await move(pos);
      const a = await state();
      assert.ok(Math.abs(a.f - pos) < 0.019, [width, a.f, pos].join('/'));
      assert.equal(a.section, original.section);
    }
  }
  await tap('next-turn');
  const later = await state();
  assert.equal(later.section, (original.section + 1) % 9);
  assert.equal(later.at, later.target);
  await tap('sheet-1');
  assert.equal((await state()).channel, 1);
  await tap('sheet-2');
  assert.match((await state()).selected, /Tread .+rear .+Pressure .+Load/);
  await tap('sheet-3');
  assert.match((await state()).selected, /Lateral .+rear .+Used .+Scrub .+Grit/);
  await tap('sheet-4');
  assert.match((await state()).selected, /Tailwind .+mph.+Crosswind .+Drag .+lbf.+Downforce/);
  assert.equal(await page.locator('[data-act="sheet-5"]').count(), 0);
  await tap('read-desk');
  await page.keyboard.press('Escape');
  await scene('data');
  await slider.focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  assert.ok(Math.abs((await state()).f - 0.001) < 0.001);
  const downloading = page.waitForEvent('download', { timeout: 9600 });
  await tap('csv');
  const file = await downloading;
  assert.match(file.suggestedFilename(), /^Kimi-trial-lap-1-\d+\.csv$/);
  const contents = await readFile(await file.path(), 'utf8');
  const [head, ...lines] = contents.trimEnd().split(/\r?\n/);
  assert.equal(lines.length, n);
  assert.ok(head.includes('brake_pct') && head.includes('pressure_rear_bar') && head.includes('grit_RR_pct'));
  assert.ok(
    head.includes('wind_tail_kmh') && head.includes('drag_saved_pct') && head.includes('aero_yaw_right_Nm'),
  );
  assert.ok(head.includes('film_FL_mm') && head.includes('wet_lateral_loss_rear_pct'));
  assert.equal(head.split(',').length, 58);
  assert.equal(lines.at(-1).split(',').length, head.split(',').length);
  assert.ok(Math.abs(+lines.at(-1).split(',')[1] - finish) < 0.000001);
  const map = page.locator('.study');
  const bounds = await map.boundingBox();
  await page.mouse.click(bounds.x + 0.37 * bounds.width, bounds.y + 0.24 * bounds.height);
  const sample = await state();
  const id = sample.section;
  await tap('watch-section');
  await scene('replay');
  const verify = () =>
    page.evaluate(() => {
      const { review: m, session: s } = window.club;
      return [
        m.cursor,
        m.session.index,
        m.playing,
        m.slow,
        m.hideGhost,
        m.session !== s,
        m.session.race.player.engine.gear,
      ];
    });
  await page.waitForFunction(() => window.club.review?.session.index === window.club.desk.indexAtPoint);
  assert.deepEqual(await verify(), [sample.clock, sample.clock, false, 1, false, true, sample.gear]);
  await tap('ghost');
  await tap('slow');
  await page.keyboard.press('KeyX');
  await page.keyboard.press('Period');
  await page.waitForFunction(() => window.club.review?.session.index === window.club.desk.indexAtPoint + 1);
  assert.deepEqual((await verify()).slice(0, -1), [sample.clock + 1, sample.clock + 1, false, 4, true, true]);
  await page.keyboard.press('Comma');
  await tap('rewind');
  await tap('play');
  await page.waitForFunction(() => window.club.review.playing && window.club.review.elapsed > 0);
  await page.keyboard.press('Space');
  assert.equal((await verify())[2], false);
  await tap('angle');
  await tap('mark');
  await page.waitForFunction(() => window.club.review?.session.index === window.club.desk.indexAtPoint);
  await page.keyboard.press('KeyV');
  assert.ok(await page.locator('.film-only').count());
  await page.keyboard.press('KeyV');
  await tap('back');
  await scene('data');
  assert.equal((await state()).at, sample.at);
  assert.ok(
    await page.evaluate(() => window.club.drive.venue.session === window.club.drive.snapshot.session),
  );
  await page.keyboard.press('Escape');
  await scene('results');
  await tap('replay');
  await scene('replay');
  await page.waitForFunction(() => window.club.review?.elapsed > 0.15);
  await page.keyboard.press('Space');
  const timeline = page.locator('[data-input="reel"]');
  await timeline.focus();
  await page.keyboard.press('End');
  await page.waitForFunction(() => window.club.review.atEnd);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.club.review.playing && window.club.review.elapsed < 1);
  await page.keyboard.press('Escape');
  await scene('results');
  await tap('data');
  await scene('data');
  assert.equal((await state()).section, id);
  await tap('practice');
  await scene('practice');
  await tap('run-section');
  await scene('race');
  const after = await page.evaluate(() => [
    window.club.mode,
    window.club.session.race.leg.id,
    window.club.desk == null,
  ]);
  assert.deepEqual(after, ['nine', id, true]);
  await page.waitForFunction(() => window.club.session.tape.count > 24);
  await page.keyboard.press('Escape');
  await scene('paused');
  const saved = await page.evaluate(() => window.club.session.tape.count);
  await tap('replay');
  await scene('replay');
  await page.waitForFunction(() => window.club.review?.session.index >= 4);
  await page.keyboard.press('Escape');
  await scene('paused');
  assert.deepEqual(
    await page.evaluate(() => [
      window.club.drive.venue.session === window.club.session,
      window.club.session.tape.count,
    ]),
    [true, saved],
  );
  await tap('resume');
  await scene('race');
  await page.waitForFunction((n) => window.club.session.tape.count > n + 12, saved);
  console.log(
    'Read',
    n,
    'samples at 3 sizes, loaded CSV, checked ¼ speed replay & started Nine Lives run',
    id + 1,
  );
}
await visit(check, { file: 'race.html' });
