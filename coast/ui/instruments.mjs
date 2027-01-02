import { armory, armKey } from './armory.mjs';
import { clamp } from '../core/math.mjs';
import { detailed } from '../core/options.mjs';
import { HEIGHT, WIDTH, Patches, gauges, instrumentFrame } from './grip.mjs';
import { Dial, shortDial } from './dials.mjs';
import { Locator, Radar } from './locator.mjs';
import { thumbs, touches } from './thumbs.mjs';
import { trailTag, trailCue } from './rally.mjs';
import { board, stopwatch } from './scoring.mjs';
import { banner, warning, starting, BrakingCue } from './prompts.mjs';

function frame(g) {
  const { game, driving } = g.dom;
  const w = game.clientWidth,
    h = game.clientHeight;
  const pad = getComputedStyle(driving);
  const left = parseFloat(pad.paddingLeft) || 0;
  const right = w - (parseFloat(pad.paddingRight) || 0);
  const top = parseFloat(pad.paddingTop) || 0;
  const bottom = h - (parseFloat(pad.paddingBottom) || 0);
  const tools = driving.querySelector('.track-tools');
  const hands = driving.querySelector('.feet').getBoundingClientRect();
  const narrow = w < 580,
    small = w < 929 || h < 550;
  const wide = !small && w >= h * 0.96;
  const scale = clamp(Math.min(w / 1380, h / 786), 0.6667, 3.3);
  const stacked = right - left - tools.clientWidth < 450 * scale;
  const size = Math.min(scale, (right - left - 10) / 395);
  const end = stacked ? right : right - tools.clientWidth - 11 * size;
  const padY = hands.top || bottom;
  const grips = driving.querySelector('.grips').getBoundingClientRect();
  const pedals = driving.querySelector('.pedals').getBoundingClientRect();
  const padTop = Math.min(grips.top, pedals.top) || bottom;
  // Use the free area between the shifter and the reverse lever
  // before moving the dash above the controls. This keeps the car's
  // entire tail visible on short portrait screens.
  const shift = driving.querySelector('.paddles [data-drive="upshift"]').getBoundingClientRect();
  const lever = driving.querySelector('[data-drive="reverse"]').getBoundingClientRect();
  const space = (a, b) => (b - a - 16) / 172;
  const between = space(grips.right, hands.left) >= 0.6;
  const lo = between ? grips.right : shift.right || left;
  const hi = between ? hands.left : lever.left;
  const room = space(lo, hi);
  const pocket = room >= (g.session.race.items && w < 355 ? 0.46 : 0.58);
  const dialScale = pocket ? Math.min(room, scale, between ? 1.51 : 0.94) : Math.min(scale, 0.94);
  const dialX = pocket
    ? clamp((left + right) * 0.5, lo + 8 + 86 * dialScale, hi - 8 - 86 * dialScale)
    : (left + right) * 0.5;
  const dialY = between ? bottom - 36 * dialScale : (pocket ? padY : padTop) - 35 * dialScale - 6;
  const margin = stacked ? 100 * size : 0;
  tools.style.marginTop = margin + 'px';
  // Camera names and short status messages have their own lane, away
  // from the lights, braking prompt and timing data. In portrait it sits
  // just below the controls. In landscape it sits below the toolbar.
  const { notice } = g.dom;
  if (notice) {
    notice.style.setProperty('--note-offset', w - right + 'px');
    notice.style.setProperty(
      '--note-top',
      Math.max(top + margin + tools.offsetHeight, top + 92 * size) + 6 + 'px',
    );
    notice.toggleAttribute('data-low', stacked || w < 500);
  }
  const middle = (right + left) * 0.5;
  const clear = Math.min(middle - left - 214 * size, end - 181 * size - middle) > 150 * scale;
  const cueY =
    stacked || w < 500
      ? Math.max(
          top + 200 * scale,
          h * 0.241,
          g.session.race.items ? top + margin + tools.offsetHeight + 80 * size : 0,
        )
      : clear
        ? top + 26 * scale
        : top + (g.session.target ? 123 : 88) * scale;
  // On short landscape phones the second row would cover the gantry.
  // Move the grid panel between the position and clock. Only borrow the timer's
  // space during launch on screens where even that gap is too narrow.
  const first = left + 216 * size + 152 * scale;
  const last = end - 152 * scale;
  const skipTime = last - 181 * size < first;
  const grid =
    w > h && last >= first
      ? { x: clamp(middle, first, skipTime ? last : last - 181 * size), y: top + 26 * scale, skipTime }
      : null;
  return {
    grid,
    toolsBottom: top + margin + tools.offsetHeight,
    armed: !!g.session?.race?.items,
    w,
    h,
    left,
    right,
    top,
    bottom,
    narrow,
    small,
    wide,
    scale,
    size,
    stacked,
    end,
    padY,
    cueY,
    padTop,
    dialX,
    dialY,
    dialScale,
  };
}

// Fit the plan and peripheral signals alongside the other instruments.
// A short window has more room for the plan just below the position badge.
export function trafficFrame(view, touch, forces, full) {
  const { h, left, right, top, bottom, scale: u, size: q, wide, narrow, padTop } = view;
  const x = touch ? (forces?.radarX ?? left + 58 * u) : left + (narrow ? 61 : 284) * u;
  let y = bottom - 59 * u;
  if (touch)
    y =
      forces?.radarY ??
      (h > 570 ? top + ((wide ? 352 : 274) + (view.armed ? 78 : 0)) * q : top + (view.armed ? 205 : 138) * u);
  else if (narrow) y = h < 610 ? top + 138 * u : bottom - (forces ? 261 : 181) * u;
  const m = 1.26 * u;
  let height = Math.min(0.578 * h, (touch ? padTop : bottom) - 23 * u);
  let start = left + 9 * u;
  if (full) {
    const inside = (a, b) => height > a - 16 * m && height < b + 16 * m;
    if (forces && inside(forces.y, forces.y + (forces.compact ? 144 : HEIGHT) * forces.k)) {
      if (!touch) height = forces.y - 23 * u;
      else start = forces.x + WIDTH * forces.k + 12 * u;
    }
    if (Math.abs(start - x) < 80 * u && inside(y - 53 * u, y + 53 * u)) start = x + 65 * u;
  }
  return { x, y, start, end: right - 9 * u, height, m };
}

export class Instruments {
  constructor(g) {
    this.g = g;
    const { driving, instruments } = g.dom;
    this.canvas = instruments;
    this.ctx = instruments.getContext('2d', { alpha: true });
    this.cue = new BrakingCue();
    this.radar = new Radar();
    this.meter = new Patches();
    driving.innerHTML = thumbs(!!g.session.race.items);
    this.fire = driving.querySelector('[data-drive="fire"]');
    this.marker = trailTag(g);
    this.lever = driving.querySelector('[data-drive="reverse"]');
    this.best = g.journal.best(g.session.race, g.session.usedCoach)?.time;
    this.controls();
  }
  wake() {
    this.idle = 0;
    if (!this.asleep) return;
    this.asleep = false;
    this.g.dom.driving.removeAttribute('data-sleep');
  }
  controls() {
    this.wake();
    const g = this.g;
    const { driving } = g.dom;
    this.touch = touches(g);
    driving.toggleAttribute('data-touch', this.touch);
    driving.toggleAttribute('data-clean', g.p.hud === 'off');
    driving.toggleAttribute('data-manual', !g.p.auto);
    this.size();
  }
  size() {
    const { g, canvas } = this;
    if (!g.session) return;
    g.controls?.resize?.();
    const v = (this.view = frame(g));
    const { w, h, scale } = v;
    if (!w || !h) return;
    const dpi = Math.min(devicePixelRatio, 2.25, Math.sqrt(4e6 / (w * h)));
    const width = Math.round(w * dpi),
      height = Math.round(h * dpi);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    this.ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
    if (!this.dial || Math.abs(this.density - dpi * scale) > 0.21) {
      this.density = dpi * scale;
      this.dial = new Dial(this.density);
      this.locator = new Locator(g.map, g.session.race, this.density);
    }
  }
  draw(dt, mirrors = null, back = false) {
    const { g, ctx, touch, lever } = this;
    const { p, session: s } = g;
    const r = s.race;
    const c = r.player;
    const full = detailed(p);
    const tires = p.hud === 'grip';
    const { w, h, left, right, top, bottom, narrow, small, wide, scale: u, size: q, end } = this.view;
    const mid = (left + right) / 2;
    // Show toolbar on mouse movement or tab focus. In a steady run give
    // the corner back to the timer. Never hide touch controls.
    if (!touch && !this.asleep && !g.dom.driving.contains(document.activeElement)) {
      this.idle += dt;
      if (this.idle > 3.3) {
        this.asleep = true;
        g.dom.driving.setAttribute('data-sleep', '');
      }
    }
    if (touch && this.reverse !== c.engine.gear < 0) {
      this.reverse = c.engine.gear < 0;
      lever.classList.toggle('in-reverse', this.reverse);
      lever.textContent = this.reverse ? 'D' : 'R';
      lever.title = this.reverse ? 'Select forward when stopped' : 'Select reverse when stopped';
    }
    const handing = s.remaining > 0 || r.ticks - s.rejoined < 96;
    const following = this.marker && trailCue(g, this.marker);
    armKey(this);
    if (p.hud === 'off' && this.blank && !handing) return;
    ctx.clearRect(0, 0, w, h);
    this.blank = p.hud === 'off';
    if (this.blank) {
      if (handing) {
        this.blank = false;
        banner(ctx, g, mid, top + Math.max(38, h * 0.1), u, small);
      }
      return;
    }
    if (!following) board(ctx, g, left, top, q, full && wide);
    const roll = starting(r) || handing;
    const grid =
      roll && !handing && !r.finished && (touch || narrow) && r.time < 0.88 ? this.view.grid : null;
    if (!grid?.skipTime) stopwatch(ctx, g, this.asleep ? right : end, top, q, full);
    const digital = !!mirrors;
    const dash = full && !touch && !small && !digital;
    if (dash) this.dial.paint(ctx, c, right - 109 * u, bottom - 109 * u, u, p.imperial);
    else if (touch) {
      const { dialX, dialY, dialScale } = this.view;
      const portrait = w < h * 0.82;
      if (!digital || (!portrait && small)) shortDial(ctx, c, dialX, dialY, dialScale, p.imperial);
    } else if (!digital || (small && !narrow))
      shortDial(ctx, c, right - 87 * u, bottom - 35 * u, u, p.imperial);
    const forces = tires && !following ? instrumentFrame(this.view, touch) : null;
    if (full) {
      const goal = following ? g.album.pin : -1;
      if (forces) {
        const f = forces;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(f.k, f.k);
        gauges(ctx, c, this.meter, false, f.compact);
        ctx.restore();
      } else if (!touch)
        this.locator.render(ctx, s, left, bottom - (wide ? 157 : 123) * u, u, p.imperial, wide, goal);
      else if (h > 570)
        this.locator.render(
          ctx,
          s,
          left,
          top + ((wide ? 168 : 99) + (r.items ? 78 : 0)) * q,
          q * 0.91,
          p.imperial,
          false,
          goal,
        );
    }
    if (!handing && r.pack.length > 1) {
      const alpha = this.radar.find(r, back);
      if (alpha >= 0.01) {
        const f = trafficFrame(this.view, touch, forces, full);
        if (full) this.radar.paint(ctx, r, f.x, f.y, u, alpha);
        this.radar.edges(ctx, f.start, f.end, f.height, f.m, !mirrors?.[0].inView, !mirrors?.[1].inView);
      }
    }
    armory(this, full && wide);
    if (roll || r.finished) {
      const y = r.finished
        ? Math.max(top + 72 * u, h * (narrow ? 0.29 : 0.176))
        : touch || narrow
          ? this.view.cueY
          : bottom - 27 * u;
      banner(ctx, g, grid?.x ?? mid, grid?.y ?? y, u, small);
    } else {
      warning(ctx, g, mid, touch || narrow ? this.view.cueY : top + (small ? 82 : 28) * u, u);
    }
    this.cue.tick(g, dt);
    this.cue.draw(ctx, mid, touch || narrow ? this.view.cueY : bottom - 22 * u, Math.max(0.77, u));
  }
}
