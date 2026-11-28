# OpenSign3D

Zero-install browser PWA for designing **3D printed channel letters**, **LED neon signs**, and **laser/CNC panel cutouts** — type your text, pick a fabrication target, and export fabrication-ready files. 100% client-side: no backend, no build step, no accounts. Works offline after the first visit.

**Live demo:** once this repo is pushed to GitHub with Pages enabled, it deploys automatically via `.github/workflows/deploy-pages.yml`.

## Run it locally

Any static file server works:

```bash
cd opensign3d
python3 -m http.server 8080
# open http://localhost:8080
```

Or just open `index.html` from a local server of your choice (a server is needed for the service worker and ES modules — `file://` will not work).

## What it does

**Fabrication targets** (switchable at any time):

1. **3D Printer** — hollow channel shells, snap-fit back bases, and front diffusers for FDM/resin printing.
2. **Laser / CNC Panel Cutter** — flat sheet cutouts (acrylic, PVC, ACM) with a 2D shelf-packed nesting layout on your sheet size.
3. **Hybrid** — 3D-printed channel walls with DXF/SVG laser-cut acrylic fronts.

**Beginner mode (default):** size presets (Desk 80 mm / Wall 150 mm / Shop 250 mm), one depth slider, one-click export.
**Expert mode:** wall thickness (1.2–6.0 mm), base/face plate thickness, snap-fit tolerance gap (0.0–0.6 mm), letter spacing, per-part filament colours, grid/axes toggles, per-part STL/DXF/SVG exports. Sheet nesting (with its live layout preview and sheet-terms BOM) appears whenever the Laser / CNC or Hybrid target is selected, in either mode; the Laser target also defaults the export format to DXF. All colour controls open a popover editor (hue/saturation/lightness sliders, hex field, presets) that stays inside the viewport.

**Studio:** Dark Studio / Light Daylight / CAD Blueprint themes, viewport background swatches + custom colour, camera POV presets (Iso, Front, Back, Top, Side) with full orbit controls, Z exploded view, per-part visibility, live LED colour + glow preview, and a live BOM estimate (filament grams, LED strip metres, 12 V PSU wattage).

**Imports:** `.SVG` and `.DXF` artwork (converted to sign outlines), `.3MF` / `.STL` meshes, `.STEP`/`.STP` via the occt-import-js WASM kernel (lazy-loaded, needs network the first time), and custom `.TTF` / `.OTF` / `.WOFF` fonts via opentype.js. The bundled default font is Helvetiker Bold (three.js), loaded from CDN. A bundled library of eight heavy display fonts (Anton, Archivo Black, Bungee, Alfa Slab One, Lilita One, Luckiest Guy, Passion One Black, Righteous) ships in `fonts/` for sign work — see `FONTS.md` for licenses.

**Exports:**

| Format | Contents |
|---|---|
| `.3MF` (recommended) | Vendor-neutral package with separate named objects (`Channel_Shell`, `Back_Base`, `Diffuser_Face`) and `<basematerials>` RGB colours. Not tied to any printer brand or slicer profile. |
| `.STL` | Binary, per part. **Geometry only** — the app warns in the UI that STL cannot store colours or part names. |
| `.DXF` | R12 minimal DXF with closed `POLYLINE` outlines (nested layout for laser/hybrid). 2D only: no Z-depth, no materials. |
| `.SVG` | Same outlines as vector paths, sized in mm. |
| `.STEP` | AP214 faceted B-Rep (experimental — one planar face per triangle). |
| `.ZIP` | Full fabrication package: 3MF + per-part STLs + DXF + SVG + `BOM.txt`. |

## How the geometry works (v1)

Text is laid out per glyph (opentype.js for uploaded fonts, three.js FontLoader for the bundled font). Each glyph outline becomes:

- a **back base** — the solid outline extruded to base thickness;
- a **channel shell** — a wall ring (outer contour minus an inward offset) extruded to channel depth, plus a ring around every letter counter, so the channel is genuinely hollow and open at the front;
- a **diffuser face** — the outline shrunk by the snap-fit tolerance gap, set into the channel front.

Offsets use miter-joined polygon offsetting implemented in `js/geometry.js`.

## Known limitations

- **No CSG kernel yet.** Hollowing is done with 2D contour offsets, not true 3D booleans. Very thin strokes, sharp serifs, or large wall-thickness values can produce self-intersecting offsets; the app falls back to a solid wall block when a contour cannot be hollowed. The planned upgrade is **manifold-3d (WASM)** for boolean-guaranteed watertight solids — see `docs/AGENT_PROMPT.md`.
- **STEP export is faceted** (flat triangles as planar faces), not analytic surfaces. STEP import is solid (OpenCascade via occt-import-js).
- **DXF import** reads `LWPOLYLINE` / `POLYLINE` contours only (no splines/arcs yet); SVG import samples curves into polylines.
- Single-line text only; multi-line layout is on the roadmap.
- BOM figures are estimates (bounding volumes via mesh volume, one LED run per letter outline) — weigh a test print before ordering materials.
- First visit needs network for CDN libraries and the bundled font; after that, the service worker caches everything for offline use (STEP import still needs network the first time it is used).

## Roadmap

- manifold-3d WASM boolean kernel (watertight shells, true unions for multi-letter words)
- clipper2-js contour offsetting (robust self-intersection handling)
- Analytic STEP export via a full OpenCascade writer
- Multi-line text, neon-tube mode (single-stroke centreline → tube geometry), mounting-hole patterns, LED segment planner
- Arc/spline support in DXF import

## Project layout

```
index.html                  app shell + UI
css/style.css               themes and layout
js/app.js                   studio UI, three.js viewport, state
js/geometry.js              outlines, offsets, part construction, BOM, nesting
js/io.js                    importers and exporters (3MF/STL/DXF/SVG/STEP/ZIP)
manifest.webmanifest        PWA manifest
sw.js                       cache-first service worker
icons/                      PWA icon (SVG)
docs/AGENT_PROMPT.md        architecture notes + standing maintenance instructions
mcp/opensign3d-mcp.js       small Node MCP server (design JSON + BOM estimates)
.github/workflows/          GitHub Pages deployment
```

## MCP server

`mcp/opensign3d-mcp.js` is a dependency-free Node MCP server (stdio, JSON-RPC) exposing `generate_sign_design`, `estimate_bom`, and `list_export_formats` tools:

```bash
node mcp/opensign3d-mcp.js
```

## License

MIT — see `LICENSE`. Bundled fonts are under their own licenses — see `FONTS.md`.
