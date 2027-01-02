import { sights } from '../core/sights.mjs';
import { two } from './kit.mjs';
import { inkReady } from './letterpress.mjs';
import { box, milk, sable, foam } from './print.mjs';
import { download } from './files.mjs';
import { image } from './stationery.mjs';

const tile = '#f7ebce',
  chestnut = '#785337';
function lettering(
  c,
  copy,
  x,
  y,
  size,
  color = sable,
  style = '650',
  spacing = 0,
  align = 'left',
  family = 'DM',
  max = 1060,
) {
  c.fillStyle = color;
  c.font = style + ' ' + size + 'px ' + family;
  c.letterSpacing = spacing + 'px';
  c.textAlign = align;
  c.fillText(copy, x, y, max);
}
function mast(c, mark, repeat) {
  box(c, sable, 0, 0, 3600, 301);
  if (mark) c.drawImage(mark, 108, 87, 544, 129.28);
  else lettering(c, 'Kimi', 108, 211, 197, milk, '560', -4, 'left', 'Fraunces');
  box(c, '#ae8d6e', 752, 73, 3, 151);
  lettering(c, 'San Francisco', 856, 219, 195, milk, '560', -6, 'left', 'Fraunces', 1812);
  lettering(c, 'KIMI’S GRAND PRIX', 3020, 136, 45, foam, '650', 5.5, 'right');
  lettering(c, 'PHOTO RALLY', 3020, 206, 45, milk, '650', 5.5, 'right');
  c.save();
  c.translate(3170, 0);
  c.beginPath();
  c.rect(0, 0, 430, 301);
  c.clip();
  for (let x = -22; x < 430; x += 240)
    for (let y = -27; y < 301; y += 224) c.drawImage(repeat, x, y, 240, 224);
  c.restore();
}
function seal(c, sill) {
  box(c, '#f2e0c7', 0, 0, 1080, 720);
  box(c, milk, 6, 6, 1068, 708);
  lettering(c, 'I saved you', 540, 161, 137, sable, '560', -4, 'center', 'Fraunces');
  lettering(c, 'a spot.', 540, 295, 137, sable, '560', -4, 'center', 'Fraunces');
  c.drawImage(sill, 130, 338, 820, (820 * 364) / 800);
  box(c, sable, 0, 710, 1080, 10);
}
export async function printAlbum(photos, map, length) {
  const chart = map.replace('<svg ', '<svg width="1764" height="1176" ');
  const [mark, route, sill, repeat, ...plates] = await Promise.all([
    inkReady(),
    image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(chart)),
    image('assets/kimi-on-the-sill.svg'),
    image('assets/kimi-cheek-tile.svg'),
    ...photos.map(image),
  ]);
  const sheet = document.createElement('canvas');
  sheet.width = 3600;
  sheet.height = 3000;
  const c = sheet.getContext('2d', { alpha: false });
  c.imageSmoothingQuality = 'high';
  box(c, milk, 0, 0, 3600, 3000);
  mast(c, mark, repeat);
  const ids = [0, 1, 2, 3, -1, 4, 5, 6, -2];
  for (const [i, index] of ids.entries()) {
    c.save();
    c.translate(108 + (i % 3) * 1152, 388 + Math.floor(i / 3) * 826);
    if (index >= 0) {
      c.drawImage(plates[index], 0, 0, 1080, 720);
      lettering(c, two(index + 1), 0, 775, 38, chestnut, '650', 0.53);
      box(c, '#a88c72', 78, 743, 2, 34);
      lettering(c, sights[index].caption, 110, 776, 43, sable, '650', -0.82);
    } else if (index === -1) {
      box(c, tile, 0, 0, 1080, 720);
      c.drawImage(route, 0, 0, 1080, 720);
      lettering(c, 'Kimi’s cheek stripes', 0, 776, 43, sable, '650', -0.82);
      lettering(c, (length / 1000).toFixed(3) + ' km', 1080, 776, 39, chestnut, '650', 0, 'right');
    } else {
      seal(c, sill);
      lettering(c, '@kimicatsf', 0, 776, 43, sable, '650', -0.82);
      lettering(c, 'No. 77', 1080, 776, 38, chestnut, '650', 1.4, 'right');
    }
    c.restore();
  }
  box(c, sable, 108, 2874, 3384, 3);
  lettering(c, 'CALIFORNIA', 108, 2953, 34, chestnut, '650', 5.8);
  lettering(
    c,
    'Seven stops around San Francisco Bay',
    1800,
    2957,
    45,
    sable,
    '560',
    -0.74,
    'center',
    'Fraunces',
    1680,
  );
  lettering(c, 'KIMICATSF.COM', 3492, 2953, 34, sable, '650', 4.76, 'right');
  return new Promise((resolve, reject) =>
    sheet.toBlob((blob) => (blob ? resolve(blob) : reject(Error('No canvas'))), 'image/png'),
  );
}
export async function souvenir(g, map) {
  if (g.printing || !g.album.full) return;
  g.printing = true;
  g.toast('Printing your album…', 5200);
  try {
    const file = await printAlbum(g.album.photos, map, g.road.length);
    download(file, 'Kimi_San_Francisco.png');
    g.audio.cue('confirm');
    g.toast('Poster ready · 3600 × 3000 PNG', 2200);
  } catch {
    g.toast('Couldn’t print the album. Close other tabs and try again.');
  } finally {
    g.printing = false;
  }
}
