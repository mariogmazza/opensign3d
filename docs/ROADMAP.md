# OpenSign3D — development roadmap

## Release policy

Mario authorized autonomous review, testing, fixes and squash-merging of development PRs. Review exact head diffs and review threads; merge only when all unit/build/browser CI checks pass for the mergeable exact head. Record findings in a comment when self-approval is unavailable. Keep work scoped to this repository, no paid services or desktop modifications, preserve project format, bounded resources and private project/font storage.

## Delivered on main (base a822a2c609ca88594af100b5f6d061b7f47b7fcb)

- Touch-first workplane, graphics-free launcher and recovery, 30 FPS and framebuffer bounds.
- Object composition, transforms, Boolean worker, persistent groups; group snapping, distribution, linear patterns, construction planes and symmetry.
- Searchable font catalog and private font imports, optional guided workflow, multiline layouts and per-letter colors.
- PR #12: starter template gallery; PR #13: curved baseline lettering; PR #14: Simple/Standard/Pro shell, lighting and responsive improvements.
- Oversize kit, manual cuts, hidden rear joins, front cover seam planning, plug/socket and pin joints (merged through PR #18).
- Exact base commit push CI run 49711210468: completed successfully; the test job's unit, npm install, build, Chromium install and browser steps all passed. No open PRs returned at start of this work.

## Mandatory distribution milestone — in review

- [x] Graphics-free launcher captures install event before editor startup and provides platform fallback instructions and direct draft download.
- [x] Static offline build with locked dependencies, complete local asset caching, existing app icons, scoped manifest and service worker, safe waiting updates and failure isolation.
- [x] Versioned release ZIP and SHA-256 packaging, GitHub Actions artifacts, explicit opt-in Pages workflow, and one-time public static-package RC publication authorized by Mario.
- [ ] Merge only after exact-head CI success. Deploy a release candidate to HTTPS and verify actual hosted URL and install eligibility.
- [ ] Clean Windows machine without development tools: verify browser PWA install, standalone launch, offline reopen, project save and export. Not stable-release-ready until this is done.
- [ ] Physical iPad/Safari/Apple Pencil and actual OrcaSlicer import/slice/assembly checks. No claims of physical testing based on Chromium.
- [ ] Signed MSIX/Store-ready package or bundled native wrapper if a separate installer/first-launch offline is required. Browser PWA installation is the zero-terminal Windows path; public HTTPS hosting, identity/signing/account and real Windows validation remain prerequisites. Do not buy a certificate/domain or submit to a store without authorization.

Local validation: 21 studio and 15 geometry tests passed. Full headless Chromium 158 editor, print-kit (22 automatic and 10 manual 3MF files) and PWA subpath/installability/offline/safe-update checks passed. Standard Playwright browser download was blocked locally; an alternate Chromium binary ran these tests. Initial GitHub PR #19 CI (run 49726821527) found an offline-resume planner startup race; the editor startup now waits for the editable draft and disables planning until Simple-shell setup settles, with cancellation feedback if design changes. Retest the exact updated head in CI. See [release checklist](RELEASE.md) for recovery, Windows/iOS/macOS installation and deployment gates.

## Other remaining development

- Independent letter depth and wall/base/diffuser thickness: inheritance, geometry constraints, per-letter fit/slice/BOM/export.
- Full XYZ parametric letter placement with manufacturing transformations and clear laser restrictions.
- Larger safely bounded editable meshes and worker/storage failure recovery.
- Preview material finishes and multi-material 3MF workflow.
- Touch and Apple Pencil polish (accessible alternatives, touch targets, responsive interactions).
- OrcaSlicer and manufacturing geometry/scale/fit validation with available actual tools. Physical print and electrical checks remain separate.

Maintain the graphics-free startup, on-demand 30 FPS rendering, bounded framebuffer, CPU worker timeout and memory limits. Protect compatibility and private storage. Document actual local and CI results in PR reviews; do not bypass failed checks or mark stable release ready based only on automated browser simulation.
