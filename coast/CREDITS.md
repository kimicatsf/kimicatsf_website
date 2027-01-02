# Kimi’s Grand Prix

The No. 77 Formula car and the course are original work for this site. The [cheek](../assets/kimi-cheek-tile.svg), the [two sevens](../assets/kimi-single-seater.svg), [face](../assets/kimi-small-color.svg) and [wordmark](../assets/kimi-primary-color.svg) come from Kimi’s artwork. The family entries follow the [pedigree](../pedigree-data.js). The two sevens on Kimi’s car come from his July 7 birthday. The other race numbers and the car specifications are fictional.

The menus use Kimi’s [compact signature](../assets/kimi-compact-dark.svg), [small-screen wordmark](../assets/kimi-wordmark-dark.svg), [77 badge](../assets/kimi-77.svg), [two paws](../assets/kimi-paws.svg) and [ink icons](ui/identity.mjs) from the Seafoam Edition 2.0 identity kit. The countdown follows the two-row grid lights in the kit’s Racing artwork.

The Photo rally postcards pair the driver’s own prints with seven photographs from @kimicatsf on this site. See [the bag](../assets/bag-540.webp), [sunshine](../assets/about/sunshine.webp), [eyes](../assets/about/eyes.webp), [the rainbow toy](../assets/products/cat-dancer-kimi.webp), [goodnight](../assets/about/goodnight.webp), [the window](../assets/profile-600.webp) and [paws](../assets/about/paws.webp). Each stamp features a color icon from the same kit. The poster uses the [cheek repeat](../assets/kimi-cheek-tile.svg) and [Kimi on the sill](../assets/kimi-on-the-sill.svg).

The crowd, cable car crews, and the porcelain kitten in the cockpit use the curves of the eyes, nose and freckles in the [primary artwork](../assets/kimi-primary-color.svg). The two forelegs on *One Shelf* carry the separate markings in the [paw illustration](../assets/kimi-icon-paws.svg). The [profile photograph](../assets/about/tattoo.webp) shows the faint return used to complete the track. The car, drivers and scenery are original models.

Kimi on the garage workbench is an original [jointed model](../tools/coast/kitten/bake.py) with a painted Snow Bengal coat. The model follows his photographs and the Seafoam guide’s face studies. The eyes keep two reflections each and a flat Seafoam iris. His attention turns ears first, drawing on [observations of feline ear movements](https://pubmed.ncbi.nlm.nih.gov/9592101/). His slow blink draws on [Humphrey and colleagues](https://www.nature.com/articles/s41598-020-73426-0). The reaction game, times and result poses are fictional.

The mirrored visor uses a custom four-layer coating. Its offline colour calculation draws on [Byrnes’ notes on thin films](https://arxiv.org/abs/1603.02720), the [CIE observer approximation by Wyman, Sloan and Shirley](https://jcgt.org/published/0002/02/01/) and [Belcour and Barla’s work on iridescence](https://belcour.github.io/blog/slides/2017-brdf-thin-film/slides.html).

## Software and lettering

- [Three.js](https://threejs.org/) r188, [MIT](vendor/THREE-LICENSE.txt)
- [Mediabunny](https://mediabunny.dev/) 1.66.8 by Vanilagy and contributors, [Mozilla Public License 2.0](vendor/MEDIABUNNY-LICENSE.txt). The [original source files](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz) are bundled without source edits for optional replay export.
- [Zstandard](https://facebook.github.io/zstd/), [BSD](vendor/ZSTD-LICENSE.txt), via the WebAssembly decoder included with Three.js
- [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.3, [MIT](vendor/MESHOPT-LICENSE.txt)
- [DM Sans](../assets/DMSans-OFL.txt) and [Fraunces](../assets/Fraunces-OFL.txt), SIL Open Font License

## Light and surfaces

[Poly Haven](https://polyhaven.com/license) releases these environment photographs and surface scans under CC0. The game uses converted maps, with colour, fine detail and roughness recombined by the renderer.

| Source | Artist | Use |
| --- | --- | --- |
| [Table Mountain 1, Pure Sky](https://polyhaven.com/a/table_mountain_1_puresky) | Greg Zaal and Jarod Guest | Morning radiance above the horizon |
| [Kloofendal 48d Partly Cloudy, Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) | Greg Zaal and Jarod Guest | Daylight radiance and cloud transmission |
| [Asphalt 04](https://polyhaven.com/a/asphalt_04) | Sergej Majboroda and Jenelle van Heerden | Tarmac |
| [Gravel Road](https://polyhaven.com/a/gravel_road) | Amal Kumar | The link between the stripes |
| [Stony Dirt Path](https://polyhaven.com/a/stony_dirt_path) | eye-candy.xyz | Loose shoulder |
| [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01) and [Dirt Aerial 03](https://polyhaven.com/a/dirt_aerial_03) | Rob Tuytel | Rubber, dust and weathering |
| [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi and Rico Cilliers | Wet cliff rock and stratification |
| [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) and [Dirt Aerial 02](https://polyhaven.com/a/dirt_aerial_02) | Rob Tuytel | Exposed soil and rock |
| [Grass Ground](https://polyhaven.com/a/grass_ground) and [Withered Grass](https://polyhaven.com/a/withered_grass) | Charlotte Baglioni | Coastal hills and dry grass |
| [Concrete Layers 02](https://polyhaven.com/a/concrete_layers_02), [Metal Plate 02](https://polyhaven.com/a/metal_plate_02), [Red Bricks 04](https://polyhaven.com/a/red_bricks_04) and [Roof Slates 02](https://polyhaven.com/a/roof_slates_02) | Rob Tuytel | Architectural finishes |
| [Weathered Plank Siding](https://polyhaven.com/a/weathered_plank_siding) | Dimitrios Savva | Timber |
| [Worn Corrugated Iron](https://polyhaven.com/a/worn_corrugated_iron) | Dimitrios Savva and Jenelle van Heerden | Sheet metal |
| [White Stucco](https://polyhaven.com/a/white_stucco) and [Rusty Painted Metal](https://polyhaven.com/a/rusty_painted_metal) | Amal Kumar | Plaster and oxidised metal |
| [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Rob Tuytel | Monterey cypress bark |
| [Bark Bluegum](https://polyhaven.com/a/bark_bluegum) and [Pine Bark](https://polyhaven.com/a/pine_bark) | Dimitrios Savva | Eucalyptus and pine bark |
| [Palm Tree Bark](https://polyhaven.com/a/palm_tree_bark) | Dimitrios Savva and Rico Cilliers | Palms along the waterfront |
| [Rock Face 01](https://polyhaven.com/a/rock_face_01) | Dario Barresi | Layered hillsides |
| [Rock Face 02](https://polyhaven.com/a/rock_face_02) | Dario Barresi and Rico Cilliers | Bedding planes |
| [Boulder 01](https://polyhaven.com/a/boulder_01) | Rico Cilliers | Talus and sea stacks |
| [Coastal Cliff 02](https://polyhaven.com/a/coastal_cliff_02) | Rob Tuytel | Road cuts |
| [Coast Land Rocks 02](https://polyhaven.com/a/coast_land_rocks_02) | Rob Tuytel and Rico Cilliers | Intertidal shelves |
| [Namaqualand Boulder 06](https://polyhaven.com/a/namaqualand_boulder_06) | Greg Zaal and Jenelle van Heerden | Weathered rocks |

## Bay landmarks

The bridge uses the Golden Gate district’s [published dimensions](https://www.goldengate.org/bridge/history-research/statistics-data/design-construction-stats/) and [Art Deco details](https://www.goldengate.org/bridge/history-research/bridge-features/color-art-deco-styling/) as references. The approach passes a smaller interpretation of [Fort Point](https://www.nps.gov/fopo/learn/historyculture/index.htm). The coastline, roads, sightlines and arrangement of neighbourhoods are fictional.

The [Presidio Kite Expo](https://presidio.gov/about/press/presidio-trust-and-highline-kites-partner-to-launch-new-presidio-kite-expo) inspired a midsummer flight above the bay. Six small deltas borrow the six car finishes. The seventh uses Kimi’s own face, cheek curves and paw markings. The rainbow chaser at the end of his bridle comes from [his toy](../assets/products/cat-dancer-kimi.webp). All seven designs are original.

## Sound

The engine follows crank speed, boost and individual exhaust pulses. Its quieter texture comes from [Kimi’s purr](../assets/kimi-purr.mp3). The transmission, tires, debris, collisions, wind, rain, breakers, signals, horns and bells use original real-time synthesis. The [garage toy](pit/rattle.mjs) uses synthetic foil, a rolling sound and the resonances of the case. Two short effects in `ambience.bin` use edited crowd and gull sounds made for this track with OpenAI Sound.

The [Golden Gate Bridge District](https://www.goldengate.org/bridge/history-research/bridge-features/foghorns-beacons/) gives the locations and the separate timing patterns for the south tower and midspan horns. The horn pitches approximate [local descriptions](https://www.sfgate.com/news/article/Are-you-shore-3075838.php). The [SFMTA account of the cable car bells](https://www.sfmta.com/blog/bells-behind-cable-car-bell-ringing-contest) describes the grip operator’s brass warning bell.
