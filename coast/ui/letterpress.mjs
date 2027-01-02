import { timer, rate, unit } from './kit.mjs';
import { timingLoops } from '../core/timing.mjs';
import { diagram } from './map.mjs';

const ink = '#32241b',
  clay = '#a64323',
  teal = '#193833',
  honey = '#f0b650',
  milk = '#fff6e5',
  sea = '#a5cfbd',
  ear = '#efa2af';
const tints = [sea, honey, ear];
let pending;
export function inkReady() {
  if (!pending) {
    const mark = new Image();
    mark.src = 'assets/kimi-primary-dark-1052.png';
    pending = Promise.all([
      mark
        .decode()
        .then(() => mark)
        .catch(() => null),
      document.fonts.load('600 100px Fraunces'),
      document.fonts.load('700 80px DM'),
      document.fonts.load('600 34px DM'),
    ]);
  }
  return pending.then(([image]) => image);
}
const rect = (c, x, y, w, h, ink) => {
  c.fillStyle = ink;
  c.fillRect(x, y, w, h);
};
function circle(c, x, y, r, ink) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = ink;
  c.fill();
}
function text(c, copy, x, y, size, weight, color, align = 'left', spacing = 0, face = 'DM', limit = 1430) {
  c.font = weight + ' ' + size + 'px ' + face;
  c.textAlign = align;
  c.fillStyle = color;
  c.letterSpacing = spacing + 'px';
  c.fillText(copy, x, y, limit);
}
function mast(c, mark) {
  rect(c, 0, 0, 1440, 211, teal);
  if (mark) c.drawImage(mark, 66, 65, 310, (310 * 250) / 1052);
  else text(c, 'Kimi', 74, 142, 112, 600, milk, 'left', -4, 'Fraunces');
  rect(c, 427, 54, 2, 100, '#698479');
  text(c, 'Kimi’s Grand Prix', 478, 142, 110, 600, milk, 'left', -4.7, 'Fraunces', 703);
  c.save();
  c.transform(1, 0, -0.374, 1, 1215, 0);
  for (let i = 0; i < 3; i++) rect(c, 22 + i * 77, 0, 70, 211, tints[i]);
  c.restore();
}
function stamp(c, road, from) {
  const route = diagram(road);
  c.save();
  c.translate(984, 1091);
  c.scale(1.163, 1.163);
  c.lineJoin = c.lineCap = 'round';
  c.lineWidth = 10.5;
  c.strokeStyle = teal;
  c.stroke(new Path2D(route.asphalt));
  c.strokeStyle = clay;
  c.stroke(new Path2D(route.dirt));
  const [x, y] = route.point(from);
  circle(c, x, y, 16, milk);
  circle(c, x, y, 11.5, ink);
  circle(c, x, y, 5, honey);
  c.restore();
}
function readings(c, lap, imperial) {
  // A continuous speed trace in distance space with the dirt leg printed
  // in a second ink. Intersections are the four physical timing beams.
  const { road } = lap;
  const loops = timingLoops(road);
  const W = 1296,
    H = 132,
    ox = 72,
    oy = 1658;
  const x = (d) => ox + (d * W) / road.length;
  const v = Math.max(1, lap.top);
  const later = lap.at(0);
  for (const [i, f] of loops.entries()) {
    const u = ox + (i * W) / 4;
    const t = lap.timeAt(f.at) - (i === 0 ? 0 : lap.timeAt(loops[i - 1].at));
    if (i) rect(c, u - 29, 1387, 2, 93, '#c5b59e');
    text(c, f.name, u, 1411, 34, 600, i === 2 ? clay : teal);
    text(c, timer(t, true), u - 2, 1481, 65, 600, ink, 'left', -1.9, 'DM', 279);
  }
  for (const f of loops.slice(0, 3)) {
    const m = x(f.at);
    for (let i = 0; i < 12; i++) rect(c, m - 1, oy - i * 12, 2, -6, '#9c8874');
  }
  for (const [low, high, color] of [
    [0, loops[1].at, teal],
    [loops[1].at, loops[2].at, clay],
    [loops[2].at, road.length, teal],
  ]) {
    const n = Math.ceil((high - low) / 3.2);
    const path = new Path2D();
    for (let j = 0; j <= n; j++) {
      const d = low + (high - low) * (j / n);
      const y = oy - (H * lap.at(d, later).speed) / v;
      if (!j) path.moveTo(x(d), y);
      else path.lineTo(x(d), y);
    }
    c.lineWidth = 5;
    c.strokeStyle = color;
    c.stroke(path);
    path.lineTo(x(high), oy);
    path.lineTo(x(low), oy);
    path.closePath();
    c.fillStyle = color + '21';
    c.fill(path);
  }
  rect(c, 0, oy, 1440, 142, teal);
  text(c, 'Race this PNG   /   Events   /   Lap cards', 72, 1741, 36, 650, milk, 'left', -0.47, 'DM', 906);
  text(c, 'kimicatsf.com', 1368, 1742, 42, 600, sea, 'right', -0.6, 'Fraunces');
  text(
    c,
    'PEAK  ' + rate(lap.top, imperial) + ' ' + unit(imperial).toUpperCase(),
    1365,
    1079,
    28,
    750,
    teal,
    'right',
    2.7,
  );
}

// Render once at the file resolution. Layout is fixed and independent
// of device pixel ratio, language preferences and the viewer's screen.
export function impression(canvas, { lap, image, mark, location, imperial, coach, wet }) {
  canvas.width = 1440;
  canvas.height = 1800;
  const c = canvas.getContext('2d', { alpha: false });
  rect(c, 0, 0, 1440, 1800, milk);
  mast(c, mark);
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, 0, 211, 1440, 810);
  const fall = c.createLinearGradient(0, 868, 0, 1021);
  fall.addColorStop(0, '#13100b00');
  fall.addColorStop(1, '#13100bba');
  rect(c, 0, 867, 1440, 154, fall);
  text(c, location.name + '   /   San Francisco', 72, 971, 39, 580, milk, 'left', -0.5);
  text(c, 'Nº 77', 1368, 972, 44, 620, milk, 'right', -1, 'Fraunces');
  const caption =
    (wet ? 'WET TRIAL' : 'TIME TRIAL') + (coach ? '    /    BRAKE COACH' : '    /    STANDING START');
  for (let i = 0; i < 6; i++) rect(c, 72 + (i >> 1) * 32 + 16 * (i % 2), 1064 + 16 * (i % 2), 16, 16, clay);
  text(c, caption, 192, 1091, 32, 740, clay, 'left', 3.24, 'DM', 741);
  text(c, timer(lap.duration), 59, 1303, 222, 670, ink, 'left', -10.6, 'DM', 821);
  stamp(c, lap.road, location.at);
  rect(c, 72, 1351, 1296, 2, '#af9a85');
  readings(c, lap, imperial);
}
