import test from 'node:test';
import assert from 'node:assert/strict';
import { files, read, version } from '../tools/coast/bundle.mjs';
import { portable } from '../tools/coast/pack.mjs';
import { about } from '../coast/ui/about.mjs';
import { lost } from '../coast/ui/sessions.mjs';

const text = (file) => read(file).toString();
const exists = (path) => assert.ok(read(path).length, path);
const target = 'https://kimicatsf.com/race.html';

test('the game, menu, album, sitemap and sharing artwork agree', () => {
  const shell = text('race.html');
  const graph = JSON.parse(shell.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])[
    '@graph'
  ];
  const game = graph.find((item) => item['@type'] === 'WebPage').mainEntity;
  assert.equal(game.url, target);
  assert.equal(game.name, 'Kimi’s Grand Prix');
  assert.ok(game.isAccessibleForFree);
  assert.equal(game.image, 'https://kimicatsf.com/assets/share/coast.jpg');
  assert.equal(shell.match(/<meta property="og:image" content="(.+?)"/)[1], game.image);
  const tags = new Map(
    [...shell.matchAll(/<meta\s+(?:name|property)="([^"]+)"\s+content="([^"]+)"/g)].map(([, k, v]) => [k, v]),
  );
  assert.match(tags.get('og:image:alt'), /No\. 77 Formula car/);
  assert.equal(tags.get('twitter:image:alt'), tags.get('og:image:alt'));
  assert.match(game.description, /No\. 77 Formula car/);
  for (const key of ['description', 'og:description', 'twitter:description']) {
    assert.equal(tags.get(key), game.description, key);
  }
  exists(new URL(game.image).pathname.slice(1));
  for (const file of ['index.html', 'about.html']) assert.match(text(file), /href="race\.html"/);
  for (const file of ['llms.txt', 'sitemap.xml', 'PEDIGREE.md', 'README.md'])
    assert.ok(text(file).includes(game.url), file);
  for (const attr of shell.matchAll(/(?:href|srcset|src)="([^"?]+)(?:\?[^"]*)?"/g)) {
    const path = attr[1];
    if (!path.startsWith('https:')) exists(path);
  }
  assert.match(shell, /location\.hash\.startsWith\('#GP77-'\)/);
  assert.ok(shell.includes("location.replace('race-arcade.html' + location.search + location.hash)"));
  for (const screen of [about({ p: {} }), lost({ failTitle: '', failText: '' })]) {
    for (const file of ['race-arcade.html', 'race-classic.html']) {
      assert.ok(screen.includes('href="' + file + '"'));
      assert.match(text(file), /Kimi Grand Prix/);
    }
  }
});

test('the driving module, optional exporter, stylesheet and current asset hashes match source', async () => {
  const { js, css, html, assets } = await files();
  assert.equal(html, text('race.html'), 'Refresh race.html with node tools/coast/bundle.mjs');
  for (const [path, bytes] of [
    ['code.js', js],
    ['style.css', css],
  ]) {
    assert.ok(
      read('coast/site/' + path).equals(bytes),
      'Refresh ' + path + ' with node tools/coast/bundle.mjs',
    );
    assert.ok(html.includes('coast/site/' + path + '?v=' + version(bytes)));
  }
  for (const [name, [v, size]] of Object.entries(assets)) {
    const payload = read('coast/media/' + name);
    assert.equal(payload.length, size);
    assert.equal(version(payload), v);
    assert.ok(js.includes(v));
  }
  assert.ok(assets['mux.js'] && !html.includes('mux.js'));
  assert.ok(text('coast/media/mux.js').includes('mediabunny-1.66.8.tgz'));
  assert.ok(assets['audio.wasm'] && assets['compact/formula.glb'] && assets['formula.glb']);
});

test('a single file preserves both art tiers, game data, buttons and notices', async () => {
  const { assets } = await files();
  const html = (await portable()).toString();
  assert.equal(html.split('data-asset=').length - 1, Object.keys(assets).length);
  assert.equal(
    (html.match(/<script data-asset="[^"]+" type="application\/octet-stream" data-mime="/g) || []).length,
    Object.keys(assets).length,
  );
  assert.ok(html.includes('type="module" id="circuit-app"'));
  assert.ok(html.includes('data:font/woff2;base64,'));
  assert.ok(html.includes('https://kimicatsf.com/race-arcade.html'));
  assert.ok(
    html.includes('MEDIABUNNY-LICENSE.txt') &&
      html.includes('data-asset="mux.js" type="application/octet-stream" data-mime="text/javascript"'),
  );
  assert.ok(html.includes('ZSTD-LICENSE.txt') && html.includes('Yann Collet'));
  assert.ok(html.includes('MESHOPT-LICENSE.txt') && html.includes('THREE-LICENSE.txt'));
  assert.ok(html.includes('Fraunces-OFL.txt') && html.includes('DMSans-OFL.txt'));
  assert.ok(!html.includes('src="coast/') && !html.includes('src="assets/'));
  assert.ok(!html.includes('srcset="coast/') && !html.includes('href="assets/'));
  for (const key of Object.keys(assets)) {
    assert.ok(html.includes('data-asset="' + key + '"'), key);
  }
});
