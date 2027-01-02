/* global COAST_ASSETS */
// Native imports during development, a version per asset for GitHub Pages,
// and lazy object URLs for the offline copy. Only the selected texture set
// and formula are requested. Compute transfer progress before decoding.
const files = typeof COAST_ASSETS === 'undefined' ? {} : COAST_ASSETS;
export function media(name) {
  const offline = globalThis.COAST_MEDIA?.[name];
  if (offline) return offline;
  const tag = files[name]?.[0];
  return new URL('../media/' + name + (tag ? '?v=' + tag : ''), import.meta.url).href;
}
// Count only the release files requested for this venue. Time-trial
// targets, lap cards, the recorder and Kimi's purr load on demand.
export function* launchAssets(catalog, compact) {
  for (const [name, [, size]] of Object.entries(catalog)) {
    if (
      name === 'mux.js' ||
      name.startsWith('moment-') ||
      name.startsWith('pit/') ||
      name.startsWith('compact/pit/') ||
      name.endsWith('-wet.bin') ||
      ['sunny.bin', 'oscar.bin', 'kiki.bin', 'purr.bin'].includes(name.replace(/^gp-/, ''))
    )
      continue;
    if (compact ? name === 'heights.webp' || catalog['compact/' + name] : name.startsWith('compact/'))
      continue;
    yield [name, size];
  }
}

export function observeTransfer(compact, notify) {
  if (
    globalThis.COAST_MEDIA ||
    !globalThis.PerformanceObserver ||
    !globalThis.PerformanceObserver.supportedEntryTypes?.includes('resource')
  )
    return null;
  const waiting = new Map();
  let total = 0,
    loaded = 0;
  for (const [name, size] of launchAssets(files, compact)) {
    waiting.set(media(name), size);
    total += size;
  }
  if (!total) return null;
  const observer = new globalThis.PerformanceObserver((list) => {
    let changed = false;
    for (const e of list.getEntries()) {
      const size = waiting.get(e.name);
      if (!size) continue;
      loaded += size;
      waiting.delete(e.name);
      changed = true;
    }
    if (changed) notify(loaded / total);
  });
  observer.observe({ type: 'resource', buffered: true });
  return observer;
}

// Compressed bytes are part of the asset so embedded and HTTP builds
// exercise the same decoder and the same corruption checks.
export async function binary(file) {
  const raw = await fetch(media(file));
  if (!raw.ok) throw new Error('Cannot load ' + file);
  const stream = raw.body.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
