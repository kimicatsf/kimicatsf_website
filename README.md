<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/kimi-primary-dark-1052.png">
    <img src="assets/kimi-primary-color-1052.png" width="360" alt="Kimi’s seafoam eyes, six freckles and hand-drawn name">
  </picture>
</p>

<p align="center">
  <a href="https://kimicatsf.com/"><strong>kimicatsf.com</strong></a> &nbsp; · &nbsp;
  <a href="https://www.instagram.com/kimicatsf/"><strong>@kimicatsf on Instagram</strong></a> &nbsp; · &nbsp;
  <a href="mailto:kimicatsf@gmail.com"><strong>Email Kimi</strong></a>
</p>

Kimi is a snow Bengal with six freckles, three on each side of his pink nose. Tap his [windowsill portrait](https://kimicatsf.com/) to make him purr.

## Explore

- [About Kimi](https://kimicatsf.com/about.html) is a family photo album with Kimi’s markings, his first game of fetch and the story behind 777. Tap his portrait to hear him purr, then try saying goodnight when you reach his bedtime story.
- [Kimi’s Pedigree](https://kimicatsf.com/pedigree.html) connects 820 cats across 29 generations. Meet his parents, Sunny and Kiki Dee, or follow both sides of his family back to [Kabuki of Millwood](https://kimicatsf.com/pedigree.html#trace=kabuki).
- [Favorite Products](https://kimicatsf.com/favorites.html) lets you explore Kimi’s room, watch him try his toys and compare his ratings with Vivi’s and Joe’s.
- [Kimi’s Grand Prix](https://kimicatsf.com/race.html) puts you behind the wheel of Kimi’s No. 77 Formula car in San Francisco. The asphalt follows his two dark cheek stripes. A gravel road follows the faint curl below his eye to close the lap. Use W to accelerate, S to brake and A or D to steer. Press Space to use a pickup or bat yarn back. On touchscreens, flick up from the throttle. You can also race with a controller. Turn items off from the item guide for a clean race.
- [Bengal Advice](https://kimicatsf.com/advice.html) shares how we chose a Bengal and the resources that helped us prepare for Kimi.

The [pedigree guide](PEDIGREE.md) explains how to read the family tree, check a source and edit the records. We used AI to help assemble the tree. It hasn’t been independently verified. Please [email Kimi](mailto:kimicatsf@gmail.com) with corrections.

## Preview and edit

Open [index.html](index.html) locally, or serve the repository root with `python3 -m http.server 8000 --bind 127.0.0.1` and visit [the preview](http://127.0.0.1:8000/). The site serves static HTML, CSS and JavaScript. Use the HTTP preview for the races. The ready-to-serve game files are checked in.

The Seafoam palette lives in [style.css](style.css). Kimi’s name uses deep Sable brown on Milk. The website keeps this warm, light background in either system theme. On GitHub’s dark backgrounds, the README logo keeps his seafoam eyes and switches the lettering to Milk. Local font licenses cover [DM Sans](assets/DMSans-OFL.txt) and [Fraunces](assets/Fraunces-OFL.txt).

[site.js](site.js) handles the portrait purr. [about.js](about.js) adds the photo viewer and goodnight interaction to [About Kimi](about.html). The [Grand Prix guide](coast/README.md) covers driving, lap cards and the route. The game uses WebGL 2 and saves records in the visitor’s browser. After changing its code or assets, refresh the two files in `coast/site` and the references in `race.html` with [the studio tools](tools/coast/README.md).

Settings → About links to [Kimi Grand Prix](race-arcade.html) and the [2D classic](race-classic.html). Each has separate records. Older Grand Prix challenge links still open their original race. See the [Grand Prix guide](gp/README.md) for the arcade controls and offline build. Check the menu and game on a phone and a laptop before publishing.

The fetch GIF loops automatically on About Kimi. Visitors who prefer reduced motion see the still photo. The podium photo of Kimi Antonelli with Max Verstappen and Lewis Hamilton comes from the [Mercedes-AMG PETRONAS F1 Team’s Mexico City gallery](https://www.mercedesamgf1.com/news/in-pictures-the-best-images-from-mexico-city-2026) (M647491).

### Favorite Products

[favorites.html](favorites.html) holds six room sections with photos, ratings and links. [favorites.js](favorites.js) turns them into an interactive room with a thumbnail strip and a searchable catalog. Each section also works with JavaScript disabled. Only Playtime plays Kimi’s purr.

Give each product a unique ID. Keep its category and room area separate so a travel cooler can appear under Travel while staying in the Food category. To add a refill or spare part, follow the Da Bird wand and its feather refills or the Zeppelin carrier and its bed. Set the accessory’s `data-parent` to the main product’s ID, use the same `data-zone` on both, and add a link in each direction. Keep the section counts and the structured list in sync. Give photos useful alt text. For clips, put the URL of a looping GIF in the photo container’s `data-clip` attribute. The GIF plays automatically while the selected product is in view. Thumbnails and visitors who prefer reduced motion get the still photo. See [photo credits](assets/products/credits.txt) for the media sources.

## Publishing

GitHub Pages serves the root of `main`. Keep [CNAME](CNAME) in the root so updates retain the custom domain. Both [www.kimicatsf.com](https://www.kimicatsf.com/) and [kimicatsf.github.io](https://kimicatsf.github.io/) redirect to [kimicatsf.com](https://kimicatsf.com/).
