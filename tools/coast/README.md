# Kimi’s Grand Prix studio

## Play or build

Start `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and visit [race.html](http://127.0.0.1:8000/race.html). GitHub Pages serves the same static files. The game needs no development dependencies to play. Read the [driver’s guide](../../coast/README.md) and [art credits](../../coast/CREDITS.md).

Run these commands from the root after editing the game.

```sh
npm ci --prefix tools/coast
node tools/coast/bundle.mjs
node tools/coast/bundle.mjs --check
node --test tests/*.test.*
```

Edit the source modules in `coast/` and the styles under `coast/ui/`. The bundle command joins the JavaScript and CSS, inserts a content version for every asset and updates the two URLs in `race.html`. Keep that page and the generated `coast/site/code.js` and `coast/site/style.css` in the same commit. The optional video exporter in `coast/media/mux.js` is generated alongside the main script. Its source is `tools/coast/capture/mux.mjs`. The website imports that module only when compiling a clip. The game loads just one tier of the car and texture maps. Time Trial opponents load on demand. The visible progress bar combines completed transfers and scene preparation.

With a local Chrome installation, run `CHANNEL=chrome node tools/coast/house.mjs` to follow the site links, play an old shared GP77 link, and try both fallback routes. `CHANNEL=chrome node tools/coast/warmup.mjs` tests acceleration, braking and sound. The harness intercepts requests with Playwright and uses the checkout as a static server. Use `BROWSER=webkit` or `BROWSER=firefox` for the Playwright builds of those browsers. Install test browsers with the local Playwright CLI if needed.

For a desktop copy, run `node tools/coast/pack.mjs /tmp/Play.html` with a new output path. Open the resulting file directly. It holds both tiers, the same simulation, audio worklet, art and licenses. The logo and links to the website open externally when chosen. Verify the exact file with `CHANNEL=chrome node tools/coast/offline.mjs /tmp/Play.html` and optionally pass an original lap card PNG as the next argument. This checks startup, sound, local playback, challenge selection, racing, replay and photography with external requests blocked and counted. To update the 1200 × 630 sharing photograph, run `CHANNEL=chrome node tools/coast/share.mjs`.

## GP car and race items

The page launches GP dynamics through `setup`. This is the 690 kg single-seater with the 500 kW engine map. The suspension, differential, tire patches, road geometry and steering limits run at the same time scale for everyone. `coast/core/gp.mjs` contains the new calibration. The engine bench and the live car share `torqueAt(rpm, true)`. Saved v8 lap cards and the three earlier Moments select Formula 77 for both cars. New v9 time trial recordings use the GP tune. Preserve both sets of reference runs in `coast/media` when rebuilding.

`node tools/coast/grandprix.mjs` compares both tunings using the same steering observers. It measures minimum speed within 18 m of each fixed location, 0–100 times and braking distances. Repeat with dry and wet pavement. `GP=1 ITEMS=1 SEED=102010 node tools/coast/traffic.mjs 4` runs both race lengths at three difficulties. Set `WET=1` for rain. Use `CHANNEL=chrome node tools/coast/itemcheck.mjs` to exercise the deployed controls with keyboard events and two simultaneous phone contacts.

An item-enabled Sprint or Grand Prix creates one slot per car, ten three-lane gates per lap and a shared list of attacks on the road. `pickups.mjs` deals the options before a gate comes into view. Drivers who lose touch with the field get more chances to collect a boost. Rivals behind No. 77 can use later braking points. The normal driveline and tire limits apply. Momentum changes through thrust, drag and tire shear. `items.mjs` advances the projectiles, counters, hazards and cooldowns on the 120 Hz clock. A hit gives the victim three seconds of protection after the effect ends. The pockets, objects and outcomes are part of rewind checkpoints. Each command is still eight bytes. In item races byte 6 uses bits 7 and 6 for fire and rear aim and the lower six bits for handbrake pressure. Other events retain the full byte for the handbrake.

The item marks in `ui/charms.mjs` supply the dashboard, guide, phone button and the in-world texture atlas. The renderer adds batched enamel pins, a translucent shell, energy trails and road effects in `view/ordnance.mjs`. No texture download is needed for the pickups. Inputs and gameplay continue without the renderer. `audio/toys.h` synthesizes item effects from the sound snapshot. A held frame cannot retrigger a shot.

## Vehicle

The body shop is a parametric Blender scene. Values are in metres. X points to the driver’s right, Y toward the nose and Z up. The origin is on the ground under the sprung centre of gravity at rest. Export maps this to right, up, back. Four separate wheel assemblies receive the hub coordinates, steer angles and rotation of the four physical tires. The wishbones, steering arms and pushrods follow the moving hubs. The changing shape of each sleeve follows an elbow solved from the shoulder and glove. `coast/core/formula.mjs` and `coast/core/cell.mjs` supply the common dimensions to the simulation, the renderer and the Blender jig.

Install the locked development dependencies in this directory with `npm ci`. The tools have been tested with Node 25, Blender 5.2 and FFmpeg 9 with libwebp. Run the following from the repository root. Set `BLENDER` and `FFMPEG` if those executables are outside your path.

```sh
npm --prefix tools/coast run vendor
node tools/coast/graphics.mjs
node tools/coast/wraps.mjs
node tools/coast/cockpit.mjs
RAYS=256 node tools/coast/garage.mjs
node --test tests/*.test.*
```

Run `node tools/coast/garage.mjs --check` to rebuild all four car meshes and compare the packed meshes and paint table byte for byte without overwriting game data. The comparison expects the same build tools and 256 rays.

Set `BLEND_FILE` to a temporary .blend path to inspect the panels in Blender. The Blender materials are swatches. The custom paint, transparent lettering, lights, glass and pose are finished in the game. `RAYS=0` is a fast shape preview that omits the occlusion bake. The final asset tests require the full bake.

The full and compact player cars, grid and distant meshes share one finish table. Keep `-vtf` in the packer options. The second glTF UV channel stores a material ID and ambient visibility. Quantising that channel together with the graphics UVs can lose an entire finish. Changes to simplification can also delete small brake lights. Tests decode all four meshes with the actual game loader. For the compact player car, `tailor.mjs` reduces the assemblies individually before packing. Both builds keep the convex mirrors, steering wheel, shift and handbrake paddles, visor strip and ceramic mascot. The GPU tests check depth precision at the instrument display in both builds. On long tracks, project the cabin with the CPU-composed model-view matrix. Multiplying by separate world and camera matrices at a distance of more than a kilometre can hide the illuminated digits behind their glass.

The seven finishes in `coast/core/club.mjs` share the same body and tires. `wraps.mjs` creates a 2048 × 3072 sheet from vector art in millimetres. The top row is Sea glass and the last row is Cat’s Cradle. The side graphics wrap the sidepods and engine cover. Both the UV coordinates and the bearing of the lettering matter. Check the wordmark from either side and from the chase camera after every export. `Journal` records discoveries and the active finish in local storage. The chosen finish is independent of every time and replay command.

The little ceramic casting in `studio/shelf.py` rocks about a pivot at the collar. A damped torsion spring in `coast/core/bobble.mjs` responds to the acceleration at that point on the car. The spring model uses a small-angle approximation with travel stops. Its state travels with the rest of the car in a replay. Reduced motion holds it still.

To rebuild the parked car's outline, run `node tools/coast/outline.mjs` after the Blender export. The script samples support points on the assembled model, including its turned front tires. `framing.mjs` projects them at several candidate fields of view to fit the car inside the unobstructed area of the menu. The camera arm stays inside the barriers. Test with `node --test tests/exhibit.test.mjs`.

## Surfaces

`coast/core/route.mjs` traces the 3.212 km asphalt centerline along both ink strokes. The 1.065 km gravel section returns along the lighter curl between their ends. The fit is an interpretation. It follows the visible changes of direction, bridges the faint gap and rounds both transitions to keep the road wide enough. The drawing scale is 4.25 m per unit. The game samples the same closed spline for the road, map and surface change. On the course map choose Photo, then Hide line to compare the profile directly with the [published photograph](../../assets/about/tattoo.webp). The photo embed in the portable build is local.

The converted files are under `coast/media`. To rebuild, use a temporary source cache outside the repository. The manifest pins the original files and their checksums. Artists and licences are listed in [credits](../../coast/CREDITS.md).

```sh
cache="$(mktemp -d)"
node tools/coast/sources.mjs "$cache"
node tools/coast/textures.mjs "$cache"
node tools/coast/aggregate.mjs "$cache"
node tools/coast/geology/extract.mjs "$cache"
node tools/coast/imprint.mjs
node tools/coast/recce.mjs
node tools/coast/elevate.mjs
```

On gravel, the road mesh samples the same uneven shoulders and depressions as the four tires. `recce.mjs` drives five dry practice runs. It bakes old tracks and displaced grit into `recce.webp`. Above those marks, a race keeps a fresh field of loose gravel in `Sweep`. A loaded tire clears it in proportion to travel, load, slip and the amount still loose. The renderer and contact solver both read that field. Compaction changes adhesion, stiffness and rolling resistance. The ground height itself stays fixed. Replay snapshots share untouched strips, and each time trial starts fresh. Rebuild the practice marks and the three rival command files (`node tools/coast/trials.mjs`) if vehicle dynamics change.

The hills are built around the road. `elevate.mjs` samples the surface every two metres, calculates shared triangle splits and checks clearance against the road from barrier to barrier. Set `ART` to an existing temporary directory to also write a survey map. The compressed file stores elevation differences at 1/32 m and a split mask. Grounded objects use the final rendered triangles. The ocean uses the same survey for depth, distance to shore and the direction of breaking waves.

The geology tool converts six high-resolution scans to three levels of detail each. It closes the edges of the surveyed rock faces, transfers colour, roughness and sky occlusion to the vertices, and retains fine detail in a normal and luminance array. The shoreline calculation includes the rocks at sea level. Run `node --test tests/geology.test.mjs` to check all placements against the ground and both barriers.

Road sections share three sets of triangle indices. `view/relief.mjs` adds samples along raised curbs and, on the full tier, along the banks of loose gravel. All vertices use the same height field as the four tires. `view/ribbon.mjs` chooses a density for each section based on the view, lens and distance. Each density retains the same ends, even at station zero. This is adaptive subdivision with displaced vertices, built for the [two shader stages available in WebGL](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/createShader).

The full tier loads one extra grayscale WebP. `aggregate.mjs` removes the broad slope of the asphalt and gravel scans using a wrapped filter. The normal and height scales correspond to about 24 mm across the two source images’ original grayscale ranges. The game packs local elevation into the two unused alpha channels after decoding. Following [Tatarchuk’s parallax occlusion technique](https://advances.realtimerendering.com/s2006/Chapter5-Parallax_Occlusion_Mapping_for_detailed_surface_rendering.pdf), the fragment shader steps through those heights to find the nearest visible point. Ultra also checks the line towards the sun. Both effects fade with projected footprint, distance and water depth. They affect the shading below the scale of a tire contact patch. Compact builds omit both the file and the ray march.

The sloping cliffs and individual stones use a [surface gradient](https://jcgt.org/published/0009/03/04/) from three projections. The shader accounts for the dip of the rock strata, mixes the gradients in world space and projects the result onto the tangent plane. The grid squares, alternating curb bands and thin paint lines use pixel coverage so they keep a stable weight in the distance.

[Road spans](../../coast/view/spans.mjs) follow the index order of each level of road detail. A padded box encloses each group of complete triangles, including the fans at changes of resolution. Each view shortens the start and end of its draw range. If a bend leaves the picture and returns, the gap stays in that range so the section still needs just one draw call. A second mesh shares every buffer for the reflection pass. It uses the same level of detail and excludes spans beyond the 132 m reflection limit. `tests/pavement.test.mjs` checks the range against individual triangles and a returning curve.

### Hills as occluders

`world/sight.mjs` tests fixed objects against cross sections of the rendered terrain every 16 metres along both grid axes. The survey triangles have only axial and diagonal edges, so each section bends only at survey intervals. A table of interval minima gives a lower bound on the ridge between the eye and an object’s entire bounding box. The lower height of the full and reflected hills at each sample makes the same table safe for both. If the whole upper edge lies below a ridge, the pass can omit that object. The outcrops use the half extents of a rotated unit cube, including pitch and roll. Sun and headlight shadow views and the reflected bay still see the complete horizon. World-space bounds are restored between passes.

The eye test includes the farthest corner of the near plane, including an off-axis shift. A narrow mirror can safely use the ridge test closer to the pavement than a wide camera at the same near distance. `world/relief.mjs` retains significant changes in height and their parent edges on both sides of each terrain tile, with a tighter tolerance where the ground might rise through the road. The reflected landscape reuses the full set of vertex attributes. The vehicle and contact solver use the full surface at every quality level. `tests/coast-world.test.mjs` checks coverage, edge pairing and barrier clearance in both meshes.

`world/horizon.mjs` selects the visible strips of Marin and the tunnel roof. The bay uses 20 circular sectors. An arc lies inside its chord and the two endpoint tangents, so testing that triangle against each camera plane, with an allowance for the waves, is conservative. Repeating the indices lets a view straddle the first sector in one draw.

## Frame rate and compact art

`view/budget.mjs` uses the unloaded title screen’s refresh rate as a reference, with a 60 fps ceiling for the performance target. Auto reduces detail in response to sustained late frames, then scales the 3D surface on very slow displays. Resolution is applied after the preset’s pixel cap. The user can select Ultra, Sport or Lite directly. Each level has its own mirror cadence, shadow maps, reflection resolution and coverage samples. The renderer queries the [sample counts by format](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext/getInternalformatParameter) once and checks the intersection for depth and colour. If the GPU only offers four samples, a live two-sample budget uses a single sample with temporal reconstruction when available. In Lite, the temporal filter is available for canvases up to 1.15 million pixels on hardware with floating point targets. Driver controls run at CSS resolution and the solver keeps its own clock.

Auto can restore one lost step at the next standing start after more than 12 seconds of consecutive smooth timing windows in a race. Two recovery attempts are allowed per setting. On high-density touch screens with at least six logical cores and at least 4 GB of memory when reported, a smooth run of more than 24 seconds at the 60 Hz target also lets Auto try a pixel ratio up to 1.35 on the next start. This happens once, keeps the compact artwork and respects the 1.1 megapixel limit. A slow patch returns the extra pixels before further reductions. The 3D buffer starts at up to 1.16 in Lite, and a fixed setting stays fixed. `node tools/coast/secondstart.mjs` uses synthetic frame intervals to check the actual WebGL drawing buffer across four starts. Use `endurance.mjs` for a real-time lap.

When rebuilding textures, run `node tools/coast/compact.mjs` at the end. Use `node tools/coast/compact.mjs --check` to compare the results with the shipped copies. A venue that starts in Lite loads this set by default. Pass a fourth boolean to the constructor to select it independently. Switching live detail levels keeps the loaded artwork until the next launch.

The smaller files start one mip lower. There is no need to download both versions over HTTP. Controls and the diffraction lookup stay sharp. The scenery generator samples the original contact shadow grid, then averages each 2 × 2 square before sending the result to the GPU. Tire marks use the same filter per dirty page, including the gutters. Both versions record identical vehicle and surface states in memory. See [MDN on WebGL memory](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) for the difference between file size and GPU storage.

To check completed WebGL draws, add `FENCE=1` to `tools/coast/endurance.mjs`. After each submitted draw the harness inserts a [fence](https://developer.mozilla.org/en-US/docs/Web/API/WebGL2RenderingContext/fenceSync). It polls without waiting, then drains the last outstanding work. Throughput is completed draws divided by the elapsed time from the first draw until all the fences signal. Time to observation includes up to a display callback interval of polling delay. Display presentation still depends on the compositor and screen. `GPU=1` separately samples a timer query where supported. On [ANGLE’s Metal implementation](https://chromium.googlesource.com/angle/angle/+/main/src/libANGLE/renderer/metal/mtl_command_buffer.mm) the query accumulates command buffer durations. Do not convert the reciprocal of that value to frame rate.

## Dynamics

`coast/core/formula.mjs` defines a fictional open-wheel car with a 2.90 m wheelbase, a 690 kg running mass, a 67 mm floor height and a 105 mm lower wing reference. The [Toyota FT-60 specification](https://www.toyota.co.nz/toyota-racing/castrol-toyota-fr-oceania/about/the-car/) informed its class. The protected underside, mixed-surface tires, auxiliary hydraulic rear brake, lights and driver aids suit this course. The game has no measured suspension, aero or tire maps from a real car. Use the numerical tests to examine the simulation.

The 2.0 L turbo engine drives the rear axle through six forward ratios and a limited-slip differential. A 120 Hz input step advances the rigid body, suspension and rotating assemblies at 360 Hz. One set of equations handles standing starts, coasting, steering, braking and racing. The front tires measure 238 × 610 mm, the rears 302 × 630 mm. The integration uses each wheel’s own radius and inertia for the patch, spin and brake lock. Springs, damping and tread heat capacity differ by axle. The front and rear wing forces depend on speed and ride height.

The optional tire display plots each contact in the tire’s own rolling frame. A dot at (Fy, −Fx) lies inside an ellipse of radii (μy Fz, μx Fz). Its normalized radius matches the combined utilization from the brush solver. All four wheels share a 6.3 kN half-scale which expands together under extreme load. The vehicle accelerations are in the sprung body frame. For a replay the pose interpolates and the gauges sample the upper bounding physics tick. No pose interpolation enters the force calculation. Run `node tools/coast/gripcheck.mjs` for the browser check of live and replay values, driver changes, scrubbing and touch control clearances.

Run `node tools/coast/measure.mjs` for a standing launch, stopping distance and lap test. Use `node tools/coast/impacts.mjs 10000` for the longer impact test. These are numerical checks of a fictional vehicle. The reference driver uses throttle, brake and rack commands through the same vehicle integrator. The racing line is an offline optimization in `optimize.mjs`.

Run `node tools/coast/gradients.mjs` to stop and restart across the actual track. The default 20 m survey tests the centre, left and right at 657 positions, including both ends of the gravel. Each start transfers the hold to the rear handbrake, releases both brakes, applies throttle, stops, selects reverse, backs up, stops again and selects first. Use `node tools/coast/gradients.mjs 5 --json` for 5 m spacing and all samples.

## Architecture

`node tools/coast/city.mjs` builds all districts. Pass a name such as `gate` to rebuild one. Rebuild the survey first if a footprint changes. The studio kit uses local forward, up and right axes in metres, as in the suspension code. Named batches control the visibility of close detail and its participation in sunlight, car reflections and water reflections.

The script compiles a small C++20 sky visibility baker in a temporary directory, using `CXX` or `c++`. The baker builds a binary hierarchy of triangle bounds and samples the cosine-weighted hemisphere of each face corner. It writes one visibility byte per sample. The default is 96 rays. `VIS=0` is for temporary geometry checks only. No native code, build tool or external service is required to play.

`scene/pack.mjs` snaps positions and texture coordinates to a power-of-two grid. `scene/channels.mjs` writes the signed change from the previous coordinate as a folded 16-bit integer, separates the low and high bytes, and stores the 12 bytes of normal, visibility, colour and material data in independent planes. Triangle indices use meshoptimizer. Zstandard compresses all geometry in a district together. The gzip wrapper compresses the JSON header and checksums the combined file. This requires a Node build with `zlib.zstdCompressSync` for the studio.

The browser and offline copy use the same `coast/world/parcels.mjs`. One [Zstandard decoder](https://github.com/donmccurdy/zstddec-wasm) from Three.js serves the whole venue transfer. `npm run vendor` in this directory wraps it in a function so no module-level heap needs to stay alive after loading. Static buildings, road, rails and immutable texture arrays release their CPU copies after upload. Keep moving instances, rain, the scoreboard and tire traces out of this path. The scene keeps the same renderer for racing, replay, the garage and photos. A lost WebGL context requires reloading.

The bridge suspender cables are separate strips. A fragment shader integrates their width across a pixel to avoid gaps in distant views.

## Across the bay

`node tools/coast/city.mjs bay` builds the skyline and western suspension spans. The circuit is a fictional island. The city has compressed distances and a composite waterfront to suit the view off the crest. Individual silhouettes follow reference proportions from [Salesforce Tower’s architects](https://pcparch.com/work/salesforce-tower), [the Skyscraper Center](https://www.skyscrapercenter.com/building/transamerica-pyramid/772), [SEAONC](https://legacy.seaonc.org/structure/coit-tower/), [Sutro Tower](https://www.sutrotower.com/about) and [OPAC](https://www.opacengineers.com/features/SFO-WBCseismic). The façades integrate a pattern of glazing over the projected pixel area. The sun casts across these blocks using one cached shadow map on layer 8.

The shorter apartment blocks use seven treatments of window bays, projecting walls, sills and cornices. Each wall contains a whole number of stories. The same piece of glazing gets its own blind height, neighbouring reflections and a share of the lighting of its floor. The timber piles, apron and doors of the long sheds draw on [Port of San Francisco views](https://www.sfport.com/wrp/draft-report) and [the pier 15 and 17 aerial](https://socketsite.com/archives/2009/09/forward_progress_for_san_francisco_piers_15_17_and_70.html). The tugs are moored beyond the moving boats on flat water.

`scene/parks.mjs` uses the actual triangles to plant 5,492 trees on these distant shores. Each group reuses the trackside crown atlas and uploads once. The [Telegraph Hill study](https://unsplash.com/photos/san-francisco-skyline-with-coit-tower-and-alcatraz-ferry--bsj0XEyxR0) informed the small terraces between stands. Test the compressed terrain and the window coordinates with `node --test tests/bay.test.mjs`.

At Blue Hour, the [real crown installation](https://www.salesforce.com/news/stories/fog-shrouds-debut-of-art-installation-atop-salesforce-tower/) inspired a fictional appearance by Kimi. The curved screen samples the same original face as the car from `pit.webp`. Its placement uses the tower’s centre, world height and angle. See also [Coit Tower](https://www.sftravel.com/things-to-do/attractions/iconic-sf/coit-tower) and [the Pyramid lighting designers](https://lobsintl.com/project/transamerica-pyramid-center/).

## Fine detail in motion

`coast/view/temporal.mjs` uses eight centred sample positions. It only offsets the main pass. The resolve uses the actual previous transform of each body, clips reprojected colour against local luminance and chroma, and rejects stale samples under the car. Camera cuts reset accumulation. Lite retains temporal sampling up to 1.15 megapixels on supported hardware. See [Yang, Liu and Salvi](https://www.leiy.cc/publications/TAA/TemporalAA.pdf) and [Steve Karolewics on racing game ghosting](https://stevekarolewics.com/articles/anti-ghosting-taa.html) for background.

## Controls and recorded runs

`node tools/coast/controls.mjs` exercises a virtual stick and keys. The controller in this test can see a line through upcoming corners. It is separate from the game's steering input layer, which only sees the car and its four contact patches. Both feed the same steering rack. The optional braking coach can reduce requested throttle and add brake pressure on approach. The car's stability controller can also reduce torque and modulate individual calipers. It never changes position, yaw or angular momentum directly.

After a dynamics change run `node tools/coast/trials.mjs` for the three dry benchmarks and `node tools/coast/trials.mjs --wet` for the three wet ones. The family names come from Kimi's story. Sunny uses a keyboard with the brake coach, Kiki Dee uses keys with separate throttle and brake, and Oscar uses an analog controller. These are computer-driven test laps. The compressed files only contain samples of the resulting driver commands. A small header specifies the file generation, surface and sample rate. Zero at offset six denotes a dry run. One denotes rain. Other values are rejected. Increment the format version in `coast/core/tape.mjs` when incompatible solver changes invalidate old recordings.

The live recorder quantises each command before applying it, one entry per 120 Hz step. A keyframe holds the dynamic car and timing state every three seconds and a bounded queue retains up to twelve minutes. Seeking resumes the same fixed-step simulation from the nearest earlier keyframe. Local time-trial challenges contain only inputs. The loader simulates them before displaying a target and rejects resets, invalid controls and unfinished runs. No network service or user account is involved.

## Oscar Tunnel

Use `node tools/coast/city.mjs portal` for the two entrances, lighting hardware, fans, brass signs and wiring. `scene/letters.mjs` converts the bundled DM Sans outlines and the two nose stripes into raised metal. The tunnel lining follows the road in `coast/world/lining.mjs`. The upper surface is independent, so a tree above and a car below can share horizontal coordinates. Rebuild the planting after changes to the ridge or the road and run `node --test tests/pass.test.mjs tests/garden.test.mjs`.

## Plant library

Rebuild the 16 branch and understory textures with `node tools/coast/garden/sheet.mjs`. Use `ART=/tmp` for a colour proof of the shapes. The offline tool draws individual stems, tapered leaves and needles, then reduces the result to three channels with coverage in green. Red and blue carry premultiplied tone and tissue type. The four bark surfaces come from the main texture conversion.

Build the garden after the leaf sheet and the height survey.

```sh
node tools/coast/garden/bake.mjs
node tools/coast/garden/layout.mjs
node --test tests/garden.test.mjs
```

The eight original specimens each have a skeleton shared between two meshes. The bake uses 64 directions to estimate sky exposure through the cutouts. It also produces eight azimuths of colour and normal data for each tree beyond the full meshes. The layout tool adjusts heading and branch spread, then rejects placements where the branch geometry would cross the driving envelope. Rebuild the layout when the road, heights or tree geometry change.

The lower planting is generated from short, hand-positioned runs in `coast/world/habitat.mjs`. It uses the final triangles, the graded shoulders and the contact print after the trees and stone have been placed. The renderer groups the result into 24 m squares. Inner fronds stay in place while peripheral fronds and fine blades recede. Keep the sight lines and road clearance test intact if a district changes.

The last gravel bend runs below the rear of two blocks. The taper in `habitat.mjs` leaves space at the end of the promenade, under five chevrons and beside the nearest building lots. Run `node tools/coast/garden/layout.mjs` after changing the trees or outcrops and `node --test tests/garden.test.mjs tests/geology.test.mjs` to check tree clearance, planted edges, the road and all three rock detail levels. [Inspiration Point](https://www.nps.gov/goga/learn/nature/geologicactivity.htm) informed the dark greenish rock among the wildflowers. This is an invented route with adapted scans.

## Waterfront rooms

Run `node tools/coast/rooms.mjs` with Blender, Node and FFmpeg on the path (or set `BLENDER` and `FFMPEG`). It uses the finished `letterpress.webp` prints, `pit/snow.bin` and `pit/hide.webp`. Rebuild `node tools/coast/compact.mjs` after a change. `node tools/coast/city.mjs ferry` builds the plaza, signs, four clock faces, galleries and glazing. `VIS=0` skips the visibility bake for previews only.

Every room has a width of 4.8 m, a depth of 5.2 m and a ceiling at 4 m. The camera for the walls and floor is 2.4 m outside the opening. The sixteen Cycles captures in layers 0–15 store colour and the depth of the walls in alpha. A floor of 56 on the depth code limits colour loss in a canvas round trip. From a moving car, intersect the line of sight with that enclosure, then refine it against the recorded depth. Distant and oblique views skip the refinement.

When a lamp moves across the wall, a single image has no information about the wallpaper behind it. `plane(0)` through `plane(3)` in `interiors/dress.py` separate complete objects into four groups. Change the corresponding distances in `coast/world/seats.mjs` if furniture moves. Layers 16–31 have one square per group. Light and shadow still pass between them. Three rooms also fit a downward projection of the worktop in the space above their plants. Transparency in these plates represents coverage. RGB is already multiplied by it.

For the eight occupied rooms, `interiors/pose.mjs` poses the Pounce rig. Blender lights it with the physical set and captures five azimuths at three elevations. At runtime, four adjacent views from layers 32–39 meet around the face. The hands of the clock, the actual cars and the garage kitten still use geometry. The window technique only suits a street view. The backs of furniture have no coverage.

See [Joost van Dongen’s interior mapping](https://www.proun-game.com/Oogst3D/CODING/InteriorMapping/InteriorMapping.pdf), [Zhou et al. on multiplane images](https://tinghuiz.github.io/papers/siggraph18_mpi.pdf) and [Ryan Brucks’s multi-view captures](https://shaderbits.com/blog/octahedral-impostors/). The compressed silhouette of the clock tower takes inspiration from [San Francisco’s Ferry Building](https://legacy.seaonc.org/structure/ferry-building/).

`node tools/coast/city.mjs midway` builds a miniature wharf with a functioning 36-cabin observation wheel. A shared axle and a measured hanger position allow the shadow, reflection and main passes to see the same pose at a given race time. Set dimensions and the constant cruise period take inspiration from [SkyStar at Fisherman’s Wharf](https://www.skystarwheel.com/faq/). The capsules are instanced, and hanger inclination uses acceleration in the rotating frame. No stops or wind loading are simulated.

`node tools/coast/city.mjs promenade` lays the paving and fixtures along the Embarcadero. Tree wells and the grove use the same stations in `scene/palms.mjs`. Rebuild the planting layout if those stations change. `Town.repeat` bakes one isolated piece of furniture and packs the transforms for the full row. The viewer repacks only the instances inside each camera’s view. The street, bridge traffic, light, mirrors and car paint share the source geometry. Bridge traffic packs the colours and transforms together so a change of viewpoint never swaps paint.

The 261 terrace houses share a single index buffer per style. At bake time `scene/pack.mjs` puts the triangles with the smallest altitudes last. For the wide and far sun maps, paint reflections and wing mirrors, Lite draws the range down to 155 mm, Sport down to 85 mm. Ultra, the main view, nearest shadows and projectors always use every triangle. The ranges share identical geometry and need no extra draws. Rebuild `uptown steiner market` together if the limits change.

Rebuild `node tools/coast/city.mjs promenade fans` after changing the bathhouse, café tables, seating or street crowds. The rounded decks and continuous windows borrow their proportions from the [Aquatic Park Bathhouse](https://www.nps.gov/safr/planyourvisit/maritime-museum.htm). The lot and stairs are adapted to the descent. Read the four [signal flags](https://www.nationalww2museum.org/sites/default/files/2021-01/20-0537_Scout_Week_2021_Activity_Guide.pdf#page=14) from the truck down. Kilo, India, Mike, India use fabric designs 20, 21 and 22. A fixed hoist keeps the yellow half of Kilo by the mast from either side.

`scene/gathering.mjs` derives 540 visitors and their contact shadows from the same street fixtures, ferry steps and market plans. `core/landmarks.mjs` also gives the sound mix the placement of each bank of spectators. The visitors use the standing and seated skeletons from the starting grid. They join the random stream after the marshals so changes at the quay do not move the flaggers or change the grandstand crowd.

`node tools/coast/posters.mjs` produces the sign shop's twenty drawings. `scene/press.mjs` pairs the image layer with the aspect ratio of the original design. Colour, wear and light are applied in the same surface pass as masonry. The art includes original illustrations, the supplied Sill drawing, car 77, Da Bird, Kimi's face, cheek, lettering and the local variable fonts. `node tools/coast/city.mjs pier` builds the wharf, cannery, loading bays, signage and ticket ramp. These are fictional businesses in a composite San Francisco setting.

On the dirt bend from 3,936 to 3,964 m, look to the right for *The Feather Hunt*. Kimi spots the green tuft, pounces, carries it back and settles inside his felt bed. The four paintings in `hunt.mjs` use the [original eyes, freckles and nose](../../assets/kimi-primary-color.svg), the [profile](../../assets/kimi-profile-lockup-color.svg), the [two different paws](../../assets/kimi-paws.svg), [his feather photo](../../assets/products/da-bird-kimi.webp) and the [story of the cave](../../favorites.html#wool-cave). They read right to left on the street. [Balmy Alley](https://balmyalley.org/) informed the idea of a story told across several walls. The redwood decks and stacked porches take cues from [Cole Valley](https://dijeau.com/project/cole-valley/) and [Waller Street](https://hartwrightarchitects.com/featured/waller).

`scene/veranda.mjs` takes the back of each parcel from its street-facing model and measures the slope again at the kitchen door. It sets the height of the lower windows and the posts, and leaves the return road clear. The last four cells of the sign atlas carry only the paint. On the three clapboard houses and the stucco building, match the tile height and phase in `coast/world/city.mjs` when changing the placement. The wet shadows, daylight and wood grain go through the usual wall shader. Rebuild with `node tools/coast/posters.mjs`, `node tools/coast/compact.mjs`, `node tools/coast/city.mjs steiner`, `node tools/coast/garden/layout.mjs` and `node tools/coast/practicals.mjs`. Run `node --test tests/alley.test.mjs tests/lamps.test.mjs tests/market.test.mjs` to check wall positions, shadows and clearance.

`node tools/coast/city.mjs market` assembles the uphill shops, garage, dining rooms, market stalls and North Beach terraces. The tree layout checks actual foundation poses, including the garden walls. Run `node tools/coast/garden/layout.mjs` after adjusting the street plan. When casting raised letters, the mesher compares the signed area of the contours with the sum of the triangles. Mixed-case street names use DM Sans at optical size 40 to avoid overlaps on the lowercase w.

## Hill climb

`node tools/coast/city.mjs steiner california` builds the two sides of the race street, the tramway and the vehicles. Victorian gables, Edwardian flats and rounded turrets share a steep, stepped subdivision. Stair risers disappear into the uphill side. Each prototype combines two distance ranges. Both ranges share their ambient-light bake. The seven houses in the long sunlit row have separate colourways, turned trim, windows and porches.

Rebuild `node tools/coast/city.mjs california fans` together after adjusting the parties. `scene/neighbors.mjs` places 204 spectators behind the cable slot, along the raised side of California and on the stepped porches. Eight carry painted boards. A pair of two-link arm solutions keep the palms on the dowels, with the upper body carrying the sign. `tests/public.test.mjs` checks headroom and sign clearance against the exported trees and street fixtures.

The public [California Street roster](https://www.cablecarmuseum.org/archive/cars/C2.htm) and [Market Street Railway measurements](https://www.streetcar.org/cablecars/51-no-51-cable-car/) informed the double-ended cars. Each has a 1.0668 m gauge. The underground cable [travels at 9 mph](https://www.streetcar.org/wheels-motion/difference/). The model follows the length along the rail, including the hills. Its truck pivots define a rigid chassis orientation. Terminal braking and grip take-up use cosine ramps. The street, stops, cat crews and service pattern are fictional. The cars move on a separate reservation and cannot enter the racing line.

`node tools/coast/city.mjs uptown` lays out the remaining blocks behind California Street. Straight building fronts follow chords across the curved street survey. The overlap test takes the actual rectangle orientation into account. Rebuild `node tools/coast/garden/layout.mjs` whenever a block, curb, stair or tree well moves.

`node tools/coast/city.mjs square` builds the park, planting and the sculpture *One Shelf*. The bear and Kimi’s body start as volumes. The builder extracts a shared vertex for each cell crossed by the skin, then simplifies the contours with normal error in the cost. For each of the two forelegs `scene/inlay.mjs` projects a different set of paths from [the paw drawing](../../assets/kimi-icon-paws.svg). Subdividing longer edges before projection keeps the curls above the bronze.

### Window boxes and the Presidio

The [seaside daisy](https://www.nps.gov/prsf/learn/nature/seaside-daisy.htm) and [California poppy](https://www.nps.gov/prsf/learn/nature/california-poppy.htm) inspired two original models in `scene/blossoms.mjs`. Keep material numbers 68–71 in the order of the four plates in `flowers.mjs`. The red channel stores coverage. Green and blue store relief and the flower centre, with coverage applied before downsampling. Stalks use 72. On these five materials the finish byte stores the height of the soil above the pot origin. The city vertex shader uses that height to anchor each stem as the meadow wind passes.

Rebuild both resolutions and all repeated planters with the following commands.

```sh
node tools/coast/flowers.mjs
node tools/coast/compact.mjs
node tools/coast/city.mjs steiner square presidio
node tools/coast/practicals.mjs
node --test tests/garden.test.mjs tests/budget.test.mjs
```

### Kimi’s face

The sculpture, spectators, cable car operators and lighthouse keepers share a head pattern in `scene/snow.mjs`. It reads [the primary artwork](../../assets/kimi-primary-color.svg) from disk. If path order or coordinates change, register the eye lenses, two glints in each eye, six bridge dots and heart-shaped nose against the original. The sides carry the two ink curves without the gravel. Each ear has a separate swivel and the eyelids move with the glints. The shader evaluates those gestures on the audience. The monument uses a fixed pose and enamel inlays.

The audience uses five meshes. Project the head in the active render target before choosing the drawing, including on a zoomed replay. Below 48 pixels, [the micro face](../../assets/kimi-micro-color.svg) keeps one glint per eye. From 48 to 95 pixels, [the small face](../../assets/kimi-small-color.svg) adds the six freckles. At 96 pixels the head has sculpted lenses with both glints. Keep the scale on the two eye plates independent of the two muzzle plates so closing the eyes leaves the nose in place. The third plate uses spherical coordinates from the same cheek, forehead and rosette curves as the near models.

Rebuild affected models and textures from the root.

```sh
node tools/coast/brush.mjs
node tools/coast/expressions.mjs
node tools/coast/city.mjs fans shipping lantern california square
node tools/coast/practicals.mjs
node --test tests/crowd.test.mjs
node tools/coast/facecheck.mjs
```

`brush.mjs` creates a seamless 256 × 256 hair pattern. Use FFmpeg with `libwebp`. The texture unwrap runs from the muzzle to the nape. After baking, the audience packer drops unused fabric coordinates, then welds corners only when all the remaining bytes agree. Reordering faces by material or assuming all vertices at one position are interchangeable can break the arm joints, wardrobe changes or seam. The tests examine the decoded meshes, including the number of separate glints and freckles at both nearest distances.

## Starting straight

Rebuild signage, garages and the running order with `node tools/coast/city.mjs grid paddock scoring`. The lenses at 23.5 m follow `Race.lights` directly. Keep their two red rows in line of sight from every grid slot. The amber caps stay dark. The pylon reads `Race.order`, including when seeking within a recording. Its matrix has 32 × 80 physical LEDs per side and updates only when a place or lap changes. The service road is for scenery and crew. The car stays inside the continuous wall throughout the race.

Build the rest of the paddock with `node tools/coast/city.mjs stands transport presidio fans`. Run `node tools/coast/elevate.mjs` before the city build when changing ground levels. The three service vehicles' lots, company houses and public stairs share their footprints with the grading functions. The flagstaffs use that grade. `node tools/coast/garden/layout.mjs` should come after the survey. The covered spectator galleries have four character meshes by viewing distance. The uniformed crews use a second set, including the staff on the lots. A seeded pose, job and role drive each character. Curved gables, dormers, arcades and a crescent arrangement refer to the [Presidio’s Fort Winfield Scott](https://www.nps.gov/places/000/fort-winfield-scott.htm).

## Light station

`node tools/coast/city.mjs lantern` rebuilds the station and the two lookouts with binoculars. The Peninsula's short tower, paired upper walks, signal house on a lower ledge and suspension approach draw on the [Point Bonita nomination, section 7](https://npgallery.nps.gov/NRHP/GetAsset/NRHP/91001099_text#page=3). The time uniform controls the lens intensity. The long light and brief eclipse follow the four-second period in the [USCG Light List, entry 4220](https://www.navcen.uscg.gov/sites/default/files/pdf/lightLists/LightList_V6_2025.pdf). Like the other locations this is a compressed interpretation for the circuit.

## Signals and gravel shoulders

`node tools/coast/city.mjs signals posts fans` rebuilds the braking boards, split loops, unpaved gate, marshal stations and people. Rebuild the posts and fans together if a station moves. The longest gap to the next post determines its area of responsibility. The cautions and green or chequered flags use only simulation time and are part of replay tests.

`coast/world/chips.mjs` plants short grass and small aggregate in the soft margins. Grass flattens and stone cover retreats where loaded tires run. The loose stones are surface detail. Suspension and grip use the continuous windrow, main channels, shoulders and swept field in `core/ground.mjs`, `core/tire.mjs` and `core/sweep.mjs`.
## Dust and rubber

The C++17 simulation in `plume/eddy.cpp` bakes four different bursts on 128 × 128 × 104 grids. Run `node tools/coast/plume/build.mjs` with a C++ compiler and FFmpeg with WebP support. Select their paths via `CXX` and `FFMPEG` when needed. Add `--check` to compare the bitstreams with the repository on the same toolchain. The browser only loads the two small WebPs. Both are bottom-up data with 64 layers. Keep the channels linear.

The [six-way lighting technique](https://unity.com/blog/engine-platform/realistic-smoke-with-6-way-lighting-in-vfx-graph) uses incident light from six directions. We store ±X and ±Y, optical depth and the centroid of the visible material. Front and rear scattering come from analytic integration using optical depth. Each wheel's load, speed, loose surface, clearing, sliding and dissipated power determine what it throws. Vehicle velocity, wheel slip and ambient wind determine the path. A small 3D grid along the sun rays shades the road and cloud on Sport and Ultra. Lite skips the grid. Eddies render [off screen with depth-aware intersections](https://developer.nvidia.com/gpugems/gpugems3/part-iv-image-effects/chapter-23-high-speed-screen-particles) before the display transform, independent of the temporal history. The chase, driver views and mirror limit the combined opacity for visibility. Full density is available for external trackside views. The smoke is visual and has no effect on the force calculation.

## Tire contact and debris

`coast/core/transfer.mjs` keeps a contact record on asphalt. It reads tire load, travel, slip and dissipation. Trail intensity is visual. The grit on each rotating tire affects its grip separately. The dark rubber and pale dust share a signed atlas. It occupies about 16 MiB in GPU memory. Only modified pages and their gutters are uploaded. A copy-on-write tile archive restores the marks at the matching recording time, including when going back to a clean grid. `coast/view/shingle.mjs` evaluates flight under linear air resistance and gravity and solves for up to two rebounds against the road, with less energy after each impact. Some fine grit and sparks are purely visual and can leave the scene.

The [PCA Upper Canada Region handbook](https://pcaucr.org/wp-content/uploads/LargeFiles/driver-ed-handbook-2008.pdf#page=40) describes a temporary loss of adhesion on the wheels that left the track. Here, sixteen angular regions collect grit under load on the shoulder and gravel. The swept line has less to collect. Travel and sliding at the patch remove grit on asphalt. A wheel locked in a slide cleans only one footprint. The material under the contact patch reduces the available friction and stiffness on hard ground. The coating has no additional grip cost on deep gravel. The rates, force reductions and tire artwork are design estimates. No real tire measurements are implied.

Run `node tools/coast/carry.mjs` to compare stops from 100 km/h on flat pavement with clean tires and with dirt on the left, right or all four. In Lap data, Grip shows each axle's load-weighted lateral coefficient, maximum combined tire use, maximum slip speed and average contamination. The CSV also contains coverage of each wheel. The shader uses mean coverage per tire. Rewinding restores the full ring.

## Wheel exposure

At 200 km/h the spokes sweep about 81° in 1/120 of a second. A straight line between two pixel positions cuts across the hub, an issue also illustrated in [Epic's discussion of radial motion](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-radial-motion-blur-in-unreal-engine). `coast/view/rotary.mjs` draws samples of the real rotating geometry and fixed caliper into a tightly packed atlas. Each tap has its own depth test and a small subpixel offset. The main view averages them in linear light. The instantaneous wheel speed sets the exposure arc, including during lockup and wheelspin. Lite, reduced motion, distant wheels and reflections use the normal mesh. Test coverage includes oblique views, winding, allocation and workload.

The wheel vertex shader reads four support planes and the solved tangential tire forces. The sidewall can bulge and the patch can shift in both directions while the rim stays rigid. The shift uses fictional longitudinal and lateral casing rates of 594 and 228 kN/m. The scale and directional difference draw on [non-rolling stiffness measurements](https://pure.tue.nl/ws/portalfiles/portal/206272798/DC_2010.003.pdf#page=51). This visual approximation does not add a second spring to the physics.

## Brake temperature

`coast/core/thermal.mjs` integrates each wheel's friction work, independent of engine braking, from shaft speed and actual caliper torque. A wheel that stays locked does no work at the disc. Speed through the duct and speed of the vanes affect cooling separately. Conduction links the pad track, rotor bulk and caliper assembly. Heat leaves by convection and radiation. A tow preserves each corner.

The 278 × 22 mm vented iron rotor has 404 J/K in the swept face and 1360 J/K in the disc core, equivalent to 3.528 kg of iron. The caliper and pad assembly adds a separate 2140 J/K. The thermal capacity assumes 500 J/(kg K) per [Alnaqi, Barton and Brooks' reduced-scale brake study](https://eprints.whiterose.ac.uk/83732/1/Abdulwahab%20Thermal%20Eng.pdf). The pad compound has a wide high-temperature plateau and gradually loses bite if overheated. See [Ferodo's temperature ranges](https://www.ferodoracing.com/catalogues-brochures/download/27/car-racing-en#page=4) and [AP Racing's distinction between face and bulk temperatures](https://apracing.com/race-car/brake-discs/disc-temperatures). Duct flow, thermal contact, pad behavior outside the working range and the 149°C starting temperature are design assumptions for this car. Emitted color uses three spectral bands with a scale set by the scene exposure.

## Tread heat and wear

Each wheel in `core/rubber.mjs` has sixteen angular samples sharing a deeper layer, belt and liner. A quadratic footprint weights contact over adjacent sectors. Energy comes from local sliding work, cyclic deflection and the brake assembly. Air, ground and adjacent layers exchange heat. Gauge pressure is estimated from absolute temperature at fixed volume. Wear is proportional to dissipated work, with faster abrasion at high local temperatures. A locked wheel can wear through a small arc and then vibrate as that patch returns to the ground. The varying support radius feeds the suspension solver. There is a wear limit and no tire blowout.

This is a fictional medium compound. The shape of the useful window draws on [rally tire examples](https://www.pirelli.com/tyres/fr-fr/motorsport/voiture/rallye/catalogue/p-zero-ra). [TRT EVO](https://www.megaride.eu/wp-content/uploads/2022/06/0954407018808992.pdf) distinguishes surface from deeper compound temperature. [Tyre and brake thermal management in NASCAR](https://www.tandfonline.com/doi/10.1080/00423114.2024.2342534) and the [tire and gas model for Formula SAE](https://www.mdpi.com/2076-3417/9/24/5328) informed the heat paths and the order of magnitude of thermal capacities. [Contact duration](https://www.mdpi.com/2076-3417/13/21/11996) motivates a variable road coefficient. The vehicle, pressure, transfer coefficients, heat partition, wear law and grip curves are simulated design choices. There is no claim of calibration to a real tire or car.

## Integration checks

`CHANNEL=chrome node tools/coast/rallycheck.mjs` drives the lap for the seven Photo rally stops. It opens the finder on the actual car, uses a lens setting for each subject, checks the original time and light on return, saves seven 1080 × 1350 postcards and a poster, reloads and starts ordinary Free Drive. It checks the requested portrait, swipe, keyboard, unearned stamps, switching during export and preservation of the active route pin. For a local proof, set `STILLS=/tmp/Album` to write the seven cards, poster and fourteen finder and album views. The lens checks the projection and a central depth read against each subject’s visible surfaces. After moving a landmark, check its samples in `coast/view/scout.mjs` and its approach interval in `coast/core/sights.mjs`.

Run `node tools/coast/resolution.mjs` for open-pad launches, coast, threshold and partial braking, hills, steering and stops on dirty tires. The input rate stays at 120 Hz. The chassis, drivetrain and suspension step at the normal 360 Hz and again at 1,440 Hz. Small differences indicate how sensitive these maneuvers are to step size. This check cannot establish how closely the virtual car matches a real vehicle.

## Portable timing

A time trial stores four controls, gear events and driver aids as commands at 120 Hz. [ECMAScript allows implementation-dependent approximations](https://tc39.es/ecma262/multipage/numbers-and-dates.html#sec-math.sin) in some math functions. To avoid different starting coordinates and diverging car behaviour, the simulation uses bounded elementary functions in `coast/core/scalar.mjs`, with [range reduction](https://dlmf.nist.gov/4.45) and a fixed order of operations. These functions are specific to the ranges in the physics tests. The renderer can use native math.

With the Playwright browser binaries available, run `node tools/coast/engines.mjs --prix`. Set `CHANNEL=chrome` for installed Chrome. This compares complete laps by Sunny, Kiki and Oscar and a three-lap race in Node and a minified browser build in Chromium, Firefox and WebKit. It checks each finish and one sample per second of movement, RPM, gear, draft, suspension, spin, loads and temperature at all four corners. Omit `--prix` for a shorter Sprint test. Change the `DYNAMICS` revision and rebuild the trial data if recordings become incompatible.

## Barrier contacts

`coast/core/boundary.mjs` locates the rail, concrete, timber and energy-absorbing sections for the renderer and physics. The plan envelope tapers at the nose and rear wing. It covers the exposed wheels. An isolated square hit uses both corners and one friction direction. If a corner unloads or several faces meet, the fallback redistributes normal and tangential impulses with a [projected iterative solve](https://box2d.org/posts/2024/02/solver2d/). Friction depends on accumulated normal impulse. A limited contact interval accounts for nearby areas of the panel coming into contact as it compresses.

Use `node tools/coast/banks.mjs 120000` for isolated contact and energy checks on the full sloping route. The test checks changes in the velocities affected by the wall solver, with no engine, gravity or tire work during the impulse. `impacts.mjs` exercises the suspension, driveline, tires and body before and after the incident. Coefficients are chosen for the fictional circuit. This is a game and does not model structural failure or predict occupant loads.

## Contact finish

For each car, the active barrier supports provide an impulse centroid and an RMS span in body coordinates. `coast/core/scars.mjs` stores up to eight persistent marks. `coast/view/creases.mjs` bends the surface in the rest frame, perturbs its normal and scratches the top coat in the sliding direction. The two raised ridges of the steel profile are 179 mm apart. Car contacts carry paint from the opposing entry. Fracture and projected light intensity use the same four lamp factors. The survival cell and wheel mounts stay intact, and cars retain their collision envelopes. A tow preserves the finish. A new event clears it.

## Cornering checks

`node tools/coast/handling.mjs` runs a flat step-steer sweep, key releases, and pedal changes with a fixed steering angle. The first test holds speed using throttle, measures change in ground velocity, and reports the best acceleration sampled in a finite sweep. Use the results to compare this simulated car across surfaces.

`coast/core/alignment.mjs` uses fixed negative camber, rear toe-in, caster and camber gain through bump travel. This is one mixed-surface setup with more travel than a dedicated asphalt car. Each spindle is rotated on screen and in the equations. The chassis reacts to changes in wheel angular momentum, including precession as the car rotates.

Camber thrust builds with rolling speed in the same combined-slip brush as steering and braking. The [parabolic pneumatic trail equation in Hsu, chapter 2, Eq. 2.12](https://ddl.stanford.edu/sites/g/files/sbiybj25996/files/media/file/2009_thesis_hsu_estimation_control_of_lateral_tire_forces_0.pdf#page=60) is adapted to a load-dependent footprint, combined demand and signed travel. The torque from the contact patch falls away as traction saturates.

`node tools/coast/controls.mjs` uses a route-aware test driver to send binary key states or stick and trigger values. Its steering adapter in `coast/core/input.mjs` can only read the car, tires and driver's actions. Direct mode keeps speed sensitivity and omits the stability correction in the adapter. Wheel mode sends a proportion of the complete mechanical rack. Selective braking for stability is a separate aid.

## Field identity

Eight vinyl sets share one 2048 × 1024 sheet. `node tools/coast/graphics.mjs` rebuilds the lettering, scrutineering stamp, tow arrow, plates and branding. `ART=/existing/directory` saves the proof. `studio/graphics.py` places the cuts on the compound surfaces. Rotate the registration plate 90° in the sheet and undo this turn in its UVs. `lettering.mjs` gives the competitors and streetside shop signs the same optical weights. The car numbers, pit crews, models and transponders share the slot order in `coast/core/field.mjs`.

The large color blocks live in `coast/view/livery.mjs`. Kimi's asymmetrical mint and pink stripes, Sunny's citrus arc, Kiki Dee's red petals, Tao Tao's tea seal, Bravo's chevrons, Dee Dee's diamonds and Diesel's violet cuts were checked in sunlight and from the following car. Oscar reverses Kimi's 77. Paired with the thin strokes, these follow [Andy Blackmore's use of body lines](https://www.fcpeuro.com/blog/qa-with-andy-blackmore-the-man-behind-fcp-euros-2019-livery) and the [Mercedes design team's emphasis on proportion at camera distance](https://www.mercedesamgf1.com/news/insight-how-to-design-an-f1-car-livery). All uniforms, shops and team graphics are fictional. Names refer to Kimi's site and the family tree.

## Formula wings and wheels

The four trim sets share the same aerodynamic coefficients and collision envelope. `studio/airfoils.py` defines separate elements, end fences, leading edges and supports. The upper flaps have small changes in height. `studio/kits.py` pairs them with interchangeable front and rear wheel centers. The front rims do not fit the wider rear tires.

`grid.glb` carries the close-range cars and four sets of trim. `distant.glb` includes the simplified wheel silhouettes. `coast/view/paint.mjs` joins the selected rear wing and the appropriate spoke sets to each entry before applying wheel exposure. Check the assembled car when measuring geometry budgets.

## Visor

`coast/core/visor.mjs` integrates gravel travel at the loaded wheels, wakes, spray and water clearing. Film removal depends on actual soiling and an interval with enough speed, little steering, low lateral acceleration and light brake pressure. The driver has eight clear films. A pull takes 646 ms. Grit can reach the new sheet partway through the pull.

The clocks, grime and film count travel with the driver through a recording. `coast/view/pull.mjs` moves the left glove and the 3D strip about the helmet stud. `coast/view/visor.mjs` shades the new surface, rain beads and the receding edge in the cockpit. Check both the driver's view and an outside angle through the same pull.

## Sightlines

Hold **Z** or **X** to glance left or right, move the right stick for an analog look, or hold **B** for the rear view. These controls are independent of steering and the saved command stream. The chase arm still observes the walls. In the cabin, the driver's eye shifts forward slightly to clear the lateral pads.

Both mirror stalks carry convex silver reflectors. Each has an independently aimed spherical surface of radius 812 mm, chosen for this car. For each live view, project a ray from the displaced driver's eye onto the silver surface, reflect it about the local normal and sample a live image from inside the housing. The camera sits at the approximate virtual image of the eye, distance `Rd / (2d + R)` for eye range `d`. This keeps the rear quarter in view and approximates near-field parallax. The near clip plane excludes the housing. Each view has a separate depth and dust buffer, updated only when in frame.

On Lite, each visible 192 × 96 wing mirror updates once in four frames. The mirrors take turns on even frames. Two of the three odd frames in a six-frame cycle refresh one side of the car paint’s cubemap. On the third odd frame the 366 m sun map can renew after 12 m of movement. A shift over 24 m, including a fast change in direction, always triggers it. Sport alternates 288 × 144 views and Ultra renders both every frame. Cuts and mirrors coming back into frame refresh immediately. Auto resizes the buffers when the quality changes.

## Instruments and hand controls

The route card and the moving light on it use the same world-to-print transform in `view/instruments.mjs`. Rebuild the artwork with `node tools/coast/cockpit.mjs` after changing that transform or the route. Both the lamps above the binnacle and the seven-segment display read the car's engine state. The outer pairs indicate ABS and traction control intervention. Following [AiM's gear-specific light approach](https://www.aim-sportline.com/en/products/shift-light-module/), the inner ten light up in pairs towards the middle as the next shift approaches. The cue compares full-boost wheel torque in the current and next gear at equal road speed. First gear runs out of revs before the crossover, so the cue leaves 135 rpm of headroom. The automatic uses the same points at full throttle. It retains recent pedal demand to avoid shifting back and forth after short taps. It holds the current gear through part-throttle corners and matches engine speed for earlier downshifts under braking. As on [track-oriented shift maps](https://static.nhtsa.gov/odi/tsbs/2020/MC-10180316-9999.pdf), the inputs include lateral acceleration and brake pressure. The coefficients are specific to this car.

The grips and palms share the profile in `studio/grip.py`. Both hands turn with the yoke. A 7.7:1 ratio keeps the grips within reach. Each sleeve follows two arm segments, with a curved section of cloth at the elbow and wrist. Paddle travel is measured about each pin during shifts. Fingers close only when within reach. A third paddle under the left ring and little fingers actuates the rear handbrake immediately. The visual model holds very brief taps for 36 milliseconds. On a clear stretch the left hand can also reach up and peel a film from the visor. The motion is part of the 120 Hz replay state.

In `studio/grip.py`, the palm wraps around a padded row of knuckles. Each print in `gauntlets.mjs` spans 161 mm from wrist to fingertip end of the palm, with an unwrapped radius of 44 mm. The two hands have separate readings of the same pattern. Their coordinates occupy the lower half of `controls.webp` (1024 × 1024). Negative V on Palm selects cloth. Positive V on the fingers identifies the joint group. The dashboard artwork in the upper half and the suit labels still use the original 1024 × 512 coordinates at authoring time. Regenerate the sheet with `node tools/coast/cockpit.mjs`. The garage tests check the handedness of every printed triangle after reduction, the total area, intact gutters and alignment with the wrist.

## Bay service

Build the two ferries with `node tools/coast/city.mjs shipping`. *Fetch* and *Return* are original sister ships on fictional routes. [Hydrus](https://www.incatcrowther.com/news/news-feed/posts/2017/may/incat-crowther-ferry-enters-service-in-san-francisco/) is a reference for the local fast catamaran silhouette. The schedule is slower here. Each boat follows a periodic spline with an arc-length table, so neither speed nor position depends on frame rate. Eighteen support points on the two hulls fit a plane to the same swells that move the sea.

The ocean shader measures distance to the curved passage astern, along with distance across it. The foam trails, propeller turbulence and the waves from each bow have separate shapes. [Triton's wake discussion](https://sundog-soft.com/2013/07/ship-wakes-in-triton-2-3-kelvin-wakes-bow-wakes-propeller-wash-and-more/) informed the separation. The angle of the brightest crests uses the finite-length estimate in [Rabaud and Moisy, equation 3](https://www.fast.u-psud.fr/~moisy/papers/2013_rabaud_prl.pdf). This is a visual approximation.

The same build contains two detail levels for 44 sloops inspired by the [J/105 dimensions](https://sailboatdata.com/sailboat/j105/) and [local racing](https://www.stfyc.com/default.aspx?itemID=316281&p=.NET_ArticleView). Kimi's cheek on the mainsail is their class insignia. Three periodic courses use a wind-dependent timetable. Each boat follows the tangent of its own offset curve. Apparent wind sets heel, boom angle and the fullness of the two sails. The time of day, wind and courses are for this fictional event. The sail and wake models are visual approximations. Only the nearest group needs foam from the viewpoint of the circuit.

### Camera ship

The shipping build includes a fictional high-wing camera plane with two stepped floats, a radial engine and Kimi’s markings. [Flights from Sausalito](https://seaplane.com/air-tours/golden-gate-tour/) inspired the pass. The proportions, rudders and strut arrangement draw on the [Aerocet drawings, figures 1.1.2–5](https://aerocet.com/uploads/A-10034.pdf#page=8). The flight path belongs to the game.

The call comes from the player crossing the timing point in Oscar Tunnel. The race records that time so the plane follows the same course in a rewind, photo or replay. `core/airshow.mjs` integrates the heading through a four-second roll into and out of a 368 m turn. The bank angle comes from horizontal acceleration. The two-blade propeller and the nine-cylinder, four-stroke engine use the same shaft speed. `sound/overhead.mjs` solves for the earlier position where the sound left the aircraft, accounting for both the listener’s and the aircraft’s velocities. The audio is synthesized. The aircraft follows a prescribed path.

### Western gulls

Nine birds perch on the actual top chords of two railings. The first active car to come close sets a launch time. `Race` saves those two times in its replay snapshot. Twenty-five more circle over five places with wall-clock-independent poses. `world/plumage.mjs` generates three levels of geometry. The dark primary feathers, white tips and folded silhouette follow [Western Gull photographs](https://www.allaboutbirds.org/guide/Western_Gull/id). The flight rig changes spanwise camber at the elbow, drawing on [Harvey et al.](https://escholarship.org/content/qt6rm6f93w/qt6rm6f93w.pdf). A rate around three beats per second draws on [measurements in a related gull species](https://pmc.ncbi.nlm.nih.gov/articles/PMC6833325/). The flight paths are choreographed.

## Indirect light

On Sport and Ultra, `view/occlusion.mjs` measures nearby obstructions to diffuse skylight in screen space. The angular integral follows the [Activision GTAO paper](https://www.activision.com/cdn/research/Practical_Real_Time_Strategies_for_Accurate_Indirect_Occlusion_NEW%20VERSION_COLOR.pdf#page=4). For the radial sample spacing and range limit, see [Intel's discussion of horizon search](https://github.com/GameTechDev/XeGTAO). A custom filter stores the slopes of the local reciprocal-depth plane. Two depths have to agree along that plane before we average samples. This helps keep a kerb separate from a foreshortened road. The light estimate goes into the frame before temporal accumulation. The response of directly lit and reflective materials is an approximation. The lowest quality setting and devices without floating-point render targets use the baked shading and explicit tyre patches alone.

Run `CHANNEL=chrome node tools/coast/optics.mjs` with Playwright browsers installed. It checks an open floor and a right-angle wall at three sizes, including portrait, in Chromium, Firefox and WebKit. A printed null means the context cannot render into a floating-point target. Remove the channel override for bundled Chromium.

### Backlighting

An additional Sport and Ultra pass in `view/airlight.mjs` integrates the visible part of the sun over eight distance intervals out to 212 m. Each light ray checks terrain and the local dust volume. Two colour attachments hold a table of cumulative scattered energy along the ray. The depth of each full-resolution pixel selects the intervals it sees. This keeps mesh fences and lettering from bleeding into the air behind them. The angular distribution combines two [Henyey–Greenstein lobes](https://www.pbr-book.org/4ed/Volume_Scattering/Phase_Functions). The rest of the atmosphere uses the long-range colour and extinction in `view/light.mjs`. This is a single-scattering approximation tuned for legibility at speed.

For the background, see [Wronski on grid-based volumetric light](https://bartwronski.com/wp-content/uploads/2014/08/bwronski_volumetric_fog_siggraph2014.pdf) and [Hillaire on aerial perspective](https://sebh.github.io/publications/egsr2020.pdf#page=5). The optical test above also compares a homogeneous test volume, both open and obstructed, against the exponential transmission law. Each error is the largest absolute deviation over the eight shells.

## Photographic optics

The Sport and Ultra finish redistributes a small amount of linear light over two to seven scales. A flat wall stays flat even when its brightness changes. The optical test above checks that invariant. See [Jimenez on threshold-free light spread](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/).

The virtual camera has a six-element objective focused at infinity, with a 46.36 mm effective focal length and 6.61 mm entrance pupil. `view/objective.mjs` traces the first-order ray transfer through the glass and all 28 pairs of exposed faces. The usable image area changes with the requested field of view. Coating colours approximate quarter-wave layers at normal incidence. Off-axis aberrations and clipping are approximations. See [Lee and Eisemann's matrix formulation](https://graphics.tudelft.nl/Publications-new/2013/LE13/PracticalReal-TimeLens.pdf#page=3) and [Hullin et al. on coatings and diffraction](https://resources.mpi-inf.mpg.de/lensflareRendering/pdf/flare.pdf#page=3).

The blades leave eight rays of light where the sun is visible. To rebuild the 256 × 256 quadrant texture, run `python tools/coast/diffraction.py` in a temporary environment with NumPy, Pillow and SciPy. The script integrates along the edges of an octagonal aperture at ten wavelengths and convolves the intensity with a finite sun. In the game, 32 samples of depth and light control the effect through trees and over the car's windscreen. Camera cuts reset the estimate. Reduced motion disables both lens effects.

## Marine layer

San Francisco's [summer fog comes through the Golden Gate](https://www.nps.gov/safr/planyourvisit/weather.htm). The two banks in this scene use the tower line as their local axis. Extinction, cap height and the landward boundary are artistic choices for this fictional road. The weather chart combines coherent noise, fields of nearest-feature distances and displacement around contours. Rebuild with `python tools/coast/weather.py` in the same environment as the diffraction bake. Inspiration for the separate weather shape, edge erosion and widening cone toward the sun came from [Schneider and Vos, slides 24–70](https://d3d3g8mu99pzk9.cloudfront.net/AndrewSchneider/The-Real-time-Volumetric-Cloudscapes-of-Horizon-Zero-Dawn.pdf#page=24).

In the renderer, the winds used for the sailboats carry moisture along the deck. A ray samples moving horizontal and vertical details in eight intervals out to 3 km. At each scattering event four more samples and a hardware shadow lookup estimate how much of the sun reaches the fog. Store the opacity and illuminated fraction separately. Sport and Ultra evaluate this volume for the main camera, the image reflected in the bay and each rear view. The fog's shape, shading and secondary scattering are approximations. A constant medium test in `optics.mjs` checks the optical depth on all three engines.

Suspenders and chain-link fencing are transparent. They use the same fog table as solid objects, sampled at the depth of each wire, with hardware depth from the opaque scene serving as an occlusion test. Layer 10 supplies a cheaper route on Lite. Both paths leave the alpha channel intact for chassis reprojection.

### Street and pit lights

Run `node tools/coast/practicals.mjs` after changing the districts, barriers, start position or lamp mounting points. This bakes the distance to the nearest obstruction around 225 light sources, including eight downlights for the four paintings and twelve smaller veranda lamps. A single source may represent a cluster of small bulbs. Each octahedral tile covers the entire sphere, with the highest resolution reserved for long throws. The atlas includes one list of nearby lights per eight-metre world cell. The lists and depth comparisons share a sampler because the road is already at the WebGL 2 limit of 16 texture units.

Blue hour uses the same atlas on the paint, glass, track, walls, crowd and vegetation. Shadow rays from the road and barriers also test the cars' current orientation against rounded approximations of the body and wing. Oscar Tunnel uses a wider penumbra for its long diffusers. The fixed geometry bake excludes plants, people and other moving objects. Direct headlights use a separate moving shadow atlas. Lite renders both cones at 160 × 80 each. Their depth pass uses the original rails and road at lower vertex density and a [510-triangle Formula silhouette](../../coast/view/silhouette.mjs). The loose surface retains more rows to avoid bands at grazing angles. The reduced index ranges are for the beams only. The fixed light bake, tires and visible cars use their own geometry. Intensity, cone angles, reflected colour and penumbra widths are artistic choices. The tests in `tests/lamps.test.mjs` check every cell and four-tap comparison footprint. The GPU suite checks radiance at a tile boundary, under the car and behind a solid obstruction.

For the player’s interior, `cabinLight.mjs` samples the shadow atlas once per frame. The five strongest sources project past the cockpit rim, the halo and the helmet. Opaque gauges, wheel and trim draw before the car and track to avoid shading scenery hidden by the cabin. On Ultra, large live canvases use two coverage samples and a slightly longer temporal history. The smaller and exact capture paths use four coverage samples when the render target supports them. Verify the sampling rules with `tests/weather.test.mjs`.

The [district lighting notes](https://www.goldengate.org/bridge/history-research/bridge-features/color-art-deco-styling/) and [Art Deco exhibit](https://www.goldengate.org/exhibits/art-deco-on-a-grand-scale/) informed the paired sodium lamps, brighter bases and dimmer tops of the Golden Gate towers. The two anchorages enclose 128 roadway lamps. Extra poles continue along the arch and the fictional approach. Rebuild `gate.bin` after changing `coast/world/gateLight.mjs`. That layout gates the light on the pavement and passing cars. The bulbs and the [navigation markers](https://www.goldengate.org/bridge/history-research/bridge-features/foghorns-beacons/) also cast small halos at their projected depth. An occluding building hides them in the main view and the bay reflection.

### Driver controls and practice

`coast/feedback.mjs` reads wheel loads, slip, ABS valve activity, gear changes and body impacts at 120 Hz. Call `controls.feedback.tick(race.player)` after each live tick, then `controls.vibrate(strength,now)` once per display frame. Calling `controls.clear()` releases inputs and stops both sets of motors. [Gamepad effect types](https://www.w3.org/TR/gamepad/#dom-gamepadhapticeffecttype-trigger-rumble) determine whether the trigger motors can be addressed. Dual motors receive blended pedal cues. Unsupported controllers still drive.

Wheel setup uses the browser’s [Gamepad API](https://www.w3.org/TR/gamepad/) with standard or unrecognized layouts. An explicit calibration reads excursions from neutral and waits for a return. Left, right and each pedal get independent limits. A combined pedal axis requires opposite signs. The user can bind a button on another connected controller. The saved setup stores the browser’s controller names, slot numbers and channel ranges locally. The game reserves those controllers so that a button cannot also press a second standard action. A disconnection drops the input, pauses an active wheel driver and requires neutral to arm again. The physical rack retains its rate limit and the replay stores its command. No WebHID driver, torque or motor command is used.

`CHANNEL=chrome node tools/coast/rigcheck.mjs` exercises the visible wizard, key overrides, storage, reconnect, reaction starts, an empty-paw swat, a full timed lap and removal with a virtual wheel and pedal set. `tests/calibration.test.mjs` also covers mixed signs, two identical devices, combined pedals, noise and invalid setup data. Virtual tests cannot establish which real hardware a given operating system and browser will expose. The separation between wheel, pedals and switches follows [iRacing’s controller setup](https://support.iracing.com/support/solutions/articles/31000133335-controller-setup-and-calibration).

Nine Lives uses Kiki Dee's actual lap as a rolling approach. Pass the object returned by `challenge(road, kikiBytes)` as `target` to a Session with `mode: 'nine'` and `lesson: 0…8`. The first run launches from the grid. Each later entry restores a saved state and plays two seconds of recorded pedal and steering commands. The player's controls take effect at the nearest 120 Hz tick to the start. The finishing beam interpolates between ticks. A new attempt starts with the same conditioned tires and surface, including on the wrap from gravel to asphalt.

After changing the section boundaries in `coast/core/lessons.mjs`, run `node tools/coast/city.mjs stages` and `node --test tests/practice.test.mjs`. The temporary timing kit borrows the yellow advance and red finish convention from [FIA Appendix I](https://www.fia.com/sites/default/files/221208_2023_fia_regional_rally_sporting_regulations.pdf#page=93). The [RallySafe beam assembly](https://rallysafe.com.au/wp-content/uploads/2019/09/Beam-Setup.pdf#page=5) informed the paired eye and reflector. The cantilever hardware and larger discs are original. There is no mandatory stop after a run.

`Recorder` logs first passages on the physics tick. A 40 mm minimum spacing bounds memory for a slow or parked car. During a reversal the next forward crossing carries all the lost time. A practice slice shares the reference log's coordinates. `compare(lap, rival)` partitions a full lap into exactly the nine practice runs. It locates the largest change over 150 m in the highlighted run and compares overlapping brake applications or speeds at the same station. Use the first barrier, track limit, recovery or contact as the point of interest on a spoiled lap. Replay reads the original log without writing to it. See [iRacing's active reset](https://support.iracing.com/support/solutions/articles/31000168816-how-to-use-active-reset) and [Porsche Track Precision](https://newsroom.porsche.com/en_AU/2021/innovation/porsche-track-precision-app-panamera-cayenne-taycan-26656.html) for background on repeatable approaches and comparison laps.

## Engine sound

The checked-in [audio.wasm](../../coast/media/audio.wasm) is a freestanding C++17 mixer. Its only input is the [audio frame](../../coast/sound/snapshot.mjs) updated with the current race. [frame.h](audio/frame.h) gives the field order and sizes. [kernel.mjs](../../coast/sound/kernel.mjs) fills variable lengths of stereo output and supplies the same sampler for offline renders.

Use Zig 0.14.1 as `ZIG=/path/to/zig` or the `ziglang` package in a virtual environment. From the repository root run the following.

```sh
node tools/coast/audio/build.mjs
node tools/coast/audio/build.mjs --check
node --test tests/sound.test.mjs
```

The [four-cylinder engine](audio/four.h) opens one port per half revolution in 1–3–4–2 order. Cylinders 1 and 4 feed one scroll and 3 and 2 the other. Each has its own primary length and loss. [BorgWarner](https://www.borgwarner.com/aftermarket/exhaust-gas-management/news/2021/04/12/tech-tip-twin-scroll-turbo-housing) describes the twin-scroll principle. The gas temperature moves the pressure fronts through the runners and a single 1.213 m exhaust. Its last 530 mm correspond to the cone and lip on the car. Lifting under boost vents the intake. The [airbox](audio/air.h) uses a [Helmholtz resonance](https://newt.phys.unsw.edu.au/jw/Helmholtz.html) for a 68 mm throat, 154 mm effective length and 3.8 L volume. The upshift transient uses the same charge as the exhaust flash.

The [gearbox](audio/drive.h) uses the tooth counts and ratios from [the drivetrain](../../coast/core/power.mjs). Multiply mean rear wheel speed by the final drive ratio to get output shaft speed. At 67 turns per second, fourth gear produces a 1,876 Hz mesh tone while the pinion produces 1,005 Hz. The new ratio takes over as the dogs engage. Smaller differences between crank speed and the selected ratio's input speed give a softer click. The locked-front-wheel test isolates these tones at the output.

[Camera pickups](audio/pickups.mjs) use the same rest positions as the five driving views. Sound travels from the scoop, gearbox and exhaust to each external mount along separate paths. [The mixer](audio/perspective.h) fades between them over a few milliseconds so camera changes preserve engine pitch. Aft of the helmet the intake is close and the exhaust is over two metres away. Turning the head alters the delay to each ear. Airspeed and the wake of the car ahead affect microphone buffeting. [Helmet flow studies](https://staff.bath.ac.uk/ensmjc/Research/helmets.pdf#page=5) informed the design. These gains, delays and filters approximate the sound of a fictional car.

Run the audio build again after changing the rig, gear pairs, tire radii or storm intensity. A capture frame now contains 384 floats. The final 32 hold the GP flag, continuous item effects, warning and pass data, plus six event records. Record new states with the matching mixer.

There is a small piece of Kimi in the ignition. [vocal.mjs](audio/vocal.mjs) extracts 16 cycles from [the website purr](../../assets/kimi-purr.mp3). The table plays through [note.h](audio/note.h) at different engine orders under load. To replace the source, run `FFMPEG=/path/to/ffmpeg node tools/coast/audio/vocal.mjs` before rebuilding. Keep purr.h generated.

The [Polyphony sound presentation](https://cdn.polyphony.co.jp/GDC_2024_GT7_SOUND.pdf#page=51) and [Honda's exhaust research](https://global.honda/en/technical-review/PDF/017-2/Vol.17-2e.pdf#page=79) informed the pulse and duct design. The voices are original. Real race recordings were used only for listening and measuring frequency bands.

[tread.h](audio/tread.h) voices each contact separately. The squeal has a feedback resonance driven by slip velocity and the brush force budget. [arch.h](audio/arch.h) responds to damper speed, the 0.87 m kerb ribs, cycling ABS valves and rotating high wear sectors. Loose stones striking the floor depend on the wheel speed, load and line cleared through the gravel. [impact.h](audio/impact.h) separates closing impulses from the residual scrape against six materials. The mix uses the geometric mean of closing speed and the car's actual change in speed on impact as a severity proxy.

[geometry.mjs](../../coast/sound/geometry.mjs) finds the sound emission time on each car's previous path. Its distance and rate of change drive [fractional delay lines](audio/travel.h) for the two ears. The terrain can screen the direct wave. The gallery has an open end at each portal. [Echoes](audio/echo.h) use local barrier distance, the elliptical ceiling and an eight-channel feedback network. References include [moving vehicle sound](https://link.springer.com/article/10.1186/s13636-024-00372-4), [feedback matrices](https://arxiv.org/abs/1606.07729) and [road tunnel acoustics](https://www.acoustics.asn.au/conference_proceedings/AAS2011/papers/p99.pdf#page=4). Decay and absorption are artistic estimates.

### Listening on the circuit

[Stereo](../../coast/sound/stereo.mjs) unlocks the device in a user gesture. [Stream](../../coast/sound/stream.mjs) runs the mixer on the Web Audio rendering thread. It takes a snapshot per display frame and aggregates short events from all intervening physics steps. The offline copy registers a self-contained worklet through a data URL. A 1,024-sample buffered fallback covers browsers without worklets. Both ramp at pause or when no fresh frame arrives for 253 ms. Engines, road effects and the surroundings have separate gains.

Run `node tools/coast/soundcheck.mjs` with Playwright installed in this directory. Set `CHANNEL=chrome` to use an installed Chrome or leave it out for Playwright Chromium. The test bundles a local page, activates audio with a click, measures before the muted output, pauses, restarts, suspends, resumes and tries the compatibility path. `BROWSER=webkit` selects one browser.

The dashboard kitten has a second sound. `vocal.mjs` also builds `purr.bin` from the original purr at 24 kHz so it works without MP3 support. For `ambience.bin`, `python tools/coast/audio/bank.py /path/to/masters` reads 48 kHz stereo 16-bit `crowd.wav` and `gulls.wav` made with OpenAI Sound. The dry masters stay in the project's production archive. The runtime assets in this repository already include the edited effects. The 20 kHz crowd loop has a half-second overlap. Both banks use one byte per sample with square-root companding and gzip.

### Lens and stationary car

[aperture.mjs](../../coast/view/aperture.mjs) converts object distance from the depth buffer to a signed blur radius. Focus distance is in metres, `stop` is the f-number and the virtual sensor is 54 mm on its long side. A radius of zero stays sharp. The far and near fields use a rounded seven-blade pupil. Foreground coverage is premultiplied and can extend across a sharp edge. The gather is bounded to eight reduced pixels. It can only estimate the hidden background. The [GPUOpen notes on focus](https://gpuopen.com/manuals/fidelityfx_sdk/techniques/depth-of-field/) explain that limitation and the thin lens equation.

Sport and Ultra reuse the ambient shading buffers once their contents have been consumed by temporal reconstruction. This keeps the reprojected image sharp. Two additional reduced targets shrink to 1 × 1 during ordinary driving. Run `node tools/coast/optics.mjs` to check sharp bars, edge spread, even fields and release of those surfaces.

[cards.mjs](../../coast/view/cards.mjs) lights the stationary bodywork with narrow strip reflectors for the wheels and long soft sources above the shoulder and bonnet. The rig is disabled in races. See [Broncolor on car photography](https://broncolor.swiss/news/how-to-photoshoot-a-car) and [Epic’s automotive lighting study](https://www.unrealengine.com/tech-blog/how-to-set-up-automotive-studio-lighting-in-unreal-engine?lang=en). The six lenses in [nose.py](studio/nose.py) have a concave reflector, trim ring, recessed collar and a separate curved front with coordinates for the light image. The same finish identifiers are used for damage, light output and the low-detail vehicles.

### Circuit guide

The number beside Fort Point sits offshore to leave the whole tip visible. The other eight roundels sit on the course. Select a number to practice that run. Switch on **Show stripes** to compare the road with the two original paths in the nose artwork in [Kimi’s single-seater](../../assets/kimi-single-seater.svg). Only the headland connector goes beyond the open ends of the artwork. The horizontal coordinates come from the driving surface. The elevation strip uses the timing line as its origin.

Run `python tools/coast/atlas.py --check` in the same environment as the diffraction bake to verify the printed relief plate against the triangle heights in `headlands.bin`. Omit `--check` to rebuild. The browser adds the illustrations and live track. [guide.test.mjs](../../tests/guide.test.mjs) checks the overlay against the source and all nine displayed reference times against their sessions. The rolling speed comes from the reference lap at the handover.

Run `CHANNEL=chrome node tools/coast/warmup.mjs` with Playwright installed to exercise cancellation, cold start, grid input, acceleration, braking, rotation, focus loss, pause, restart, options and exit. Set `BROWSER=firefox` or `BROWSER=webkit` for the other engines.

### Garage

Open Garage from the title or Events. Preview any finish. Its button either equips it or offers the event that earns it. The journal is local to this browser. Press C or select the eye to step through six views. Drag or move the gamepad’s right stick to turn the car in Outside or the helmet on its stand in Helmet. Pinch, scroll or use the shoulders to zoom. Each view remembers its own angle. In Co-driver, tap the figure to hear Kimi.

The helmet in the gallery shares the driver’s mesh and material. Its finish is 45. The first UV’s horizontal coordinate identifies the shell (+1), ear fairings (−1) or details (0), keeping the paint between the ears. Sidepod art is sampled from the same texture. Keep the joined end of the mark to the viewer’s right on **both** cheeks and both wing end plates. Registration is independent of mirroring. In the compact model, lock the six Chestnut discs and the printed surfaces before reducing the shell.

[iridium.mjs](iridium.mjs) integrates two polarizations at 401 wavelengths for each of 64 angles sampled uniformly in cosine. The four dielectric layers are an art direction choice for Honey and Seafoam. This models reflected colour under white light. It omits absorption, dispersion and the individual spectra of track lights. The colour sits beside the metalness values in the unused channels of the existing finish table. Discrete materials use exact texel centres. Intermediate angles interpolate. Rebuild with the car. `node --test tests/garage.test.mjs` checks interpolation against the optical model.

In Cockpit, grab the yoke or swipe across the hub. In Front wing, swipe horizontally to watch the wishbones move. A and D or the right stick steer in both views. A second finger can hold Rev. The steering display shows column degrees. `Standstill.steer` uses the live rack limit, rate, steering geometry and caster. Only the parked preview recentres when released. The actual event retains its input settings. The six-point harness, cam, fittings and mirror feet are fitted to this model for appearance.

The co-driver and cockpit use a shifted projection, so moving the instruments beside the menu does not tilt the image plane. Both the fog volume and the light shafts reconstruct rays with the same offset. The garage transforms drag points into the wheel plane at touch-down, and projects the co-driver back to the screen to register pats in either view.

Hold **Rev** in Engine, R in the garage or a gamepad’s right trigger to hear the launch limiter. While staged, the parked engine has an open clutch. Its crank and turbo use the same substeps as the driving model. The coloured lines chart the full-boost power and torque curves, each relative to its own peak. The dashed line indicates crank speed. The sheet’s power, torque and mass come from the model.

Use `node --test tests/exhibit.test.mjs` for the orbit and engine checks. `node tools/coast/standcheck.mjs` exercises both steering stops, a quarter-turn on the rim, two pet hotspots, the gamepad and a portrait swipe. It also checks the five RPM labels against the drawing in a desktop view and in a 560 × 301 window at 120% text size. Keep this scale separate from the distance scale in the lap graphs. Chromium also combines steering with throttle from a second finger and cancels both touches. With the same browser options as the warmup, `node tools/coast/tour.mjs` checks the garage, a livery selection, starting the sixth timed section and reloading in a temporary browser profile.

### Lights out with Kimi

Choose **Garage → Play Kimi**. You can pet him or tap his foil ball before the round. Start with the button, Space, W, the right trigger or a calibrated accelerator. Release the control. Wait through all five lights, then press again as soon as they go dark. On touchscreens a single tap anywhere below the toolbar counts. The first to win two rounds takes the match. Ties replay. **See prize** takes the winner straight to the co-driver. The ball stays in that car between visits.

The match borrows the grid’s five-light sequence and randomized hold from [race.mjs](../../coast/core/race.mjs). [Starts](../../coast/pit/trial.mjs) measures a response from the end of the first dark draw call to the input event, or the first controller poll above threshold. That includes display and input latency. Kimi’s response is a fictional draw on a separate random stream. Use the scores for in-game comparisons on the same device. A long frame, a view resize or a hidden tab can void a start without awarding a point. The browser stores only a personal best in milliseconds and two match counters in `kimi.coast.paws.1`. No server is involved. With storage disabled the prize lasts for this visit.

[Kitten](kitten/bake.py) builds the face, the two fans of whiskers, joint weights, coat flow and markings directly on the surfaces. Both builds keep the brow stripes, paired cheek marks, six bridge freckles and two eye highlights. The GPU moves the eyelids, bones, guard hairs and contact shadows together. [Motion](../../coast/pit/motion.mjs) aims each paw using the start clock. [Return](../../coast/pit/return.mjs) rolls the ball along the curved tracks, compresses a damped stop and uses the same path to pan the sound. The car receives a smaller copy in its existing co-driver draw. Neither the coat nor the portrait mesh is part of a normal race download.

The optional pair costs 460,893 bytes for the compact model or 916,187 for the full one. The undercoat is painted along the growth direction. [Velvet](../../coast/pit/velvet.mjs) distributes the longer hairs over sixteen interleaved groups. Each group spans the whole body. Under sustained load, Auto can omit groups and lower the rendering resolution. It holds detail steady through the last three lights and the pounce, ignores intentionally skipped idle frames and keeps its measurements separate from race graphics. A fixed quality overrides that choice.

Regenerate from the root in an isolated environment with NumPy, SciPy, Pillow with WebP support, a C++20 compiler and FFmpeg. Tested with NumPy 2.6.0, SciPy 1.18.1 and Pillow 13.0.0.

```sh
python tools/coast/kitten/bake.py
python tools/coast/kitten/bake.py --shape --size .71 --out coast/media/compact/pit
node tools/coast/compact.mjs
node tools/coast/bundle.mjs
node --test tests/pounce.test.mjs tests/garage.test.mjs
CHANNEL=chrome node tools/coast/pouncecheck.mjs
CHANNEL=chrome DESKTOP=1 node tools/coast/pouncecheck.mjs
```

The browser checks cover failed downloads, retry, cancellation, petting, repeat presses, triggers and the garage prize. [rigcheck.mjs](rigcheck.mjs) also uses a separate virtual pedal set in the garage before its timed lap.

Use `CHANNEL=chrome node tools/coast/capture/lights.mjs /tmp/lights` to record one scripted three-round match at 60 fps, or add `TOUCH=1 DPR=3` for a portrait recording. The script saves actual browser frames, cue times and a stereo mix. Encode a viewing copy with

```sh
ffmpeg -framerate 60 -f mjpeg -i /tmp/lights.mjpg -f f32le -ar 48000 -ac 2 -i /tmp/lights.f32 \
  -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p' \
  -c:v libx264 -crf 16 -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -af volume=2.45 -b:a 256k -movflags +faststart /tmp/lights.mp4
```

For a lossless source, set `LOSSLESS=1` during capture. The recorder writes `.pngs`, a stream of consecutive PNG files. For that stream, use `-framerate 60 -f image2pipe -vcodec png -i /tmp/lights.pngs` as the first input.

### Driving and instrumentation

The same controls power the race and the input test under Controls. Tap A or D to make small course changes, or hold for full input. Use W and S for the two pedals and Shift for the hydraulic handbrake. In an item race Space or J fires. Space also operates the handbrake when items are off. The arrows work too. Use R to select reverse or drive at a stop, Q and E to shift, and Backspace to return to the road at a time cost. C cycles the camera. B looks behind. Z and X look sideways. L toggles the guide. M, F, V and Escape control sound, full screen, the race display and pause. Full screen depends on browser support.

On a touch screen slide left or right to steer. Hold a pedal for a full press and drag down for partial pressure. Crossing horizontally from one pedal to the other keeps the thumb captured and preserves pressure. In manual, use the two buttons above steering to change gears. For a standard gamepad see Controls → Controller and check the axis values in Test inputs. Full lock sends the complete analog range to the steering rack at any speed. Sport and Direct adapt the range to the moving car.

The ivory arrow on the route points in the direction of the body, even if the car is sliding. Amber dashes mark the loose link. Live distances to the cars directly ahead and behind use timing distance. The proximity inset plots car outlines at five drawing units per metre in the body frame. Fast closing traffic stays at the rim until within scale. Looking back turns the inset and the edge cues around to match the view. A ghost is a timing reference, so it has no collision marker. Its delta compares elapsed time with its first arrival at the same station. A negative time means you are ahead.

One honey chevron warns of a nearby or approaching car behind on that side. A pair turns red as the wings overlap. Both mirrors can light independently, even between reflection updates. The edge of the display carries the signal if the lamp is outside the crop and the instruments are on. The mirrors still work with Instruments off. The idea of combining distance, side and closing speed comes from [Bosch Motorsport's race display](https://www.bosch-motorsport.com/products/electronics/collision-avoidance-systems/collision-avoidance-system-cas-m-3-evo/). The game computes clearances from the two poses and the contact outline, without a sensor model. Run `node tools/coast/passcheck.mjs` for both orientations, three cars side by side, a ghost and a look behind.

The two arcs at the base of the tach show hydraulic brake and throttle inputs, including the grid hold and any optional braking assistance. The five shift lamps follow the next gear's torque crossover. Orange warns of active brake, traction or yaw intervention. Neither the visual approach cue nor the racing line issues any commands. Brake coach is separate and times using it go on a different sheet.

Further browser tests use the same settings as warmup.

- `node tools/coast/identitycheck.mjs` exercises the title at 27 sizes from 320 px square to ultrawide. It checks both lockups, the two-paw illustration, simulated screen insets and larger type. The keyboard test follows the same direction choices as the gamepad. On WebKit with native Tab navigation off it uses Option-Tab to visit links.
- `node tools/coast/pressure.mjs` checks the test rig, faders, manual gearbox, pause and storage.
- `node tools/coast/thumbs.mjs` checks thirteen display sizes, launch panel clearance, the position of the tachometer, pressing the throttle, sliding onto the brakes, selecting reverse and cancelling a touch. Chromium exercises two simultaneous touch points. Firefox and WebKit exercise pointer capture.
- `CHANNEL=chrome node tools/coast/touchlap.mjs` drives a complete dry Time Trial on two continuously held touches. Set `W=390 H=844` to test portrait orientation. The driver observes telemetry and sends coordinates through the Chromium input dispatcher. It uses the same pads and pointer capture as a player. The lap time depends on event timing. This checks controls and finishing a clean lap, not physical handset speed.
- `node tools/coast/endurance.mjs` runs a complete timed lap with the normal browser clock. An automated driver changes the W, A, S and D key states every 200 ms as needed. The test checks the entire control stream byte for byte against a second run in Node and compares the finish time. Post-flag coasting is a separate check. It prints frame intervals, elapsed frame count and the number of intervals over 25 ms. Select a quality using `QUALITY=ultra` or leave Auto on. Reported frame rates apply only to the specific device, browser, viewport and workload.
  - Add `FENCE=1` to poll a WebGL fence after each draw, drain any outstanding fences and report throughput of completed work. Times include submission and polling delays and exclude display scanout. `GPU=1` uses disjoint timer queries where available. Command buffer durations can overlap, so their sum does not measure throughput.
  - Set `REPEAT=1` to run a second race in the same tab. Compare the reported render sizes, measured refresh target and completed frame rates. The second start uses the frame history from the first race.
  - Set `TOUCH=1 W=844 H=390 DPR=3` to check the same keys with touch hardware emulated and both pads visible. This also exercises the smaller Auto art set.

## Player clips

Press **K** in Replay. The editor owns a separate replay, listens to the same tape and restores the previous camera on exit. Each frame uses a different recorded tick. 60 fps advances two ticks and 30 fps advances four. The exact-size WebGL target changes the camera aspect before drawing, including the portrait camera's lead room. The short camera run-up happens outside the sound cut. A fresh instance of the WebAssembly mixer writes 48 kHz stereo from the same session, with fades at the boundaries. The optional overlay reads the followed car's physical inputs and tire loads. Lower frame rates never lower the simulation rate.

The export adapter uses [WebCodecs](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API/Using_the_WebCodecs_API) with [Mediabunny](https://mediabunny.dev/guide/writing-media-files). MP4 uses H.264 and AAC. When needed WebM uses VP9 or VP8 and Opus. The Opus stream takes its initial delay from the identification header as described by [RFC 7845](https://www.rfc-editor.org/rfc/rfc7845.html#section-5.1). This path works even on a browser with an encoder but no working audio decoder. The exporter verifies the packet timestamps and count before allowing a download. Camera, current clip and Blob URLs are released when the editor closes. The local preview can fail independently of encoding, in which case the original file is still available for playback elsewhere.

Run `node --test tests/clip.test.mjs` to check the time windows. `CHANNEL=chrome LAYOUT=1 node tools/coast/clipcheck.mjs` tests cancellation, re-entry, saving, preview and resuming the original race. Set `BROWSER=webkit` or `BROWSER=firefox` for the other engines. To save the vertical No. 77 pass, set `CLIP=/tmp/Pass CAMERA=cinema SECOND=129.8 DURATION=2 DISPLAY=1 SHAPE=1 PROFILE=2` when running that test. The last four variables are zero-based indices into the visible controls. The test adds the detected extension. Add `CLIPS=1` to the portable edition check to exercise offline encoding.

## Gameplay films

The browser recorder in `tools/coast/capture` is for development only. It captures the actual WebGL canvas and its instruments. Each 60 Hz frame follows two 120 Hz control samples, with no change to the car or the clock. An automated driver presses the triggers and turns a virtual standard gamepad. The simulation remains interactive in the public build. Use the separate endurance test to measure live performance.

For a short camera test, create `/tmp/grid.config.json` with the following contents.

```json
{"duration":31.5,"pilot":{"wait":78},"cuts":[[10.5,"driver"],[19.38,"chase"],[27.1,"low"]],"sky":"sunrise","level":0,"seed":77,"guide":true}
```

Run on Chrome with H.264 WebCodecs support. Set `mustFinish` to true and allow a longer duration for a complete session. The recording stops 1.8 seconds after crossing the line. `rawFile` can name a JSON array of normalized steering and trigger samples relative to the config file, one per physics tick including the grid. The sample file takes the place of the test driver and must reach the finish. Set `steering` to the input profile used to record it.

To race the recorded car later, set `"mode":"trial"`, `"mustFinish":true` and `"cardIndex":0` in the config. A `cardIndex` from 0 through 6 selects one of the seven camera positions on the card. The recorder uses the in-game results page to download a PNG beside the film. It independently drives the saved inputs through the circuit and checks the finish time and weather before writing the card. Keep the original PNG intact. Re-exporting the image can strip its lap data.

```sh
CHANNEL=chrome node tools/coast/capture/run.mjs /tmp/grid /tmp/grid.config.json
node tools/coast/capture/sound.mjs /tmp/grid.states /tmp/grid.f32
ffmpeg -r 60 -f h264 -i /tmp/grid.264 -f f32le -ar 48000 -ac 2 -i /tmp/grid.f32 \
  -vf "setpts=N/(60*TB),format=yuv420p" -c:v libx264 -crf 16 -c:a aac -b:a 256k -movflags +faststart /tmp/grid.mp4
```

Use distinct paths for config and output. The output includes an H.264 stream, a state file for the game's own audio engine, and a JSON record of finish, timing loops, frame counts and a 10 Hz trace. The capture checks for missing, repeated or reordered timestamps before accepting the stream. The sound utility renders 800 stereo samples per frame at 48 kHz through the same WebAssembly mixer as the browser.

For a shorter excerpt set `offset` to the number of seconds from the first frame to skip. The pad still drives those ticks. The recorder starts at that offset, rounds to the nearest frame and measures `cuts` and `duration` from there. `kite` is a development flyby using the photo boom on the last descent, with a configurable `flyby` duration. For a 5½ second move within a 25½ second finish, use the settings below. The flag and cooldown stop the take.

```json
{"width":1920,"height":1080,"duration":27,"offset":151.2,"mode":"sprint","level":0,"seed":77,"pilot":{"wait":78},"seat":"chase","guide":false,"sky":"fog","cuts":[[5.45,"hood"],[9.88,"driver"],[16,"kite"],[21.5,"chase"]],"flyby":5.5,"mustFinish":true}
```

## Take the wheel

The four recordings under **Events → Moments** are inputs to the simulation. Each compressed file has an eight-byte KCM1 header with the recording rate, command size, dynamics version and run number. The fragment `#drive=sprint.7896` asks for zero-based frame 7896 of the 60 fps Sprint. The first picture follows the first two ticks. `wet` and `onboard` select the two other version 8 runs. `#drive=yarn.3645` selects the version 9 Club item Sprint. This run uses seed 7788, the test controller at skill 2 and a 78-tick wait from the first frame. Only these IDs and bounded integer frame numbers are accepted.

The game rebuilds the run in a separate session and retains a full set of three-second checkpoints for that short recording. On confirmation, it copies the writable command pages, input history and lap samples. The live car uses the same two-second approach as Rewind, then accepts the player's inputs and assist settings. Retry reuses the intact original. The regular 18-second limit applies to later rewinds. These runs cannot write records, export a lap or earn rewards.

Run `node tools/coast/moments.mjs` to regenerate all four runs in memory, check their exact finish times and compare the resulting commands byte for byte with the files in the build. With `--logs DIR`, the same command checks every 10 Hz sample against the original Sprint.json, BlueHour.json, Onboard.json and Grand_Prix.json capture logs. Use `--only yarn` to check just the Club race. Use `--write` only after deliberately recapturing the films and updating their expected counts and times. Run `node --test tests/moments.test.mjs` and `CHANNEL=chrome node tools/coast/momentcheck.mjs` to check timing, cancellation, input handover, retry and the menu at multiple sizes.

For the new poster, take the 34.55 s shot of the ball of yarn over Market Street from the 2560 × 1440 recording. Crop `1770:1180:392:252`, scale to 960 × 640 and encode WebP at quality 91. The other three poster images come from the Formula 77 recordings. Seek to 140.85 seconds in Cinema and crop `1380:920:500:126`, 101.8 seconds in BlueHour and crop `1194:796:354:224`, and 11.17 seconds in Onboard and crop `1296:864:364:180`. Use the finished 1920 × 1080 cuts and FFmpeg with `-vf "crop=W:H:X:Y,scale=960:640:flags=lanczos,format=yuv420p" -frames:v 1 -c:v libwebp -quality 88 -compression_level 6`.

## At the flag

FinishPhoto loads the correct keyframe, runs the recorded inputs up to the timing beam and uses its measured fraction of a tick for the image. Its camera tests both sides of the car for passing traffic and the walls before it begins a slow arc. Reduced motion locks the camera in place. Selecting an earned finish in the results opens that paint in the garage for inspection. The car changes only when the driver chooses to fit it.

Standings runs the rest of the field in a separate copy after you finish. A driver yet to finish shows distance remaining. Their measured gap replaces that distance when their car crosses the line. This continues the same car, surface, traffic and tire simulation without advancing the saved replay.

## Repeating a corner

Press **T** in a live session or choose **Rewind** in the pause menu. The [Turn 10 interview](https://www.gamedeveloper.com/business/racing-evolution-i-forza-3-i-and-the-changing-driving-sim) describes how retries help players learn the approach to a difficult corner. [EA's accessibility guidance](https://www.ea.com/games/f1/f1-25/accessibility?isLocalized=true) also covers reviewing a mistake and returning to control.

The preview has its own playhead. Choosing **Drive from here** makes the entire run practice, invalidates ghost export and discards the unwanted tail. The race, car and road state are restored from a three-second checkpoint and advanced with the original commands. The final two seconds of that lead-in play at full speed, while a timer indicates the precise handover. The new input filter resumes at its former sensitivity with the driver's current assist choices.

In a live session the rewind window is at most 18 seconds. To support a cut across a sector or a lap boundary, `Rewind` stores per-tick steering adapter state and a reference to the immutable prefix of each telemetry sheet. Recorder checkpoints save the mutable counters and best lap pointer. There are at most eight pages of recent state, independent of the length of the session. On a second rewind, history can become shorter until new driving fills the buffer.

Run `node --test tests/rewind.test.mjs` for traffic, rolling starts, surface changes, recoveries, repeated cuts and lap boundaries. `CHANNEL=chrome node tools/coast/rewindcheck.mjs` exercises all the controls through a complete Time Trial and checks that every record is untouched. Set `BROWSER=webkit` or `BROWSER=firefox` for the other engines.

## In the replay

[Review](../../coast/view/review.mjs) owns a second simulation and a clock in recorded input ticks. One step moves 1/120 second. A seek reconstructs the point and the previous 2.75 seconds of particle emissions. During a scrub only the last 100 ms are needed. Releasing the control restores the full trail. Chassis, wheels and suspension interpolate between consecutive states at half or quarter speed. Following another car changes the camera subject. It cannot change an input.

[Broadcast](../../coast/view/broadcast.mjs) uses the [camera list](../../coast/view/locations.mjs) for Cinema. A fixed position is defined by distance along the route, lateral offset and altitude above the centerline. Between two positions the camera flies along the straight line between their world coordinates. A mount moves with the actual body frame. Coverage follows the chosen car's position so it works for a very slow lap and for another driver on the grid. The last camera covers both sides of the timing path's geometric seam. A car, fence or ground plane too close to a camera arm triggers a cut to a roof mount. The 35 route views and two grid views are independent of the five driving perspectives. Roof, Side and Wing are also individually selectable.

For a recording, use `"seat":"cinema"` or place `"cinema"`, `"sill"` (sidepod), `"roof"` (rear deck), `"tail"` (wing) or `"upright"` (front tire) in the second column of a cut. For the player, `"helmet"` and `"shoulder"` can follow the hands and the tear-off. These cameras omit the overlay. The picture and sound change together. Range rate gives pitch at each microphone. The magnitude of the relative velocity drives the short gust of passing air. A car crossing a mic at right angles has a strong gust and momentarily zero pitch shift. A microphone on the sidepod stays with that car. The permanent rush around the body is a separate signal.

`CHANNEL=chrome node tools/coast/coverage.mjs --dense` checks the center and six lateral offsets at intervals up to four metres on each shot. It compares the rasterized car mask against projected hull bounds, checks the linear render for invalid values and reports emergency rig changes. Add `--portrait` for a narrow frame. The exposure, particle state, other cars and sounds still need checking together in a moving race.

## Garage photos

Select the camera in the garage, or press O. The live display supplies a copy of the car to [Portrait](../../coast/view/portrait.mjs). The parked engine, steering, head and selected finish stay in the garage. Previewing and photographing a locked finish doesn't equip it.

| Garage view | Subjects | Pose controls |
| --- | --- | --- |
| Outside, front or rear wing | Car, Front, Rear | Turn the car or adjust the steering |
| Helmet | Helmet, Crown, Profile | Spin the helmet or raise the camera over the ears |
| Cockpit or co-driver | Cockpit, Wheel, Kimi | Turn the wheel, nod or tilt Kimi's head |

Use **Pose** to adjust the picture, **Frame** for composition and **Lens** for exposure and focus. The fixed cameras pan on drag. Drag to orbit the whole car or helmet. The two front wheels use the same steering geometry as in a race. Kimi's head angles share the same physical limit as the little spring on the dashboard. Switching subjects preserves the pose. Press R to restore the view you opened. O or Back returns to the garage.

Run `node --test tests/exhibit.test.mjs` for the aperture and pose checks in all five shapes. Run `node tools/coast/portraitcheck.mjs` to open all nine cameras, turn the wheel, pose Kimi, focus on him, save real PNGs and check the garage on return. Set `TOUCH=1` for the phone layout or set `STILLS` to an output prefix to keep copies of the four test photographs. Both the garage and race use the printer below.

## Race photos

Press O in the pause menu or a replay. The replay clock stops at the selected instant. Drag to turn the boom, or use Shift while dragging to shift the composition. V switches between those actions. A pinch or the wheel changes focal length. Tap a point in the preview to set focus. T restores focus on the subject, G toggles the thirds and R resets the camera. In a replay, choose the driver and viewing camera before opening the lab. The car and camera path come from that recording.

The preview draws immediately. When adjustments stop, [Printer](../../coast/view/printer.mjs) integrates new views through an aperture over an exposure interval. The camera samples a rounded seven-bladed iris, with a 54 mm long sensor edge and a limit on the blur of distant objects. The projection shifts with the pupil to keep the chosen plane sharp. The shutter integrates the car, wheels, lens and moving scene at distinct times reconstructed by [Moment](../../coast/view/moment.mjs). An exposure meeting the beginning or end of a recording is shifted into the recorded interval. A tow breaks the interval. Smoke and ground traces use the replay's existing history. Exposure compensation is independent of aperture and shutter speed.

Save photo draws a new set of 8 to 96 samples at the file resolution. A floating-point buffer integrates the image before display mapping where supported. Lite, Sport and Ultra save 16∶9 pictures at 1280 × 720, 1920 × 1080 and 2560 × 1440 respectively. The other four aspect ratios have similar pixel counts. The PNG stays on the player's device.

Run `CHANNEL=chrome QUALITY=sport node tools/coast/shutter.mjs` for orbit, metering, two downloads and a return to the original replay and live car. Set `BROWSER=webkit` or `BROWSER=firefox` to check other engines. `DEST` optionally names an output prefix for the PNG files.

### Seven over the Presidio

At the crest above the finish, look out over the water. Pause or stop the replay there and open **Race photos → Kite**. It follows the chosen driver’s station from 358 to 729 m. Use Position or drag to move around the airborne cat. If the exposure is long the camera stays put while the wind moves the fabric. Select Orbit to return to the car. This discovery is independent of the seven stops in Photo rally.

The [Presidio Kite Expo](https://presidio.gov/about/press/presidio-trust-and-highline-kites-partner-to-launch-new-presidio-kite-expo) brought creature kites to the waterfront. [Dan Leigh’s delta plans](https://www.deltakites.com/plan.html) informed the triangular keel and angled spars. The six deltas use the actual paint schemes in [club.mjs](../../coast/core/club.mjs). The sunset flight is fictional.

[Cloth](kites/cloth.mjs) rolls the original face, paws and cheek onto a 1536 × 1024 print. [Aircells](../../coast/world/aircells.mjs) builds the inflated sections, eight reinforcement patches and rainbow fleece. One draw selects 25,408, 6,480 or 1,652 triangles for the cat and its lines. A second carries all six deltas. This includes their streamers and the seven anchors at close range. Reflections and shadows use the same clock.

[Windline](../../coast/world/windline.mjs) estimates tension from the local airspeed, cloth weight and lift and drag areas. The sag of the 42 m line shortens its straight chord. Sample the previous twelve seconds of the course’s gust field to find the bearing. The tail uses parallel transport between adjacent sections, which keeps the ink bands facing the right way through the hook. These are visual approximations. Cord thickness is exaggerated for readability. The air and car simulations do not depend on the kite.

From the repository root, use `node tools/coast/kites/cloth.mjs` then `node tools/coast/compact.mjs` to rebuild the print. Run `node --test tests/softkite.test.mjs` for the geometry, tow points, flight lines and camera angles. `CHANNEL=chrome node tools/coast/fetchcheck.mjs` drives from the grid to the crest, downloads both orientations, checks focus and compares the exact seven poses after returning in replay. Set `TOUCH=1` for a simulated touch screen and `STILLS=/tmp/Fetch` to keep both PNGs.

## Lap cards

A clean Time Trial that fits the ten-minute input budget, including the grid, can produce a 1440 × 1800 PNG. At the flag choose Lap card. Select a spot on the lap to photograph and save the PNG. Under Events → Lap cards you can also make a new print from your current personal best. The graph shows speed by distance. The orange span includes the whole gravel connection. The dot on the map follows the photograph.

Give a friend the downloaded file directly. They can drop it on the title screen, the event list or Lap cards, or open the file from Lap cards. A screenshot, social media post or edited copy can lose the driving data. They can watch the lap or race it. The Visitor reference lives only in the current tab and never replaces a local best. The game renders the lap again under local lighting and in local units.

[Postcard](../../coast/core/postcard.mjs) appends one private ancillary chunk named `kiMi` before IEND, following the [PNG file format](https://www.w3.org/TR/png-3/). The payload ends with the final command at the finish. There is no identity, declared time, script or URL in the payload. On import, skip the picture, bound the file and chunk sizes, check the PNG checksums and command format, then simulate the run. A cut course, invalid lap, recovery command, incorrect physics revision or missing finish cannot become a target. This is a friendly challenge. It cannot establish who drove, which controller they used or whether a human drove the lap.

`CHANNEL=chrome OUTPUT=/tmp/lap.png node tools/coast/exchange.mjs` tests the full trip from live commands to the flag, two exports and an export from the local record. `BROWSER=webkit INPUT=/tmp/lap.png node tools/coast/exchange.mjs` uses the same card on another browser. The test opens a damaged file, loads the good one, watches its replay, opens the camera, returns to the card and runs the original inputs again next to Visitor. The trace checks position throughout the lap and the exact crossing time.

### Crosswind and overtaking

`node tools/coast/wind.mjs` measures shelter against the shipped terrain, buildings and tree crowns at 1,024 stations in three lanes. Each sample checks 17 directions upwind. Solid walls attenuate the wind more than foliage. The middle of Oscar Tunnel is calm. Rebuild after world changes and check the generated module with `--check`. The model approximates a single prevailing wind direction and does not simulate vortices around buildings.

The component of airspeed along each body axis includes the car's translation and rotation at the front and rear axles. [Brandt, sections 4.2–4.4](https://research.chalmers.se/publication/521674/file/521674_Fulltext.pdf#page=46) discusses transient gust response. [Howell and Panigrahi](https://saemobilus.sae.org/papers/aerodynamic-side-forces-passenger-cars-yaw-2016-01-1620) discuss the near-linear change in side force with small yaw angles. The two axle forces in `core/aero.mjs` let the leading end encounter the gust first. The nominal drag area of 0.862 m², downforce area of 0.69 m², lateral slope of 3.92 m² per radian and pressure centre are design estimates for this fictional body. Its wake is represented by the last 40 samples of rear bumper position, moving at 66% of the local wind velocity. Airspeed also affects cooling, airborne grit and sound.

Run `node tools/coast/crosswind.mjs` for a straight-line test and a tow test. At 162 km/h the car coasts into a 6 m/s crosswind 9 m down the straight with the wheel held centred. Displacement is 0.19 m at one second from the start and 0.96 m at two. In the second test a probe moves at the same speed as the leader 22 m behind. The strongest measured draft moves from the centre to about 1.5 m downwind. These are software measurements.

The traffic controller checks both the planned lane and the area swept as a car crosses it. It also looks back for an approaching car before changing lanes. `tests/traffic.test.mjs` includes the two grids where a three-car pass at the tunnel exit previously ended in contact. Real collisions remain enabled.

Run `node tools/coast/traffic.mjs 20 --first` to reproduce the first-lap test. Each output line is a run with one of 20 consecutive seeds starting at 770707. Six workers cover both grids at three skill levels. Omit `--first` to run the full three laps in Grand Prix. The program uses ordinary driving inputs on every car including the player's. The edge channel counts seconds when the car's centre is within 85 cm of the road edge or beyond it. Gains count rank increases, so a close back-and-forth may count more than once.

### Wind measurements

The Wind page in Lap data plots ambient wind resolved along and across the driver's axes. The third graph shows drag in solo play. In traffic it shows the percentage saving relative to the drag at the same airspeed and yaw in clean air. The last graph shows downforce. In metric mode velocities are in km/h and forces in newtons. The alternate units are mph and pounds-force. The 58-column CSV always uses metric units and includes both drag and saving as well as side force and yaw moment. Positive side force and yaw both point right.

## Rain

The asphalt, gravel and tire-trace sheets share one 2D array texture with a mip chain per layer. This keeps the opaque surface at 14 fragment samplers and two vertex samplers, within the renderer's 16-slot budget. The reflection pass reads the same asphalt layer. The two art tiers use the same arrangement. The browser warmup checks linked sampler counts.

Enable Rain on the title screen or on Events. The road setting travels with a race, its checkpoints and the replay. It can be combined with any sky. All five events support rain. Wet records and medals stay separate from dry ones. The garage reward accepts a medal on either surface for each of the nine sections. Free Drive never writes a record. The guide arrows and the brake prompt share one approach speed profile. It uses the steady storm, so a rewind or a car passing through a puddle cannot shift the warning. The coach and computer drivers use the same wet surface estimate with separate braking margins. The player still has to steer and accelerate.

Each Time Trial rival has an independent sheet. Challenge a PNG to use its recorded wet or dry road. The game measures the time by driving the commands again. A ghost cannot clear water for the player. A rolling Nine Lives start restores Kiki Dee’s own surface checkpoint and its runoff clock, including the state of the glass, wheels and tires before handover. `tests/practice.test.mjs` checks every start in both conditions. Use `CHANNEL=chrome WET=1 node tools/coast/exchange.mjs` for a wet card export and race.

### From the survey to the tire

Run `node tools/coast/runoff.mjs` after a change to the physical road or shelter. This regenerates `coast/core/catchment.mjs`. The tool approximates shallow flow across the measured crown, raised edges, gravel channels and shoulders. It uses 4,096 rows along the circuit and 64 transverse cells at three cells per metre. A 22 mm/h design storm runs for 600 seconds. The [TxDOT roughness table](https://www.txdot.gov/content/txdotoms/us/en/manuals/des/hyd/chapter-4--hydrology/section-11--time-of-concentration/manning-s-roughness-coefficient-values.html) informed the asphalt value. Sources exclude the tunnel and use the bridge deck’s curved footprint. A mass check compares input, discharge and storage before the final depth is quantized. One byte per cell represents `(byte / 50)²` mm. The base map wraps across the start of the ink.

[Sheet](../../coast/core/sheet.mjs) reads the map under each wheel. Passing tires remove part of that film. The deficit decays with elapsed simulation time. Checkpoints share unchanged 16-row pages and replace only the pages a tire touches. The solver samples depth before removal. The rear tires can run through a path their front tires have partly cleared, or miss that path when the car yaws.

[Wet grip](../../coast/core/wet.mjs) models the initial drop in adhesion, then reduces contact with speed and depth. Load, pressure, wear, the amount of water on the tread, polishing and paint affect the available force. A separate term adds rolling resistance. [FHWA’s wet pavement overview](https://highways.fhwa.dot.gov/safety/speed-management/state-practices-reduce-wet-weather-skidding-crashes/20-components-wet) discusses the roles of speed and texture. The car, relief times, material constants and lift curve are design estimates. There is no fluid solver inside the tire. The water model does not predict hydroplaning speeds for real vehicles.

The Rain graphs pair front and rear. Film, dampness and the fractional drop in lateral adhesion use the mean of the two wheels. Lift shows the larger value. The logger also stores all four encountered depths. The CSV exports water in millimetres regardless of the display units.

### From the tire to the picture and sound

[Reflections](../../coast/view/rain.mjs) combines that depth with finer variation from aggregate. Sport and Ultra trace in projected space into scene depth, with a sky fallback when the reflected object falls outside the picture. Lite uses a cheaper approximation. See [Lagarde’s material reference](https://seblagarde.wordpress.com/2013/01/03/water-drop-2b-dynamic-rain-and-its-effects/) and [McGuire’s discussion of projected tracing](https://casual-effects.blogspot.com/2014/08/screen-space-ray-tracing.html).

The tracer follows [McGuire and Mara’s dominant-axis approach](https://jcgt.org/published/0003/04/04/paper.pdf). Walk the first four pixels consecutively, then increase the stride to fit the remaining distance within 24 steps on Sport or 38 on Ultra. Refine the crossing with five bisections. Starting on the next pixel avoids the dither pattern that appeared on boards and railings with low camera angles.

During this pass the floating-point source stores road coverage in negative alpha. The car contributes positive alpha. Mixed pixels along a tire or barrier reduce the reflection. A second depth check accounts for one road hiding another. Its tolerance follows the tangent plane and pixel size to allow for multisampling. The indirect lighting pass removes negative values before temporal filtering. Lite and non-floating-point targets use hardware depth and skip the signed mask. `tools/coast/raincheck.mjs` verifies both paths, sharing of mesh buffers, and clearing the mask after Rain.

[Downpour](../../coast/view/shower.mjs) separates falling streaks from the spray produced by moving tires. The cockpit view looks through a tear-off stack. Visor deposits and runoff advance with the same simulation clock as the car. The [rain mixer](audio/rain.h) separates helmet and visor impacts from tire spray. The car can still displace road water under cover.

[The design storm](storm.mjs) supplies both runoff and the mixer. The offline build integrates a [Marshall–Palmer drop distribution](https://journals.ametsoc.org/view/journals/atot/16/2/1520-0426_1999_016_0216_aodfmw_2_0_co_2.xml) with an [exponential fall speed](https://journals.ametsoc.org/view/journals/atot/37/2/jtech-d-18-0026.1.xml). It scales the vertical water flux to 22 mm/h. Twelve diameter bands from 0.8 to 5 mm govern audible individual impacts. Multiply the density of each band by the volume passing the exposed helmet in a second to get the mean strike rate. Projected areas after shielding, resonance, decay and compression are sound design choices. Airspeed, lateral wind and the shelter map control the result at each ear.

### Checks

- `node tools/coast/sprinklers.mjs` compares launches, steering and stops on a flat pad. Each attempt begins on a fresh lane. The wet cases use the same depth encoding as the course.
- `WET=1 node tools/coast/traffic.mjs 20` runs the full wet fields. `CHANNEL=chrome node tools/coast/engines.mjs --prix --wet` compares a three-lap race across the simulator and the three test browsers.
- `CHANNEL=chrome node tools/coast/forecast.mjs` alternates road conditions during a ghost load and checks that the reference time, rolling launch and runoff history still match.
- `CHANNEL=chrome node tools/coast/raincheck.mjs` exercises the toggle, reflection pass, tires, glass and return to dry across graphics settings. Substitute the Playwright browser as in the startup checks.
- `CHANNEL=chrome WET=1 QUALITY=ultra SEAT=driver node tools/coast/endurance.mjs` drives the six-car Sprint with race items in real time using a virtual controller sampled on each animation frame. Omit `WET=1` for the dry keyboard test. The timing report distinguishes the interval between frames from the CPU time spent preparing each frame.
