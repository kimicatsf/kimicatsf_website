// Exercise the production worklet, autoplay unlock and pause/resume from
// a standalone file. Audio is measured after the game's master fader.
// The last node is silent so these tests can run on a user's desktop.
import { chromium, firefox, webkit } from 'playwright';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'coast-sound-'));
const url = pathToFileURL(join(dir, 'session.html'));
const entry = `
import {Stereo} from './coast/sound/stereo.mjs';
import {Circuit} from './coast/core/ground.mjs';
import {Session} from './coast/session.mjs';
const session=new Session(new Circuit(),{mode:'prix',gp:true,items:true});
const stereo=new Stereo(()=>console.error('Audio setup failed'));
stereo.attach(session);
stereo.preload();
Object.assign(window,{session,stereo});
document.querySelector('button').onclick=async()=>{
  if(location.search==='?buffer')Object.defineProperty(window,'AudioWorkletNode',{value:undefined});
  const ready=stereo.wake();
  if(!window.meter){
   const ctx=stereo.ctx;
   const meter=window.meter=ctx.createAnalyser();
   meter.fftSize=2048;
   const end=ctx.createGain();
   end.gain.value=0;
   stereo.gain.disconnect();
   stereo.gain.connect(meter);
   meter.connect(end);
   end.connect(ctx.destination);
  }
  await ready;
  window.ready=true;
};
window.rms=()=>{
 const signal=new Float32Array(2048);
 meter.getFloatTimeDomainData(signal);
 return Math.sqrt(signal.reduce((v,a)=>v+a*a,0)/signal.length);
};
`;
const packed = await build({
  stdin: { contents: entry, resolveDir: fileURLToPath(new URL('../../', import.meta.url)) },
  write: false,
  logLevel: 'silent',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2022',
});
const assets = {};
for (const [key, mime] of [
  ['ambience.bin', 'application/octet-stream'],
  ['audio.wasm', 'application/wasm'],
  ['purr.bin', 'application/octet-stream'],
]) {
  const file = new URL('../../coast/media/' + key, import.meta.url);
  assets[key] = 'data:' + mime + ';base64,' + readFileSync(file).toString('base64');
}
writeFileSync(
  url,
  `<!doctype html><button>Start</button><script>globalThis.COAST_MEDIA=${JSON.stringify(assets)};${packed.outputFiles[0].text}</script>`,
);

async function run(browser, prefix, buffer = false) {
  const page = await browser.newPage();
  const errors = [];
  try {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 350));
    });
    await page.goto(url.href + (buffer ? '?buffer' : ''));
    await page.click('button');
    await page.waitForFunction(() => window.ready && window.stereo.ctx.state === 'running', null, {
      timeout: 8000,
    });
    await page.waitForFunction(() => window.stereo.ctx.currentTime > 0.055, null, { timeout: 6000 });
    const result = await page.evaluate(async () => {
      const { stereo, session, rms } = window;
      const wait = (n) => new Promise((r) => setTimeout(r, n));
      const level = async (n = 10) => {
        let peak = 0;
        for (let i = 0; i < n; i++) {
          await wait(22);
          peak = Math.max(peak, rms());
        }
        return peak;
      };
      const cycle = async (n = 26) => {
        let peak = 0;
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < 3; j++) session.tick({ throttle: 1, keys: true });
          stereo.update({ seat: 'chase', climate: 'day' });
          await wait(20);
          peak = Math.max(peak, rms());
        }
        return peak;
      };
      const motor = await cycle();
      stereo.pause();
      await wait(185);
      const pause = await level(4);
      stereo.cue('confirm');
      const click = await level();
      stereo.cue('purr');
      const purr = await level(34);
      await wait(420);
      stereo.reset();
      const restart = await cycle(13);
      await wait(438);
      const stale = await level(4);
      stereo.set(0.4, true);
      const muted = await cycle(10);
      stereo.hide();
      await wait(100);
      const hidden = stereo.ctx.state;
      stereo.set(0.5, false);
      return {
        kind: stereo.kind,
        hz: stereo.ctx.sampleRate,
        motor,
        pause,
        click,
        purr,
        stale,
        restart,
        muted,
        hidden,
      };
    });
    await page.click('button');
    await page.waitForFunction(() => window.stereo.ctx.state === 'running', null, { timeout: 4000 });
    await page.evaluate(() => {
      window.stereo.update({ climate: 'fog' });
    });
    await page.waitForFunction(() => window.rms() > 0.002, null, { timeout: 1800 });
    await page.evaluate(() => window.stereo.dispose());
    console.log(prefix, JSON.stringify(result));
    assert.deepEqual(errors, []);
    assert.ok(result.motor > 0.005 && result.restart > 0.005);
    assert.ok(result.click > 0.0002 && result.purr > 0.002);
    assert.ok(result.pause < 0.0001 && result.stale < 0.0001 && result.muted < 0.0001);
    assert.equal(result.hidden, 'suspended');
    assert.equal(result.kind, buffer ? 'buffer' : 'worklet');
  } finally {
    if (errors.length) console.error(errors);
    await page.close();
  }
}
try {
  for (const type of [chromium, firefox, webkit]) {
    if (process.env.BROWSER && process.env.BROWSER !== type.name()) continue;
    const browser = await type.launch(
      type === chromium && process.env.CHANNEL ? { channel: process.env.CHANNEL } : {},
    );
    try {
      await run(browser, type.name());
      if (type === chromium) await run(browser, 'ScriptProcessor', true);
    } finally {
      await browser.close();
    }
  }
} finally {
  rmSync(dir, { force: true, recursive: true });
}
