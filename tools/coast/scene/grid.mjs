// The timing gantry is centred 23.5 m past the line. Keeping the lower
// LED rows down at 5.6 m gives a seated view past the halo
// from every box. See Appendix H 2.5.6 for sight lines and siting.
import { paint, tint, glow, STEEL, CONCRETE } from './kit.mjs';
import { cast, relief } from './letters.mjs';
const sides = [-1, 1],
  pi = Math.PI;
const slate = paint(0x252924, STEEL, 0.47, 0.43, 0.41);
const shoe = paint(0xa29a84, CONCRETE, 0.684, 0.732);
const rail = paint(0x8b8172, STEEL, 0.314, 0.49, 0.46);
const steel = paint(0xcac2b3, STEEL, 0.409, 0.381, 0.61);
const black = paint(0x101313, STEEL, 0.47, 0.35, 0.17);
const mint = paint(0xa5cfbd, 0, 0.51, 0.38, 0.032, 0.175);
const teal = paint(0x42675f, STEEL, 0.42, 0.382, 0.41);
const dark = paint(0x32241b, 0, 0.61, 0.375, 0.06);
const ivory = paint(0xfff5df, 0, 0.503, 0.274, 0.045, 0.182);
const copper = paint(0xf0b650, STEEL, 0.32, 0.325, 0.35, 0.184);
const bulb = glow(0xffe8c4, 6.3);

function mast(p, r) {
  p.box(0, 0.11, 0, 2.85, 2.43, 1.918, shoe);
  p.box(0, 1.28, 0, 2.92, 0.164, 2.001, slate);
  for (const d of sides) {
    const x = 0.88 * d;
    for (const q of sides) {
      const z = q * 0.592;
      p.tube([x, 1.33, z], [x, 8.974, z], 0.118, steel);
      p.box(x, 1.45, z, 0.43, 0.194, 0.369, slate);
      for (let i = 0; i < 5; i++) {
        const y = 1.485 + i * 1.46;
        p.beam([x, y, z], [-x, y + 1.46, z], 0.093, 0.081, rail);
        p.beam([x, y, z], [x, y + 1.46, -z], 0.085, 0.076, rail);
        p.box(x, y, z, 0.279, 0.18, 0.276, slate);
      }
    }
  }
  p.box(0, 7.431, 0, 2.19, 0.386, 1.589, teal);
  p.box(0, 1.65, 0, 2.393, 0.151, 1.538, rail);
  // The soft sleeves on the track side wrap only the base of the truss.
  p.box(0, 2.49, -r * 0.732, 2.235, 2.21, 0.245, teal);
  for (let i = 0; i < 2; i++) p.box(0, 3.21 + 0.127 * i, -r * 0.855, 2.19, 0.094, 0.023, mint);
}

function row(p, idx) {
  const led = paint(0xff0b04, 11 + idx, 0.265, 0, 0.1, 19);
  const lip = paint(0x3b3935, STEEL, 0.351, 0.55, 0.54);
  const outer = paint(0x181919, 0, 0.65, 0.21);
  p.box(0.35, 0.59, 0, 0.179, 1.94, 0.751, slate);
  p.box(0.179, 0.578, 0, 0.451, 2.114, 0.765, black);
  p.box(-0.048, 0.578, 0, 0.075, 2.02, 0.705, outer);
  for (const y of [0, 0.638, 1.252]) {
    p.tube([-0.078, y, 0], [-0.157, y, 0], 0.315, lip, 24, 0.292);
    p.tube([-0.16, y, 0], [-0.221, y, 0], 0.277, black, 24, 0.271);
    // Work in physical coordinates across each lens for the diode mask.
    const lens = [],
      uv = [];
    for (let i = 0; i < 28; i++) {
      const a = (-2 * pi * i) / 28,
        b = Math.cos(a),
        c = Math.sin(a);
      lens.push([-0.228, y + 0.251 * b, 0.251 * c]);
      uv.push([c, b]);
    }
    p.face(lens, y < 1 ? led : paint(0x30251e, 0, 0.202, 0, 0.21), { uv });
    // A cutaway top visor keeps the signal readable into the low sun.
    for (let i = -7; i < 7; i++) {
      const a = (i * pi) / 14,
        b = ((i + 1) * pi) / 14;
      const edge = (a, r) => [
        -0.183 - 0.206 * r * (0.283 + 0.717 * Math.cos(a)),
        y + 0.282 * Math.cos(a),
        0.282 * Math.sin(a),
      ];
      const visor = [edge(a, 0), edge(b, 0), edge(b, 1), edge(a, 1)];
      p.face(visor, slate);
      p.face(visor.slice().reverse(), black);
    }
  }
  for (const d of sides)
    for (const y of [-0.345, 0.309, 0.964, 1.543])
      p.tube([-0.083, y, d * 0.294], [-0.111, y, d * 0.294], 0.026, steel, 6);
  p.box(0.185, 0.638, 0, 0.35, 2.07, 0.202, slate);
}

function cage(p) {
  p.box(0, 6.89, 1.7, 2.515, 0.139, 29.65, slate);
  for (const h of [6.956, 8.975]) {
    for (const x of [-1.19, 1.19]) {
      p.box(x, h, 1.7, 0.166, 0.19, 29.71, steel);
      p.box(x, h + 0.095, 1.7, 0.201, 0.051, 29.784, slate);
    }
  }
  for (let i = 0; i <= 20; i++) {
    const z = -13 + i * 1.47;
    p.box(0, 8.95, z, 2.418, 0.134, 0.14, rail);
    p.box(0, 7.01, z, 2.4, 0.182, 0.168, rail);
    const q = i % 2 ? 1 : -1;
    for (const x of [-1.138, 1.138]) {
      p.box(x, 7.955, z, 0.14, 2.018, 0.117, steel);
      if (i < 20) p.beam([x, 7.958 - q * 0.989, z], [x, 7.958 + q * 0.989, z + 1.47], 0.124, 0.098, rail);
    }
    if (i < 20) p.beam([-1.17 * q, 8.938, z], [1.17 * q, 8.938, z + 1.47], 0.098, 0.095, steel);
  }
  for (const r of sides) {
    p.box(0, 6.788, r * 1.4, 1.71, 0.16, 0.164, rail);
    p.box(0, 6.541, r * 1.4, 0.596, 0.479, 0.271, black);
    p.box(-0.91, 6.21, r * 1.67, 1.52, 0.26, 0.136, slate);
    p.box(-0.784, 6.679, r * 1.67, 1.46, 0.132, 0.117, slate);
    p.box(-0.756, 5.514, r * 1.67, 1.42, 0.135, 0.113, slate);
    p.beam([0.258, 6.759, 1.67 * r], [-0.94, 5.49, 1.67 * r], 0.156, 0.14, slate);
  }
  for (let i = 0; i < 5; i++) row(p.pivot(-1.632, 5.498, (i - 2) * 0.895), i);
  for (const y of [5.494, 6.36]) p.box(-1.19, y, 0, 0.232, 0.134, 4.55, rail);
  for (let i = -2; i <= 2; i++) {
    p.box(0.693, 6.783, i * 4, 0.31, 0.178, 2.33, black);
    p.box(0.69, 6.683, i * 4, 0.23, 0.037, 2.112, bulb);
  }
}

function facade(f, rear) {
  const p = rear ? f.pivot(0, 8, 1.7, pi) : f.pivot(0, 8, 1.7);
  // A broad enamel sign and a continuous rolled edge along the catwalk.
  p.box(-1.37, 0, 0, 0.193, 2.207, 29.771, dark);
  p.box(-1.462, 0, 0, 0.066, 2.12, 29.69, mint);
  const panel = (x, mid, width, col, h = 1.053) => {
    const left = mid - width * 0.5,
      right = mid + width * 0.5;
    p.face(
      [
        [x, -h, left - 0.404 * h],
        [x, -h, right - 0.404 * h],
        [x, h, right + 0.404 * h],
        [x, h, left + 0.404 * h],
      ],
      col,
    );
  };
  for (const d of sides) {
    p.box(-1.486, 1.069 * d, 0, 0.16, 0.067, 29.842, steel);
    p.box(-1.431, 0, d * 14.864, 0.28, 2.189, 0.135, slate);
    for (let i = 0; i < 6; i++)
      panel(-1.52, d * (10.64 + i * 0.389), 0.096 + 0.037 * i, tint(teal, 1.24 + 0.068 * i));
    panel(-1.528, d * 13.505, 0.126, copper);
    p.box(-1.442, 1.222, d * 9.06, 0.223, 0.232, 0.109, slate);
    p.box(-1.439, 1.379, d * 9.06, 0.657, 0.081, 0.279, black);
  }
  panel(-1.519, 0, 19.54, dark);
  for (const d of sides) {
    panel(-1.536, d * 9.683, 0.154, ivory);
    panel(-1.538, d * 9.37, 0.225, copper);
  }
  if (rear) {
    cast(p, -1.633, 0.023, 0, 'SAN FRANCISCO', 1.232, ivory, {
      weight: 727,
      width: 16.545,
      spacing: 0.144,
      depth: 0.129,
    });
  } else {
    relief(p, -1.653, 0, -7.375, 2.422, mint, 0.155);
    cast(p, -1.624, 0.027, 1.349, 'KIMI’S GRAND PRIX', 1.197, ivory, {
      weight: 756,
      width: 14.46,
      spacing: 0.043,
      depth: 0.121,
    });
  }
  for (const d of sides) {
    cast(p, -1.576, 0.018, d * 11.685, '77', 1.185, dark, {
      weight: 814,
      width: 1.992,
      spacing: -0.028,
      depth: 0.065,
    });
  }
}
export function drawGrid(town) {
  const p = town.station(
    town.batch('Starter  ·  Coast Circuit', { to: 843, scale: false }),
    town.road.start + 23.5,
    0,
  );
  for (const d of sides) mast(p.pivot(0, 0, 1.7 + d * 13.65), d);
  cage(p);
  facade(p, false);
  facade(p, true);
}
