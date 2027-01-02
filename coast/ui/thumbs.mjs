import { button, icon } from './kit.mjs';

// Keep each analog surface stable while the finger is captured. Switching
// between input devices changes visibility, never the pointer's owner.
export function thumbs(items = false) {
  const touch = (name, code, title, className = '') =>
    `<button class="tool ${className}" aria-label="${title}" title="${title}" data-drive="${name}">${icon(code)}</button>`;
  const pedal = (id, label, letter) => `<button aria-label="${label}" data-drive="${id}" class="foot">
 <span>${letter}</span><strong>${label}</strong><i aria-hidden="true"></i>
 </button>`;
  return `<nav class="track-tools" aria-label="Racing">
 ${touch('back', 'mirror', 'Look back', 'screen-key')}
 ${button('camera', 'camera', 'Change camera (C)')}
 ${button('pause', 'pause', 'Pause (P)')}
 </nav>
 <div class="grips screen-key">
 <div class="paddles">
 ${touch('downshift', 'remove', 'Shift down', 'manual-shift')}
 ${touch('upshift', 'add', 'Shift up', 'manual-shift')}
 </div>
 <button class="pad" data-drive="steer" aria-label="Slide to steer">
 ${icon('left')}<span><i></i></span>${icon('right')}
 </button>
 </div>
 <div class="pedals screen-key">
 <div class="lever${items ? ' armed' : ''}"><button data-drive="reverse" aria-label="Reverse or drive" title="Select reverse when stopped">R</button>${touch('hand', 'hand', 'Handbrake')}${items ? '<button class="fire" data-drive="fire" aria-label="Use item or swat" title="Tap here or flick up from the throttle"></button>' : ''}</div>
 <div class="feet" data-slide>${pedal('brake', 'Brake', 'B') + pedal('throttle', 'Throttle', 'T')}</div>
 </div>`;
}
export function touches(g) {
  return g.p.touch === 'on' || (g.p.touch === 'auto' && g.device === 'touch');
}
