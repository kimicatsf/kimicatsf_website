import { icon, button, bands, action, unit, rate, timer } from './kit.mjs';
import { sizeButton, muteButton } from './home.mjs';
import { EVENTS } from '../core/race.mjs';
import { Patches, gauges, WIDTH, DETAIL, surfaceName } from './grip.mjs';
import { RATE } from '../core/step.mjs';
import { touches } from './thumbs.mjs';

function tickMarks(review) {
  const { from, end, mark, source } = review;
  const { duration, you, loops } = source.race;
  const label = (at, name) =>
    at > from && at < end
      ? `<i class="${name}" style="left:${((at - from) * 100) / (end - from)}%"></i>`
      : '';
  return (
    label(duration, 'lights-out') +
    you.splits
      .map((s) => label(duration + s.at * RATE, s.sector === loops.length - 1 ? 'line' : ''))
      .join('') +
    label(mark, 'anchor')
  );
}

function dial(name, glyph, title, value) {
  return `<button class="reel-dial" data-act="${name}" data-step="${name}" title="${title}" aria-label="${title}, ${value}">
 ${glyph}<span>${value}</span>${icon('right')}</button>`;
}
function carChoice(review) {
  const car = review.subject;
  const badge = `<b style="--color:#${car.colors[0]}">${car.no}</b>`;
  if (review.drivers.length > 1) return dial('follow', badge, 'Follow next driver ( [ or ] )', car.name);
  if (review.source.target)
    return `<button class="reel-dial" data-act="ghost" data-step="ghost" aria-pressed="${!review.hideGhost}" title="Toggle reference car">
 ${icon('ghost')}<span>Ghost</span><strong>${review.hideGhost ? 'Off' : 'On'}</strong></button>`;
  return `<p class="reel-dial">${badge}${car.name}</p>`;
}
function skip(name, sign) {
  const previous = sign < 0;
  const direction = previous ? 'Back' : 'Forward';
  return `<button class="tool jump" data-act="${name}" aria-label="${direction} five seconds" title="${direction} 5 s (${previous ? 'J' : 'L'})">
 <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
 <path transform="${previous ? '' : 'translate(32) scale(-1 1)'}" d="M9.5 7.25h7a10.7 10.7 0 1 1-10.3 7.5m7.6-12-4.5 4.5 4.5 4.5"/></svg>
 <span>5</span></button>`;
}
function handoverHint(g) {
  if (g.review?.source?.race.items) {
    if (touches(g)) return 'Flick up to fire · Tap paw to swat';
    if (g.device === 'pad') return 'RT throttle · A to fire or swat';
    return 'W throttle · Space to fire or swat';
  }
  if (touches(g)) return 'Slide to steer · Hold a pedal';
  if (g.device === 'pad') return 'Left stick to steer · RT gas · LT brake';
  if (g.device === 'wheel') return 'Use the wheel and pedals';
  return 'A D steer · W throttle · S brake';
}
function rewind(g, m) {
  const take = m.moment;
  const title = take ? 'Take the wheel' : 'Rewind';
  return `<section class="screen reel turn-back" aria-label="${title}">
   <header class="reel-top">
    ${button('back', 'back', take ? 'Leave moment (Esc)' : 'Cancel rewind (Esc)')}
    <div class="reel-name"><strong class="eyebrow">${bands}${take ? 'Moment' : title}</strong><span>${take ? m.source.moment.title : 'Choose where to take over'}</span></div>
    <div class="reel-actions">${take ? button('mark', 'pivot', 'Return to selected moment') : ''}${button('angle', 'lens', 'Change camera (C)', '', 'data-step="angle"')}${muteButton(g.p)}${sizeButton()}</div>
   </header>
   <footer class="reel-deck">
    <div class="reel-status">
     <div class="reel-read"><b></b><em>${unit(g.p.imperial)}</em><strong></strong>
     <i aria-hidden="true"></i><i aria-hidden="true"></i></div>
     <span class="reel-clock"><b></b><span></span></span>
    </div>
    <div class="reel-line">
     <div class="reel-rail">${tickMarks(m)}<u></u></div>
     <input type="range" aria-label="Takeover point" min="${m.from}" max="${m.end}" step="1" value="${Math.round(m.cursor)}" data-input="reel"/>
    </div>
    <div class="rejoin-tools">
     <div class="shuttle">
      ${skip('rewind', -1)}
      ${button('play', 'play', 'Preview from here (Space)', 'reel-play', take ? '' : 'data-default')}
      ${skip('forward', 1)}
     </div>
     <p id="practice-note"><b>${take ? 'Practice · 2 s lead-in' : '2 s to take over'}</b><span>${take ? handoverHint(g) : m.source.race.mode === 'free' ? 'You can rewind again from Pause.' : 'Practice only. No records or rewards.'}</span></p>
     ${action('take-over', 'Drive from here', 'aria-describedby="practice-note"' + (take ? ' data-default' : ''), 'wheel')}
    </div>
   </footer></section>`;
}
export function reel(g) {
  const m = g.review;
  if (m.retake) return rewind(g, m);
  const r = m.source.race;
  const name = r.leg?.name ?? EVENTS[r.mode].name;
  return `<section class="screen reel" aria-label="Replay">
 <header class="reel-top">
 ${button('back', 'back', 'Leave replay (Esc)')}
 <div class="reel-name"><strong class="eyebrow">${bands}Replay</strong><span>${name}</span></div>
 <div class="reel-actions">
 ${m.mark != null ? button('mark', 'pivot', 'Return to selected sample') : ''}
 <button class="tool tire-button" data-act="tire-view" aria-label="Tire forces (G)" title="Tire forces (G)" aria-pressed="${!!m.tires}">${icon('graph')}<span>Tires</span></button>
 <button class="tool tire-button clip-button" data-act="clips" aria-label="Make a video clip (K)" title="Make a video clip (K)">${icon('film')}<span>Clip</span></button>
 ${button('photo', 'camera', 'Photo mode (O)')}
 ${button('view', 'eye', 'Hide controls (V)')}
 ${muteButton(g.p)}${sizeButton()}
 </div>
 </header>
 <div class="tire-panel" ${m.tires ? '' : 'hidden'}><canvas role="img" aria-label="Tire forces"></canvas></div>
 <footer class="reel-deck">
 <div class="reel-status">
 <div class="reel-read"><b></b><em>${unit(g.p.imperial)}</em><strong></strong>
 <i aria-hidden="true"></i><i aria-hidden="true"></i></div>
 <span class="reel-clock"><b></b><span>/</span>${timer(m.duration)}</span>
 </div>
 <div class="reel-line">
 <div class="reel-rail">${tickMarks(m)}<u></u></div>
 <input type="range" aria-label="Replay position" min="${m.from}" max="${m.end}" step="1" value="${Math.round(m.cursor)}" data-input="reel"/>
 </div>
 <div class="reel-bank">
 ${dial('angle', icon('lens'), 'Change camera (C)', m.name)}
 <div class="shuttle">
 ${button('tick-back', 'previous', 'One tick back (,)')}
 ${skip('rewind', -1)}
 ${button('play', 'play', 'Play replay (Space)', 'reel-play', 'data-default')}
 ${skip('forward', 1)}
 ${button('tick-next', 'next', 'One tick forward (.)')}
 <button class="reel-rate" data-step="slow" data-act="slow" title="Playback speed (X)" aria-label="Playback speed, ${1 / m.slow} times">${['1', '½', null, '¼'][m.slow - 1]}×</button>
 </div>
 ${carChoice(m)}
 </div>
 </footer>
 </section>`;
}
function visibility(g) {
  const m = g.review;
  m.ui.wrap.classList.toggle('film-only', m.hidden);
}
function toggleButton(m) {
  const { play } = m.ui;
  if (m.ui.playing === m.playing && m.ui.atEnd === m.atEnd) return;
  m.ui.playing = m.playing;
  m.ui.atEnd = m.atEnd;
  const title =
    (m.playing ? 'Pause' : m.atEnd ? 'Replay from start' : m.retake ? 'Preview at half speed' : 'Play') +
    ' (Space)';
  play.innerHTML = icon(m.playing ? 'pause' : m.atEnd ? 'replay' : 'play');
  play.title = title;
  play.setAttribute('aria-label', title);
}
export function updateReel(g, ms, pack) {
  const m = g.review,
    u = m.ui;
  if (!m.retake && !m.tires && !m.hidden && m.playing && !m.scrub && !g.nav.active && ms - m.touched > 3350) {
    m.hidden = true;
    m.manual = false;
  }
  visibility(g);
  if (m.hidden) return;
  toggleButton(m);
  if (m.tires) drawForces(m);
  const c = pack?.[m.focus] ?? m.session.race.pack[m.focus];
  u.range.value = String(Math.round(m.cursor));
  u.rail.style.setProperty('--position', m.fraction * 100 + '%');
  const at = timer(m.elapsed);
  if (m.retake) {
    const remain = (m.source.tape.count - m.cursor) / RATE;
    const raceTime = timer((m.cursor - m.source.race.duration) / RATE);
    if (m.moment) {
      const position = m.session.race.you.rank;
      const value = m.source.moment.mode === 'sprint' ? 'P' + position : 'Lap 1';
      u.range.setAttribute('aria-valuetext', value + ', ' + raceTime);
      u.time.textContent = value;
      u.time.nextElementSibling.textContent = raceTime;
    } else {
      u.range.setAttribute('aria-valuetext', remain.toFixed(2) + ' seconds ago, ' + raceTime);
      u.time.textContent = '−' + remain.toFixed(2) + ' s';
      u.time.nextElementSibling.textContent = raceTime;
    }
  } else {
    u.range.setAttribute('aria-valuetext', at + ' of ' + timer(m.duration));
    u.time.textContent = at;
  }
  u.speed.textContent = String(rate(c.speed, g.p.imperial));
  u.gear.textContent = c.engine.gear < 0 ? 'R' : c.engine.gear || 'N';
  u.gas.style.transform = 'scaleX(' + c.throttle + ')';
  u.brake.style.transform = 'scaleX(' + Math.max(c.brake, c.hand) + ')';
}
function drawForces(m) {
  // The camera interpolates poses. Force measurements are read from
  // the corresponding solved tick, never from a blended wheel transform.
  const u = m.ui,
    c = m.session.race.pack[m.focus];
  if (!u.meter) {
    u.canvas.width = 3 * WIDTH;
    u.canvas.height = 3 * DETAIL;
    u.ctx = u.canvas.getContext('2d');
    u.ctx.scale(3, 3);
    u.meter = new Patches();
  }
  if (u.tick === m.session.index && u.car === m.focus && u.playing === u.lastMotion) return;
  u.tick = m.session.index;
  u.lastMotion = u.playing;
  u.car = m.focus;
  u.ctx.clearRect(0, 0, WIDTH, DETAIL);
  gauges(u.ctx, c, u.meter, true);
  if (!m.playing || u.tick % 30 === 0 || !u.labeled) {
    u.labeled = true;
    const corners = c.wheels.map((w) =>
      [
        w.front ? 'front' : 'rear',
        w.side < 0 ? 'left' : 'right',
        Math.round(w.utilization * 100) + '% grip used',
        (w.load / 1000).toFixed(2) + ' kilonewtons',
        Math.round(w.temp.tread) + ' degrees tread',
        Math.round(w.temp.disc) + ' degrees disc',
        w.abs < 0.975 ? 'ABS' : '',
      ]
        .join(' ')
        .trim(),
    );
    u.canvas.setAttribute(
      'aria-label',
      [m.subject.name, surfaceName(c), 'Degrees Celsius', ...corners].join(', '),
    );
  }
}
export function wakeReel(g, auto = false) {
  const m = g.review;
  if (auto && m.manual && m.hidden) return;
  m.wake();
  visibility(g);
}
export function setUpReel(g) {
  const q = (k) => g.dom.surface.querySelector(k);
  const m = g.review;
  m.ui = {
    wrap: q('.reel'),
    canvas: q('.tire-panel canvas'),
    play: q('.reel-play'),
    range: q('[data-input="reel"]'),
    rail: q('.reel-rail'),
    time: q('.reel-clock b'),
    speed: q('.reel-read b'),
    gear: q('.reel-read strong'),
    gas: q('.reel-read i'),
    brake: q('.reel-read i+i'),
  };
  const { range, wrap } = m.ui;
  wrap.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) wakeReel(g, true);
  });
  wrap.addEventListener('pointerdown', (e) => {
    if (m.hidden) {
      wakeReel(g);
      return;
    }
    m.wake();
    if (e.target === range) {
      m.scrub = true;
      range.setPointerCapture(e.pointerId);
    }
  });
  range.addEventListener('lostpointercapture', () => {
    if (m.scrub) {
      m.scrub = false;
      m.cut();
    }
  });
  m.wake();
  updateReel(g, 0);
}
export function cycleReel(g, k, sign) {
  const m = g.review;
  if (!m.select(k, sign)) return false;
  g.audio.cue('tick');
  g.render();
  return true;
}
const shortcuts = {
  Space: 'play',
  Comma: 'tick-back',
  Period: 'tick-next',
  KeyJ: 'rewind',
  KeyL: 'forward',
  BracketLeft: 'previous-driver',
  BracketRight: 'follow',
  KeyX: 'slow',
  KeyO: 'photo',
  KeyG: 'tire-view',
  KeyK: 'clips',
};
export function reelKey(g, e) {
  const action = shortcuts[e.code];
  if (e.code !== 'KeyV') wakeReel(g);
  if (!action) return false;
  e.preventDefault();
  if (!e.repeat || action.startsWith('tick')) g.act(action);
  return true;
}
export function reelAction(g, name) {
  const m = g.review;
  if (name === 'tire-view') {
    if (m.retake) return;
    m.tires = !m.tires;
    m.ui.canvas.parentElement.hidden = !m.tires;
    m.ui.wrap.querySelector('[data-act="tire-view"]').setAttribute('aria-pressed', String(m.tires));
    wakeReel(g);
    updateReel(g, 0);
    return;
  }
  if (name === 'view') {
    m.hidden = !m.hidden;
    m.manual = m.hidden;
    if (!m.hidden) m.wake();
    visibility(g);
    return;
  }
  if (m.retake && (name === 'rewind' || name === 'forward')) m.play(false);
  if (name === 'play' || name === 'pause') m.play();
  else if (name === 'rewind' || name === 'forward') m.seek(m.cursor + (name === 'rewind' ? -5 : 5) * RATE);
  else if (name === 'tick-back' || name === 'tick-next') m.step(name === 'tick-back' ? -1 : 1);
  else if (name === 'mark' && m.mark != null) {
    m.play(false);
    m.seek(m.mark);
  } else if (name === 'camera') return cycleReel(g, 'angle', 1);
  else if (name === 'previous-driver') return cycleReel(g, 'follow', -1);
  else return cycleReel(g, name, 1);
  updateReel(g, 0);
}
