# Real-Hardware Measurements Dossier — OpenSign3D v2

**Ordered by Mario, 2026-12-22 22:12 ET:** *"do research in real measurements… I don't want you just to make it up. I want you to actually put things that people use on making the designs. Real 3D, real LEDs measurements and place that in there."*

**Scope:** research only. No app code was changed. Every value below carries its product and its source. Values that could not be sourced are marked **UNVERIFIED** and are excluded from the adoption table (§9).

**Source key:** **[DS]** manufacturer datasheet / official spec · **[MFR]** manufacturer or authorised-distributor product spec · **[SHOP]** sign-shop / specialist retailer spec or guide · **[PRAC]** forum / maker-community practice (labelled practice, not spec).

---

## 1. LED strips — addressable pixel strips (what makers actually buy)

The maker/WLED world's default strip is the **5 V WS2812B**, not a 12 V strip. 12 V addressable is **WS2811** (external IC, LEDs controlled in groups of 3). This matters for §8: the app currently models *only* 12 V/24 V strips and no 5 V product at all.

| Value | Number | Product | Source |
|---|---|---|---|
| Package size | 5.0 × 5.0 mm ("5050") | SMD5050 LED used on WS2812B / WS2811 / SK6812 strips | [MFR] https://www.ledyilighting.com/ws2812b-led-strip/ |
| Strip width, 30 & 60 LED/m | **10 mm** | WS2812B 5 V, IP20–IP65 | [MFR] https://www.ledzone.de/en/products/ws2812b-led-strip-1 |
| Strip width, 144 LED/m | **12 mm** (14 mm in IP67 tube) | WS2812B 5 V | [MFR] https://www.ledzone.de/en/products/ws2812b-led-strip-1 |
| Strip total height | IP20 ≈ 2.0 mm; IP30 2.13 mm; IP65 ≈ 2.5–3 mm; IP67 ≈ 3.85 mm | WS2812B / SK6812 strips | [MFR] https://www.ledzone.de/en/products/ws2812b-led-strip-1 · https://www.gree-leds.com/web/userfiles/download/12V60PixelRGBW1LED-3D1Pixel.pdf |
| LED pitch, 30 / 60 / 72 / 96 / 144 per m | 33.33 / 16.66 / 13.88 / 10.41 / 6.94 mm | WS2812B family (pitch = 1000 ÷ LEDs/m) | [MFR] https://www.ledyilighting.com/ws2812b-led-strip/ |
| Cut interval, 5 V WS2812B | **every LED** (16.66 mm at 60/m) | WS2812B 5 V | [MFR] https://www.weloveleds.co.uk/collections/led-strip/products/pixel-60-led-strip-5v-14-4w-m |
| Cut interval, 12 V WS2811 60/m | **50 mm** (every 3 LEDs = 1 pixel) | WS2811 12 V, 60 LED/m → 20 pixels/m | [SHOP] https://deskontroller.com/support/pixel-protocols/ws2811/ |
| Cut interval, 24 V WS2811 60/m | **100 mm** (every 6 LEDs = 1 pixel) | WS2811 24 V, 60 LED/m → 10 pixels/m | [PRAC] https://quinled.info/24v-power-distribution-for-5v-leds/ |
| Rated power, 60 LED/m 5050 pixel strip | **14.4 W/m** typical mfr rating (WS2811 12 V and WS2812B 5 V alike) | WS2811 / WS2812B 60/m | [MFR] https://www.ledodm.com/phoenix/admin/download?fileId=iopKAkUCWteM&dp=GvUApKfKKUAU · https://deskontroller.com/support/pixel-protocols/ws2811/ |
| Max design current per pixel | **60 mA** full white (3 × 20 mA) at 5 V | WS2812B pixel | [PRAC] https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/ · https://slicker.me/wled/voltage-injection-math.html |
| SK6812 RGBW 5 V | 10 mm wide at 60/m; ≤15 W/m; cut every LED | SK6812 RGBW | [MFR] https://www.ledodm.com/phoenix/admin/download?fileId=iopKAkUCWteM&dp=GvUApKfKKUAU |
| SK6812 12 V variant | per-LED addressable, 10 mm, max ~12–18 W/m | BTF-LIGHTING SK6812 12 V 60/m | [MFR] https://www.btf-lighting.com/search?page=2&q=pixel |
| Narrow 8 mm addressable | exists: 8 mm PCB, e.g. WS2811 2835 108/m 24 V, cut every 6 LEDs = 55 mm | BTF-LIGHTING 2835 WS2811 | [MFR] https://www.btf-lighting.com/search?page=2&q=pixel |
| Strip inside printed letters — clearance rule | inside of stroke must be **strip width + 2 mm** (10 mm clear for an 8 mm strip) | 3D-printed channel-letter practice | [SHOP] https://3dmakerbench.com/channel-letter-sign-maker |

**Notes**
- There is **no mainstream 5 mm-wide 60 LED/m addressable strip**. Slim addressable options are 8 mm (2835-based) or COB; 5 mm widths are single-colour 2835 tape. Any "5 mm 60/m pixel strip" is effectively unbuyable.
- Watts-per-metre on listings vary (9–18 W/m quoted for nominally identical 60/m strips); the *design* numbers the community uses are 14.4 W/m rated and 60 mA/pixel worst-case at 5 V.

## 2. LED modules for channel letters (the trade way)

| Value | Number | Product | Source |
|---|---|---|---|
| Module dimensions | **77.4 × 17.8 × 9.5 mm** (L×W×H), 3 LEDs | SloanLED Prism12 (premium 12 V module) | [DS] https://sloanled.com/downloads/ProductBrochure-SloanLEDPrism12-Global.pdf |
| Power per module | **0.92 W** (whites), 0.72 W (red) | SloanLED Prism12 | [DS] https://sloanled.com/downloads/ProductBrochure-SloanLEDPrism12-Global.pdf |
| Max wire spacing between modules | **203.2 mm centre-to-centre** | SloanLED Prism12 string | [DS] https://sloanled.com/downloads/ProductBrochure-SloanLEDPrism12-Global.pdf |
| Population vs can depth | 75–200 mm deep → **4.9 modules/m**; 50–100 mm → 6.6/m (Prism12 Mini); 25–75 mm → 25/m (Prism12 Nano+) | SloanLED Prism12 family | [DS] https://sloanled.com/downloads/ProductBrochure-SloanLEDPrism12-Global.pdf |
| Generic 3-LED module | 61 × 15 × 11 mm, **1.02 W/module**, wire between modules ≈ 89 mm (3.5″), 25 modules/string | IllumiPulse 3-MOD, 12 V, IP65 | [MFR] https://staging.lumenstarled.com/mwdownloads/download/link/id/472 |
| High-output module | 84.8 × 20.3 × 12.0 mm, **1.32 W/module** | AgiLight SignRayz PRO 260 | [DS] https://genledbrands.com/wp-content/uploads/2021/03/AgiLight_SpecSheet_SignRayz_Pro2602G3_29MAY2019.pdf |
| Module spacing vs letter depth (layout guide, batwing-optic modules, ≥600 lux at face) | depth 40 mm → max stroke/row spacing 89 mm · 50 mm → 127 mm · 75 mm → 203 mm · 100 mm → 279 mm · 125 mm → 356 mm · 150 mm → 432 mm (module pitch along a row caps at ≈168 mm in this guide) | AgiLight SignRayz PRO 260 layout guide | [DS] https://genledbrands.com/wp-content/uploads/2021/03/AgiLight_SpecSheet_SignRayz_Pro2602G3_29MAY2019.pdf |
| Economy 3-LED modules | ≈1.3 modules/ft (≈230 mm pitch) in medium–large letters; max 25 modules single-end feed, 50 double-end | G2G WOW III, 1.2 W/module, IP67 | [MFR] https://uscutter.com/g2g-wow-iii-module-led-lighting-12-volt/ |
| Mounting | peel-and-stick tape **and** mechanical (screw) fastening | SloanLED Prism12 | [DS] https://sloanled.com/downloads/ProductBrochure-SloanLEDPrism12-Global.pdf |

**Rule of thumb the trade actually uses:** module *row spacing ≈ 1.5–2.7 × can depth* with wide/batwing optics (Sloan/AgiLight guides above); with plain 120° strip LEDs inside printed letters, makers keep LED pitch ≤ diffusion distance (see §7).

## 3. LED neon flex

| Value | Number | Product | Source |
|---|---|---|---|
| Cross-sections sold | **6×12 mm, 8×16 mm** (also 5×13, 7×14) | Gindestar silicone mini neon flex, SMD2835 inside | [MFR] https://gindestarled.com/product-category/led-neon-flex-mini/ |
| Internal LED pitch | 8.33 mm (120 LED/m, 2835) | Gindestar mini neon flex; ATOM 8×16 (120 LED/m) | [MFR] https://gindestarled.com/product-category/led-neon-flex-mini/ · https://atomled.co.uk/products/maxiflex-extra-long-white-8x16mm-ip67-48v-10cm-cut-40m |
| Cut interval | **25 mm at 12 V** (3 LEDs); **50 mm at 24 V** (6 LEDs) | Gindestar mini neon flex | [MFR] https://gindestarled.com/product-category/led-neon-flex-mini/ |
| Cut interval, fine-cut 24 V | **10 mm** | ATOM MaxiFlex NF24-0816 (datasheet) | [DS] https://atomled.co.uk/cdn/shop/files/NF24-0816-40K-C1.pdf?v=13811358676283612590 |
| Minimum bending **diameter** | 20 mm (5×13, 6×12); 30 mm (7×14, 8×16) → i.e. **radius 10 / 15 mm** | Gindestar mini neon flex | [MFR] https://gindestarled.com/product-category/led-neon-flex-mini/ |
| Minimum bend radius | **15 mm**, horizontal/side-bend only | ATOM MaxiFlex 8×16 (datasheet) | [DS] https://atomled.co.uk/cdn/shop/files/NF24-0816-40K-C1.pdf?v=13811358676283612590 |
| Datasheet ambiguity warning | some sheets print "D:30 mm" (diameter) but list it as "bend radius" — diameter vs radius confusion is endemic in this product class | We Love LEDs neon flex, via Plotcaster's datasheet comparison | [SHOP] https://www.plotcaster.com/learn/how-to-make-an-led-neon-sign/ |
| Power | ≈ **10 W/m** (6×12 and 8×16, 12 V) | We Love LEDs neon flex | [SHOP] https://www.plotcaster.com/learn/how-to-make-an-led-neon-sign/ |
| Max single-end feed | ≈ **3.6 m** of neon flex from one end before dimming | We Love LEDs practice | [SHOP] https://www.plotcaster.com/learn/how-to-make-an-led-neon-sign/ |
| Mounting | aluminium channel/profile + clips made for the exact profile (8×16 profile sold per metre) | ATOM MaxiFlex system | [MFR] https://atomled.co.uk/products/maxiflex-extra-long-white-8x16mm-ip67-48v-10cm-cut-40m |
| Backing board (acrylic signs) | 5 mm acrylic standard (Custom Neon), 6 mm (Neon Filter) | LED-neon-on-acrylic trade | [SHOP] https://www.plotcaster.com/learn/how-to-make-an-led-neon-sign/ |
| End caps / clip exact dims | — | — | **UNVERIFIED** — no datasheet-grade source found; excluded from adoption |

## 4. Power supplies

### 4.1 Mean Well LRS — the enclosed supply everyone actually specifies

All **[DS]** Mean Well LRS series datasheets, cross-checked at https://ciao.lighting/parts and https://www.jameco.com/z/LRS-100-24-MEAN-WELL-MEAN-WELL-LRS-100-24-100W-24V-Enclosed-Single-Output-AC-to-DC-Power-Supply_2257694.html

| Model | Rated power | 5 V current | 12 V current | Dimensions L×W×H (mm) |
|---|---|---|---|---|
| LRS-35 | 35 W | 7 A | 3 A | **99 × 82 × 30** |
| LRS-50 | 50 W | 10 A | 4.2 A | **99 × 82 × 30** |
| LRS-75 | 75 W | 14 A | 6 A | **99 × 97 × 30** |
| LRS-100 | 100 W (90 W @5 V, 108 W @24 V) | 18 A | 8.5 A | **129 × 97 × 30** |
| LRS-150 | 150 W (**no 5 V version**) | — | 12.5 A | **159 × 97 × 30** |
| LRS-200 | 200 W (211.2 W @24 V) | — | — | **215 × 115 × 30** |

Series facts: every LRS in this range is **30 mm tall** (1U low profile), fanless convection. LRS-150/200 use a manual 115/230 V selector; LRS-35…100 are full-range auto input. Source: https://ledcontrollercard.com/mean-well-24v-power-supply-rsp-320-rsp-200-lrs-200-uhp-350-5-guide/

### 4.2 Sizing / derating practice

| Practice | Number | Source |
|---|---|---|
| Load the PSU to ≤ **80 %** of rating (i.e. size PSU ≥ load × 1.25) | 80 % rule | [PRAC] WLED-community standard practice, e.g. https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/ (fuse/PSU sized above load, conservative margins throughout) |
| Worked community example budgets **50 % of theoretical max** as "project power" for WS2812B (effects rarely run full white) | 600 × WS2812B: 130 W max → 65 W project → 13 A | [PRAC] https://quinled.info/24v-power-distribution-for-5v-leds/ |
| WLED's own safety pattern: automatic brightness limiter caps total mA; per-pixel design current 60 mA full white | 60 mA/px | [PRAC] https://slicker.me/wled/voltage-injection-math.html |

## 5. Voltage drop & power injection (the numbers that decide whether the far end is pink)

Copper physics (computed from resistivity 0.0175 Ω·mm²/m — standard annealed copper):

| Conductor | Resistance per conductor | **Loop (out + back) per metre** |
|---|---|---|
| 0.33 mm² (22 AWG) | 53 mΩ/m | **106 mΩ/m** |
| 0.5 mm² (20 AWG) | 35 mΩ/m | **70 mΩ/m** |
| 0.82 mm² (18 AWG) | 21 mΩ/m | **43 mΩ/m** |
| 1.31 mm² (16 AWG) | 13 mΩ/m | **27 mΩ/m** |

Injection intervals — community practice:

| Rail | Inject every… | Source |
|---|---|---|
| 5 V WS2812B | **every 100 LEDs** (conservative, full brightness) | [PRAC] https://zelco.co.uk/blogs/wled-user-guide/wled-power-injection-when-where-and-how |
| 5 V WS2812B | every 150–200 LEDs (≈2.5–3 m at 60/m); tie both ends back to the bus | [PRAC] https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/ |
| 5 V WS2812B 60/m | max feed spacing **≈1.75–2.5 m** depending on W/m (2.13 m at 12–18 W/m); a 5 m reel needs feeds at 0 / 1.7 / 3.3 / 5 m | [PRAC] https://www.ledlab.io/power-injection-guide |
| 12 V strip | every ≈300 LEDs (**≈5 m** at 60/m) | [PRAC] https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/ · [SHOP] https://deskontroller.com/support/pixel-protocols/ws2811/ |
| 24 V strip | 5–10 m before a second feed | [PRAC] https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/ |
| Failure threshold | 5 V strip visibly shifts colour when far end falls below ≈4.5 V (≈10 % drop); design budget commonly 5 % drop on feed wires | [PRAC] https://zelco.co.uk/blogs/wled-user-guide/wled-power-injection-when-where-and-how · https://www.ledlab.io/power-injection-guide |
| Two-end feed effect | feeding a span from both ends cuts worst-case sag to **¼** of the one-end figure | [PRAC] https://slicker.me/wled/voltage-injection-math.html |

Wire-gauge practice for injection runs:

| Current | Community minimum | Source |
|---|---|---|
| ≤3 A | 0.75 mm² (≈18 AWG) for runs <1 m | [PRAC] https://zelco.co.uk/blogs/wled-user-guide/wled-power-injection-when-where-and-how |
| ≤3 A | 20 AWG min, 18 AWG preferred | [PRAC] https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/ |
| 3–7 A | 18 AWG min, 16 AWG preferred | [PRAC] https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/ |
| 7–12 A | 16 AWG min, 14 AWG preferred | [PRAC] https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/ |
| Worked example (QuinLED) | 6 m run @ 6.5 A needs **13 AWG / 2.6 mm²** to hold 10 % drop at 5 V | [PRAC] https://quinled.info/24v-power-distribution-for-5v-leds/ |

Fuses: inline blade fuse close to the PSU, sized just above the branch load and below the wire rating; common values 3 A / 5 A / 10 A. [PRAC] https://zelco.co.uk/blogs/wled-user-guide/wled-power-injection-when-where-and-how · https://meteormakers.com/article/ws2812b-wled-power-injection-wire-gauge-guide/

## 6. Cables, connectors, hardware

| Item | Real numbers | Source |
|---|---|---|
| JST SM connector system | **2.5 mm pitch**, rated **3 A / 250 V**, wire range **AWG 28–22** (0.08–0.33 mm²), contact insulation OD 1.2–1.8 mm | [DS] JST SM series datasheet https://smdua.in.ua/image/pdf/JST-SM.pdf |
| JST SM 3-pin housings | receptacle SMR-03V ≈ 10.5 × 8.0 mm face, plug SMP-03V ≈ 11.7 × 7.4 mm; mated pair ≈ 18–29 mm long depending on panel mount | [DS] http://www.datasheet.hk/view_online.php?id=1507163&file=0255%5Csmr-02v-n_151243.pdf · https://www.diyelectronics.co.za/store/prototyping/2423-jst-sm-3-way-1-row-straight-male-connector.html |
| JST-SM pigtails as sold for pixel strips | typically **20 AWG** wire, **15 cm** leads; "light-duty — fine for signal and short power runs, not for power distribution" | [SHOP] https://alexlighting.cc/led-pixel-strip-connectors-jst-xlr-waterproof/ · https://dns-proxy-poc.azurewebsites.net/products/connectors-accessories |
| DC barrel jack | **5.5 × 2.1 mm**, centre-positive standard (beware 5.5 × 2.5 look-alike) | [SHOP] https://powerefficiency.com/led-strip-light-power-connector/ |
| WAGO 221-412 (2-lever) | **13.2 × 8.4 × 18.8 mm**, 0.14–4 mm² (24–12 AWG), 450 V / 32 A EN (20 A UL), strip length 11 mm | [DS] https://docs.rs-online.com/7cd4/A700000008702365.pdf |
| WAGO 221-413 (3-lever) | 18.8 × 8.4 × 18.6 mm, same wire range | [DS] https://www.ledsupply.com/accessories/wago-221-series |
| Cable glands (app buy list cross-check) | PG7 thread clamps **3–6.5 mm** cable; M12×1.5 is a *different* thread standard from PG7 — a gland is one or the other | [MFR] standard gland specs; app buy-list text in `export/assembly.ts` |
| Wire holes in printed letter backs | **5 mm** daisy-chain hole (competitor tool default) | [SHOP] https://3dmakerbench.com/channel-letter-sign-maker |
| Cable pass-through in printed letters | default **5.5 mm** | [SHOP] https://formakit3d.com/en/tools/sign/ |
| Mounting screws for modules | modules are tape + screw-tab mounted; M3-class screws are the in-sign norm (app buy list already specifies M3 × 10 self-tapping stainless) | [DS] https://sloanled.com/downloads/ProductBrochure-SloanLEDPrism12-Global.pdf |
| Silicone hook-up wire OD | 20 AWG silicone wire ≈ 1.8–1.9 mm OD per conductor — **UNVERIFIED** at datasheet grade in this pass; treat JST's 1.2–1.8 mm insulation-OD range (above) as the sourced bound | [DS] JST SM datasheet (insulation OD range) |

## 7. Printed-letter construction practice (depths & faces)

| Value | Number | Source |
|---|---|---|
| Letter depth, usual range | **25–35 mm** usual; 30 mm default; deeper for bigger letters so LEDs blend | [SHOP] https://formakit3d.com/en/tools/sign/ · https://3dmakerbench.com/channel-letter-sign-maker |
| Lightbox cavity depth | **30–45 mm**; never shallower than ≈18 mm or hotspots show | [SHOP] https://docs.mint.gg/guides/3d-printing-led-lightboxes-neon-channel-letters-and-diffuser-faces-guide |
| Printed diffuser face thickness | **0.6–0.8 mm** (lightbox faces) · 1–1.4 mm (snap-on covers) · 1.2–2.0 mm (letter-lamp lids) | [SHOP] https://docs.mint.gg/guides/3d-printing-led-lightboxes-neon-channel-letters-and-diffuser-faces-guide · https://formakit3d.com/en/tools/sign/ · https://makerworld.com/en/models/3244649-letter-lamp-customizable-led-initial-light?from=search |
| Laser-cut acrylic face | **3 mm opal acrylic** is the default pairing with printed shells | [SHOP] https://3dmakerbench.com/channel-letter-sign-maker |
| Wall thickness | 1.6 mm default (1.2–3 mm), 3–4 perimeters; paint/line interior white for evenness | [SHOP] https://3dmakerbench.com/channel-letter-sign-maker · https://formakit3d.com/en/tools/sign/ |

## 8. Controllers (WLED class)

| Board | Real size | Source |
|---|---|---|
| ESP32-DevKitC V4 (the generic WLED brain) | PCB **48.26 × 27.94 × 1.6 mm**; 54.3 mm overall incl. antenna overhang; 2×19 pins @ 2.54 mm pitch, rows 25.4 mm apart; **no mounting holes** | [DS] Espressif dimension drawing, via https://kapycad.com/en/academy/standards/esp32-and-microcontrollers and https://www.teachmemicro.com/3d-printed-esp32-enclosure-design/ |
| QuinLED Dig-Uno (pre-assembled v4) | ≈ **50 × 40 × 25 mm** assembled; M2/M2.5 mounting holes | [MFR] https://quinled.info/quinled-dig-uno-pre-assembled-v4-specifications/ · https://wiki.rockstable.it/wled |
| QuinLED Dig-Quad (pre-assembled v4) | ≈ **100 × 50 × 25 mm** assembled; 4× M2.5 mounting holes; 5.08 mm output terminals | [MFR] https://quinled.info/quinled-dig-quad-pre-assembled-v4-specifications/ |
| Wemos D1 mini / D32 mini (Dig-Uno's swappable brain) | PCB footprint class 5 × 4 cm carrier; module itself ≈34 × 26 mm — module-only dims **UNVERIFIED** at datasheet grade in this pass | [MFR] https://quinled.info/quinled-dig-uno-diy-v3-hardware-guide/ |

---

## 9. AUDIT — the app vs reality

App constants read from `app/src/led/products.ts`, `led/power.ts`, `led/layout.ts`, `checks/step3.ts`, `kernel/part-set.ts`, `weather/weatherproof.ts`, `state/project.ts`, `export/assembly.ts` on 2026-12-22. Severity: 🔴 wrong/invented with build consequences · 🟠 materially off · 🟡 simplification worth fixing · 🟢 matches reality.

| # | App value (where) | Real value | Verdict |
|---|---|---|---|
| A1 | `strip-5mm-60`: 5 mm wide, **12 V**, 60/m, **4.8 W/m**, cut 50 mm | No mainstream 5 mm 60/m addressable strip exists. 60/m pixel strip is 10 mm wide; 12 V WS2811 60/m is **14.4 W/m**, cut 50 mm | 🔴 **Invented product + power understated 3×.** A PSU sized from 4.8 W/m is dangerously undersized. Delete or replace with a real 8 mm 2835 product |
| A2 | `strip-8mm-60`: 8 mm, 12 V, 9.6 W/m, cut 50 mm | 8 mm addressable exists (2835 WS2811) but the volume product is 10 mm; 60/m 5050 = 14.4 W/m; cut 50 mm ✓ for 12 V | 🟠 Width plausible-but-rare; **W/m understated ~33 %** |
| A3 | `strip-8mm-120`: 8 mm, 120/m, 14.4 W/m, cut 25 mm | 120/m pixel strip is normally 10–12 mm wide; per-LED max ≈0.2–0.3 W → 120/m ≈ 24 W/m class | 🟠 Width and W/m both off; cut 25 mm only true for a 12 V 3-LED group at 120/m (37.5 mm is the real group: 3 × 8.33 mm = 25 mm — actually ✓ at 12 V). Keep cut, fix width/power |
| A4 | `strip-10mm-120-24v`: cut **100 mm** at 24 V, 120/m | 24 V group = 6 LEDs; at 120/m that's **50 mm**, not 100 mm (100 mm is 24 V at 60/m) | 🔴 **Cut interval wrong 2×** — kit instructions would tell users to cut where no cut mark exists |
| A5 | All strips: height 2 mm | IP20 strip ≈2.0–2.13 mm ✓ (IP65 ≈2.5–3 mm, not distinguished) | 🟢 (add IP65 height if sleeved option is kept) |
| A6 | All strips: `minBendRadiusMm: 25` | No datasheet-grade source found for plain flexible strip bend radius in this pass | 🟡 **UNVERIFIED** — keep as labelled assumption or drop the number from checks |
| A7 | `module-3led`: body 15 mm wide × 7 mm high, pitch 110 mm, 0.72 W, cable 3.5 mm | Real 3-LED modules: 61–85 mm **long** × 15–20 mm wide × **9.5–12 mm** high; 0.72–1.32 W; string wire spacing 89 mm (generic) to 203 mm max (Sloan) | 🟠 Height understated (7 vs ≥9.5); **module length not modelled at all** — a 77 mm module cannot follow a tight medial-axis path like a point; 110 mm pitch is inside the real range ✓; 0.72 W matches only the lowest-power (red/economy) modules — whites are 0.92–1.2 W |
| A8 | `neon-6x12`: bend radius **30 mm**, cut 25 mm, 9.6 W/m, 120 LED/m | Cut 25 mm ✓ (12 V); ≈10 W/m ✓; 120/m ✓; min bend **diameter** 20 mm → **radius ≈10 mm** (Gindestar); radius 15 mm class (ATOM) | 🟠 **Bend radius overstated 2–3×** (app likely read a diameter as a radius — the exact confusion Plotcaster warns about). EL-02/joint checks reject letter shapes real neon flex can actually form |
| A9 | `neon-8x16`: bend radius **40 mm**, cut 25 mm, 14.4 W/m | Min bend diameter 30 mm → **radius 15 mm**; cut 25 mm ✓ at 12 V (10 or 50 mm on common 24 V variants); ≈10 W/m typical | 🟠 Bend radius overstated ~2.7×; W/m at the high end |
| A10 | `PSU_SIZES` dims: 100 W = 130×60×35; 150 W = 160×98×**42**; 200 W = 180×100×45; 60 W = 110×50×32 | Mean Well LRS: 100 W = **129×97×30**; 150 W = **159×97×30**; 200 W = **215×115×30**; LRS-75 = 99×97×30. **Every LRS is 30 mm tall and ≥97 mm wide from 75 W up** | 🔴 **PSU footprint geometry is invented.** The Step 4 "PSU fits inside the letter" check and the 3D PSU box use a 60 mm-wide 100 W brick that does not exist; the real one is 97 mm wide. Fit verdicts are wrong in both directions (too narrow, too tall) |
| A11 | `PSU_SIZES` wattage ladder 15/24/36/60/100/150/200/250/350 W | LRS ladder is 35/50/75/100/150/200 W; the 15/24/36/60 W entries match no named product (generic wall bricks exist but are **UNVERIFIED** as dimensioned) | 🟠 Replace ladder with LRS 35/50/75/100/150/200 + dims from §4.1 |
| A12 | `PSU_HEADROOM = 1.3`, `PSU_MAX_LOAD_PCT = 80` | 80 % loading rule is real practice (size ≥ load × 1.25). ×1.3 headroom ⇒ 76.9 % max load — consistent, slightly conservative | 🟢 Keep; note the two constants should say the same thing (1.25 vs 1.3) |
| A13 | `LOOP_OHM_PER_M = 0.035` described as "0.5 mm² copper ≈ 35 mΩ **per metre of loop (out + back)**" | 35 mΩ/m is the **single-conductor** resistance of 0.5 mm² copper. The **loop is 70 mΩ/m** | 🔴 **Physics error, drop underestimated 2×** everywhere `estimateDrop` and `loopOhmPerM` (power.ts scales all gauges from this anchor) are used. Signs the app passes at 3 % drop are really at ~6 % — past its own 5 % block line |
| A14 | `INJECTION_EVERY_MM = 5000` at 12 V (R9 re-feed) | 12 V practice: re-feed ≈ every 5 m at 60/m ✓ | 🟢 Correct for 12 V — but see A15 |
| A15 | **No 5 V product exists in the app**; project voltage is locked to the product, and all products are 12/24 V | The default maker strip (WS2812B/SK6812) is **5 V**, needing injection every **100–200 LEDs (≈1.7–3.3 m)**, 60 mA/px design current | 🔴 **The most-used real configuration is unrepresentable.** If a 5 V strip is ever added with the 5 m rule it will be wrong by ~2–3×; the drop model and injection logic must become voltage-aware per §5 |
| A16 | `WIRE_GAUGES` ampacities: 22 AWG→3 A, 20→5 A, 18→7 A, 16→10 A ("conservative continuous") | WLED-community practice is stricter: 20 AWG min ≤3 A, 18 AWG for 3–7 A, 16 AWG for 7–12 A (i.e. roughly one gauge fatter than the app allows at 5–10 A) | 🟠 App ampacities are chassis-wiring-plausible but **optimistic vs the community practice the app claims to follow**; combined with A13 the drop/ampacity model is doubly generous |
| A17 | `fuseFor`: smallest blade fuse ≥ amps × 1.25; sizes 1–30 A standard blade | Matches practice (fuse just above load, below wire rating; 3/5/10 A common) | 🟢 |
| A18 | Wire-hole diameter = max(5, cable + 1.5) → 5 mm; neon hole 5 mm | Competitor printed-letter tools: 5 mm wire hole, 5.5 mm cable pass-through | 🟢 |
| A19 | `cableMm` 3.0 (strips/neon), 3.5 (modules) as a single round "cable" | Real feed is a JST-SM pigtail: 3 loose 20–22 AWG wires, insulation OD 1.2–1.8 mm each (JST DS); the JST-SM pair itself is ~10.5 mm wide and rated only **3 A** | 🟡 Geometry simplification is workable for hole sizing, but the app never warns that the strip's own JST-SM pigtail is a **3 A bottleneck** — long/high-current branches must be soldered or WAGO-spliced, not plugged |
| A20 | `FACE_T_MM = 2` (printed diffuser face) | Printed faces that diffuse without dimming: **0.6–2.0 mm** (0.6–0.8 lightbox, 1–1.4 snap covers, 1.2–2.0 lids); 3 mm is the *acrylic* standard | 🟡 2 mm is the top of the printed range — will read dimmer than maker practice; consider 1.2 mm printed / 3 mm acrylic split |
| A21 | Depth: default 40 mm, clamp 24–120 mm | Maker practice: 25–35 mm usual, ≥18 mm floor, 30–45 mm lightbox range | 🟢 Range and default are inside real practice |
| A22 | Diffusion verdict: D/P ≥ 1.5 "even", ≥ 1.0 "scallop", < 1 "dots" (EL-07) | No datasheet states this ratio; it is a maker rule of thumb. Trade layout guides with batwing modules allow spacing/depth ≈ 2.7 — but those are lensed modules, not bare 120° strip | 🟡 Defensible for bare strip; **label it practice, not spec**, and don't apply strip ratios to modules |
| A23 | `STRIP_CLEARANCE_MM = 2` (EL-01 needs strip width + 2 mm clear) | Identical rule in production elsewhere: inside stroke = strip width + 2 mm | 🟢 |
| A24 | GLAND: boss OD 20 × 6 proud, Ø12.5 through; buy list "Cable gland M12×1.5 / PG7 (clamps 3–6.5 mm)" | Ø12.5 hole suits an M12 gland ✓; PG7 clamping range 3–6.5 mm ✓ — but **M12×1.5 and PG7 are different thread standards**; one gland can't be both | 🟡 Fix buy-list wording to one standard (PG7 *or* M12×1.5) |
| A25 | Drain holes Ø3 / Ø4 mm by profile (`weatherproof.ts`) | No sourced trade standard found in this pass | 🟡 **UNVERIFIED** — plausible, keep labelled as design choice |
| A26 | Buy list: "M3 × 10 self-tapping screws, stainless" | Modules are tape + screw-tab mounted (Sloan DS); M3-class is the in-sign norm | 🟢 |
| A27 | `SERVICE_LOOP_MM = 20` (power.ts) | No source | 🟡 **UNVERIFIED** minor — harmless allowance, label as allowance |
| A28 | **No controller is modelled anywhere** — no ESP32/WLED board in products, scenes, or buy list | Real builds need one: DevKitC V4 48.26 × 27.94 mm (no mounting holes), Dig-Uno ≈50 × 40 × 25 mm, Dig-Quad ≈100 × 50 × 25 mm (§8) | 🔴 **Missing component class.** A sign designed in the app has no controller in its kit, no fit check, and no place in the Step 4 scene. Add a controller library with the §8 dims |
| A29 | Module layout follows the medial-axis path at 110 mm pitch (led/layout.ts) | Real modules are rigid 61–85 mm bodies on a wire string; they are placed in rows/strings, and spacing is set by the depth guide (§2), not by a centreline path | 🟠 Module placement model should be string/row-based with the §2 spacing-vs-depth table, not path-following points |
| A30 | Project default product `strip-8mm-60`, voltage 12 V | The sign the average user will actually build uses 5 V WS2812B 10 mm or 12 V WS2811 10 mm | 🟡 Default to a real volume product (see adoption R1) |

---

## 10. Recommended adoptions (sourced values only)

| # | Adopt | From |
|---|---|---|
| R1 | Replace the strip library with real SKUs: **WS2812B 5 V 10 mm 60/m** (cut/LED, 14.4 W/m rated, 60 mA/px design), **WS2811 12 V 10 mm 60/m** (cut 50 mm, 14.4 W/m), **WS2811 24 V 10 mm 60/m** (cut 100 mm), **WS2812B 5 V 12 mm 144/m** (cut/LED), plus the existing neon flex. Delete `strip-5mm-60` | §1 |
| R2 | Fix `LOOP_OHM_PER_M` to **0.070 Ω/m loop for 0.5 mm²** and rescale gauges (22 AWG 0.106, 20 AWG 0.070, 18 AWG 0.043, 16 AWG 0.027 Ω/m loop) | §5 |
| R3 | Make injection voltage-aware: **5 V → every 100–200 LEDs (≈2 m at 60/m); 12 V → 5 m; 24 V → 5–10 m** | §5 |
| R4 | Replace `PSU_SIZES` with the Mean Well LRS ladder and true dims: 35 W 99×82×30 · 50 W 99×82×30 · 75 W 99×97×30 · 100 W 129×97×30 · 150 W 159×97×30 · 200 W 215×115×30. Re-run the inside-letter fit check with the 97 mm width | §4.1 |
| R5 | Neon bend radii: **6×12 → 15 mm radius** (conservative vs the 10–15 mm sourced range), **8×16 → 15 mm radius**; keep cut 25 mm at 12 V, add 50 mm at 24 V | §3 |
| R6 | Modules: model a real body **77 × 18 × 9.5 mm, 0.92 W** (SloanLED Prism12 class), string pitch selectable 90–200 mm, spacing-vs-depth from the §2 layout table; place as strings/rows, not path points | §2 |
| R7 | Add a controller library: ESP32-DevKitC V4 (48.26 × 27.94 mm, header-cradle mount, no holes), QuinLED Dig-Uno (≈50 × 40 × 25), Dig-Quad (≈100 × 50 × 25) — with fit check + buy-list entries | §8 |
| R8 | Add the JST-SM **3 A pigtail limit** as a check: any branch over 3 A must be solder/WAGO-fed, not JST-plugged; add WAGO 221-412/413 (13.2 × 8.4 × 18.8 / 18.8 × 8.4 × 18.6 mm) and 5.5 × 2.1 mm barrel to the buy-list vocabulary | §6 |
| R9 | Split face thickness: **1.2 mm printed diffuser / 3 mm opal acrylic** options instead of a flat 2 mm | §7 |
| R10 | Align PSU constants: headroom ×1.25 ⇔ 80 % max load (pick one statement) | §4.2 |
| R11 | Fix the gland buy-list line to a single thread standard (PG7, clamps 3–6.5 mm) | §6 |
| R12 | Label practice-vs-spec in the UI copy wherever EL-07's D/P ratio, strip bend radius, drain diameters, or the service loop are presented — they are practice/assumptions, not datasheet values | §9 A6/A22/A25/A27 |

**Explicitly NOT adopted (UNVERIFIED in this pass):** neon end-cap and mounting-clip exact dimensions; Wemos D1/D32 mini module-only dimensions; silicone-wire OD at datasheet grade; plain-strip minimum bend radius; drain-hole diameters. Each needs a datasheet or a caliper before it enters the app.

*Research method: manufacturer datasheets (Mean Well LRS, SloanLED Prism12, AgiLight SignRayz, JST SM, WAGO 221, ATOM MaxiFlex) preferred; sign-shop/specialist sources (We Love LEDs, Plotcaster, FormaKit, 3DMakerBench) for printed-letter practice; WLED/QuinLED community sources (QuinLED, WLED guides, ledlab, Meteor Makers, Zelco) labelled [PRAC] for injection/derating practice. Researched 2026-12-22.*
