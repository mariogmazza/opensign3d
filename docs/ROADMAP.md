# OpenSign3D release roadmap

## Sign studio

The editor combines the original controls into Design, Split and Review.
It keeps the model visible beside the inspector on desktop and above it
on phones. The project menu holds the templates and the quick review.
The internal step numbers remain in use for check and repair links.

## Previous integration candidate: PR #31

The integration branch preserves the six-step mobile-first wizard, existing
projects, manufacturing checks, the shared render stage and static PWA.
The release candidate is not a passed production release until gates below
are verified on its exact head. See HANDOFF.md and docs/DEVICE-GATE.md.

### Completed in this pass
- Retired LED selections retain their saved ID and voltage; explicit
  substitution is required before export. Unknown IDs cannot earn a permit.
- Automatic and manual PSU proposals enforce the 80% limit, including
  projects too large for the catalog. No undersized supply is listed to buy.
- A single source of truth for lighting hardware in the wizard and kit ZIP.
- Browser fixtures use real catalog IDs; the screenshot guard restores
  accepted frames to the actual screenshot output folder, rather than
  overwriting tracked review evidence. Added PR validation and bundle budget.
- Install control captures the browser offer before app startup; it also
  provides iOS/browser-menu alternatives and standard PNG icons.
- Cut editor now selects without pinning, saves genuine drags once, preserves
  connector overrides, cancels without mutation and offers accessible cut
  selection and 48px hit targets. Added geometry identity and cut tests.
- Local reproducibility: npm ci, unit tests and production build passed.
  Chromium launcher exists but its binary is absent in the local sandbox;
  Playwright browser download was rejected by its network. Browser and
  service-worker validation remain unverified here. GitHub Actions ran
  Wave 9 successfully; Wave 10 reported a cropped phone studio shelf.
  The shelf was narrowed and placed against the wall without changing
  sign scale; exact-head browser verification and review are pending.

### Release gates (in order)
1. Exact-head unit, build, bundle, Wave 9, Wave 10, offline and passed-frame
   checks. Inspect failures, not just the green status.
2. Fresh Round 8 visual review: bedroom, studio, brick, living, bakery and
   all font cards against the supplied aesthetic benchmark; no alteration
   of the accepted greenery frame. Review artifacts, not old screenshots.
3. Confirm the revised Cut interaction in Chromium and on real touch/Pencil:
   guided defaults, manipulation, connections and print-bed checks.
4. Verify real 3MF/STL imports and physical iPad/Pencil checklist. Do not
   claim native device or slicer verification from desktop emulation.
5. Verify the install entry and offline PWA on Windows/Android/iOS. A native
   installer needs a separate build/test gate. Deploy the verified candidate through existing Pages
   only once approved for release.

### After integration
- Starter templates and curved lettering; preserve stored projects.
- Per-letter depth/thickness and full XYZ parametric editing with valid
  printable geometry; larger meshes only within measured memory limits.
- Material finishes, touch/accessibility and saved-photo motion polish.
- Continue 30 FPS on-demand rendering, worker bounds and accurate kit
  exports. Benchmark realistic phone/tablet sizes without fake physics.

## December 29 — font outline fidelity

A curve-sampling regression made rounded letters angular: updating the pen
position during fixed-step Bézier sampling also changed the curve's original
start. Quadratic and cubic commands now retain their true control points and
subdivide to a 0.04 mm target chord error, with a depth limit of nine
subdivisions per command. Straight segments and counters remain intact.
This shared layout feeds both the preview and the printable mesh kernel;
the PWA build regenerates the precache automatically. Existing saved designs
regenerate from the original text/font, with no schema change.

Regression coverage includes exact synthetic curve comparisons at 50 and
400 mm, the bundled Sacramento "Sophia" layout, silhouette diversity based on
filled geometry rather than sample counts, and the existing manifold and
print-kit gates. Local validation: 216/216 unit tests, production build.
Exact-head browser/Pages validation and physical print verification remain
separate gates.

## December 29 — browse fonts by actual appearance

Catalog rows now preview the current sign words using each pinned fixed font's
real path; licenses are retained in a disclosure below the results. Visible-row
loading, cancellation, and the existing font byte validation keep downloads
bounded. Unavailable/missing-letter previews are explicit. Selected and
imported font storage and offline recovery remain unchanged. Tests cover
real distinct outlines, text changes, aborted downloads, responsive row
layout and catalog selection; the normal release validation remains required.
