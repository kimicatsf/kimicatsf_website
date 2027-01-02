import {
  box,
  disc,
  rule,
  label,
  digits,
  stripes,
  poly,
  milk,
  glass,
  paper,
  honey,
  line,
  mint,
  foam,
  stop,
  dim,
  tau,
} from './print.mjs';

// A contact patch in the tire's own rolling frame. One common scale on
// both axes and all four corners keeps a lightly loaded wheel small.
// fx runs forward on the road. Canvas coordinates increase downwards.
export function forcePoint(w, out = {}) {
  const inTouch = w.load >= 3;
  out.x = inTouch ? w.fy : 0;
  out.y = inTouch ? -w.fx : 0;
  out.width = inTouch ? w.load * w.adhesionY : 0;
  out.height = inTouch ? w.load * w.adhesionX : 0;
  out.use = inTouch ? w.utilization : 0;
  out.abs = w.abs < 0.975;
  return out;
}
export function surfaceAt(w) {
  const a = w.ground;
  if (w.load < 3) return 'Air';
  if (a.kerb > 0.4) return 'Curb';
  if (a.shoulder > 0.5) return 'Verge';
  if (a.gravel >= 0.5) return 'Gravel';
  return 'Asphalt';
}
export function surfaceName(c) {
  const a = surfaceAt(c.wheels[0]);
  for (let j = 1; j < 4; j++) if (surfaceAt(c.wheels[j]) !== a) return 'Mixed';
  return a === 'Air' ? 'Airborne' : a;
}
const amber = '#ffbf56',
  ground = '#141314';
const color = (p) => (p.use >= 0.96 ? stop : p.use >= 0.84 ? amber : mint);
const force = 6300;
export class Patches {
  points = [{}, {}, {}, {}];
  read(c) {
    let full = force;
    for (let i = 0; i < 4; i++) {
      const p = forcePoint(c.wheels[i], this.points[i]);
      full = Math.max(full, p.width, p.height);
    }
    this.limit = full;
    return this;
  }
  draw(ctx, x, y, i) {
    const p = this.points[i];
    const k = 32 / this.limit;
    const col = color(p);
    ctx.save();
    ctx.translate(x, y);
    // Hairlines indicate equal increments of force. Rescale all four
    // gauges together for bumps and impacts above the ordinary range.
    const tick = k * 2000 * Math.max(1, Math.ceil(this.limit / 12800));
    for (let j = 0; j < 2; j++) {
      rule(ctx, '#fff6e551', -33, 0, 33, 0);
      for (let d = tick; d < 32; d += tick) {
        rule(ctx, line, -d, -2, -d, 2);
        rule(ctx, line, d, -2, d, 2);
      }
      ctx.rotate(Math.PI / 2);
    }
    ctx.rotate(-Math.PI);
    if (p.width > 0 && p.height > 0) {
      ctx.beginPath();
      ctx.ellipse(0, 0, p.width * k, p.height * k, 0, 0, tau);
      ctx.fillStyle = col + '2d';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = p.use >= 0.96 ? 2.6 : 1.42;
      ctx.stroke();
      const dx = p.x * k,
        dy = p.y * k;
      rule(ctx, col, 0, 0, dx, dy, 2.7);
      disc(ctx, ground, dx, dy, 4.45);
      disc(ctx, paper, dx, dy, 3.18);
    } else {
      rule(ctx, honey, -4, -4, 4, 4, 2);
      rule(ctx, honey, -4, 4, 4, -4, 2);
    }
    ctx.restore();
  }
}

function formula(ctx, c, x, y) {
  ctx.save();
  ctx.translate(x, y);
  // 21 px per metre, with the origin halfway between the axles.
  // Keep a gutter to the four load ellipses when the tires are steered.
  const metal = '#fff6e593';
  for (const sign of [-1, 1]) {
    for (const [axle, width] of [
      [-30, 4.8],
      [30, 4.1],
    ]) {
      rule(ctx, metal, 3 * sign, axle - width * 1.3, 15 * sign, axle, 1.35);
      rule(ctx, metal, 4 * sign, axle + width, 15 * sign, axle, 1.2);
    }
  }
  box(ctx, metal, -17.9, -49.6, 35.8, 8.6, 1.95);
  box(ctx, ground, -16, -46, 32, 2);
  box(ctx, foam, -15.8, -48.5, 31.6, 1.37);
  box(ctx, metal, -12, 36, 24, 9.6, 1.38);
  box(ctx, ground, -10, 38, 20, 4.6);
  box(ctx, foam, -10, 43.7, 20, 1.4);
  poly(ctx, metal, [-14.3, -10, 14.3, -10, 14.3, 20, 9, 27, 4, 38, -4, 38, -9, 27, -14.3, 20]);
  poly(ctx, ground, [-13, -8, 13, -8, 13, 19, 4, 34, -4, 34, -13, 19]);
  poly(ctx, milk, [-2.4, -49, 2.4, -49, 4.3, -17, 6.2, -8, -6.2, -8, -4.3, -17]);
  poly(ctx, foam, [-10, -8, 10, -8, 13, -5, 13, 13, 3, 29, -3, 29, -13, 13, -13, -5]);
  for (const y0 of [-1, 5, 11]) rule(ctx, ground, -12, y0, 12, y0, 2.1);
  box(ctx, ground, -7.6, -7.1, 15.2, 20.4, 7);
  disc(ctx, milk, 0, 0, 4.1);
  rule(ctx, ground, -3.9, -1.8, 3.9, -1.8, 1.82);
  poly(ctx, ground, [-7, 3, 7, 3, 2.7, 34, -2.7, 34]);
  label(ctx, '77', 0, 13.5, 9.2, milk, 'center', 820);
  for (const w of c.wheels) {
    ctx.save();
    ctx.translate(w.side * (w.front ? 16.6 : 16.1), w.front ? -30 : 30);
    ctx.rotate(w.steer);
    const a = w.front ? 3.35 : 4.1;
    box(ctx, ground, -a - 1.07, -8.58, a * 2 + 2.14, 17.16, 2.2);
    box(ctx, w.load < 3 ? line : w.abs < 0.975 ? honey : paper, -a, -7.6, 2 * a, 15.2, 1.25);
    ctx.restore();
  }
  if (c.brake > 0.02 || c.hand > 0.02) {
    for (const x0 of [-11, 0, 11]) box(ctx, stop, x0 - 1.6, 37.3, 3.2, 6.75, 0.82);
  }
  ctx.restore();
}

function acceleration(ctx, x, y, g, side) {
  const col = side ? foam : g < -0.025 ? stop : mint;
  ctx.save();
  ctx.translate(x + 7, y - 5.5);
  if (!side) ctx.rotate(-Math.PI / 2);
  rule(ctx, Math.abs(g) < 0.005 ? line : col, -7, 0, 7, 0, 2);
  if (Math.abs(g) >= 0.005) {
    ctx.scale(Math.sign(g), 1);
    poly(ctx, col, [9, 0, 2.2, -5, 2.2, 5]);
  }
  ctx.restore();
  digits(ctx, Math.abs(g).toFixed(2), x + 60, y, 17, paper, 720, 0.62, 42);
  label(ctx, 'g', x + 63, y - 1, 13.7, dim);
}

// The live drawing shares the footprint of the circuit plan. Replay
// adds measured loads, utilization, tire compound and rotor temperatures.
export const WIDTH = 200,
  HEIGHT = 196,
  DETAIL = 368;
export function instrumentFrame(view, touch) {
  const { w, h, wide, scale: u, size: q, left, bottom, top, padTop } = view;
  if (!touch) {
    const k = Math.min(u, (w - 28) / 440);
    return { x: left, y: bottom - HEIGHT * k, k, compact: false };
  }
  const y = top + ((wide ? 175 : 89) + (view.armed ? 81 : 0)) * q;
  const space = Math.min(padTop - y - 9, bottom - y);
  const compact = space < HEIGHT * q || h < 495 || (w < 480 && h < 660);
  const k = Math.min(q, (w - left * 2) / 525, Math.max(0.32, space / (compact ? 144 : HEIGHT)));
  const across = (w >= 490 && w >= h * 0.84) || y + (compact ? 144 : HEIGHT) * k + 117 * u > padTop;
  const radarX = across ? left + WIDTH * k + 64 * u : left + 58 * u;
  const radarY = across ? y + 59 * u : y + (compact ? 144 : HEIGHT) * k + 61 * u;
  return { x: left, y, k, compact, radarX, radarY };
}

export function gauges(ctx, c, meter, detail = false, compact = false) {
  meter.read(c);
  box(ctx, glass, 0, 0, WIDTH, compact ? 144 : detail ? DETAIL : HEIGHT, 6);
  if (compact) {
    ctx.save();
    ctx.translate(0, -27);
  } else {
    stripes(ctx, 12, 9, 10, 6.5);
    label(ctx, detail ? 'TIRES' : 'GRIP', 40, 19, 13.3, milk, 'left', 800);
    label(ctx, surfaceName(c).toUpperCase(), 188, 19, 12.4, honey, 'right', 760, 91);
    rule(ctx, line, 12, 28, 188, 28);
  }
  for (let i = 0; i < 4; i++) meter.draw(ctx, i % 2 ? 157 : 43, i < 2 ? 64 : 135, i);
  formula(ctx, c, 100, 100);
  if (compact) {
    ctx.restore();
    return;
  }
  rule(ctx, line, 12, 170, 188, 170);
  acceleration(ctx, 13, 189, c.rightG, true);
  acceleration(ctx, 116, 189, c.forwardG, false);
  if (!detail) return;
  rule(ctx, line, 12, 199, 188, 199);
  rows(ctx, c, meter);
}
function rows(ctx, c, meter) {
  for (let j = 0; j < 2; j++) {
    const y = 215 + j * 73;
    label(ctx, j ? 'REAR' : 'FRONT', 11, y, 11.6, foam, 'left', 800);
    label(ctx, 'Load', 96, y, 11.7, dim, 'right');
    label(ctx, 'Tread', 145, y, 11.7, dim, 'right');
    label(ctx, 'Disc', 187, y, 11.7, dim, 'right');
    for (let k = 0; k < 2; k++) {
      const i = 2 * j + k,
        w = c.wheels[i],
        p = meter.points[i],
        dy = y + 21 + k * 21;
      label(ctx, k ? 'R' : 'L', 11, dy, 13.8, p.abs ? honey : paper, 'left', 740);
      label(
        ctx,
        p.width ? (100 * p.use).toFixed(0) + '%' : 'Air',
        58,
        dy,
        13.8,
        p.width ? color(p) : honey,
        'right',
        760,
        35,
      );
      digits(ctx, (w.load / 1000).toFixed(2), 96, dy, 13.5, paper, 670, 0.59, 34);
      label(ctx, Math.round(w.temp.tread) + '°', 145, dy, 13.5, paper, 'right', 670, 42);
      label(ctx, Math.round(w.temp.disc) + '°', 187, dy, 13.5, paper, 'right', 670, 40);
    }
    rule(ctx, line, 12, y + 52, 188, y + 52);
  }
  label(ctx, 'Grip used    /    kN    /    °C', 100, 359, 12.2, dim, 'center', 610);
}
