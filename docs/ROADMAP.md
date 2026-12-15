# OpenSign3D — development roadmap

## Release policy

Mario has authorized autonomous code review, testing, fixes and merging of OpenSign3D development pull requests without a separate approval request. Keep work scoped to this repository. Do not introduce paid services, destructive changes, or changes to the user's computer. Review the exact head diff, run unit/build/browser checks, inspect CI and merge only when the tested head is mergeable and checks pass. A GitHub review comment records findings when the author's account cannot approve its own PR. Do not bypass protection or report tests that were not executed. Keep main usable, preserve project formats and the bounded on-demand renderer.

## Delivered on main

- Touch-first workplane and contextual letter controls (0.3).
- Graphics-free launcher, draft recovery, 30 FPS and framebuffer bounds.
- Object composition, transforms, Boolean operations and persistent groups (0.4–0.5).
- Group rotation/scaling, snapping, distribution, linear patterns (0.6).
- Searchable open font library and private font imports (0.7).
- Axis-aligned construction planes and symmetry (0.8).
- Optional six-step guided workflow and UI standards (0.9).
- Multiline layouts and per-letter color overrides with 3MF components (0.10).

## In progress

- [ ] 0.11 starter template gallery: six editable offline-font presets, responsive filterable visual cards, guided welcome entry, undoable loading and imported-artwork protection. Verify actual browser load and undo in CI before merge. Once merged, mark complete.

## Remaining milestones (in order)

- [ ] 0.12 curved baseline lettering (implementation committed; CI pending): intuitive arc controls, readable preview, bounded geometry, project persistence, undo, regression tests and compatibility with multiline layouts (explicit restrictions where needed).
- [ ] Independent letter depth and wall/base/diffuser thickness: inherited defaults, positive geometry constraints, correct part bounds, per-letter slice/BOM accuracy and export tests.
- [ ] Full XYZ parametric letter placement: maintain editable source glyphs; correctly transform fabrication meshes; distinguish planar laser outputs from 3D-only transforms; update fit checks and slice preview.
- [ ] Larger editable mesh imports: bounded memory/triangle limits, responsive worker processing where practical, preservation of multipart placement, reliable project storage and failure recovery. No unlimited imports.
- [ ] Visual material finishes and multi-material sign workflow: clear distinction between preview appearance and export properties, 3MF part identity and geometry; no photorealistic GPU-heavy default.
- [ ] Touch and Apple Pencil polish: keyboard-accessible alternatives, touch targets, gesture handling, responsive layout and context-sensitive guide; test simulated touch and actual Safari/Pencil only if equipment is accessible.
- [ ] OrcaSlicer and manufacturing validation: inspect actual exported STL/3MF geometry and package structure, confirm slicer import and dimensions with actual available tools, document any remaining manual tests and known format limits.

## Acceptance and safety

Every milestone needs a working implementation, relevant unit and browser regression tests, a practical README update, PWA cache update when needed, review notes and successful checks for the exact merged commit head. Preserve the graphics-free startup, 30 FPS cap, bounded framebuffer and isolated Boolean worker. No continuous rendering loops or unchecked resource growth. Actual Windows crash root cause, physical iPad/Pencil behavior and physical slicer/print validation are not established by Chromium or static checks. If a physical tool is unavailable, record the blocker and continue independent work. Update this roadmap after each milestone with verified merge and test evidence.
