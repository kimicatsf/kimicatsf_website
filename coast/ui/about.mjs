import { back, bands, icon } from './kit.mjs';
import { utilities } from './home.mjs';
import { sill } from './sill.mjs';

// Keep the old races discoverable without crowding the start screen.
export function about(g) {
  return `<section class="screen book colophon">
   <header class="bar">${back()}${utilities(g.p, false)}</header>
   <div class="supplement flip" data-scroll>
    <div class="pages">
     <article class="post">
      <p class="eyebrow">${bands} From Kimi’s family</p>
      <h2>A lap around his cheek.</h2>
      <p>We named our snow Bengal after Formula&nbsp;1 driver Kimi Antonelli. Our Kimi was born on July&nbsp;7, so we put two sevens on his car.</p>
      <p>He came with a racetrack. We traced the two stripes on his cheek in asphalt and the faint curl by his eye in gravel.</p>
      ${sill}
     </article>
     <div class="credits">
      <p class="eyebrow">Kimi’s Grand Prix</p>
      <h3>On the grid</h3>
      <p>Kimi’s parents, Sunny and Kiki Dee, race in Time Trial. Listen to No.&nbsp;77 at idle. That’s his real purr in the engine.</p>
      <p class="sources">Built with Three.js and meshoptimizer. Photography and textures from Poly Haven. Set in Fraunces and DM Sans. Crowd and gull sounds made with OpenAI Sound.</p>
      <nav aria-label="More from Kimi">
       <a href="about.html">Meet Kimi ${icon('arrow', 'end')}</a>
       <a href="race-arcade.html">Grand Prix Arcade ${icon('arrow', 'end')}</a>
       <a href="race-classic.html">Classic race · 2D ${icon('arrow', 'end')}</a>
      </nav>
     </div>
    </div>
   </div>
  </section>`;
}
