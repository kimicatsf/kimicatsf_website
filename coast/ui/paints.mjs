import { icon } from './kit.mjs';
import { FINISHES } from '../core/club.mjs';

// Paint samples are small pieces of the design, like the trim cards
// clipped to the inside back cover of a sales catalogue.
const samples = [
  `<path fill="var(--b)" d="M0 42 64 21v44H0Z"/>
 <path d="M0 42 64 21" stroke="var(--c)" stroke-width="7"/>
 <path d="M0 48 64 27" stroke="var(--a)" stroke-width="1.7"/>
 <path d="M0 52 64 31" stroke="var(--d)" stroke-width="1.5"/>`,
  `<path fill="var(--b)" d="M-1 46Q21 7 39 19T69 9V67H-1Z"/>
 <path fill="none" stroke="var(--c)" stroke-width="4" d="M-1 40Q21 1 39 13T69 3"/>
 <path fill="none" stroke="var(--d)" stroke-width="2" d="M-1 53Q21 14 39 26T69 16"/>
 <path fill="none" stroke="var(--a)" stroke-width="7" d="M0 64Q22 26 43 40T69 35"/>`,
  `<g transform="rotate(-19 32 32)" fill="var(--c)" stroke="var(--b)" stroke-width="4.3">
 <path d="M-3 2q8-11 21 0t-5 14Q3 17-3 14ZM30 6Q34-1 42 5t9-3M13 33C11 18 37 13 44 31S24 51 18 41ZM53 18Q50 11 64 7t5 22Q59 27 59 21"/>
 <path d="M-5 44q10-19 18-8m31 14q11-21 23-10t-4 22Q43 67 46 57M5 55q18-7 24 4t-13 13"/>
 </g>`,
  `<path fill="var(--b)" d="M0 11Q27 49 64 12V65H0Z"/>
 <path fill="none" stroke="var(--c)" stroke-width="2" d="M0 17Q27 55 64 18"/><path d="M0 51Q24 17 66 51" stroke="var(--d)" stroke-width="6" fill="none"/>
 <circle cx="47" cy="14" r="9.8" fill="var(--d)" stroke="var(--b)" stroke-width="2"/>
 <path d="M40 7q-1 12 13 14" stroke="var(--c)" stroke-width="2" fill="none"/>`,
  `<path d="M-3 29Q14 36 24 10Q41 41 68 19V66H-3Z" fill="var(--b)"/>
 <path d="M-3 24Q14 31 24 5Q41 36 68 14M24 3v62M0 38H64" fill="none" stroke="var(--c)" stroke-width="3.7"/>
 <path d="M12 22V37M39 21V37M52 22V37" stroke="var(--d)" stroke-width="2.2"/>
 <path d="M-2 66 65 45V65Z" fill="var(--a)"/>`,
  `<path d="M0 51 64 15V64H0Z" fill="var(--b)"/><path d="M0 41 64 5M0 46 64 10" stroke="var(--c)" stroke-width="3"/>
 <path d="M0 51 64 15" stroke="var(--d)" stroke-width="3"/>
 <path fill="var(--c)" d="M14 6l2 8 9 2-9 2-2 9-2-9-7-2 7-2Z"/><path fill="var(--d)" d="M32 4l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z"/>`,
  `<path fill="var(--b)" d="M-4 27 Q24 62 70 15V69H-4Z"/>
 <path d="M-4 9Q30 32 70 2M-4 14Q30 37 70 7" stroke="var(--c)" stroke-width="2.2" fill="none"/>
 <path d="M-6 28C7 54 30 14 12 27S17 61 35 35S80 24 67 42" stroke="var(--d)" stroke-width="4.4" fill="none"/>
 <circle cx="36" cy="35" r="13.8" fill="var(--d)" stroke="var(--b)" stroke-width="2.6"/>
 <path d="M24 33Q31 36 36 48M28 27Q40 33 43 45M36 30Q40 26 45 26M30 44Q30 41 32 40" fill="none" stroke="var(--c)" stroke-width="2.4"/>`,
];
export function chip(finish) {
  const { id, palette } = finish;
  const props = palette
    .slice(0, 4)
    .map((hex, i) => '--' + 'abcd'[i] + ':#' + hex)
    .join(';');
  return `<svg aria-hidden="true" class="enamel" style="${props}" viewBox="0 0 64 64" preserveAspectRatio="xMidYMid slice">
 <path fill="var(--a)" d="M0 0H64V64H0Z"/>${samples[id]}</svg>`;
}
export function rack(g) {
  const { paint, journal } = g;
  return `<div class="palette" role="group" aria-label="Liveries">
 ${FINISHES.map((f) => {
   const { id, name } = f;
   const current = id === journal.scheme;
   const state = current ? 'ok' : journal.data.available[id] ? '' : 'lock';
   const label = name + (current ? ', fitted' : state ? ', locked' : '');
   return `<button data-act="paint-${id}" data-paint="${id}" aria-pressed="${id === paint}" aria-label="${label}" title="${label}" ${id === paint ? 'data-default' : ''}>
   ${chip(f)}${state ? '<span>' + icon(state) + '</span>' : ''}</button>`;
 }).join('')}
 </div>`;
}
