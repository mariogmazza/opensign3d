# Release candidate: static PWA

## Build and CI gate

The public artifact is dist/ after npm ci and npm run build. No user-facing server component is required. CI gates all release artifacts on studio and geometry unit checks, editor and print-kit Chromium smoke tests, and the scoped PWA browser checks. The release ZIP contains assets only, includes font/vendor licenses, and has a SHA-256 checksum and exact Git commit metadata; it cannot be run by double-clicking its local HTML file. Extract to a static HTTPS host.

On a public GitHub repository, configure Settings → Pages → Source: GitHub Actions. From Actions → Studio checks → Run workflow on **main**, opt in to publish_preview. The workflow tests the exact commit, uploads the same built assets and deploys Pages. Mario explicitly requested release of 0.13.0-rc.1, so a successful main push can also publish that single version-tagged **prerelease** (zip, checksum and exact SHA metadata) even if Pages has not yet been configured. Subsequent pushes cannot overwrite it; other versions require a new release decision. Do not enable public publishing or paid/custom domains without authorization. It refuses to overwrite an existing prerelease. Stable release and Store submission are separate decisions. GitHub Actions and Pages account permissions, free usage limits and deployment environment rules may block publication.

## Published candidate

The [v0.13.0-rc.1 GitHub prerelease](https://github.com/mariogmazza/opensign3d/releases/tag/v0.13.0-rc.1) was published by the successful main run 49727599667. The release targets commit 33797065a0c9427b09157690f6b092ac7e8a9e72 and includes deployable ZIP, checksum and version/SHA metadata. The published ZIP was downloaded again, passed its published SHA-256 checksum (6c8ec805d21420212eb49c514c0fe4126ad7b5476d4ce85421cdbf6dd3b77f98) and ZIP integrity check (94 files). The existing Pages URL returned HTTP 200, but served the unbuilt source with external CDN imports (legacy Pages build run 49727597774); it is **not** the released offline bundle. Change Pages source to GitHub Actions and run the opt-in deployment above before treating the hosted URL as the candidate. The ZIP is not a local executable.

## Windows install path (no terminal)

On a clean Windows 11 computer with an ordinary supported browser, open the HTTPS app in Microsoft Edge or Google Chrome. Click Install in the launcher or browser menu. Launch OpenSign3D from Start; it should have its app icon and own window. The browser manages updates; reopen after closing all windows. No Python, Node, Git, Docker, firmware, desktop modifications or separate process is required. Windows browser PWA installation is the supported candidate path; no separately signed MSIX is included. Store-ready PWABuilder/MSIX generation requires a real HTTPS deployment, Store account/package identity, signing or Store signing, and a clean Windows install test. A standalone first-launch-without-internet MSIX/native wrapper is a future option if required; this PWA requires first-load internet.

## Release acceptance checklist

- [x] Release candidate main 33797065a0c9427b09157690f6b092ac7e8a9e72 test job in run 49727599667 passed unit, build, Chromium, artifact creation and upload; CI must be repeated for future code changes.
- [ ] Public HTTPS candidate URL opens at its scoped base path, with working icons and install action.
- [ ] Clean Windows Chrome or Edge profile/machine without dev tools: install using UI and launch separately; verify standalone mode and Start menu.
- [ ] After offline-ready state, disconnect and relaunch; start design, edit, save/open .os3d, export 3MF. Reconnect and verify safe update without draft loss.
- [ ] Mac Safari/Chrome and physical iPhone/iPad: install from browser UI, offline relaunch and touch/Pencil operation. Simulated touch is not equivalent.
- [x] Actual OrcaSlicer 2.5.4 Linux CLI imported and sliced all 45 automatic, manual and native front/connector fixture components in strict mode. Source-to-import dimensions matched within 0.02 mm, Z within 0.05 mm, parts fit the relevant generic test plate, and no warnings were reported. [Reproducible evidence](qa/ORCA.md).
- [ ] Verify actual printer-specific slicer settings, materials, seam tolerance, dry-fit and physical print/assembly. The CLI test is not physical print certification.
- [ ] Decide whether signed MSIX/Store listing or offline-first-launch wrapper is required; check publisher identity, account and signing costs before authorization.
- [ ] Record actual results, machine/browser versions and deployment URL; promote only after required clean-machine checks pass.

## Update and recovery

The build fingerprints cached asset bytes and precaches local fonts, editor dependencies and WASM in a revision-specific cache scoped to the app path. A new service worker does not activate until old clients close. A failed precache does not invalidate the active release. Updates never delete project or custom-font storage. Existing legacy cache names are deliberately not globally purged because a different deployment may use them. If storage is low, export projects before clearing browser site data; that action can delete drafts and private fonts. Keep original imported artwork and custom fonts. Designs are not uploaded by OpenSign3D.

The PWA regression runs in a clean headless Chromium profile under a hosted subpath and checks manifest installability, simulated early install event (not OS installation), recovery downloads, offline dependencies, separate deployment caches, failed update and waiting update activation. It is not a substitute for a real installed native app run.
