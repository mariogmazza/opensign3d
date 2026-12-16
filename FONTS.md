# Bundled fonts — licenses & attribution

OpenSign3D ships the following fonts in `fonts/` so users can build signs
without importing their own. All are redistributable in an open-source
project under the license noted. They were obtained from the Google Fonts
repository (https://github.com/google/fonts), which is also the canonical
source for each license text.

| Font file | Family | Designer / foundry | License |
|---|---|---|---|
| Anton-Regular.ttf | Anton | Vernon Adams | [SIL Open Font License 1.1](fonts/licenses/anton-OFL.txt) |
| ArchivoBlack-Regular.ttf | Archivo Black | Omnibus-Type | [SIL Open Font License 1.1](fonts/licenses/archivoblack-OFL.txt) |
| Bungee-Regular.ttf | Bungee | David Jonathan Ross | [SIL Open Font License 1.1](fonts/licenses/bungee-OFL.txt) |
| AlfaSlabOne-Regular.ttf | Alfa Slab One | JM Solé | [SIL Open Font License 1.1](fonts/licenses/alfaslabone-OFL.txt) |
| LilitaOne-Regular.ttf | Lilita One | Juan Pablo del Peral | [SIL Open Font License 1.1](fonts/licenses/lilitaone-OFL.txt) |
| LuckiestGuy-Regular.ttf | Luckiest Guy | Astigmatic | [Apache License 2.0](fonts/licenses/luckiestguy-LICENSE.txt) |
| PassionOne-Black.ttf | Passion One | Fontstage | [SIL Open Font License 1.1](fonts/licenses/passionone-OFL.txt) |
| Righteous-Regular.ttf | Righteous | Astigmatic | [SIL Open Font License 1.1](fonts/licenses/righteous-OFL.txt) |

The bundled Helvetiker Bold (typeface.json) is loaded from the three.js
examples at runtime and is covered by the three.js MIT license.

The eight original font families now include their copyright/license files from the pinned Google Fonts catalog revision below. The original bundled binaries were not altered.

License texts:
- SIL Open Font License 1.1 — https://openfontlicense.org/open-font-license-official-text/
- Apache License 2.0 — https://www.apache.org/licenses/LICENSE-2.0

The fonts are loaded lazily (parsed with opentype.js through the same
pipeline as user-uploaded fonts) and precached by the service worker, so
they also work offline after the first visit.

## Expanded offline collection

The following unmodified TrueType binaries and their original copyright/license files are committed under `fonts/` and `fonts/licenses/`. Each source was fetched at Google Fonts revision `99c71a05dd6b9e1224bd42d3ecef52ad91f72f65`, and its Git blob hash was verified before committing.

| Font | License |
|---|---|
| Poppins Bold (`Poppins-Bold.ttf`) | [SIL OFL 1.1](fonts/licenses/poppins-OFL.txt) |
| Bebas Neue (`BebasNeue-Regular.ttf`) | [SIL OFL 1.1](fonts/licenses/bebasneue-OFL.txt) |
| Pacifico (`Pacifico-Regular.ttf`) | [SIL OFL 1.1](fonts/licenses/pacifico-OFL.txt) |
| Audiowide (`Audiowide-Regular.ttf`) | [SIL OFL 1.1](fonts/licenses/audiowide-OFL.txt) |
| Abril Fatface (`AbrilFatface-Regular.ttf`) | [SIL OFL 1.1](fonts/licenses/abrilfatface-OFL.txt) |
| Black Ops One (`BlackOpsOne-Regular.ttf`) | [SIL OFL 1.1](fonts/licenses/blackopsone-OFL.txt) |
| Barlow Black (`Barlow-Black.ttf`) | [SIL OFL 1.1](fonts/licenses/barlow-OFL.txt) |
| Great Vibes (`GreatVibes-Regular.ttf`) | [SIL OFL 1.1](fonts/licenses/greatvibes-OFL.txt) |
| DM Serif Display (`DMSerifDisplay-Regular.ttf`) | [SIL OFL 1.1](fonts/licenses/dmserifdisplay-OFL.txt) |

## On-demand catalog

`fonts/catalog.json` indexes TrueType files from the pinned Google Fonts OFL, Apache and UFL directories, requiring a corresponding family license file and a maximum 5 MB per font. Each entry identifies the exact upstream file and license path. Fonts outside the offline collection are fetched only when selected; the library does not redistribute all their binaries. License and copyright notices can be opened directly from the selected font. Variable fonts are rendered at the default instance only; advanced variable axes and complex script shaping are not supported by the current geometry engine. User-supplied fonts remain in browser-local IndexedDB; users are responsible for their own font license.
