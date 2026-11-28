# Bundled fonts — licenses & attribution

OpenSign3D ships the following fonts in `fonts/` so users can build signs
without importing their own. All are redistributable in an open-source
project under the license noted. They were obtained from the Google Fonts
repository (https://github.com/google/fonts), which is also the canonical
source for each license text.

| Font file | Family | Designer / foundry | License |
|---|---|---|---|
| Anton-Regular.ttf | Anton | Vernon Adams | SIL Open Font License 1.1 |
| ArchivoBlack-Regular.ttf | Archivo Black | Omnibus-Type | SIL Open Font License 1.1 |
| Bungee-Regular.ttf | Bungee | David Jonathan Ross | SIL Open Font License 1.1 |
| AlfaSlabOne-Regular.ttf | Alfa Slab One | JM Solé | SIL Open Font License 1.1 |
| LilitaOne-Regular.ttf | Lilita One | Juan Pablo del Peral | SIL Open Font License 1.1 |
| LuckiestGuy-Regular.ttf | Luckiest Guy | Astigmatic | Apache License 2.0 |
| PassionOne-Black.ttf | Passion One | Fontstage | SIL Open Font License 1.1 |
| Righteous-Regular.ttf | Righteous | Astigmatic | SIL Open Font License 1.1 |

The bundled Helvetiker Bold (typeface.json) is loaded from the three.js
examples at runtime and is covered by the three.js MIT license.

License texts:
- SIL Open Font License 1.1 — https://openfontlicense.org/open-font-license-official-text/
- Apache License 2.0 — https://www.apache.org/licenses/LICENSE-2.0

The fonts are loaded lazily (parsed with opentype.js through the same
pipeline as user-uploaded fonts) and precached by the service worker, so
they also work offline after the first visit.
