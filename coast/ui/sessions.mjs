import { itemLink } from './items.mjs';
import { EVENTS, LEVELS } from '../core/race.mjs';
import { conditions } from '../view/weather.mjs';
import { LESSONS } from '../core/lessons.mjs';
import { action, back, bands, strip, timer, safe, link, distance } from './kit.mjs';
import { signature } from './identity.mjs';
import { utilities } from './home.mjs';

export const eventName = (m, p) => (m === 'nine' ? LESSONS[p.lesson].name : EVENTS[m].name);
export function lead(m, p) {
  const { count, laps } = EVENTS[m];
  if (m === 'nine') return 'Nine Lives  /  ' + (p.lesson + 1) + ' of 9';
  if (m === 'free') return 'Unlimited laps';
  if (m === 'trial') return p.braking ? 'Brake coach' : 'Standing start';
  return (laps === 1 ? '1 lap' : laps + ' laps') + '  ·  ' + count + ' cars  ·  ' + LEVELS[p.level];
}
export function prepare(g) {
  const { p, preparing: mode = g.mode } = g;
  return `<section class="screen prepare">
 <header class="bar">${back('Cancel')}</header>
 <div class="tune-in"><p class="eyebrow">${bands} ${conditions[p.sky].name}${p.wet ? ' · Rain' : ''}</p><h2>${eventName(mode, p)}</h2>
 <p>${lead(mode, p)}</p>
 <div class="arming"><b></b></div>
 <small role="status">Preparing the circuit</small></div>
 </section>`;
}
export function lost(g) {
  return `<section class="screen left-menu">
 <div class="menu-pages">
 <p class="eyebrow">${bands} Kimi’s Grand Prix</p>
 <h2>${g.failTitle}</h2>
 <p>${safe(g.failText)}</p>
 ${action('retry', 'Try again', 'data-default')}
 ${strip('lite', 'tune', 'Reload in Lite')}
 <a class="link" href="race-classic.html">Play the 2D classic</a>
 <a class="link" href="race-arcade.html">Grand Prix Arcade</a>
 <a class="link" href="index.html">Back to Kimi</a>
 </div>
 </section>`;
}
export function pause(g) {
  const { p, session } = g;
  const { race: r } = session;
  const meta =
    r.players.length > 1
      ? 'P' + r.you.rank + ' / ' + r.players.length
      : r.leg
        ? distance(r.leg.length, p.imperial)
        : distance(r.you.path, p.imperial);
  return `<section class="screen left-menu pit-stop">
 <header class="bar"><span class="brand">${signature}</span>${utilities(p, false)}</header>
 <div class="menu-pages" data-scroll>
 <p class="eyebrow">${bands} ${r.leg?.name || EVENTS[r.mode].name}${r.wet ? ' · Rain' : ''} &nbsp; ${timer(Math.max(0, r.time))}</p>
 <h2>Paused</h2>
 ${action('resume', 'Resume', 'data-default', 'play')}
 <div class="service">
 ${session.window ? link('retry-bend', 'wind', 'Rewind', 'title="Retry the last few seconds (T)"') : ''}
 ${r.live && !session.runUp ? link('recover', 'reset', 'Return to road') : ''}
 ${link('restart', 'restart', session.moment ? 'Retry moment' : 'Restart')}
 ${session.tape.count > session.tape.first ? link('replay', 'replay', 'Replay') : ''}
 ${r.mode === 'free' ? link('rally', 'scope', 'Photo rally') : ''}
 ${link('photo', 'camera', 'Photo mode')}
 ${session.log.laps.some((l) => l.duration > 0) ? link('data', 'graph', 'Lap data') : ''}
 ${r.items ? itemLink(g, true) : ''}
 ${link('controls', 'wheel', 'Controls')}
 ${link('settings', 'tune', 'Settings')}
 ${link('quit', 'exit', 'Leave event')}
 </div>
 </div>
 <aside class="pit-score">
 <strong>${meta}</strong><span>${r.leg ? 'Run ' + (r.leg.id + 1) + ' of 9' : 'Lap ' + r.you.lap + (Number.isFinite(r.laps) ? ' / ' + r.laps : '')}</span></aside>
 </section>`;
}

export function check(g) {
  const begin = g.scene === 'restart',
    recover = g.scene === 'recover';
  const { race } = g.session;
  const clean = !race.you.penalty && (race.mode === 'trial' || race.leg);
  return `<section class="screen question">
 <div role="alertdialog" aria-labelledby="dialog-title" aria-describedby="dialog-why">
 <h2 id="dialog-title">${begin ? 'Restart?' : recover ? 'Return to road?' : 'Leave event?'}</h2>
 <p id="dialog-why">${recover ? (clean ? 'Recovery invalidates this time. The clock keeps running during the tow.' : 'The clock keeps running during recovery.') : 'Your progress in this run will be lost.'}</p>
 ${action(begin ? 'again' : recover ? 'recover-now' : 'abandon', begin ? 'Restart' : recover ? 'Recover car' : 'Leave event')}
 ${strip('back', 'back', 'Cancel', 'data-default')}
 </div></section>`;
}
