# Verifying your work

Part of the `nodality` skill. Read it when the task needs it; the
workflow and house rules in `../SKILL.md` always apply.

## Verifying your work

- **`check_page` works without the MCP too:** `npx nodality check
  upload/*.html --base=http://localhost:4000/` (or `import { checkPage }
  from "nodality/check"`). Pass `--base` for a prerendered site, or its fonts
  and `/assets/` do not load and text is measured in a fallback face. It exits
  1 on findings, and on a shop page reports `LOADING_LAYOUT_SHIFT` when the
  product's loading copy sits somewhere other than the loaded element.
- **Read `FAINT_TEXT` from `check_page`.** It reports small text that passes
  WCAG and still reads faint (APCA), the usual case on mid-tone backgrounds.
  Fix with weight, a lighter or darker ground, or size; not by ignoring it.
- **A raster effect can break text that passes on its colours.** On a page
  whose scripts start effects, `check_page` also measures the text as drawn.
  `EFFECT_LOW_CONTRAST` (an error) means the text falls under the contrast
  minimum only with the effect on. `EFFECT_BREAKS_TEXT` (a warning) means the
  letters change shape, and it is often deliberate on a headline, so judge it.
  `EFFECT_LOSES_CONTENT` (a warning) means browsers without HTML-in-Canvas lose
  an image, a web font, a CSS animation, or margins and sizes set in a
  stylesheet under the effect. With `got: "layout"` the canvas moves the text
  whatever the op: put the effect on a plain block around that element. With
  `got: "nothing drawn"` the page has more effects than the browser keeps
  drawing, about 16 in Chrome, and visitors may see nothing there. The
  others name the op by its number in the chain. Lower that op, or move the
  text out of it.
- **`not measured` is not a pass.** The check reads a page at rest, so pointer
  effects (`by: "hover"`, `stir`) and `echo` are listed there. Look at those
  yourself. "No effect started" on a page that should have one means its script
  did not run or started it later. A file from `preview` runs no scripts and so
  has no effects: check the served page with `--base`. Three things are easy to
  miss: an effect that starts more than half a second after the others is not
  seen, one that the page swaps on scroll is measured after the swap, and on
  text that a `layout` warning names, damage by an op is not reported as an
  error. Do not check untrusted
  HTML with `--base`: its scripts then run as that server's own.
- **`PARAM_OUT_OF_RANGE` from `validate_nodes`** is a value the effect's own code
  clamps, replaces or cannot read (`size: 0`, `ink: "#fff"`), or one outside the
  range the effect is made for (`strength: 2` on `edges`). It needs no
  browser. `mask`, `noise`, `merge`, `echo` and `blobs`, and `points` and
  `animation` on `copy`, have no such limits and are not checked.
- **Verify a morph by progress, not by DOM presence.** The destination
  view is inserted before capture begins, so "the element exists" passes
  even when the transition hangs. Assert that the animation *progressed*
  (or landed state + painted output), and unwind with `back`/`go_back`
  to check the reverse path.
- **Add a negative control.** When you write a check, break the thing
  once and confirm the check fails; a check that cannot fail is not a
  check.
- **Prerender caveat:** the jsdom build silently drops CSS `min()` /
  `clamp()`. If the design depends on them, verify in a real browser,
  not in the preview file.
