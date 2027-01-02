// The slot sits below the running order. A row of three symbols replaces
// the empty paw on approach, in the same order as the pins on the road.
import { FIELD } from '../core/field.mjs';
import { delta, sat, smooth, clamp } from '../core/math.mjs';
import { RATE } from '../core/step.mjs';
import {
  ITEMS,
  YARN,
  GUARD,
  ZOOM,
  PULSE,
  LASER,
  MILK,
  REACH,
  SHIELD_TIME,
  BOOST_TIME,
  PARRY,
  RELOAD,
  incoming,
  lock,
  nearest,
} from '../core/pickups.mjs';
import { imprint, charm } from './charms.mjs';
import {
  box,
  label,
  poly,
  disc,
  glass,
  ink,
  paper,
  line,
  milk,
  dim,
  mint,
  honey,
  ear,
  stop,
} from './print.mjs';

const driver = (r, i) => FIELD[r.reports[i].entry].name;
const them = (r, who) => (who < 0 ? '' : driver(r, who));
function action(g) {
  const { device } = g;
  if (g.hud.touch) return 'Flick ↑';
  if (device === 'pad') return 'A';
  if (device === 'wheel' && g.controls.wheel?.setup?.fire != null) return 'Wheel';
  return 'Space';
}
export function firingLine(r, rear = false) {
  const p = r.items.pockets[0],
    held = p.held;
  if (held === PULSE) {
    const i = nearest(r, 0, 1, REACH);
    const j = nearest(r, 0, -1, REACH);
    return i === -1 && j === -1 ? 'Blast' : 'In range';
  }
  if (held !== LASER && held !== YARN) return ITEMS[held].verb;
  const slot = lock(r, 0, held, rear);
  if (slot < 0) return rear ? '↓ Rear' : held === LASER ? 'Aim' : 'Launch';
  const n = driver(r, slot);
  const along = delta(r.player.frame.s, r.pack[slot].frame.s, r.road.length);
  return (along < 0 ? '↓ ' : '↑ ') + n;
}
function lane(ctx, p, c) {
  const { step, row } = p.gate;
  const aim = Math.round(c.frame.d / step) + 1;
  box(ctx, glass, 0, 0, 189, 65, 4);
  for (let i = 0; i < 3; i++) {
    const id = row[i],
      here = aim === i;
    const x = i * 62 + 32.5;
    if (here) {
      box(ctx, ITEMS[id].color, x - 29, 2, 58, 61, 3);
      poly(ctx, ink, [x - 6, 62, x, 56, x + 6, 62]);
    } else disc(ctx, '#fff6e530', x, 31, 22);
    imprint(ctx, id, x, 30, here ? 51 : 41);
  }
}
function cooldown(ctx, p, now) {
  const a = p.energy / BOOST_TIME;
  const b = (p.shield - now) / SHIELD_TIME;
  const c = (p.parry - now) / PARRY;
  const d = (p.cool - now) / RELOAD;
  const bar = (amount, tint, y) => {
    box(ctx, line, 1, y, 187, 4);
    box(ctx, tint, 1, y, 187 * sat(amount), 4);
  };
  if (a > 0) bar(a, honey, 60);
  if (b > 0) bar(b, mint, a > 0 ? 55 : 60);
  else if (c > 0) bar(c, milk, 60);
  else if (d > 0 && !p.held && a <= 0) bar(1 - d, dim, 60);
}
function slot(ctx, g, p, threat) {
  const r = g.session.race,
    now = r.ticks;
  const swat = p.parry > now,
    shield = p.shield > now,
    charge = p.energy > 0;
  const charging = charge && !threat && !swat && p.cool <= now;
  const id = p.held || (shield ? GUARD : charging ? ZOOM : 0),
    item = ITEMS[id];
  const cooldownOnly = !p.held && !shield && !swat && p.cool > now;
  const active = !!p.held || swat || shield || charging;
  const quiet = !active && !threat;
  const tint = active ? item.color : milk;
  const key = action(g);
  const elapsed = now - p.since;
  const pulse = g.p.reduced || !p.held ? 0 : 1 - smooth(3, 42, elapsed);
  ctx.save();
  if (quiet) ctx.globalAlpha *= 0.82;
  box(ctx, glass, 0, 0, 189, 65, 4);
  box(ctx, tint, 0, 0, 58, 65, [4, 0, 0, 4]);
  if (quiet) box(ctx, ink + '45', 0, 0, 58, 65, [4, 0, 0, 4]);
  if (pulse > 0)
    box(
      ctx,
      tint +
        Math.round(58 * pulse)
          .toString(16)
          .padStart(2, '0'),
      58,
      0,
      131,
      65,
      [0, 4, 4, 0],
    );
  imprint(ctx, id, 29, 31, 51 + 8 * pulse);
  const title = p.held
    ? item.name
    : shield
      ? 'Shielded'
      : charging
        ? 'Zoomies'
        : swat
          ? 'Swat!'
          : cooldownOnly
            ? 'Ready in'
            : 'Swat';
  label(ctx, title, 68, 25, 20, tint, 'left', 770, 113);
  if ((shield && !p.held) || (swat && !p.held) || (charging && !p.held) || cooldownOnly) {
    const note = shield
      ? ((p.shield - now) / RATE).toFixed(1) + ' s'
      : swat
        ? 'Bat it back'
        : charging
          ? 'On throttle'
          : ((p.cool - now) / RATE).toFixed(1) + ' s';
    label(ctx, note, 68, 49, 16, dim, 'left', 680, 111);
  } else {
    const text = p.held ? firingLine(r, g.controls.back) : 'Return';
    const w = key === 'A' ? 23 : 54;
    box(ctx, tint, 68, 32, w, 22, 3);
    label(ctx, key, 68 + w / 2, 48.1, 15, ink, 'center', 790, w - 6);
    label(ctx, text, 75 + w, 48.8, 15.3, paper, 'left', 690, 106 - w);
  }
  ctx.restore();
}

// One line at a time. Prioritise an approaching ball over score, and a
// successful return over the earlier swat. Consult race time during replays.
export function exchange(r, threat = incoming(r)) {
  const p = r.items.pockets[0],
    now = r.ticks;
  if (threat && threat.seconds <= 1.76) {
    const near = threat.seconds <= (PARRY - 4) / RATE;
    const safe = p.immune > now + threat.seconds * RATE || p.shield > now + threat.seconds * RATE;
    const bat = !p.held && p.cool <= now && p.shield <= now;
    const move = p.held === GUARD ? 'Shield' : p.held === PULSE ? 'Pulse' : bat ? 'Swat' : 'Dodge';
    const message = safe ? 'Covered' : near ? move + ' now!' : 'Yarn incoming';
    return {
      kind: YARN,
      text: message,
      tint: safe ? mint : near ? stop : ear,
      fill: sat(threat.seconds / 1.76),
      time: 1,
      alert: near && !safe,
    };
  }
  let latest = null;
  for (const e of r.items.events) {
    if (e.i !== 0 && e.who !== 0) continue;
    const age = (now - e.tick) / RATE;
    if (age > 1.51) continue;
    let text, tint;
    const me = !e.i;
    if (e.type === 'hit') {
      text = me ? (e.kind === MILK ? 'Slipped!' : them(r, e.who) + ' hit you') : 'Hit ' + them(r, e.i);
      if (!me && e.combo > 1) {
        text = e.combo === 2 ? 'Double hit!' : e.combo === 3 ? 'Triple hit!' : e.combo + ' in one!';
      }
      tint = me ? ear : honey;
    } else if (e.type === 'block' || e.type === 'return') {
      text = me ? (e.type === 'return' ? 'Batted back!' : 'Blocked!') : them(r, e.i) + ' blocked';
      tint = me ? mint : milk;
    } else if (e.type === 'clear' && me) {
      text = e.kind === MILK ? 'Spill cleared' : 'Yarn cleared';
      tint = mint;
    } else if (e.type === 'cast' && me) {
      if (age > 0.9 || latest) continue;
      text = ['', 'Yarn away!', 'Zoomies!', 'Bubble up!', 'Milk down!', 'Purr Pulse!', 'Red Dot!'][e.kind];
      tint = ITEMS[e.kind].color;
    } else continue;
    latest = { kind: e.kind, text, tint, time: 1 - smooth(1.21, 1.51, age) };
  }
  return latest;
}

function notice(ctx, view, status, q) {
  if (!status) return;
  const { left, right, top, stacked, w, h, wide, end } = view;
  const { kind, text, tint, fill, time, alert } = status;
  const k = Math.min(q, (w - 18) / 232);
  const room = end - left - 402 * q;
  if (!wide && h < 445 && room < 204 * k && !status.alert && fill === undefined) return;
  const above = room >= 220 * k;
  const x = stacked
    ? right - 101 * k
    : above
      ? clamp((left + right) / 2, left + 220 * q + 99 * k, end - 183 * q - 99 * k)
      : (left + right) / 2;
  const y = stacked ? view.toolsBottom + 29 * k : top + (above ? 90 : 136) * q;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.globalAlpha = time;
  box(ctx, alert ? tint : glass, -101, -21, 202, 42, 5);
  if (!alert) box(ctx, tint, -101, -21, 5, 42, [5, 0, 0, 5]);
  imprint(ctx, kind, -76, 0, 37);
  label(ctx, text, -51, 6.6, 19, alert ? ink : tint, 'left', 780, 143);
  if (fill !== undefined) box(ctx, alert ? paper : tint, -99, 19, 198 * fill, 4, 2);
  ctx.restore();
}
export function armKey(hud) {
  const { g } = hud;
  const r = g.session.race;
  const button = hud.fire;
  if (!r.items || !button || !hud.touch) return;
  const p = r.items.pockets[0],
    now = r.ticks;
  const dim = !p.held && (p.shield > now || p.cool > now);
  const index = p.held;
  if (hud.glyph !== index) {
    hud.glyph = index;
    button.innerHTML = charm(index);
    button.style.setProperty('--pickup', ITEMS[index].color);
    button.setAttribute('aria-label', index ? 'Use ' + ITEMS[index].name : 'Swat yarn back');
  }
  if (dim !== hud.reloading) {
    hud.reloading = dim;
    button.classList.toggle('reloading', dim);
  }
}
export function armory(hud, wide) {
  const { g, ctx, view } = hud;
  const s = g.session,
    r = s.race;
  if (!r.items || r.finished || s.remaining > 0) return;
  const p = r.items.pockets[0];
  const { left, top, size: q } = view;
  const t = r.ticks >= 0 ? incoming(r) : null;
  const threat = t && t.seconds < 1.76;
  const offset = (wide ? 151 : 61) + (s.usedCoach || s.rewinds ? 23 : 0);
  ctx.save();
  ctx.translate(left, top + offset * q);
  ctx.scale(q, q);
  const ahead = p.gate ? p.gate.at - r.you.distance : Infinity;
  const near = !p.next || ahead < Math.max(141, r.player.u * 2.06);
  if (near && !p.held && !threat) lane(ctx, p, r.player);
  else slot(ctx, g, p, threat);
  cooldown(ctx, p, r.ticks);
  ctx.restore();
  if (r.live) notice(ctx, view, exchange(r, t), q);
}
