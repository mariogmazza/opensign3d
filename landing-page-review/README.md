# OpenSign3D landing page · design review

This is a review copy of the landing page, not a replacement for the live editor. It includes the real 28-second editor demo, four video chapters, English captions, and three editable sign samples.

## Open the page

1. On this branch, choose **Code → Download ZIP**, extract it, and open a terminal in the extracted folder.
2. With Python 3 installed, run `python3 landing-page-review/preview.py` (on Windows, use `py landing-page-review/preview.py`).
3. Open **http://localhost:8081/**. Press Ctrl+C in the terminal to stop it. This serves only the landing page; no account or dependencies are required.

For a phone or tablet on the same **trusted local Wi-Fi**, add `--bind 0.0.0.0` and open `http://<computer-local-IP>:8081/` on the device. Don't use a public network or port-forward the server. To get ordinary HTML/CSS/JS and media files for a different static host, use `--export /path/to/new-folder`. The tool restores the original MP4 and WebP files from text-encoded copies and checks their hashes.

## What to review

- **First impression:** Can a beginner tell what the app does, and which button to use, without scrolling? Does the page feel cohesive?
- **Phone, tablet, desktop:** Check narrow portrait, tablet portrait/landscape, and desktop. Try the menu links, both calls to action, and Back to top. Watch for crowded text, clipped controls, and awkward spacing.
- **Video:** Play, pause, scrub, enable captions, try fullscreen, and click all four chapter buttons. Check that the editor controls in the video are legible.
- **Samples:** Download After Dark, Studio 07, and Workshop; open them in the editor via **Open a saved project**. Confirm the difference between the LED, solid, and laser-cut workflows is easy to understand.
- **Accessibility:** Tab through the page. Flag weak contrast, unclear focus, or anything hard to reach by touch or keyboard.

When sharing feedback, include the device/browser, what you tried, what you expected, and a screenshot if it helps. Real-device fullscreen and mobile download behavior are especially useful to check.
