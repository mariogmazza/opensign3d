# Actual OrcaSlicer manufacturing QA

**Result (2026-12-16): 45 of 45 representative components imported, matched source dimensions and produced sliced G-code. Zero reported warnings or failed slices under strict mode.**

- OpenSign3D Release Candidate: main commit 33797065a0c9427b09157690f6b092ac7e8a9e72 (tree fb5066a4049ce4b4f74e7fe09938c9ba20d82f41; PR #19).
- Actual official OrcaSlicer 2.5.4 Linux x86_64 AppImage, extracted into an isolated temporary workspace. SHA-256 verified against the [official published asset](https://github.com/OrcaSlicer/OrcaSlicer/releases/tag/v2.5.4): aea86c5739040cec064a9e39b60ed3ac2eaa9e8955d2f5a72a2dc021cb91f594.
- Fixtures generated through the existing real Chromium print-pieces browser regression: 22 automatic pieces including back bridges, 10 manually cut pieces including a recessed glue key, 13 native front cover/pin/plug/socket pieces.
- For each exported 3MF, OrcaSlicer reported one object and one instance, dimensions within 0.02 mm of the source vertices, Z minimum within 0.05 mm of the build plane, and fit within the relevant plate's 3 mm margins. Actual strict slicing produced nonempty plate G-code; result.json had no warnings.
- Generic QA plates 180 × 180 × 180 mm and 360 × 380 × 100 mm, derived from Orca's default settings, changing plate size and adding the required per-layer relative-extrusion G92 E0 reset. No printer-specific profile or physical printing was used.

| Fixture | Imported & sliced | Warnings |
|---|---:|---:|
| Automatic splits | 22/22 | 0 |
| Manual cuts | 10/10 | 0 |
| Independent front seams and native joints | 13/13 | 0 |
| Total | 45/45 | 0 |

The [individual results report](orca-2.5.4-rc1.json) includes source names, size in mm, slice exit codes, warning lists and output byte sizes. The report is generated from the CLI, not simulated. No generated G-code, private projects or printer-specific machine profile is distributed.

## Reproduce (maintainers only)

The end-user PWA does not require this tool. For regression work install an official OrcaSlicer version that exposes the inspect-mesh and strict CLI options (tested with 2.5.4). From a development checkout where npm ci and npm run build have completed:

```sh
mkdir -p exports/qa
QA_SPLIT_FIXTURE=exports/qa/auto.zip \
QA_CUSTOM_FIXTURE=exports/qa/manual.zip \
QA_FRONT_FIXTURE=exports/qa/front.zip \
node tests/print-pieces-browser.mjs

python3 scripts/verify-orca.py \
  --orca /path/to/orca-slicer-or-extracted-AppRun \
  --automatic exports/qa/auto.zip \
  --manual exports/qa/manual.zip \
  --front exports/qa/front.zip \
  --report exports/qa/orca-results.json
```

The script validates fixture bounds, uses an isolated profile and temporary directory, slices sequentially with time limits and retains only the JSON report. Production users must select their actual printer/material profiles and dry-fit connectors; assembly tolerance, optical seams and real physical prints remain manual tests.


## Independent letter dimensions — candidate 0.13.0-rc.2

Actual OrcaSlicer 2.5.4 CLI imported, matched dimensions and sliced all six components of a two-letter sign in strict mode on the generic 180 × 180 × 180 mm QA plate, with zero reported warnings. The fixture was generated offline by the new real Chromium regression. Each letter has the expected independent Z sizes (shell/back/diffuser: 24/4/2 mm and 42/3/3 mm). See the [individual CLI report](orca-letter-dimensions.json). This run is additional to the 45 rc.1 parts; it is not physical printing or fit certification.

```sh
QA_DIMENSIONS_FIXTURE=exports/qa/dimensions.zip node tests/letter-dimensions-browser.mjs
python3 scripts/verify-orca.py   --orca /path/to/orca-slicer-or-extracted-AppRun   --dimensions exports/qa/dimensions.zip   --report exports/qa/orca-dimensions.json
```
