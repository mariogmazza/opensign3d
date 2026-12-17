# OpenSign3D — development roadmap

## Release policy

Mario authorized autonomous review, testing, fixes and squash-merging of development PRs. Review exact head diffs and review threads; merge only when all unit/build/browser CI checks pass for the mergeable exact head. Record findings in a comment when self-approval is unavailable. Keep work scoped to this repository, no paid services or desktop modifications, preserve project format, bounded resources and private project/font storage.

## Delivered on main through e5c59774ff38c628ae1bcc18a1d99d32d624ac83

- Touch-first workplane, graphics-free launcher and recovery, 30 FPS and framebuffer bounds.
- Object composition, transforms, Boolean worker, persistent groups; group snapping, distribution, linear patterns, construction planes and symmetry.
- Searchable font catalog and private font imports, optional guided workflow, multiline layouts and per-letter colors.
- PR #12: starter template gallery; PR #13: curved baseline lettering; PR #14: Simple/Standard/Pro shell, lighting and responsive improvements.
- Oversize kit, manual cuts, hidden rear joins, front cover seam planning, plug/socket and pin joints (merged through PR #18).
- Exact base commit push CI run 49711210468: completed successfully; the test job's unit, npm install, build, Chromium install and browser steps all passed. No open PRs returned at start of this work.

## Mandatory distribution milestone — release candidate

- [x] Graphics-free launcher captures install event before editor startup and provides platform fallback instructions and direct draft download.
- [x] Static offline build with locked dependencies, complete local asset caching, existing app icons, scoped manifest and service worker, safe waiting updates and failure isolation.
- [x] Versioned release ZIP and SHA-256 packaging, GitHub Actions artifacts, explicit opt-in Pages workflow, and one-time public static-package RC publication authorized by Mario.
- [x] PR #19 squash-merged after exact head b65721336eafebcab3c169b1ce7698853fe09a49 passed GitHub CI run 49727268031 and Codex review with no findings (no unresolved threads). Merged main test job in run 49727599667 passed unit, build, Chromium, packaging, and artifact upload.
- [x] [Public GitHub prerelease v0.13.0-rc.1](https://github.com/mariogmazza/opensign3d/releases/tag/v0.13.0-rc.1) published successfully by main run 49727599667, target 33797065a0c9427b09157690f6b092ac7e8a9e72. It includes the 5,106,960-byte static PWA ZIP, SHA-256 file and build metadata. The published ZIP was downloaded and its SHA-256 and ZIP integrity verified (94 files). It is not a live installed app URL.
- [x] Deployed the built RC to [public HTTPS GitHub Pages](https://mariogmazza.github.io/opensign3d/) using the repository owner session to change the legacy source to GitHub Actions. Exact main e5c59774ff38c628ae1bcc18a1d99d32d624ac83 passed full CI and deployment run 49730463617. The normal public URL returned HTTP 200 and index and SW bytes matched the tested bundle, release revision 32be445a9c59462575d727cc; fresh Chromium 158 Linux profile rendered the default graphics-free launcher, precached assets, reported no native installability errors, and resumed a design and downloaded .os3d/3MF while offline with no external requests or page errors. This is not a clean-machine Windows OS install.
- [ ] Clean Windows machine without development tools: verify browser PWA install, standalone launch, offline reopen, project save and export. Not stable-release-ready until this is done.
- [x] Actual OrcaSlicer 2.5.4 Linux CLI manufacturing fixture checks: 45/45 imported, dimension-checked and sliced in strict mode; 0 warnings, no physical printer connected. See [OrcaSlicer evidence](qa/ORCA.md).
- [ ] Physical iPad/Safari/Apple Pencil, printer-specific materials/clearance/dry-fit and physical assembly checks. No claims of physical testing based on Chromium.
- [ ] Signed MSIX/Store-ready package or bundled native wrapper if a separate installer/first-launch offline is required. Browser PWA installation is the zero-terminal Windows path; public HTTPS hosting, identity/signing/account and real Windows validation remain prerequisites. Do not buy a certificate/domain or submit to a store without authorization.

Local validation: 21 studio and 15 geometry tests passed. Full headless Chromium 158 editor, print-kit (22 automatic and 10 manual 3MF files) and PWA subpath/installability/offline/safe-update checks passed. Standard Playwright browser download was blocked locally; an alternate Chromium binary ran these tests. Initial GitHub PR #19 CI (run 49726821527) found an offline-resume planner startup race; the editor startup now waits for the editable draft and disables planning until Simple-shell setup settles, with cancellation feedback if design changes. The updated head and the merged main independently passed the normal GitHub CI suite. See [release checklist](RELEASE.md) for recovery, Windows/iOS/macOS installation and deployment gates.

## Subsequent development

- [x] Independent letter depth and wall/base/diffuser thickness (0.13.0-rc.2 candidate): per-field inheritance, absolute millimetres, saved v1 overrides and undo, per-letter geometry and slice fill, fit/BOM and separately named 3MF/print-kit components. Incompatible cover thickness is limited with a warning; laser retains but ignores 3D overrides. Local 23 studio tests, 16 geometry tests, and a Chromium regression covering inheritance, reset/undo, project file, direct 3MF Z bounds, offline draft and six print-kit components passed. Actual OrcaSlicer 2.5.4 CLI imported, checked and strictly sliced all six exported components, with no warnings ([report](qa/orca-letter-dimensions.json)). Public v0.13.0-rc.1 remains unchanged; the new candidate is not stable-release-ready.
- [x] Full XYZ parametric letter placement: per-letter front/back offset, X/Y tilt, ground without flattening, saved edits and undo, actual 3D export geometry, and explicit 2D/print-kit restrictions. Automated browser coverage checks unaffected neighbors, actual 3MF bounds, project recovery and safe rejection of tilted Print Pieces. Physical fit, support settings and device tests remain separate.
- Larger safely bounded editable meshes and worker/storage failure recovery.
- Preview material finishes. Keep Standard 3MF portable across common square and rectangular beds; users choose filament and colours in their slicer. Optional colour grouping is not a release requirement.
- Touch and Apple Pencil polish (accessible alternatives, touch targets, responsive interactions).
- Extend actual OrcaSlicer regression coverage to new manufacturing features as they land. Physical print, assembly, and electrical checks remain separate.

Maintain the graphics-free startup, on-demand 30 FPS rendering, bounded framebuffer, CPU worker timeout and memory limits. Protect compatibility and private storage. Document actual local and CI results in PR reviews; do not bypass failed checks or mark stable release ready based only on automated browser simulation.
