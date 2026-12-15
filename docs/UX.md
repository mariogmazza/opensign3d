# Studio interaction standards

Design for the first project, not the feature inventory. Use the workplane as the main surface and expose specialist fabrication tools when relevant.

## References and implementation

- [Apple HIG — Onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding): learn by doing in the real workspace; make guidance optional.
- [Apple HIG — Design principles](https://developer.apple.com/design/human-interface-guidelines/design-principles): clear purpose, consistent interactions and feedback.
- [Apple HIG — Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons): generous hit areas; aim for at least 44 CSS px in the web interface.
- [Microsoft Fluent 2 — Accessibility](https://fluent2.microsoft.design/accessibility): predictable hierarchy, keyboard focus, readable headings and layouts that adapt.
- [Microsoft Fluent 2 — Message bars](https://fluent2.microsoft.design/components/web/react/core/messagebar/usage): short actionable feedback with a next step.
- [Nielsen Norman Group — Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/): keep advanced controls out of the beginner path.
- [Nielsen Norman Group — Onboarding and Contextual Help](https://www.nngroup.com/articles/onboarding-tutorials/): place help near the task rather than expecting people to memorize it.

## Acceptance checklist for future changes

- A new user can create artwork, size it, select fabrication method, style it, review it and export without needing external instructions.
- Every step has a real state check, a short explanation and an actionable way to fix issues; distinguish errors, advisory warnings and user-reviewed steps.
- Keep guide optional, reversible and independent of project edits. Invalidate reviewed steps when relevant design inputs change.
- Put essential text on the control itself or nearby; never rely only on hover or color. Use semantic labels, visible keyboard focus and status announcements.
- Prefer one prominent action in each workflow surface; use system typography, restrained colors, spacing and consistent corner radii.
- Check desktop, tablet portrait/landscape and small phone layouts. Touch targets should be reachable without precision pointing. Preserve canvas space and avoid needless animation.
- Keep safe WebGL launch and bounded on-demand rendering. Do not add permanent render loops, costly visual effects or automatic geometry operations.
- Distinguish app checks from manufacturing validation. Always recommend inspecting the exported file in a slicer/CAM tool; never imply a fit estimate is a print guarantee.

## Release checks

Run unit tests and Chromium browser smoke tests, including invalid input, recovery, guide dismissal, restarting, project preservation and offline startup. Actual iPad Safari/Apple Pencil behavior, visual review and screen-reader usability require additional manual testing.
