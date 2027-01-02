# Kimi Grand Prix

Race car 77 through a miniature San Francisco drawn on the two stripes on Kimi’s cheek. This is the [earlier 3D arcade game](../race-arcade.html). The [home tile](../index.html) now opens [Kimi’s Grand Prix](../race.html). The original [classic race](../race-classic.html) is still available through Settings and on devices that cannot start WebGL 2.

## Play locally

Run the following commands **from the repository root**. The site is static. Serving it over HTTP lets the browser fetch and decode the audio clips.

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the race](http://127.0.0.1:8000/race-arcade.html). For a self-contained version that someone can open from disk, use a recent Node.js release to pack the page, both games, styles, local fonts, graphics, audio and licenses into a new file. Keep that copy outside the published site.

```sh
node tools/pack-race.mjs ../Play.html
```

### Driving

Car 77 accelerates and follows the bends. Steer across the road to pick a racing line, pass rivals and dodge yarn. Timing a pounce at lights out gives you a fast start. Slip in behind another car for a tow. Ten fish replenish one pounce. You can carry two.

| Action | Keyboard | Standard gamepad | Touch |
| --- | --- | --- | --- |
| Steer | ← → or A D | Stick or D-pad | Slide between arrows |
| Brake | ↓ or S | B or left trigger | Double chevron |
| Pounce | Space, ↑ or W | A | Bolt |
| Look back | Hold B | Hold Y | — |
| Change camera | C | X | Pause and toggle Driver’s view |
| Pause | Esc or P | Start | Pause button |

Hold a turn to drift, then release to get a boost. Brake while turning to charge a stronger drift. Pounce **after** taking an orange ramp to land a cat twist. A number beside the cockpit tells you which car is close on that side. A negative split means you beat your personal best for that sector.

- **Bay Rush** starts on the Golden Gate Bridge with six rivals.
- **Golden Hour** runs the course backwards at sunset with a faster field.
- **Time Trial** lets you race your quickest run. Open **Race ghosts** to challenge a friend or Kimi’s parents. Beat both parents to reveal a third family rival.
- **Midnight Zoomies** requires first place and at least 77 fish in the same run.

Visit the Garage for eight paint schemes and the corresponding clues. Try petting Kimi in the menu. The Track tour has nine stops and a secret. Open the medal to see the nine pins and your records.

After the flag, open **Times** for the classification and sector breakdown. In **Replay**, drag to orbit, press C to change the camera, use the arrows to seek by two seconds or hold Shift to step one simulation tick. **Photo** saves the current view as a JPEG on this device. Replay never awards another win.

Settings can reduce motion, show mph, switch to a lighter renderer or mute music and effects independently. The game starts with the browser’s motion preference. During a race, M toggles all sound. The race pauses when the tab loses focus. A controller alone may need an initial click or tap to enable browser audio.

## Keeping the road faithful to the mark

[course.js](course.js) uses an open Catmull–Rom spline with separate elevation samples. The two ends on the left of the drawing stay separate. Their common point on the right becomes a banked hairpin around the lucky paw. The course length including elevation is 3,218.871 m. The neighborhoods are arranged for racing.

- Each row of `drawing` is horizontal position, vertical position on the page, then elevation in metres. Scale the first two coordinates by 4.25 after translating the start to the origin.
- Projecting the horizontal coordinates into the first mark on the [published tile](../assets/kimi-cheek-tile.svg) gives `(50 + 0.405x, 10 + 0.405y)` using the original drawing coordinates.
- The road mesh, vehicle placement, cameras, tour and minimap all use the same distance table. The test suite separately flattens the two published SVG paths and checks that **all 2,577 sampled points** of the road’s centerline land within the mark.

## Implementation notes

[game.js](game.js) connects the page to the simulation. Scripts run in the order declared in [race-arcade.html](../race-arcade.html) and share the `KimiGP` namespace.

- [race.js](race.js) advances exactly 120 steps per simulated second. Steering, collisions, drifting, drafting, jumps, collectibles, opponents and finish timing are independent of WebGL. Finish times are interpolated between steps.
- [view.js](view.js) builds the districts in stages, batches static shapes, reuses scenery and lowers detail with distance. Auto graphics samples frame times before reducing pixel density. The HUD uses a separate canvas to keep type legible. [steering.js](steering.js) drives the wheel and dashboard from the same state as the HUD and engine.
- [playback.js](playback.js) replays changes in controls. [director.js](director.js) chooses TV shots by distance so a replay cuts at the same landmarks at any pace. The last replay lives in memory.
- Browser storage keys `kimi.gp.v2` and `kimi.gp.v2.trial` hold settings, records and a personal ghost. With storage denied, records last for the session. A GP77 challenge encodes inputs and timing. [ghost.js](ghost.js) bounds the size and duration and simulates the run locally before accepting it. No leaderboard server, login or upload is involved.
- [sound.js](sound.js) uses Web Audio for the motor, tires, position of nearby cars, the tunnel reflection and event cues. It mixes original music and effects created with OpenAI Sound with [Kimi’s existing purr](../assets/kimi-purr.mp3). Music for an event loads on demand.

### Before publishing

```sh
node --test tests/race.test.cjs
```

The tests run without a browser or installed packages. They cover the course geometry, both directions, driver controls, standings, collectible goals, exact replay after seeking, challenge validation, sector comparisons and the game’s bundled dependencies. Changes to the physics must be checked against every recorded [family ghost](family.js). Update the recording version and affected saved data if compatibility breaks.

Also play a full run on desktop and check portrait and landscape touch layouts. Try a two-finger pounce while steering, pause and resume, change the camera, replay a finish, save a photo, reload records and follow the classic link with WebGL disabled. Open a freshly packed copy offline to check asset inclusion.

### Renderer and credits

The site ships a local bundle of [three.js](https://threejs.org/) r188 with its [MIT license](vendor/THREE-LICENSE.txt). Keep the license with the bundle. The font licenses are [DM Sans](../assets/DMSans-OFL.txt) and [Fraunces](../assets/Fraunces-OFL.txt).

To recreate the renderer from [the export list](../tools/three-entry.js) without adding build dependencies to the site, run this from the repository root and compare the result before replacing the file.

```sh
work=$(mktemp -d)
cp tools/three-entry.js "$work/"
(
  cd "$work" &&
  npm install --no-audit --no-fund --no-save esbuild@0.28.2 three@0.188.0 &&
  node_modules/.bin/esbuild three-entry.js --bundle --minify --format=iife \
    --global-name=GP3D --supported:template-literal=false \
    --banner:js='/*! three.js r188 | MIT | See THREE-LICENSE.txt */' \
    --outfile=three.min.js
)
cmp "$work/three.min.js" gp/vendor/three.min.js
```

Driving and design references included [Nintendo’s racing tips](https://www.nintendo.com/us/whatsnew/get-a-head-start-on-mario-kart-world-with-a-few-tips/), [Trackmania’s course guidelines](https://doc.trackmania.com/create/map-review/weekly-grands-guidelines/) and [Forza’s accessibility options](https://support.forza.net/hc/en-us/articles/4409280058259-Forza-Horizon-5-Accessibility-Support). Car 77, the racers, scenery and course were built for Kimi.
