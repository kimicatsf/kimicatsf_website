import { MOMENTS } from '../core/moments.mjs';
import { icon, back, bands, two } from './kit.mjs';
import { sizeButton, muteButton } from './home.mjs';
import { media } from '../view/media.mjs';

const photo = (m) => `<img src="${media('moment-' + m.id + '.webp')}" width="960" height="640" alt="">`;
function poster(m, i) {
  const event = m.items ? 'Item Sprint' : m.mode === 'trial' ? 'Time Trial' : m.wet ? 'Wet Sprint' : 'Sprint';
  return `<button data-act="jump-${m.id}" ${!i ? 'data-default' : ''} class="ticket">
  <span class="moment-photo">${photo(m)}<span>${two(i + 1)}</span></span>
  <span class="stub">
    <small>${event} <i></i> ${m.place}</small>
    <strong>${m.title}</strong>
    <span class="mission">${m.note}</span>
    <span class="jump-in">Choose starting point ${icon('arrow')}</span>
  </span></button>`;
}
export function moments(g) {
  const lineup = [...MOMENTS].sort((a, b) => Number(!!b.items) - Number(!!a.items));
  return `<section class="screen moments" aria-label="Race moments">
 <header class="bar">${back()}<p class="eyebrow">${bands} Moments</p><nav class="tools">${muteButton(g.p)}${sizeButton()}</nav></header>
 <div class="curtain" data-scroll>
 <div class="matinee">
 <h2>Take the wheel</h2>
 <p>Step into a recorded race. You get two seconds to prepare before you take control.</p>
 <div class="matinee-row">${lineup.map(poster).join('')}</div>
 <p class="terms">Practice only. Your best times and rewards stay as they are.</p>
 </div></div></section>`;
}
export function loadingMoment(g) {
  const m = g.ticket.reel;
  return `<section class="screen still-loading">
 ${photo(m)}
 <header class="bar">${back('Cancel')}</header>
 <div class="tune-in"><p class="eyebrow">${bands} ${m.place}</p>
 <h2>${m.title}</h2>
 <p>${m.note}</p>
 <div class="arming"><b style="transform:scaleX(0)"></b></div>
 <small role="status">Preparing the circuit</small>
 </div></section>`;
}
