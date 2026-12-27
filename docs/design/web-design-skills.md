# Setup prompt: web design skills

Paste this whole file into your AI assistant. Below are three skills. Save each as its own skill if you can; otherwise follow all three as standing instructions. Use them on every website, landing page and app interface.

===== SKILL: hero-section-design =====

---
name: "hero-section-design"
description: "Design and build website hero sections and landing page tops. Use for any website, landing page, redesign or 'make it look better' request, even if 'hero' is never said."
---

# Hero section design

The first screen decides whether a visitor stays. It must answer: what is this, who is it for, what do I do next.

## Workflow
1. Write one line each: audience, the offer, the single main action, the proof available. Use only real proof. Never invent clients, numbers or reviews.
2. Look at 3-5 real examples (supahero.io is a gallery of hero sections). Take layout ideas, never copy text, images or brand styling.
3. Sketch 3 clearly different directions and pick one, or show all three:
   - Type-led: huge headline, little else. Strong words, weak photos.
   - Photo or video full bleed: real work to show (trades, property, surveying).
   - Split: copy left, product or image right. Software and services.
   - Product demo: the app itself running. Tools.
   - Data or map motif: technical firms, drawn from their own material.
4. Build mobile first at 390px, then 1440px.
5. Screenshot both and fix what you see before calling it done.

## Rules
- Headline: 4-10 words, states the outcome or service plus place if local.
- Subhead: one or two sentences, under about 25 words.
- One primary button, at most one quieter secondary. Button text names the action.
- Headline size with clamp(), line height 0.95-1.15, lines balanced (text-wrap: balance).
- Text contrast at least 4.5:1, including over images (add a scrim).
- Headline and button visible without scrolling on a phone.
- Main image preloaded and sized; aim for largest paint under 2.5s.
- Avoid the generic look: purple gradient, centered everything, three identical cards, emoji icons.

## When handing the job to another builder AI
Write a prompt with: goal and audience; exact copy; layout per breakpoint; type, colors as hex, spacing; each motion with trigger, duration and easing; assets; accessibility and speed limits; what not to do.
===== SKILL: web-motion-and-text =====

---
name: "web-motion-and-text"
description: "Add tasteful animation and animated text to websites and apps. Use for any motion, scroll effect, hover, kinetic headline, playful or cute text, or when a page feels flat."
---

# Web motion and animated text

Motion should direct the eye or confirm an action. One signature effect per page; everything else quiet.

## Choose the lightest tool
1. CSS transitions and keyframes.
2. CSS scroll-driven animations, with a static fallback.
3. Motion (motion.dev) for React, springs and gestures.
4. GSAP for long scroll timelines.
5. Canvas or WebGL only for a true centerpiece.
Ready-made components: originkit.dev (animated React and Framer pieces). Check each one's license and test it before shipping.

## Timing
- Hover and press: 100-200ms. Reveals: 300-600ms. Ease out for entering, ease in for leaving.
- Stagger words 40-80ms, letters 15-30ms. Text intro finishes within about 1.2s.

## Text recipes
- Rise-in words: each word in an overflow-hidden wrapper, translateY(100%) to 0.
- Blur-in: opacity 0 and blur(8px) to sharp. Short headlines only.
- Rotating word: swap one word in a fixed-width slot so layout never jumps.
- Bouncy cute letters: per-letter translateY and slight rotate with a springy cubic-bezier(.34,1.56,.64,1), pastel color per letter, rounded font. For playful brands only.
- Highlight draw: animate background-size under one phrase.

## Required
- Split text keeps the full phrase in aria-label and hides the pieces with aria-hidden.
- Honor prefers-reduced-motion with a still version.
- Animate transform and opacity, not width, height, top or left.
- Anything looping over 5 seconds can be paused.
- Content stays readable if JavaScript fails.
- Check on a phone for dropped frames.
===== SKILL: ui-components-and-fonts =====

---
name: "ui-components-and-fonts"
description: "Source UI components and open-source fonts and fit them into a project. Use when building interfaces, picking typefaces, or adding buttons, forms, pricing, navigation or tables."
---

# Components and fonts

## Components
1. Reuse what the project already has.
2. Then look at 21st.dev (React and Tailwind registry, shadcn CLI and MCP) or originkit.dev.
3. Before adding: read the source, check license and dependencies, reject anything with unexplained network calls or install scripts.
4. Restyle to the project's colors, spacing and type so it does not look pasted in.
5. Test keyboard use, focus states, mobile width and empty, loading and error states.
Account signups, paid unlocks and copied paid content are the owner's decision; ask.
If the project is not React, rebuild the idea in its own stack.

## Fonts
- Sources: usemodify.com (curated libre typefaces), Velvetyne, Google Fonts, Fontshare.
- Read each font's license (OFL differs from 'free to download'). Keep the license file in the repo.
- Two families at most: one with character for headlines, one plain for reading.
- Self-host WOFF2, subset, font-display: swap, preload only what the first screen needs.
- Body 16px or more, line height about 1.5, lines 45-75 characters.
- Experimental fonts are for large display text only.
- Confirm the font has every character needed, including numbers, degree and prime marks for survey work.
## OpenSign3D motion workflow

Use the [GiveMotion skill](https://github.com/givemotion/givemotion/blob/main/skills/givemotion/SKILL.md)
and its UI demo recipe for visual aids in the editor and the later landing-page pass.
Keep the actual controls usable without motion. Show one action at a time,
let the user start and pause the example, and keep the instructions readable
without video. Review the phone layout and desktop layout before release.

The first example is motion/cut.html, authored with GiveMotion 0.1.9. Run
`npx givemotion@0.1.9 review motion/cut.html` and render to a temporary
MP4 outside public/. Copy the approved clip to public/cut-guide.mp4 and
transcode the WebM fallback with FFmpeg VP9. Keep both in the offline cache.
