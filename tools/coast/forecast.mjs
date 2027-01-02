// The road follows a challenge across the event picker, lap cache,
// practice selector and rolling handover. Rapid toggles exercise stale
// requests resolving after the displayed target has already changed.
import assert from 'node:assert/strict';
import { visit } from './browser.mjs';
import { open, ready, wait, action } from './menu.mjs';
import { timer } from '../../coast/ui/kit.mjs';
await visit(
  async (page) => {
    await open(page);
    await page.waitForFunction(ready);
    const tap = (name) => action(page, name);
    await tap('events');
    await tap('select-trial');
    await tap('wet');
    await tap('wet');
    async function target(wet) {
      await page.waitForFunction((w) => window.club.previewLap?.wet === w, wet);
      const time = await page.evaluate(() => window.club.previewLap.time);
      assert.equal(await page.locator('[data-step="rival"] span').textContent(), timer(time));
      return time;
    }
    const dry = await target(false);
    await tap('wet');
    const wet = await target(true);
    assert.ok(wet - dry > 16);
    await tap('select-nine');
    const times = [];
    for (const rain of [true, false, true]) {
      await tap('begin');
      await wait(page, 'nine');
      await page.waitForFunction((w) => window.club.school?.tape.options.wet === w, rain);
      const value = Number(await page.locator('[data-grade="3"] dd').innerText());
      times.push(value);
      if (times.length < 3) {
        await page.keyboard.press('Escape');
        await wait(page, 'events');
        await tap('wet');
      }
    }
    assert.ok(times[0] > times[1] && times[0] === times[2]);
    await tap('mark-5');
    await tap('run');
    await wait(page, 'race');
    const info = await page.evaluate(() => {
      const s = window.club.session,
        r = s.race;
      const cursor = s.practice.reference.tape.player();
      const lead = cursor.seek(s.practice.cut + cursor.race.duration + r.ticks);
      return [
        r.wet,
        s.practice.reference.tape.options.wet,
        r.sweep.water.time,
        r.leg.id,
        r.player.wheels[0].damp,
        lead.sweep.water.time,
        r.gp && lead.gp,
      ];
    });
    assert.deepEqual(info.slice(0, 2), [true, true]);
    assert.equal(info[3], 5);
    assert.ok(info[4] > 0.1);
    assert.ok(info[5] > 0 && Math.abs(info[2] - info[5]) < 1e-6, JSON.stringify(info));
    assert.equal(info[6], true);
    console.log({ dry, wet, times, info });
  },
  { width: 1040, height: 690 },
);
