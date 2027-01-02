// Letterpress, enamel and sign painting for the waterfront and paddock.
// The pictures on the walls all belong to the same fictional town.
import { readFileSync } from 'node:fs';
import { ink } from './lettering.mjs';
import { rect, cheek, face, seven, group, render } from './vector.mjs';
import { scout, pounce, prize, cave } from './hunt.mjs';
import { stock } from './scene/press.mjs';

const data = (name) => readFileSync(new URL('../../assets/' + name, import.meta.url));
function asset(name, x, y, w) {
  const svg = data('kimi-' + name + '.svg').toString();
  const width = Number(svg.match(/width="([0-9.]+)"/)[1]);
  const body = svg.replace(/^.*?<svg[^>]*>/s, '').split('</svg>')[0];
  return group(x, y, `<g fill="#32241B">${body}</g>`, `scale(${w / width})`);
}
const disk = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const path = (color, d) => `<path fill="${color}" d="${d}"/>`;
const pen = (c, w, d) =>
  `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const array = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
const milk = '#fff6e5',
  mint = '#a5cfbd',
  ear = '#efa2af',
  chestnut = '#785337',
  sable = '#32241b',
  honey = '#f0b650';
const tomato = '#c04832',
  navy = '#172f39',
  sun = '#f6c466',
  dusk = '#803c3e',
  green = '#234842',
  sea = '#347c76',
  rice = '#f5e9ce',
  sky = '#8cc1c6';
const ground = (h, c) => rect(0, 0, 1000, h, c);
const double = (h, bg, ink) =>
  ground(h, bg) + rect(15, 15, 970, h - 30, ink, 2) + rect(24, 24, 952, h - 48, bg);
const star = (x, y, w, c) =>
  group(
    x,
    y,
    path(c, 'M0 -1 Q.081 -.131 .786 0Q.087 .083 0 1Q-.067 .094 -.786 0Q-.096 -.086 0 -1'),
    `scale(${w})`,
  );
function spray(x, y, r, c, n = 22) {
  return array(n, (i) =>
    group(x, y, path(c, `M-5 0L-${r * 0.072} -${r}H${r * 0.072}L5 0Z`), `rotate(${(360 * i) / n})`),
  );
}
function checks(x, y, n, unit, ink, bg) {
  return (
    rect(x, y, n * unit, unit * 2, bg) +
    array(n, (i) => rect(x + i * unit, y + (i % 2) * unit, unit, unit, ink))
  );
}
function fish() {
  const body =
    'M38 60 C128 -20 325 -7 483 66 Q544 56 602 2 L578 68 L599 139 Q543 92 495 87 C433 92 186 178 38 86L78 79Z';
  return (
    path(navy, body) +
    path(navy, 'M255 30L275 -13L332 32M289 108L324 159L337 111M405 84L427 115L437 82') +
    path(mint, 'M113 86Q187 124 464 78Q277 147 113 86') +
    path(mint, 'M144 36C180 81 135 103 130 98Q153 71 144 36') +
    path(mint, 'M175 64L220 95L272 91L207 67') +
    disk(107, 56, 16, milk) +
    disk(104, 57, 9, navy) +
    disk(105, 52, 3, milk) +
    array(6, (i) => disk(204 + i * 41, 47 + 0.829 * i * i, 8 - 0.454 * i, sun))
  );
}
function sardines() {
  return (
    double(stock.sardines, rice, tomato) +
    rect(30, 31, 940, 213, sea, 9) +
    disk(555, 136, 93, sun) +
    array(3, (i) =>
      path(i % 2 ? mint : milk, `M30 ${181 + 18 * i}q75 31 164 0t151 0t156 0t156 0t156 0t157 0v25H30Z`),
    ) +
    rect(29, 242, 941, 16, tomato) +
    group(693, 186, fish(), 'rotate(177) scale(.62)') +
    group(183, 49, fish(), 'scale(.776)') +
    ink(500, 375, 99, 'Six Freckles', navy, 855, 760, true) +
    ink(500, 443, 32, 'PACIFIC  •  SARDINES', tomato, 657, 850, false, 0.23)
  );
}
function oranges() {
  const leaf = path(green, 'M0 0Q53 -116 167 -94Q119 17 0 0') + pen(mint, 5, 'M21 -13L124 -76');
  return (
    double(stock.sunny, navy, rice) +
    rect(36, 34, 928, 486, sky) +
    disk(535, 276, 186, sun) +
    path(sea, 'M36 492V362L141 247L194 267L227 219L369 333L570 307L774 203L934 295L964 270V511H36Z') +
    path(green, 'M36 466L284 313L442 365L673 309L789 387L964 311V524H36Z') +
    rect(36, 468, 928, 53, sea) +
    group(431, 194, leaf, 'translate(-7 26) scale(-1.35 1.21)') +
    group(544, 238, leaf, 'scale(1.73 1.33)') +
    group(662, 372, leaf, 'rotate(-12) scale(1.33)') +
    disk(598, 338, 146, '#dd5730') +
    disk(579, 326, 132, '#f59232') +
    disk(401, 351, 179, '#de552d') +
    disk(383, 330, 159, '#ff9b35') +
    path(sun, 'M252 364Q230 256 366 204Q291 270 252 364') +
    group(405, 185, leaf, 'rotate(-5) scale(.843)') +
    ink(500, 670, 124, 'SUNNY', milk, 771, 910, false, 0.023) +
    ink(500, 756, 39, 'CALIFORNIA CITRUS', sun, 768, 740, false, 0.17)
  );
}
function flower(x, y, r, petal, dot, count = 8) {
  return group(
    x,
    y,
    array(
      count,
      (i) =>
        `<ellipse transform="rotate(${(360 * i) / count})" cx="0" cy="${-r * 0.54}" rx="${r * 0.287}" ry="${r * 0.486}" fill="${petal}"/>`,
    ) + disk(0, 0, r * 0.277, dot),
  );
}
function flowers() {
  return (
    ground(stock.flowers, ear) +
    rect(32, 30, 936, 375, rice, 187) +
    flower(179, 204, 132, tomato, honey) +
    flower(822, 252, 119, dusk, sun) +
    flower(763, 121, 64, ear, tomato, 7) +
    flower(253, 307, 64, ear, dusk, 7) +
    ink(514, 195, 93, 'Kiki', green, 321, 680, true) +
    ink(504, 321, 105, 'Dee', green, 312, 680, true) +
    ink(500, 381, 26, 'FLOWERS', green, 290, 790, false, 0.25)
  );
}
function oscar() {
  const cog = array(28, (i) =>
    group(500, 500, rect(-21, -446, 42, 122, navy, 3), `rotate(${(360 * i) / 28})`),
  );
  return (
    ground(1000, rice) +
    cog +
    disk(500, 500, 406, navy) +
    disk(500, 500, 369, rice) +
    disk(500, 500, 354, tomato) +
    checks(344, 251, 8, 39, navy, rice) +
    rect(33, 359, 934, 284, navy, 39) +
    rect(54, 374, 891, 254, rice, 29) +
    rect(65, 385, 871, 231, navy, 24) +
    ink(500, 565, 143, 'OSCAR', rice, 812, 976, false, 0.006) +
    ink(500, 724, 50, 'MOTOR WORKS', rice, 518, 790, false, 0.056) +
    star(500, 782, 42, sun) +
    star(414, 787, 21, rice) +
    star(586, 787, 21, rice)
  );
}
function wharf() {
  const rim = array(8, (i) =>
    group(
      500,
      500,
      rect(-19, -494, 38, 221, rice, 17) + rect(-29, -423, 58, 19, rice, 5),
      `rotate(${45 * i + 22.5})`,
    ),
  );
  return (
    ground(1000, navy) +
    rim +
    disk(500, 500, 401, rice) +
    disk(500, 500, 369, navy) +
    disk(500, 500, 350, tomato) +
    disk(500, 500, 313, rice) +
    ink(500, 391, 69, 'PIER', navy, 307, 830, true, 0.142) +
    ink(500, 643, 210, '39', navy, 404, 914) +
    star(500, 715, 47, tomato) +
    star(303, 355, 36, tomato) +
    star(697, 355, 36, tomato)
  );
}
function stripes() {
  return (
    ground(stock.race, sable) +
    rect(0, 388, 1000, 131, ear) +
    rect(0, 532, 1000, 13, mint) +
    group(69, 40, [0, 93].map((x) => group(x, 0, path(milk, seven))).join(''), 'scale(4.27 3.16)') +
    ink(483, 479, 57, 'SAN FRANCISCO', sable, 670, 840, false, 0.16)
  );
}

function coast() {
  return (
    ground(stock.coast, navy) +
    group(31, 28, cheek(205, 132, milk)) +
    rect(261, 42, 5, 112, honey) +
    ink(636, 141, 84, 'KIMI’S GRAND PRIX', milk, 647, 784, false, 0.039)
  );
}
function coastline() {
  return (
    path(
      sea,
      'M0 261L89 171L149 183L187 154L328 267L687 258L787 202L816 215L855 164L920 158L1000 100V378H0Z',
    ) +
    path(green, 'M0 152L83 184L143 235L244 278L568 298L841 256L921 200L1000 182V358H0Z') +
    rect(0, 313, 1000, 139, '#498e8c') +
    path(sun, 'M490 315H715L643 322H600L685 338H475L524 330L487 325H557Z')
  );
}
function span() {
  const post = group(
    0,
    0,
    rect(-24, 80, 14, 256, tomato) +
      rect(12, 80, 14, 256, tomato) +
      array(6, (i) => rect(-16, 96 + i * 32, 35, 10, tomato)) +
      rect(-28, 298, 60, 36, tomato) +
      rect(-34, 327, 72, 12, navy),
  );
  const cable = 'M0 254Q193 216 312 98Q557 404 792 98Q916 203 1000 212';
  return (
    pen(tomato, 9, cable) +
    group(312, 0, post) +
    group(792, 0, post) +
    array(24, (i) => {
      const x = ((i + 0.5) * 1000) / 24;
      const t = (x - 312) / 480;
      const y =
        x < 312
          ? 254 - 156 * (x / 312) ** 1.77
          : x > 792
            ? 98 + 114 * Math.sqrt((x - 792) / 208)
            : 98 + 612 * t * (1 - t);
      return rect(x - 1, y, 2, 281 - y, tomato);
    }) +
    rect(0, 274, 1000, 17, tomato) +
    rect(0, 287, 1000, 6, navy) +
    group(
      -18,
      155,
      path(milk, 'M201 73V168H129ZM209 21V170H295Z') +
        path(navy, 'M119 176H302L274 198H144Z') +
        rect(202, 18, 5, 166, navy),
      'scale(.612) translate(0 122)',
    )
  );
}
function port() {
  return (
    ground(stock.port, sky) +
    disk(614, 201, 133, sun) +
    coastline() +
    span() +
    rect(0, 358, 1000, 94, navy) +
    ink(500, 425, 49, 'SAN FRANCISCO', milk, 857, 700, true, 0.079) +
    ink(500, 56, 32, 'PORT OF', navy, 305, 829, false, 0.221)
  );
}
function teapot() {
  return (
    ground(stock.tao, green) +
    disk(500, 194, 189, mint) +
    disk(527, 202, 159, sun) +
    pen(rice, 13, 'M501 116C419 62 522 49 485 19M537 129Q506 92 543 80') +
    pen(tomato, 34, 'M572 212C629 134 729 164 708 239Q689 289 639 295') +
    path(tomato, 'M341 238L271 184L245 184L308 279L370 297') +
    `<ellipse cx="498" cy="250" rx="176" ry="102" fill="${tomato}"/>` +
    rect(412, 147, 172, 11, rice) +
    disk(498, 139, 27, tomato) +
    rect(389, 139, 212, 21, tomato, 12) +
    flower(474, 237, 54, rice, tomato, 6) +
    flower(545, 280, 28, ear, dusk, 5) +
    rect(330, 338, 334, 13, navy) +
    ink(500, 475, 80, 'TAO TAO', milk, 766, 715, true, 0.16) +
    ink(500, 531, 29, 'TEA HOUSE', mint, 361, 736, false, 0.35)
  );
}
function fetch() {
  return (
    ground(stock.fetch, sun) +
    rect(72, 37, 860, 357, rice, 181) +
    asset('icon-da-bird', 121, 86, 261) +
    ink(609, 257, 156, 'Fetch', sable, 491, 765, true) +
    ink(612, 326, 31, 'TOY COMPANY', tomato, 434, 810, false, 0.166)
  );
}
function poster() {
  const h = stock.july;
  return (
    double(h, milk, navy) +
    rect(40, 42, 920, h - 84, mint) +
    ink(500, 139, 46, 'SAN FRANCISCO', navy, 751, 780, false, 0.16) +
    ink(500, 296, 124, 'GRAND PRIX', navy, 825, 972, false, 0.02) +
    rect(40, 336, 920, 774, sky) +
    disk(659, 684, 259, sun) +
    group(40, 389, coastline() + span(), 'scale(.92 1.46)') +
    path(milk, 'M40 1061L960 788V1148H40Z') +
    path(tomato, 'M40 1160L960 873V1310H40Z') +
    path(navy, 'M40 1151L960 826V979L40 1300Z') +
    group(61, 996, asset('car-side', 0, -148, 831), 'rotate(-19)') +
    ink(687, 1203, 121, '7 • 7', milk, 420, 842) +
    ink(696, 1271, 38, 'KIMI’S GRAND PRIX', milk, 420, 711, false, 0.087) +
    checks(86, 1234, 8, 31, milk, navy)
  );
}
function books() {
  return (
    double(stock.books, rice, dusk) +
    disk(500, 426, 346, tomato) +
    spray(498, 417, 320, honey) +
    disk(500, 417, 257, mint) +
    group(250, 243, face(500, 280)) +
    group(
      105,
      509,
      rect(0, 0, 802, 103, tomato, 27) +
        rect(36, 13, 766, 74, rice, 12) +
        rect(95, 25, 707, 5, honey) +
        rect(115, 67, 689, 6, honey),
      'rotate(-4)',
    ) +
    rect(164, 571, 681, 99, mint, 21) +
    rect(164, 592, 642, 59, rice, 8) +
    group(
      79,
      634,
      rect(0, 0, 831, 112, navy, 18) +
        rect(37, 13, 751, 87, rice, 9) +
        rect(88, 35, 717, 7, sky) +
        rect(101, 62, 643, 8, sky),
      'rotate(3)',
    ) +
    ink(500, 934, 113, 'Bengal', green, 671, 681, true) +
    ink(495, 1026, 36, 'BOOKSHOP', dusk, 490, 871, false, 0.15)
  );
}
function freight() {
  return (
    double(stock.freight, tomato, milk) +
    ink(493, 171, 113, 'GATE SEVEN', milk, 777, 979, false, 0.021) +
    rect(74, 221, 160, 9, milk) +
    rect(766, 221, 160, 9, milk) +
    ink(500, 242, 37, 'GOODS & FREIGHT', milk, 469, 720, false, 0.13)
  );
}
const draw = {
  kimi: () => ground(stock.kimi, milk) + asset('primary-color', 106, 19, 788),
  sill: () =>
    ground(stock.sill, mint) +
    rect(0, 344, 1000, 118, chestnut) +
    rect(0, 333, 1000, 36, honey) +
    asset('on-the-sill', 56, 16, 888),
  sardines,
  sunny: oranges,
  flowers,
  oscar,
  wharf,
  race: stripes,
  coast,
  port,
  tao: teapot,
  fetch,
  july: poster,
  books,
  freight,
  scout,
  pounce,
  prize,
  cave,
  cheek: () => ground(stock.cheek, green) + group(90, 92, cheek(820, 519, milk)),
};
const px = 416;
const output = Object.entries(stock).map(([name, height], i) => {
  const content = draw[name]();
  const tile = `<svg viewBox="0 0 1000 ${height}" width="${px}" height="${px}" preserveAspectRatio="none">${content}</svg>`;
  const x = (i % 4) * px,
    y = Math.floor(i / 4) * px;
  return group(x, y, tile);
});
render(px * 4, px * Math.ceil(output.length / 4), output.join(''), 'letterpress', 94);
