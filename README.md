# OpenSign3D

Browser-based studio for 3D-printed channel and solid letters, LED signs and laser/CNC cutouts. No account, server or build step required.

## Install and use (no development tools)

The [published release candidate](https://github.com/mariogmazza/opensign3d/releases/tag/v0.13.0-rc.1) provides a static-host deployment ZIP with checksum. Open the [live OpenSign3D release candidate](https://mariogmazza.github.io/opensign3d/) to use or install it. The built offline-capable PWA is now deployed via GitHub Actions; this is a public preview, not yet a stable release. The public distribution is the **built static HTTPS PWA**, not the unbuilt repository or a local server. The welcome screen runs without WebGL and offers **Install OpenSign3D** when the browser supplies an install prompt, or **How to install** with platform-specific steps.

- **Windows:** open the hosted app in Chrome or Edge, choose Install from the launcher or browser menu. It opens in a standalone window and can be launched from the Start menu. No separately installed Python, Node, Git, Docker or local server is needed.
- **Mac:** use Safari → File → Add to Dock on macOS Sonoma or later, or Chrome’s Install command.
- **iPhone/iPad:** open in Safari → Share → Add to Home Screen; enable Open as Web App if offered.
- **Android:** Chrome → Install app / Add to Home screen.

Keep the launcher open until it reports **Offline app ready**. The release includes the editor libraries, bundled fonts and the STEP/Boolean WASM kernels; catalog fonts not yet cached still need internet. First installation needs internet, and browser storage can be evicted. The app runs locally in your browser; save editable .os3d files for portable backups. If an update is waiting, save your work and close all OpenSign3D app windows/tabs before reopening. Failed updates leave the previous cache active.

This is a release candidate until the [release checklist](docs/RELEASE.md) is completed on a clean Windows machine. No signed installer or Store submission is claimed. The browser installation is the no-cost Windows installation option.

### Developer build and local QA only

For maintainers (not app users):

```sh
git clone https://github.com/mariogmazza/opensign3d.git
cd opensign3d
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
npx playwright install chromium
npm run test:browser
npm run release:prepare
```

The built dist directory is the deployable app. Serve it on any HTTPS static host (root or subdirectory), or run a development-only local server such as `python -m http.server 8080 --directory dist`. Do not open index.html directly from disk. GitHub Actions produces versioned static ZIPs with checksums after all tests pass and publishes the authorized 0.13.0-rc.1 GitHub prerelease once after main CI succeeds. The separate manual Pages preview workflow requires Pages configured to use GitHub Actions. See [release instructions](docs/RELEASE.md).

## Stability and recovery

The startup screen does not initialize WebGL. Download a saved text project without starting the 3D editor. Start fresh backs up the last draft locally; Resume loads it explicitly. If Windows itself crashes or freezes, do not keep reopening the 3D preview; investigate the system crash first. Pause preview stops graphics rendering until the page is closed or reloaded. The preview uses on-demand rendering at up to 30 FPS, a bounded drawing buffer and conservative GPU settings. The mesh preview accepts at most 250,000 triangles or 128 parts; simplify detailed files first. These limits reduce load but cannot guarantee protection against driver or hardware faults.

## Letter pop-up

Tap or click a letter and a small bar appears beside it: **Move**, **Resize** and **Rotate** switch the drag tool, **Faces** opens a panel for that letter, **Copy** makes a separate 3D copy (Standard and Pro), and **More** folds the full letter settings away or back. In **Faces**, set the front cover, letter walls and back plate to Show, See-through or Hide, one at a time or for the whole letter, to look inside. This is view only: exports, print pieces and saved projects are unchanged. **Show every letter again** puts everything back. Press Escape to close the panel, then again to let go of the letter.

## Guided design

Choose **Start guided design** on the welcome screen, or **Guide** in the workspace. Follow Artwork → Size → Method → Style → Review → Export. Each step shows a live readiness check, a short contextual tip and a button that opens the relevant controls. Review steps explicitly with Next; invalid or updating steps cannot be marked reviewed. Warnings can be acknowledged without being treated as certification. Changing the design invalidates affected reviewed steps. Hide or restart the guide at any time without changing the project. The guide is optional and does not replace the normal editor.

The review checks dimensions, advisory printer fit, sheet overflow, contour fallbacks and format compatibility. It does not validate electrical design, manifoldness of every mesh, machine setup or slicing; inspect exported geometry in your slicer or CAM software.

## Design and print

1. Type text or import artwork; choose a font and set dimensions in millimetres.
2. Choose 3D Printer, Laser/CNC or Hybrid. Switch on Expert for fabrication tolerances.
3. Select a letter in the viewport or Layers & Letters. Adjust scale, position and solid/hollow mode. Use **Move**, **Resize**, and **Rotate** directly on the workplane, or drag the selected letter's floating handles. The compact inspector provides exact X/Y, scale and angle values. Set Snap to 1, 5 or 10 mm, or Off. Direct dragging requires natural sign width and an assembled, uncut view.
4. Inspect with exploded, cut and slice previews. Set your printer bed dimensions under Export for advisory per-part fit and geometry fallback warnings.
5. Export 3MF for separate coloured parts, STL for geometry, or the fabrication ZIP. Open the result in your slicer and check dimensions, manifoldness, fit, orientation and materials before printing.

**OrcaSlicer colours:** Standard 3MF remains the default and keeps posed assemblies together. For separate parts, choose **.3MF — colour groups for OrcaSlicer**. Open it as a model using your own printer profile; make sure your profile has the filament slots you want, and check or reassign each named part before slicing; Orca may display different colour swatches. It never sets bed size, filament type, or print settings. If your slicer does not use its colour groups, choose Standard 3MF or the per-colour STL ZIP and assign materials manually.

**Oversized 3D-printed signs:** Select your machine (or enter Custom dimensions) in **Size**, then open **Make → Print a big sign in pieces**. Choose separate letters, or let the planner also cut letters that cannot fit. It can turn pieces 90° and leaves 3 mm at each XY edge. The preview shows suggested vertical or horizontal cuts. Download the ZIP for numbered letter folders, one 3MF per printable component, and an assembly map. Open one file at a time in your slicer; check blocked areas, any brim, and filament assignments. Where enough backing exists, optional 2 mm glue-on bridges are hidden behind the seam. They add rear clearance and are not structural mounts. Dry-fit before gluing; the front seam may still need finishing. The planner does not change the editable project, cut objects or laser designs, or guarantee a physical fit.

**Adjust your cuts:** In **Make**, choose **Place my own cuts**, select a letter and add a line. Drag the numbered start/end points or enter their X/Y coordinates and angle. A cut must cross the whole piece it targets; it can end at a seam cut earlier. An edited letter uses exactly the entered cuts; other oversized letters can still be split automatically. After running the automatic planner, **Adjust these cuts** lets you start from a suggested layout. Choose a **glue-on back bridge**, **recessed glue key**, or **no printed connector** for each cut. Limited backing means no connector is generated; the app reports that instead of substituting a different joint. A flush key uses a 1.3 mm key in a 1.5 mm blind recess and nominal 0.3 mm side clearance. Dry-fit before gluing. Snap and dovetail joints remain guide suggestions rather than built-in modes. Draft cuts are for this print kit and reset when the design geometry changes.

**Front covers and native joinery:** In Make, **Front seams** can match the shell, keep the diffuser whole when it fits and suggest staggered cuts otherwise, or let you draw independent front cuts. Blue dots mark separate front cuts; red dashes mark body cuts. If no staggered layout passes the plate check, the app clearly flags its automatic fallback. Toggle **visible face on build plate** if that finish suits your material and bed. Thick solid letters can use an integrated rectangular plug/socket or a separate round alignment pin in blind holes. The planner leaves the front unmodified and omits joins that do not have enough material. Swap a cut’s endpoints to flip the plug side. These tools were inspired by the [PrusaSlicer cut workflow](https://help.prusa3d.com/article/cut-tool_1779); the browser generates them locally and does not require PrusaSlicer. Dry-fit and use an appropriate adhesive where needed; these are not mounting hardware.

**Projects:** Save/Open a portable `.os3d` editable text project. Bundled-font text designs and their scene objects support local draft recovery and up to a 40-state undo/redo history (bounded by memory) (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z). Imported artwork and custom fonts are not embedded; keep your originals. Export manufacturing files separately. Preview visibility does not remove geometry from exports.

## Starter templates

Choose **Start with a template** on the welcome screen, or **Browse starter templates** in Artwork. Filter by 3D printing, Hybrid or Laser/CNC, select a design and choose Use template. The six original starter designs include illuminated channels, geometric lettering, retro multiline lettering, an elegant boutique style, workshop signage and flat cut lettering. All use bundled fonts and editable project settings; thumbnails are stylized illustrations, not exact rendered geometry. Change the words, size and colours after loading. Undo restores the previous editable design. For imported artwork that cannot be saved as an editable project, export it before starting a fresh text design. Check all dimensions and geometry before fabrication.

## Multiline text and letter colours

Press Enter in the text field to create up to four lines (24 characters total). Set left, center or right outline alignment and baseline spacing as a percentage of letter height. The font specimen previews the first nonempty line; the workplane displays the full design. Select a letter, expand **Individual letter colours**, and turn off Use sign colour for any shell, back or diffuser you want to customize. Global colours still apply to inherited parts. 3MF and ZIP exports split customized signs into independently coloured letter components; STL exports geometry only. Project files and undo/redo preserve these settings. The 2D laser output remains cut geometry, not a colour print workflow.

**Individual fabrication dimensions:** In Standard or Pro, select a letter on the workplane or in Layers & Letters and expand **Individual fabrication dimensions**. Uncheck Use sign setting beside shell depth, wall, back or diffuser thickness, then enter the individual millimetre value. Other letters still follow the global controls. Shell depth excludes the back; the diffuser is contained within the shell. If a requested cover is too thick for the shell, the built thickness is reduced and flagged, without losing the requested value. Solid letters and open lighting styles disable settings that do not apply. Restore inheritance with **Use sign dimensions for this letter**, or undo your change. Bounds, estimates, slice preview, 3MF and print-kit exports use the actual individual dimensions. Laser mode retains the saved values but does not apply them. Check the reported geometry warnings, LED clearance and physical fit before fabrication.

**Individual XYZ placement:** Select a letter in Standard or Pro and open **Move and tilt in 3D**. X/Y and Angle retain the normal sign-plane behavior. Use Front/back Z to move the letter off the plane and Tilt X/Y for out-of-plane angles. **Set on build plane** moves the lowest point to Z=0 without flattening the letter. Reset clears depth and tilt, not its XY position, size or flat angle. 3MF groups posed letters as a single assembly by default so a slicer can place the group without rearranging its parts. Uncheck **Keep positioned parts together in 3MF** for independent layout. STL and experimental STEP keep geometry coordinates; verify placement and supports in the slicer. **Print Pieces** requires the letters to lie flat and places each export on its own bed. Rear joining bars pause while letters are offset or tilted. Flat SVG/DXF cut outlines do not include the 3D transforms; Laser retains the editable values without applying them. Project save and undo preserve the exact placement.

**Curve lettering:** expand Curve lettering in Artwork to arch or bowl a single line from −90° to +90°. Letters are rigidly repositioned and rotated along a circular baseline; their outlines, holes, editable colors and fabrication exports are preserved. The curve setting is saved with the project and participates in undo/redo. Adding a second line resets the curve to straight text. Inspect spacing at tight curves; automatic collision-free kerning is not provided.

## Font library

Search thousands of open-license TrueType styles, or filter by Modern, Bold, Luxury, Script, Tech, Retro and the offline or local collections. The dropdown is paginated to keep tablets responsive; type any family or style name to find it. The preview uses the selected font's outlines, and its upstream license is linked. The 17 bundled TTF fonts plus the default Helvetiker are available offline. Additional catalog fonts download individually and the last 24 downloaded files are cached for offline use. Variable fonts use their default instance only. Thin, connected or complex-script lettering may require manual adjustments; advanced shaping is not supported.

**Bring your own font:** choose a local TTF, OTF or WOFF file (up to 5 MB), or drag it onto the artwork drop zone. Fonts are stored privately in this browser, never uploaded to a server. Projects refer to a custom font by its SHA-256 fingerprint; re-import the identical original file when opening a project on another device. Browser storage can be cleared, so keep your font files. Removing a local font may require re-importing it to open older projects. WOFF2 and font collections are not supported.

## Compose with 3D objects

Choose **Objects** above the workplane to add a box, cylinder, sphere or ring, or import STL, OBJ, PLY, 3MF or STEP beside the sign. Select an object and drag its colored XYZ gizmo; use the inspector for exact local dimensions, rotation and position. Duplicate, hide, lock, rename, recolor, center or drop objects onto Z=0. Multi-select object rows for alignment. **Copy as 3D** on a selected letter creates an independent mesh copy with its existing component colors. The original remains editable.

Added objects are included in 3MF, STL and experimental STEP exports; the ZIP includes them in its 3D files, not its cut outlines or sign BOM. Laser mode omits 3D objects. Hidden objects are still exported. Imported mesh assemblies retain their relative placement, but original texture/material metadata is not retained. Portable text projects include up to 64 objects and a shared 90,000-coordinate embedded mesh budget (10,000 triangles); simplify larger meshes or use the separate existing mesh import. Use Group/Ungroup for persistent assembly selection and shared movement. Duplicating a group preserves its relative positions. For closed solid objects, use Multi-select and Apply Boolean to join, subtract (first selected minus the rest), or intersect. The Manifold WASM worker runs only on demand, has a 20-second timeout and a 10,000-triangle input/output limit; errors preserve originals. The result is a single editable mesh, not a parametric feature tree. Boolean operations do not apply to the original parametric letters unless copied as 3D. Groups can rotate with the XYZ gizmo, or use exact incremental rotation and uniform scaling in Transform group. Uniform group scale avoids shear of already rotated members. Optional Magnetic edges snaps nearby bounding-box edges or centers within 2 mm at the end of a drag; it is off by default. Align and Distribute operate on ungrouped objects; Distribute requires at least three and rejects overlapping layouts that cannot fit. Linear pattern makes 2–16 instances (including the original) along X, Y or Z; copied groups keep their internal offsets and receive new group IDs.

## Construction planes and symmetry

In Objects, choose an XY, XZ or YZ construction plane and its offset in millimetres. The grid follows the selected plane, and new 3D objects and imported assemblies are placed on it. Drop to plane moves an existing selection so its minimum bound touches the active plane; Place on workplane lets you tap a point and centers the selection along the two tangent axes, using the current snap increment. Press Esc or Cancel placement to exit. The sign face and export coordinate system remain XY; these are axis-aligned construction planes, not arbitrary picked surfaces.

Mirror reflects selected objects or groups across a world-axis plane at the specified offset. Keep original creates independent mirrored copies, including group membership and correct triangle winding for mesh geometry. Uncheck it to reflect in place. Objects retain positive dimensions; the operation is included in editable-project history.

## Touch controls

On iPad/tablet or phone, Design controls opens the collapsible settings panel. Tap a letter to reveal its inspector. Use View to orbit with one finger, pinch to zoom and pan with two fingers. Tool labels and the contextual instruction beneath the workplane work without hovering. On a keyboard, arrow keys nudge the selected letter; Shift increases the step. Light Studio is the default, with dark and blueprint themes available.

## File support

| Format | Import | Export |
|---|---|---|
| SVG | Filled vector shapes; convert text/strokes to paths | Cut outlines |
| DXF | POLYLINE / LWPOLYLINE contours | Cut outlines |
| PNG, JPG/JPEG, WebP | Simple threshold/alpha silhouette, up to 256 px tracing resolution | — |
| STL | Triangle mesh | Binary STL |
| OBJ | Triangle surfaces; no external materials/textures | — |
| PLY | Surface meshes with faces; not point clouds | — |
| 3MF | Core mesh builds, units, local components and transforms | Named objects and base colours |
| STEP/STP | Tessellated mesh via OpenCascade WASM | Experimental faceted STEP |
| TTF, OTF, WOFF | Custom fonts | — |
| OS3D | Editable text projects with catalog or local-font references | Editable text project |
| ZIP | — | Fabrication files and estimated BOM |

Imported meshes can be re-exported as STL/3MF; imported mesh textures, original material metadata and slicer settings are not preserved. Imported outlines are scaled to the selected letter height. File imports are capped at 50 MB; 3MF has additional expansion/triangle limits.

## Limitations

The current contour-offset geometry engine can fall back to solid walls or reduced fit clearances; it is not a certified manifold boolean kernel. Slice previews are cross-sections, not G-code. Bed checks are bounding-box estimates per letter part, not automatic nesting. 3MF material assignments vary by slicer; verify before printing. The 0.13.0 RC was tested with actual OrcaSlicer 2.5.4 Linux CLI: 45 representative print-kit pieces imported and sliced in strict mode using generic test profiles. See [manufacturing QA](docs/qa/ORCA.md); this does not certify physical fits or printer settings. Text supports up to four lines; curved lettering is single-line. DXF curves and external 3MF component files are not supported. LED glow and BOM are estimates.

## Development

Static ES modules in js/, UI in index.html and css/, offline cache in sw.js. Run npm test for regression checks and npm run test:browser after building. The responsive matrix covers all editor steps and levels at six viewport sizes; run it alone with `npm run test:responsive`, or with Playwright WebKit installed, `QA_ENGINE=webkit npm run test:responsive`. Browser emulation does not replace hands-on iPad Safari, Apple Pencil, or native app installation checks. The distribution computes its cache revision from the asset contents and uses the lockfile for reproducible dependency resolution. For direct source hosting (development only), bump the source worker revision when changing cached assets.

MIT license; bundled font licenses in [FONTS.md](FONTS.md). Use the tested built artifact, never publish the raw source tree as the production app.
