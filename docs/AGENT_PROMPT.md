# OpenSign3D — Agent / Maintainer Prompt

This document is the standing brief for any AI agent or developer maintaining OpenSign3D. Keep it updated as the architecture evolves.

## Mission

OpenSign3D is a zero-install, 100% client-side browser PWA for designing 3D printed channel letters, LED neon signs, and laser/CNC panel cutouts. A user with zero CAD experience should be able to type text and export fabrication-ready files in under a minute; a fabrication pro should find real tolerances, real formats, and honest warnings.

## Non-negotiables

1. **Zero backend, zero build step.** Plain HTML/CSS/JS, ES modules, CDN libraries pinned to exact versions, cache-first service worker for offline use. Never introduce a bundler, a server component, or an account system.
2. **Honest format behaviour.** STL must always carry the "geometry only, no colours" warning. 2D exports (DXF/SVG) must always carry the "no Z-depth, no materials" notice. 3MF is the recommended colour format and must stay vendor-neutral (named objects + `<basematerials>`, no slicer-specific metadata).
3. **Fabrication correctness over visual tricks.** Dimensions in millimetres everywhere. The shell must be genuinely hollow; the diffuser must respect the snap-fit tolerance gap; the BOM must be labelled an estimate.
4. **Beginner mode stays simple.** New controls go to Expert mode unless they are essential to the type → export path.

## Architecture (v1)

- `index.html` — UI shell; loads three.js via import map, opentype.js and JSZip as classic scripts.
- `js/app.js` — studio state, three.js scene (model space: XY = sign face, +Z = depth), UI wiring, PWA install prompt.
- `js/geometry.js` — contour classification (containment parity), miter polygon offsetting, per-glyph layout adapters (opentype.js + three.js FontLoader), part construction (back base / wall ring shell / diffuser), mesh-volume BOM, shelf nesting.
- `js/io.js` — importers (SVG sampling via SVGGeometryElement, minimal DXF contour reader, STLLoader, 3MF unzip+XML parse, STEP via occt-import-js lazy WASM) and exporters (3MF writer with basematerials, binary STL via STLExporter, R12-style DXF with LWPOLYLINE, SVG paths, faceted AP214 STEP writer, ZIP package via JSZip).
- `sw.js` — cache-first: app shell precached, CDN assets precached best-effort and runtime-cached.
- `mcp/opensign3d-mcp.js` — dependency-free Node MCP server (stdio JSON-RPC) for design JSON + BOM estimates.

## Standing instruction: evaluate newer browser CAD libraries

On every significant maintenance pass, evaluate whether newer open-source browser libraries should replace or augment the v1 kernels, while keeping zero-install browser execution intact:

- **manifold-3d (WASM)** — boolean-guaranteed watertight solids. This is the planned replacement for offset-based hollowing: true CSG (outer solid minus inner solid) for shells, unions across overlapping glyph parts, and guaranteed-manifold exports. Highest-priority upgrade.
- **clipper2-js** — robust 2D polygon offsetting and boolean ops with self-intersection handling; would replace the hand-rolled miter offset in `js/geometry.js`.
- **OpenCascade (occt-import-js / opencascade.js)** — a full B-Rep STEP writer would replace the faceted STEP export with analytic solids; weigh the WASM payload size against the offline/PWA budget before adopting.
- **three.js** — track releases; keep the import map pinned and bump deliberately, checking ExtrudeGeometry / STLExporter API changes.

When upgrading a kernel: keep the old path behind the same function signatures where possible, re-run the export round-trip checks (3MF re-import, STL header/triangle sanity, DXF/SVG outline counts), and update this file plus the README limitations section in the same commit.

## UX principles

- Fabrication target selector (3D Printer / Laser-CNC / Hybrid) is always visible and switchable mid-design; switching must never lose the design.
- Camera POV presets, exploded view, part visibility, and LED preview are inspection tools — they must never mutate the exported geometry (exploded offsets are view-only).
- Mobile: touch orbit/pinch works via OrbitControls; the control panel stacks below the viewport; tap targets ≥ 38 px.

## Repository discovery rule (before creating anything)

If asked to (re)build this project: first check whether `opensign3d` already exists on the authenticated GitHub account. If it exists, inspect and audit it, then ask the user whether to maintain it or start a `opensign3d-v2`. Never overwrite an existing repo blindly.
