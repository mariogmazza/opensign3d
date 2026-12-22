# Device Gate — real-device release checklist (TECH-PLAN §4.5)

**No release ships on emulation alone.** Everything below was verified in
Chromium emulation (Playwright, phone/tablet/desktop viewports, zero page
errors) — this checklist is the physical pass only a real device can give:
touch feel, Pencil behaviour, palm rejection, offline cold start, and a
real exported kit opened in a real slicer.

**Device:** iPad + Apple Pencil (primary) · one Android phone (secondary)
**Build under test:** production `dist/` from a clean checkout (see README)
**Tester:** Mario · **Date:** __________ · **Result:** ☐ PASS ☐ FAIL

Any FAIL gets a line in the project journal with what happened; failures
that reproduce become Playwright tests where possible.

## 1. Install & cold start

- [ ] Open the app URL in Safari/Chrome; "Add to Home Screen" installs it
      with the right name and icon.
- [ ] Turn on Airplane Mode, THEN cold-launch from the home-screen icon:
      the landing renders fully (hero sign, FIG. 1 plate) with no network.
- [ ] Type a word on the landing — the hero and the dimension plate update.

## 2. Touch & Pencil (the core gate)

- [ ] Step 1: drag the 3D sign with a finger — spins smoothly; pinch zooms;
      two-finger twist does nothing weird. No page scroll fights the canvas.
- [ ] Every button, chip and card responds to a normal fingertip tap —
      nothing needs a second tap or a precise hit. Note any that do: ______
- [ ] Dimension plates (Steps 1–2): tapping the height/width measurements
      opens the stepper sheet; the − / + steppers are easy one-handed.
- [ ] Cut editor (make an oversize sign, e.g. BAKERY 250 mm on A1 mini):
      drag a cut with the **Pencil** — the endpoint follows the Pencil tip
      precisely.
- [ ] **Palm rejection:** with the Pencil down, rest your palm / touch the
      screen with another finger — the cut must NOT jump.
- [ ] Cut sheet: pick the **Dovetail** and **Screw bosses** connectors from
      the picker; Step 2's seam list updates its connector names.
- [ ] Step 3: Day/Night toggle and light-style cards tap cleanly; the
      section plate redraws without flicker or layout jump.

## 3. Full design → export, offline

- [ ] Airplane Mode ON. Design a complete sign through all 6 steps
      (include one oversize letter so a split + connector is planned).
- [ ] Step 5 inspection: every check is readable; a deliberate mistake
      (e.g. PLA + Outdoors at Step 4) blocks Step 6 with a plain reason.
- [ ] Step 6: download the full kit ZIP **while still offline**.
- [ ] The buy list shows the LED/PSU lines; if a boss seam was applied,
      the M3 insert + screw line is there too.

## 4. The exported kit in a slicer

- [ ] Open the kit's 3MF in your slicer (OrcaSlicer/Bambu Studio/Prusa):
      pieces arrive named, in print order, at real-world scale.
- [ ] Slice piece 1 (the fit-test piece): no errors, no floating regions,
      no support warnings on the shell.
- [ ] Open assembly.json + the assembly map: piece numbers match the
      printed order; connector names match what Step 2 showed.
- [ ] If a dovetail seam was chosen: the key is its own part and slides
      (dry-fit after printing, if printed).

## 5. Performance feel

- [ ] Typing in Step 1 stays responsive on a long word (e.g. 10+ letters).
- [ ] Step changes never freeze for more than a brief "building…" beat.
- [ ] A big script word at 250 mm rebuilds without the UI locking up.

## 6. Android phone spot-check

- [ ] Landing + Step 1 + one full step-through in Chrome: layout holds,
      step bar is thumb-reachable, no horizontal scrolling anywhere.

---

**Sign-off:** ☐ Ship it · ☐ Fix the notes above first
Notes: _______________________________________________________________
