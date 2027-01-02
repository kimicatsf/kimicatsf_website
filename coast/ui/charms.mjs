// Original enamel pin drawings. One set of curves for the paper guide,
// steering controls, dashboard, lap film and the face of the 3D pickups.
// Keep the silhouettes distinct at 28 pixels and in monochrome.
import { ITEMS } from '../core/pickups.mjs';
const sable = '#32241B',
  milk = '#FFF6E5',
  ink = '#261B22';
const forms = [
  // An empty paw can still bat the ball away.
  [
    [
      'M20 54C20 45 28 43 32 36C36 29 45 28 50 36C54 43 62 45 62 54C62 62 55 66 47 63C42 61 40 61 34 63C26 67 20 63 20 54Z',
      milk,
    ],
    [
      'M11 37C7 28 13 22 19 26C27 30 27 44 19 44Q14 44 11 37ZM26 21C25 10 36 8 39 19C42 32 28 34 26 21ZM44 19C48 8 59 11 57 22C54 34 40 31 44 19ZM58 35C61 21 74 24 71 35C67 49 55 46 58 35Z',
      milk,
    ],
    ['M28 54Q31 48 36 46', null, '#EFA2AF', 4],
  ],
  // Three windings pass over and under, finishing in a loose tail.
  [
    ['M45 53C41 71 59 72 65 60Q68 53 74 56', null, ink, 10],
    ['M45 53C41 71 59 72 65 60Q68 53 74 56', null, '#F8819E', 4],
    ['M63 37A26.5 26.5 0 1 1 10 37A26.5 26.5 0 1 1 63 37Z', '#F57093'],
    ['M14 45Q25 23 45 14Q54 17 59 27Q30 32 25 58Q19 56 14 45Z', '#FFBCD0', sable, 2.9],
    [
      'M19 51C25 35 39 25 53 20M27 41Q47 41 57 53M33 34Q47 35 61 45M18 25Q23 27 26 31M24 18L32 24M31 53Q40 54 46 61',
      null,
      ink,
      3.1,
    ],
    ['M13 33Q15 23 24 18', null, milk, 2.9],
  ],
  // The lightning stroke has a hooked tip like Kimi's tail.
  [
    ['M35 10L68 9L48 33L66 32L24 72L32 45L15 45Z', '#FFBC34'],
    ['M37 15L59 14L27 35L36 15Z', milk, null],
    ['M18 18H25M9 29H19M7 52H22M12 61H17', null, ink, 4.3],
    ['M45 39L54 38L36 55Z', '#E57727', null],
  ],
  // Curled sea glass with a white spark.
  [
    ['M40 9C50 16 58 18 67 18L65 39C63 54 53 63 40 70C24 63 17 55 15 39L13 18Q27 18 40 9Z', '#67DEBD'],
    ['M40 17Q49 23 60 24Q60 49 40 61Z', '#249388', null],
    ['M22 26L24 40Q26 49 30 51', null, milk, 3.9],
    ['M43 20C45 30 48 34 58 35C48 37 45 41 43 52C41 40 37 37 28 35Q41 33 43 20Z', milk, sable, 2.7],
  ],
  // Milk carton and a splash.
  [
    ['M25 13L46 7L49 15L61 23L68 55L40 65L22 58L16 30L27 20Z', milk],
    ['M16 30L35 35L46 17L59 23L35 35L41 64M28 20L49 14', '#A0D6F1', sable, 2.9],
    ['M19 42L36 47L63 36L68 55L40 65L22 58Z', '#7FBCE6', sable, 3],
    ['M53 32C54 38 61 42 60 48C58 55 47 56 46 48C45 43 50 39 53 32Z', milk, sable, 2.6],
    ['M9 49Q17 48 20 57Q23 64 34 65Q24 74 13 69Q8 66 10 62L16 61Q7 56 9 49Z', milk, sable, 3],
  ],
  // Purr rings around a collar bell.
  [
    ['M33 24V20A7 7 0 1 1 47 20V24', null, sable, 4.8],
    ['M60 41A20 20 0 1 1 20 41A20 20 0 1 1 60 41Z', '#C59DFB'],
    ['M21 42L59 40M30 58L39 50L50 58', null, ink, 3.4],
    ['M45 50A5 5 0 1 1 35 50A5 5 0 1 1 45 50Z', sable, null],
    ['M28 35Q31 28 38 28', null, milk, 3.8],
    ['M15 22Q2 40 15 59M65 22Q78 40 65 59', null, ink, 4.6],
  ],
  // Red dot and a little brass laser pointer.
  [
    ['M12 53L31 34L46 48L26 68Q23 70 16 64Q9 57 12 53Z', '#DDA34D'],
    ['M25 40L33 32L47 46L39 54Z', '#E55D48', sable, 3.7],
    ['M14 55L27 43', null, milk, 3.5],
    ['M41 37L55 23', null, sable, 8],
    ['M41 37L55 23', null, '#FF593A', 3.7],
    ['M68 21A10 10 0 1 1 48 21A10 10 0 1 1 68 21Z', '#FF583A', ink, 3.4],
    ['M56 18L58 17', null, milk, 3.7],
    ['M41 21H36M58 37V42M43 6L46 9M71 34L74 37', null, sable, 3.7],
  ],
];
const cache = [];
export function imprint(ctx, id, x, y, size) {
  const formsHere = (cache[id] ??= forms[id].map(([path, ...settings]) => [new Path2D(path), ...settings]));
  ctx.save();
  ctx.translate(x - size * 0.5, y - size * 0.5);
  ctx.scale(size / 80, size / 80);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [path, color, stroke = ink, width = 4.3] of formsHere) {
    if (color) {
      ctx.fillStyle = color;
      ctx.fill(path);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}
export function charm(id) {
  const paths = forms[id]
    .map(
      ([d, c, stroke = ink, width = 4.3]) =>
        `<path d="${d}" fill="${c || 'none'}" stroke="${stroke || 'none'}" stroke-width="${width}"/>`,
    )
    .join('');
  return `<svg aria-hidden="true" viewBox="0 0 80 80" stroke-linejoin="round" stroke-linecap="round" class="charm" style="--tint:${ITEMS[id].color}">${paths}</svg>`;
}
