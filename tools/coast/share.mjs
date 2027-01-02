// The Open Graph artwork is a high-resolution shot from the same scene
// as the title screen. Keep the actual wordmark and variable fonts.
import { visit } from './browser.mjs';
import { fileURLToPath } from 'node:url';

const path = fileURLToPath(new URL('../../assets/share/coast.jpg', import.meta.url));
const html = `<!doctype html><meta charset="utf-8"><title>Kimi’s Grand Prix</title>
<link rel="stylesheet" href="/coast/ui/shell.css">
<style>
 #shot, .welcome {position:absolute;inset:0;width:100%;height:100%}
 .title {position:absolute;left:68px;top:127px}
 .title>img{display:block;width:216px;height:auto}
 .title h1 {font-size:91px;line-height:.979;margin:.38em 0 .49em -.034em}
 .title h1 span {display:block;font-size:.956em}
 .title .eyebrow {font-size:17px;gap:1em}
 .title .bands{font-size:21px}
</style>
<img id="shot" alt="">
<div class="welcome"><section class="title">
<img src="/assets/kimi-primary-dark-1052.png" alt="Kimi">
<h1>Kimi’s <span>Grand Prix</span></h1>
<p class="eyebrow"><i class="bands"></i> San Francisco</p>
</section></div>`;

await visit(
  async (page) => {
    await page.evaluate(async (sky) => {
      const [{ Venue }, { Exhibit }, { Circuit }] = await Promise.all([
        import('/coast/view/venue.mjs'),
        import('/coast/view/exhibit.mjs'),
        import('/coast/core/ground.mjs'),
      ]);
      const road = new Circuit();
      const director = new Exhibit(road);
      const venue = new Venue(document.createElement('canvas'), road, 'ultra');
      await venue.load();
      venue.attach(director.session);
      const { stage } = venue;
      stage.climate(sky);
      stage.resize(2400, 1260, 1, true);
      for (let i = 0; i < 25; i++) venue.render(1 / 60, 1, { director, stack: false });
      const shot = document.querySelector('#shot');
      shot.src = stage.renderer.domElement.toDataURL();
      await shot.decode();
      await document.fonts.ready;
    }, process.env.SKY || 'sunrise');
    await page.screenshot({ path, type: 'jpeg', quality: 94, scale: 'css' });
    console.log('Wrote', path);
  },
  { html, width: 1200, height: 630, context: { deviceScaleFactor: 2 } },
);
