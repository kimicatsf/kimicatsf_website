// Open the delivered file itself. No HTTP server and no test branch in
// the application. Exercise the inline worklet and a full ghost scan.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium, webkit, firefox } from 'playwright';
import { action } from './menu.mjs';

const type = process.env.BROWSER || 'chromium';
const engine = { chromium, webkit, firefox }[type];
const src = pathToFileURL(process.argv[2]).href;
const browser = await engine.launch(
  engine === chromium
    ? { channel: process.env.CHANNEL || undefined, args: ['--enable-gpu', '--ignore-gpu-blocklist'] }
    : {},
);
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    hasTouch: !!process.env.TOUCH,
  });
  page.setDefaultTimeout(18000);
  const errors = [],
    external = [];
  page.on('pageerror', (error) => {
    console.log(String(error).slice(0, 290));
    errors.push(error.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 320));
    if (m.type() === 'error' || process.env.DEBUG) console.log(m.type(), m.text().slice(0, 175));
  });
  page.on('request', (req) => {
    const url = req.url();
    if (url !== src && !/^(blob|data):/.test(url)) external.push(url.slice(0, 200));
  });
  await page.route(/^https?:/, (r) => r.abort());
  // Inspect which sound path actually connects to the speakers on file:.
  await page.addInitScript(() => {
    window.audioPath = new Set();
    const connect = window.AudioNode.prototype.connect;
    window.AudioNode.prototype.connect = function (...args) {
      window.audioPath.add(this.constructor.name);
      return connect.apply(this, args);
    };
  });
  const t = Date.now();
  await page.goto(src);
  const scene = (x) => page.locator('#game[data-scene="' + x + '"]').waitFor();
  const tap = (x) => action(page, x);
  const back = () => page.keyboard.press('Escape');
  await scene('home');
  await page.waitForFunction(
    () =>
      document.querySelector('#loading').getAttribute('aria-valuenow') === '100' ||
      document.querySelector('#game').dataset.scene === 'lost',
  );
  assert.equal(await page.locator('#game').getAttribute('data-scene'), 'home');
  const ms = Date.now() - t;
  const images = await page.evaluate(async () => {
    await document.fonts.ready;
    return (
      [...document.images].every((x) => x.complete && x.naturalWidth > 0) &&
      document.fonts.check('550 94px Fraunces')
    );
  });
  assert.ok(images);
  await tap('garage');
  await tap('pounce');
  await page.locator('.pounce[data-start="rest"]').waitFor();
  await tap('stroke');
  await page.keyboard.press('w');
  await page.locator('.pounce[data-start="red"]').waitFor();
  await page.keyboard.press('Space');
  await page.locator('.pounce[data-start="score"]').waitFor();
  assert.equal(await page.locator('.start-player b').first().textContent(), 'Early');
  await back();
  await scene('garage');
  await back();
  await scene('home');
  await tap('settings');
  await tap('about');
  assert.match(await page.locator('.post').innerText(), /two sevens on his car/);
  await tap('sill');
  assert.equal(await page.locator('.sill .answer').innerText(), 'Prrrr…');
  await page.waitForFunction(() => window.audioPath.has('AudioBufferSourceNode'));
  await back();
  await scene('settings');
  await back();
  await tap('events');
  await tap('cards');
  const ready = async () => {
    await scene('cards');
    await page.waitForFunction(
      () => document.querySelector('.cards canvas')?.getAttribute('aria-busy') === 'false',
    );
    await page.waitForFunction(() => document.querySelector('[data-act="race-card"]')?.disabled === false);
    return page.locator('.card-time').textContent();
  };
  const sunny = await ready();
  // New lap cards use the GP chassis. A supplied guest may still be v8.
  // Match Sunny's shipped trace down to the displayed millisecond.
  assert.equal(sunny, '2:05.882');
  let guest;
  if (process.argv[3]) {
    await page.locator('.cards input').setInputFiles(process.argv[3]);
    await page.locator('[data-choice="guest"][aria-pressed="true"]').waitFor();
    guest = await ready();
  }
  await tap('race-card');
  await scene('race');
  await page.keyboard.down('w');
  await page.waitForTimeout(5100);
  await page.keyboard.up('w');
  await page.keyboard.down('s');
  await page.waitForTimeout(380);
  await page.keyboard.up('s');
  await back();
  await scene('paused');
  await tap('replay');
  await scene('replay');
  if (process.env.CLIPS) {
    await tap('clips');
    await scene('clips');
    await tap('clip-length-0');
    await tap('clip-profile-0');
    await tap('clip-style-2');
    await tap('clip-make');
    await page.locator('[data-act="clip-save"]').waitFor({ timeout: 90000 });
    if (!process.env.QUICK_SAVE) {
      await page.waitForFunction(() => {
        const v = document.querySelector('.clip-picture video');
        return v?.readyState >= 2 || v?.error;
      });
      const preview = await page
        .locator('.clip-picture video')
        .evaluate((v) => [v.readyState, v.videoWidth, v.videoHeight, v.error?.code]);
      console.log('Preview', preview);
      if (!preview[3]) assert.deepEqual(preview.slice(1, 3), [1280, 720]);
      else assert.ok(await page.isVisible('.clip-picture canvas'));
    }
    const saved = page.waitForEvent('download');
    await tap('clip-save');
    const file = await saved;
    assert.match(file.suggestedFilename(), /\.(mp4|webm)$/);
    assert.equal(await file.failure(), null);
    console.log('Offline clip', file.suggestedFilename());
    await back();
    await scene('replay');
  }
  await page.keyboard.press('o');
  await scene('photo');
  await back();
  await scene('replay');
  await back();
  await scene('paused');
  const audio = await page.evaluate(() => Array.from(window.audioPath));
  assert.ok(audio.includes('AudioWorkletNode') || audio.includes('ScriptProcessorNode'));
  await tap('quit');
  await tap('abandon');
  await scene('home');
  await tap('events');
  await tap('select-free');
  await tap('rally');
  await tap('drive-here');
  await scene('race');
  await page.keyboard.press('KeyH');
  await scene('finder');
  await tap('hint');
  await tap('shutter');
  await tap('mount');
  await tap('postcard');
  await scene('postcard');
  await page.locator('.post-office .developed').waitFor();
  await page.locator('[data-act=save-postcard]:not([aria-disabled])').waitFor();
  const saved = page.waitForEvent('download');
  await tap('save-postcard');
  const card = await saved;
  assert.equal(card.suggestedFilename(), 'Kimi_01_Garage_77.png');
  assert.equal(await card.failure(), null);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log({ type, ms, sunny, guest, audio, external });
} finally {
  await browser.close();
}
