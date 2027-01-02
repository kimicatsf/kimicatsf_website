// Self-contained desktop edition of race.html. Keep both art tiers and
// the original physics, timing, audio and license texts in a single file.
import { files, read, root, version } from './bundle.mjs';
import { writeFileSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { isEntry } from './entry.mjs';

const mime = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.js': 'text/javascript',
};
const source = (path) => 'data:' + mime[extname(path)] + ';base64,' + read(path).toString('base64');
const protect = (s) => s.replace(/<\/script/gi, '<\\/script');
const licenses = [
  'coast/CREDITS.md',
  'coast/vendor/THREE-LICENSE.txt',
  'coast/vendor/ZSTD-LICENSE.txt',
  'coast/vendor/MESHOPT-LICENSE.txt',
  'coast/vendor/MEDIABUNNY-LICENSE.txt',
  'assets/DMSans-OFL.txt',
  'assets/Fraunces-OFL.txt',
];
const links = (s) =>
  s.replace(/href="(index|race-classic|race-arcade|about)\.html"/g, (_, name) => {
    const path = name === 'index' ? '' : name + '.html';
    return 'target="_blank" rel="noopener noreferrer" href="https://kimicatsf.com/' + path + '"';
  });

// Defer each conversion until first use. Blob URLs are valid for the life
// of the document and keep all large strings out of the JS parser.
function mount() {
  const storage = Object.create(null);
  for (const entry of document.querySelectorAll('script[data-asset]')) {
    const key = entry.dataset.asset;
    Object.defineProperty(storage, key, {
      configurable: true,
      get() {
        const base = entry.textContent;
        let raw;
        if (Uint8Array.fromBase64) raw = Uint8Array.fromBase64(base);
        else {
          const str = atob(base);
          raw = new Uint8Array(str.length);
          for (let i = 0; i < str.length; i++) raw[i] = str.charCodeAt(i);
        }
        // Keep script assets inert in the HTML. Restore their true MIME
        // type only after decoding the bytes for a dynamic import.
        const type = entry.dataset.mime;
        const url = URL.createObjectURL(new Blob([raw], { type }));
        Object.defineProperty(storage, key, { value: url });
        entry.remove();
        return url;
      },
    });
  }
  globalThis.COAST_MEDIA = storage;
}

export async function portable() {
  const { html, css, js, assets, mux } = await files();
  const style = css.toString().replace(/url\(([^)]+)\)/g, (_, url) => {
    const path = relative(root, join(root, 'coast/site', url.replace(/['"]/g, '')));
    if (path.startsWith('..') || !mime[extname(path)]) throw Error('Unexpected CSS resource ' + path);
    return 'url(' + source(path) + ')';
  });
  const app = links(js.toString()).replace(
    /assets\/(?:(?:about|products)\/)?[\w.-]+\.(?:png|svg|webp)/g,
    source,
  );
  const head = html.slice(0, html.indexOf('<link rel="canonical"'));
  const title =
    '<title>Kimi’s Grand Prix | Offline</title>\n<link rel="icon" href="' +
    source('assets/favicon.png') +
    '">';
  const body = links(html.slice(html.indexOf('<body>'), html.indexOf('</body>')))
    .replace(/coast\/art\/[\w.-]+\.webp/g, source)
    .replace(
      'Check your connection and reload, or try the classic race.',
      'Open this file in a recent browser with hardware acceleration.',
    );
  if (!body.includes('id="view"') || !head.includes('charset="utf-8"')) throw Error('Missing game shell');
  const data = Object.keys(assets).map((name) => {
    if (!/^[\w./-]+$/.test(name) || !mime[extname(name)]) throw Error('Unexpected file ' + name);
    return (
      '<script data-asset="' +
      name +
      '" type="application/octet-stream" data-mime="' +
      mime[extname(name)] +
      '">' +
      (name === 'mux.js' ? mux : read('coast/media/' + name)).toString('base64') +
      '</script>'
    );
  });
  const credits = licenses.map((file) => '\n' + file + '\n\n' + read(file)).join('\n');
  return Buffer.from(
    [
      '\uFEFF' + head,
      title,
      '<style>' + style + '</style>',
      '</head>',
      body,
      '<script id="credits" type="text/plain">' + protect(credits) + '</script>',
      ...data,
      '<script>(' + mount.toString() + ')();</script>',
      '<script type="module" id="circuit-app">' + protect(app) + '</script>',
      '</body></html>\n',
    ].join('\n'),
  );
}

if (isEntry(import.meta)) {
  if (!process.argv[2] || !process.argv[2].endsWith('.html')) throw Error('Give a new .html filename');
  const path = resolve(process.argv[2]);
  const bytes = await portable();
  writeFileSync(path, bytes, { flag: 'wx' });
  console.log('Wrote', path, bytes.length, 'bytes', version(bytes));
}
