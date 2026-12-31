# Changelog

Generated per release from the source diff.

## 1.7.0 — 2026-12-31

### Added
- CLI `check` command and MCP `check_page` tool now measure raster/canvas effects against the text drawn beneath them: errors for `EFFECT_LOW_CONTRAST`, and warnings for `EFFECT_BREAKS_TEXT` and `EFFECT_LOSES_CONTENT`.
- `check_page` tool gains an `effects` option (boolean, default `true`) to skip the effects check.
- CLI `check` gains a `--no-effects` flag, matching the MCP option.
- CLI `check` output now prints warnings, effect measurement summaries (`effects measured in …`), and `not measured` notes for effects/ops that couldn't be assessed.
- `checkPage` accepts new options `effects`, `effectsBrowser` (`"chrome"` or `"chromium"`), and `effectsLimitMs`.
- `checkPage` result now includes `warnings` and, when effects were checked, an `effects` field (`browser`, `backends`, `renders`, `chains`, `notMeasured`).
- New export `printable` from `lib/check-page.js`: strips control/direction-mark characters from a report before printing.
- New exports from `lib/codegen.js`: `scriptJson` (JSON safe to embed in a `<script>` element) and `cssUrl` (safely quoted CSS `url(...)` value).
- New internal module `lib/check-effects.js` implementing the effects measurement engine (not a public API).
- Documented several previously-undocumented `Link` options via inline `//@` annotations (no behavior change): `onTap`, `tags`, `id`, `preffersId`, `class`, `blastData`, `fluidc`, `clampc`, `align`, `type`, `url`, `text`, `data`, `shadow`, `stroke`, `backgroundOp`, `marginOp`, `gradient`, `animation`, `blast`, `isNavA`, `span`.
- Documented `Animator`'s `bold` option via inline `//@` annotation.
- `nodality check` CLI help text now describes the effects check and the `--no-effects` flag.

### Fixed
- `Code.set` now assigns source via `textContent` instead of `innerHTML`, so code containing `<`/`>` is no longer parsed as markup.
- `Image` and `ZoomCard` now build `background-image` with a quoted, escaped `url("...")` (via `cssUrl`) instead of an unquoted template string, preventing a URL containing `)` from injecting a second background image.
- `bin/nodality.mjs` fanout now uses function-form `String.replace` callbacks for title/body/JSON-LD injection, avoiding `$&`/`$'`/`` $` `` being interpreted as replacement patterns when present in item text.
- Fanout JSON-LD is now serialized with `scriptJson` instead of `JSON.stringify`, escaping `<`, U+2028 and U+2029 so item text can't prematurely close the `<script>` tag or break the JS parser.
- `mcp-server.mjs` and CLI `check` now handle `SIGTERM`/`SIGHUP` by exiting (143/129) so Playwright's browser is closed instead of left orphaned.

### Changed
- `check_page` MCP tool and CLI `check` now run the output of `checkPage` through `printable` before returning/printing it.
- MCP tool description and CLI help text for `check`/`check_page` expanded to document the new effects-check behavior.

### Breaking
- `Code` shows its `code` as plain text. Pass plain source, not HTML: `&lt;`, `<br>` and ready-made highlighting now appear as characters.
- `checkPage`'s returned object now always includes a `warnings` array; code that enumerates or asserts the exact shape of the result may need updating.

## 1.6.0 — 2026-11-27

### Added
- New export `entryRange(entry, bare)`: resolves the viewport `[lo, hi]` range of a `resprop`/`respad`/`resmar` entry (named tier, `[lo, hi]` pair, `{min, max}`, or bare number), returning `null` for container/media entries.
- New export `declaredWidths(elements)`: collects every viewport width at which the spec declares a change (resprop/respad/resmar range edges, nav `breakpoint`s), for use as extra sample points.
- `respond()` now samples at these declared widths automatically unless `opts.declared === false`.
- New `opts.neighbours` (ablation: `false` disables sampling at other groups' switch widths).
- New `opts.nested` (ablation: `false` disables stacking/overflow accounting between nested groups, treating all groups as one batch).
- New `opts.affineTries` to control the number of bracket probe attempts for affine-fit certification (previously hardcoded to 3).
- Per-group measurement reports now include `own` (fit ignoring ancestors) and, when relevant, `ancestors` (overflow inherited from an enclosing row).

### Changed
- `respond()`'s solving strategy is now a single top-down pass instead of iterating multiple passes (`maxPasses` is no longer used/read from `opts`): groups are ordered so an outer group is solved before its descendants, and groups competing for the same row's width are solved in document order within batches.
- A nested group is now considered wide only if it fits **and** doesn't cause any enclosing row (shown as a row) to overflow; otherwise it stays narrow.
- Width sampling around declared/neighbour boundaries now also accounts for the scrollbar offset between `innerWidth` and `visualViewport`, measured from the first sample of each level, adding extra samples on both sides when an offset is detected.
- `PROBE` measurement now also computes `narrow` per group (whether a nav shows its mobile bar, or a row/grid is laid out as a column), included in each probe result.

### Breaking
- `respond()`'s result always reports `passes: 1` and `converged: true` now; these fields are kept only for compatibility with callers of earlier versions and no longer reflect actual iteration count/convergence behaviour.
- `opts.maxPasses` is no longer honored by `respond()`.

## 1.5.10 — 2026-11-25

### Fixed
- Fixed responsive properties with multiple aliases for the same CSS property (e.g. `exact` and `fontSize`) being tracked as separate keys, which could cause the value from one alias to incorrectly overwrite the other depending on sort order — e.g. a `fontSize` set at wide widths could be wiped out by an `exact` entry targeting a narrower breakpoint. All aliases for a property are now merged to a single canonical key (`exact` → `fontSize`), with the property's own name taking precedence when both are present on the same entry. Aliases that resolve to component methods are left untouched.
- Element options are now correctly looked up under any alias name for a given responsive property, not just its canonical name.

## 1.5.9 — 2026-11-25

### Added
- New `download` option on the `link` element: setting it saves the linked file instead of opening it. Pass `true` to keep the file's own name, or a string to specify the save-as filename (e.g. `"petr-vabrousek-photos.zip"`). Note: browsers only honour this for same-site files.
- `download` added to the generated parameter vocabulary (`ELEMENT_PARAM_NAMES`) and to the `a` and `cards` entries in `ELEMENT_PARAMS_BY_TYPE`, so it is recognized for typo-checking on those element types.

## 1.5.8 — 2026-11-22

### Added
- Five new element types: `tabs`, `disclosure` (native `<details>`), `scroller` (a horizontal row that snaps), `marquee` and `model` (glTF through `<model-viewer>`), exported as `Tabs`, `Disclosure`, `Scroller`, `Marquee` and `Model`.
- `loader` option on `Des.set()`: a loading curtain in the prerendered HTML that lifts once the page is ready, and fades by itself if no script takes over.
- `defaults` MCP tool parameter for `validate_nodes` and `preview`, matching `new Des().defaults({...})`: page-wide element options applied to every element that doesn't set the key itself.
- `Model`, `Disclosure`, `Tabs`, `Scroller`, `Marquee` are now recognized exports by the CLI compiler's import detection, and it now also detects usage via static method calls (e.g. `ElementMapper.lowered(...)`).
- Many new universal style options applied to every element via `commonMethods` (`STYLE_OPTIONS`): `flexDirection`, scroll-snap (`scrollSnapType`, `scrollSnapAlign`, `scrollSnapStop`), scroll margin/padding, `overscrollBehavior*`, `scrollBehavior`, multi-column (`columns`, `columnWidth`, `columnCount`, `columnFill`, `columnRule`, `breakInside`, `breakBefore`, `breakAfter`), `textWrap`, `fontStretch`, `fontVariationSettings`, `fontVariantNumeric`, `mixBlendMode`, `isolation`, `clipPath` (CSS values only), `textUnderlineOffset`, `textDecorationThickness`, `outline`, `outlineOffset`, and `cssFilter` (maps to CSS `filter`).
- `border` option now also accepts a plain CSS border shorthand string (e.g. `"1px solid #0B0B0C"`) applied to every element; existing object forms a component recognizes still work.
- `resprop` entries can now use `{min, max, ...css}`, `{container: {min, max}, ...css}` (container queries), or `{media: "...", ...css}` (any media query, e.g. reduced motion, hover, orientation), in addition to named/numeric breakpoints. Precedence: container, then media, then viewport width.
- `respad`/`resmar` now also accept `{min, max, values}` and `{container: {min, max}, values}` entry forms, matching `resprop`.
- `hover` now also responds to keyboard focus (focus-visible), not just pointer hover; new `focus` option for styles that should differ from hover; `transition` option for a verbatim CSS transition shared by hover/focus/groupHover.
- New universal interaction/accessibility options applied after every component's `set()`: `group`, `groupHover`, `aria`, `role`, `tabIndex`, `lang`, `title`, `copy` (+ `copied`), `spy` (with `spy.line`, `spy.center`), `hideOnScroll`.
- New universal motion options (behaviours module): `reveal` (with `by: "word"|"line"`, `stagger`, `once`, etc.), `count`, `pin` (including media-query variants), `scrub`.
- `onScroll` now does nothing under `prefers-reduced-motion: reduce` instead of jumping to an end state.
- `loop` honours `prefers-reduced-motion`: keyframes still run but settle instantly on the end state.
- Animations driven by `animate()` (sidebar open/close, scroll-triggered, in-view) fall back to writing the final frame instead of throwing when Web Animations or `IntersectionObserver` is unavailable (jsdom, old WebViews).
- Theme defaults now respect inheritance: a themed default no longer overwrites a value already set by an ancestor (themed component or inline style), instead of stamping every component individually.
- Composite components now release child components they created when `destroy()` is called (`_adopt`), in addition to `Des.destroy()`.
- `clipPath` only applies as a CSS value; non-CSS strings (e.g. `img`'s SVG path data) are left for the component's own handler.
- `animation` option: a bare number is now treated as seconds (`0.3` → `"0.3s"`) instead of being written verbatim.

### Fixed
- `resprop` registering the same array twice (components that call it from both their own `set()` and `commonMethods`) no longer double-applies/misreads entries, which previously caused e.g. a `{min: 900, position: "sticky"}` wrap to stay sticky at every width once rendered wide.
- `resprop`/`respad`/`resmar` now re-run on a microtask after `set()` finishes, instead of a `setTimeout(0)`, avoiding a visible layout flash on prerendered pages.
- `respad`/`resmar` (deduplicated into shared `_responsiveBox`) no longer get stuck on the last matched breakpoint's value once the viewport leaves its range; they fall back correctly to the base option or original inline value.
- `transformAnim`'s default duration no longer mutates the caller's own transform spec object.
- Fixed a typo/duration bug where `obj.op.duration` was read instead of `transform.duration`.
- `loop()` now also works on components (e.g. `RadioGroup`) that keep their root node in `el` rather than `res`.
- `shadow` design-op handling now reads the op from the active query/design node rather than only `this.options.shadow`, allowing elements to have their own unrelated `shadow` option.

### Breaking
- Wrapper elements no longer force `display: inline-block` unconditionally; it is now only applied when the element is actually an inline box. Elements that already had `display: block/flex/grid` keep that display instead of being shrunk to `inline-block`, which may change layout for existing pages relying on the old forced behavior (notably scrollers, tabs, and marquees).
- `resprop`'s `exact`/per-breakpoint descriptor keys `min`, `max`, `container`, and `media` are now reserved and excluded from being written as style properties (previously only `resprop`, `breakpoint`, `value`, `values`, `range` were excluded).

## 1.5.7 — 2026-11-13

1.5.6 was tagged but never published, so this version carries its change.

### Fixed
- Raster effects no longer turn solid black in Chrome 157, where the captured element image has no width or height. The size now comes from `getElementImageDefaultSize()`.

## 1.5.5 — 2026-11-09

### Added
- `nodality/lines` (experimental): `printLines(pair)` and `parseLines(text)`, a one-statement-per-line syntax for the pair (elements with `#id` and indented children, nodes after `+`). Parsed, never evaluated; round-trips any pair, including every cached agent generation in `evals/`. On those 44 specs it takes about 1.5× fewer tokens than compact JSON and 2.4× fewer than a JS object literal (median, o200k_base as a proxy tokenizer).
- `explainElement(nodes, id)` and the `explain_element` MCP tool: for one element, the node that decides each op and the nodes that lose, at every viewport width (arrange per width interval, raster ops per stage in apply order), computed without rendering.

### Fixed
- The agent surface refuses an excluded view at runtime (`EXCLUDED_VIEW`), even when a navigation edge leads there. Refusals no longer list excluded views, and `read_view` / `go_back` never return their content. `exclude` was enforced only in the schema.
- Pages the validator accepted no longer throw when rendered: `free`, `circle` and `polygon` without a layout or gradient node, `link-style` without `ops`, an empty `stack`, `ulist` with an op, and `span` on `code` or `table` (now skipped with a warning; span applies to text). The render contract's known-crash list is empty. `video`/`audio` without `url`, `multiswitcher` without `breakpoints` and `simple` without `react` are now `MISSING_FIELD` errors instead of render-time throws. A conformance test renders every element type with every op and fails on any accepted page that throws.

### Docs
- README: HTML-in-Canvas is stable in Chrome 157; the later 1.3.26 re-run of the agent evaluation is reported next to the FLLM figures.

## 1.5.4 — 2026-11-09

### Added
- Pages rendered with `annotate: true` also carry their nodes (one `<script type="application/json" data-nod-nodes>` after the elements), so the round trip restores the whole pair. `parseSpec(html)` returns `{ elements, nodes }`; `parseReport` and the `parse_html` MCP tool add `nodes` and `nodesExact`, and carried nodes are validated like carried elements.

## 1.5.3 — 2026-11-09

### Added
- Every op declares how its nodes combine (`lib/op-semantics.js`): `first` (later nodes ignored), `sequence` (all apply in order; raster ops within their stage) or `inert`. `describeOps()` / `list_ops` return it as `semantics`.
- `validateNodes` warns with `SHADOWED_NODE` when an earlier node already decides an element, and with `INERT_OP` for ops nothing renders (`navStyle`).
- `respond()` certifies every sample cell: each is measured at its midpoint and split while the fit is more than 1 px off a straight line, so a switch that happens and reverts between two samples is found. Reported as `certification`; `certify: false` restores the old behaviour.

### Fixed
- Generated code (`toCode()`, the code panel, `nodality compile`) escapes every value, so page text can no longer close a string and run as code. `Code` no longer wraps strings in backticks that evaluated `${…}`.
- Markdown in `Text` is escaped before tags are added; links keep an href only for http(s), mailto, tel or relative URLs; lone asterisks are not emphasis.

### Docs
- README and the `/nodality` skill no longer describe the removed inspector.

## 1.5.2 — 2026-11-08

### Removed
- The `nodality dev` inspector, the `current_selection`, `list_comments` and `resolve_comment` MCP tools, and the `nodality-current` and `nodality-apply-comments` skills.

## 1.5.1 — 2026-11-08

### Fixed
- chainReact makes its text copy only for `Text`, and skips runs whose active ranges did not change.

## 1.5.0 — 2026-11-08

### Changed
- Render core: `Des` mounts the instances the mapper builds instead of running generated source with `new Function`, so page data is never executed (five legacy demo types still run fixed source text). The code panel and `nodality compile` print the same source as before.
- `Des` owns every component it builds; `destroy()` releases them, their listeners, morphs, the agent surface and WebGL contexts.

### Added
- The `/nodality` skill is split into a router, references and task skills.
- The `nodality dev` inspector (removed again in 1.5.2).

### Fixed
- `Image` never assigns a missing URL.
- The schema generator's template-literal brace matcher; `nav`, `sideNav`, `product` and `cards` schemas list only what they accept.

## 1.4.3 — 2026-11-04

### Fixed
- `labelInput` now renders `inputType` and `required`. `inputType: "email"` used to produce a plain text box and `required: true` nothing, so the form enforced neither, for people and agents alike.

## 1.4.2 — 2026-11-04

### Fixed
- A derived submit tool no longer reports `ok: true` for a submission that did not happen. A form on a view that is not showing is refused with `FORM_NOT_IN_VIEW`, naming the view to `navigate` to; a form that its own validation stops is refused with `NOT_SUBMITTED`, naming the fields. The report now comes from the form's `submit` event.

## 1.4.1 — 2026-11-04

### Fixed
- A derived submit over `labelInput` fields sent the form empty while reporting `ok: true`; the value is now set on the control, not on its wrapper.
- `morph` with `back: true` no longer claims a form's submit button as the back control.

## 1.4.0 — 2026-11-01

### Added
- **Breakpoints from content** (`nodality/responsive`, experimental). `respond(page, spec, renderAt)` measures every `row`, `cards` grid and `nav` in a browser, solves the width at which each group's wide arrangement stops fitting, and returns the pair with one `arrange` node per interval. Deterministic; groups with authored responsive settings are skipped; nested groups are re-solved until they settle; widths where no arrangement fits are reported as `infeasible`. Needs Playwright in the caller's project. `harnessHTML()` returns a page `respond()` can drive.
- **`arrange` node.** `{ op: { name: "arrange", mode }, target, range }` switches a group's arrangement inside an inclusive width range: `column`/`row` for rows and card grids, `collapse`/`expand` for a nav. Lowered by `Des` onto `resprop` (rows, cards) or the nav `breakpoint`, replacing the built-in 700 px and 1200 px switches. Of two overlapping ranges on one element, the first declared wins. Validated by `validateNodes`.
- **Shader transitions for single-page apps** (`nodality/view-transition`). `nodalityTransition(update, { effect })` has the View Transitions API's calling convention – a router swaps `document.startViewTransition` for it – pairs elements by `view-transition-name`, and morphs each pair with a raster transition.
- **`particles` raster op** and the **`t-fluid`** and **`t-particles`** transition presets.
- The `/nodality` agent skill documents `arrange` and `respond()`.

### Fixed
- `resprop` ranges now match the integer part of a fractional (zoomed) viewport width, so adjacent ranges such as `[0, 640]` and `[641, …]` leave no half-pixel gap.
- Morph stills now respect the element's own `box-sizing` (padded boxes under `border-box` were captured too wide), drop inherited margins below the root, and keep colours painted by page CSS (white text on a coloured panel no longer flashes black).
- The live HTML-in-Canvas backend speaks both generations of the upload API (`texElementImage2D` and Chrome 155's `texElementSubImage2D`, `layoutsubtree` and `content="drawable"`) and prefers the newer one, instead of silently falling back to snapshots once the old name is removed.

## 1.3.26 — 2026-10-23

### Fixed
- Fixed a bug affecting React 19.0–19.2 where typing into a field whose value the parent kept in state could wipe the entire rendered host. This happened because the host container's `dangerouslySetInnerHTML` prop was a new `{ __html: "" }` object on every render, causing React to re-apply and clear `innerHTML` even though the content hadn't changed. The prop now uses a single frozen `EMPTY_HTML` constant so the object reference stays stable across renders. React 18 and 19.3+ were unaffected since they compare the `__html` string rather than the object reference.

## 1.3.25 — 2026-10-23

### Added
- New `nodality/react` entry point exporting `Nodality` (default and named export), a React component for hosting a Nodality render inside a React tree.
  - Supports a specification regime via `elements`, `nodes`, and `defs` props (rendered through `Des`, with `defs` passed to `Des.defs()`).
  - Supports a component-code regime via a `view` factory prop, rebuilt according to a `deps` array (same semantics as `useEffect` dependencies).
  - Accepts `className` and `style` props on the host element.
  - Emits a `<script type="application/json" data-nodality-for="...">` tag alongside the host `div` so a prerenderer can locate and prerender the specification at build time.
  - Marked `"use client"` for Next.js App Router compatibility; requires React 18+ (uses `useId`). React is an optional peer dependency.
  - Ships hand-written type declarations in `lib/react.d.ts`, including exported types `NodalityRenderable` and `NodalityProps`.

## 1.3.24 — 2026-10-06

### Added
- `colorScheme` style option (e.g. `"light"`) for setting CSS `color-scheme` on an element and its descendants, independent of the page's own color-scheme declaration.
- `nav.brandLink` option: makes the nav bar's brand a link (e.g. `"/"`) in both `DesktopBar` and `MobileBar`. Without it, the brand is not wrapped in a link.
- `video.posterBehind` option (bool): paints the poster image behind the video frame, sized per `objectFit`, so autoplaying video no longer flashes blank before the first frame renders. On by default when a poster is set; set `false` if the clip has transparency.
- New export `linkWrap` from `layout/animator.js`.

### Fixed
- `Switcher` no longer tears down and re-renders its content on every resize event — it now rebuilds only when the matched view actually changes, preventing flashes, lost focus/scroll state, and interrupted video playback on mobile (where the address bar fires resize events on scroll).
- Responsive properties set via `resprop`/breakpoints no longer reset to the CSS `initial` value as a fallback; they now fall back to the element's own current value, fixing cases like `display` incorrectly becoming `inline` outside a matched breakpoint.
- Responsive style updates are now written only when the value actually changes, instead of resetting and re-applying every property on every resize event.
- `exact` (font size) responsive updates are applied directly instead of re-running the whole `set()` pipeline on every resize.

### Changed
- `beta-desktop-bar.js` and `beta-mobile-bar.js`: internal use of the new `linkWrap` helper to wrap the rendered brand element in an anchor; the anchor uses `flex` display (not `inline-flex`) to avoid adding extra height from line descender space.
- `MobileBar`'s serialized option list now includes `brandLink` so it is carried into generated code.
- Internal rewrite of `resprop`'s breakpoint-application logic in `animator.js` (consolidated reset/override passes into a single pass); no documented behavior change beyond the fixes listed above.

### Removed
- Removed a leftover debug `<textarea>` that `Switcher` used to append to `document.body`, containing generated code; it was visible on every page using `Switcher`.

## 1.3.23 — 2026-10-05

### Fixed
- `cursor: "hand"` and `cursor: true` now correctly produce a real pointer cursor (`cursor: "pointer"`) instead of the non-standard `"hand"` keyword, which every browser except Internet Explorer ignores. Affects any element going through the common style handling in `Animator`, as well as `Image`'s `hand()` method and `Text`'s `cursor` option.
- `checkbox` elements lost the (non-functional) `cursor` option from their declared param list; `cursor` is no longer listed for `checkbox` in `ELEMENT_PARAMS_BY_TYPE`/`ELEMENT_PARAM_UNITS`.
- Bundled example markup in `element-mapper.js` updated to use `cursor: "pointer"` instead of `cursor: "hand"`.

### Changed
- `css-cursor` validation now accepts `true` as a valid value, in addition to strings, reflecting that `true` is shorthand for "pointer".
- Doc comment for `cursor` updated to note `true` means "pointer".

## 1.3.22 — 2026-10-05

### Added
- `nodality stage` now stamps `?v=<version>` cache-busting query strings into staged modules' relative import specifiers and into the bundle link inside each page's `<script type="importmap">` block, keeping bundle and modules in lockstep after an upgrade.
- New `--no-cache-bust` flag for `nodality stage` to skip this cache-busting behavior.

### Fixed
- `layout/image.js`: setting a `gpos` with only a column (or only a row) no longer writes `"undefined"` into the other grid axis, which previously caused the image to be misplaced in an implicit grid row/column.

### Changed
- `nodality stage` now writes the bundle via read/transform/write instead of a plain file copy, so it can apply cache-busting stamps.

## 1.3.21 — 2026-10-04

### Added
- New CSS-named style options available on element specs (via `STYLE_OPTIONS`): `alignContent`, `alignItems`, `justifyContent`, `justifyItems`, `justifySelf`, `aspectRatio`, `borderTop`, `borderRight`, `borderBottom`, `borderLeft`, `textDecoration`, `objectFit`, `objectPosition`, and `weight` (font-weight, previously only applied inside `commonMethods`).
- Nav bars (`DesktopBar`, `MobileBar`) and shop elements (`price`, `productData`, `productMedia`, `variantPicker`, `buy`, and other non-`product`/`store`/`cart` shop kinds) now accept the full set of CSS-named style options plus `pad`/`mar`, instead of needing `keySet` for anything beyond `font`/`color`.
- New exports from `layout/animator.js`: `STYLE_OPTIONS` and `styleOptionsOf`.
- New method `Animator.prototype.applyStyleOptions(obj)`, usable standalone by components that build their own options object.
- `Text` elements (`h1`–`h6`, `p`) now honor `exact` for font size even when `size`/`fluidc`/`clampc` are also set.
- `element-mapper.js`: `nav` bar now forwards the element's CSS-named style options to the bar itself (excluding `font`, `color`, `background`, `radius`, which keep their own handling/defaults).

### Fixed
- Bare numeric values for pixel-based style options (`radius`, `width`, `height`, `maxWidth`, `maxHeight`, `minWidth`, `minHeight`, `top`, `left`, `right`, `bottom`, `gap`) are now converted to `px` instead of being silently dropped by the browser.
- `gpos`: no longer writes `gridRow`/`gridColumn` as the literal string `"undefined"` when only one axis is given; each axis is now set only if provided.
- Typo-suggestion scoring in `validate-nodes.js` now also favors candidates that contain every letter of the mistyped key in order (e.g. suggesting `color` over `cols` for `colr`).
- `PARAM_INERT` warning message for `size` on headings/paragraphs now correctly points to `exact` instead of `keySet` for setting an exact font size.
- `known-inert.js`: removed stale entries (`nav.area`, `nav.cursor`, `nav.height`, `nav.maxHeight`, `nav.maxWidth`, `nav.opacity`, `nav.width`, `nav.zIndex`) now that `nav` actually applies these; added `checkbox.exact` and `sideNav.exact` as newly-recognized inert params (these types render their text via `Text` but don't forward element options to it).

### Changed
- `layout/animator.js`: the style-options map (`styleMap`) moved out of `commonMethods` into a module-level `STYLE_OPTIONS` constant, with application logic factored into `applyStyleOptions`. Internal refactor; behavior for existing options is unchanged aside from the fixes above.
- `lib/element-params.generated.js`: regenerated to include all new style option names across element types and units — reflects the additions above, no manual changes.
- `beta-mobile-bar.js`: generated/serialized code (`toCode`) now also includes any CSS-named style options present on the bar's options, not just the previously fixed list.
- `nav.keySet` documentation updated to clarify it's now an escape hatch only for CSS that has no dedicated option name.

## 1.3.20 — 2026-10-04

### Added
- New `nodality check <page.html>...` CLI subcommand that runs `check_page`-style checks on rendered HTML files in a real browser, without needing the MCP server. Supports multiple files and a `--base=<url>` flag, and exits with code 1 if findings are reported.
- `check_page` MCP tool now accepts a `base` parameter: the origin a prerendered page is served from, used to resolve its `/assets/` fonts and stylesheets so layout checks reflect what a visitor actually sees.
- `checkPage()` (`lib/check-page.js`) accepts a `base` option, which is injected as a `<base href>` tag into the document before other resources load.
- `check_page`'s report now also covers a shop product whose loading copy appears somewhere other than the loaded element.
- CLI usage text documents the new `check` subcommand.

### Changed
- MCP tool description for `check_page` updated to mention the new shop-loading-shift check and the `base` parameter.

### Fixed
- Prerendered pages checked via `check_page`/`checkPage()` without a `base` previously measured text in a fallback font (absolute `/assets/...` paths didn't resolve), producing inaccurate clipping/overflow findings.

## 1.3.19 — 2026-10-04

### Added
- `checkPage` now detects `LOADING_LAYOUT_SHIFT`: for Shopify product contexts (`shopify-context`), the loading placeholder is compared against the stamped loaded template, and a finding is raised if a matching element moves or resizes by more than 8px between the two states.
- `checkPage` now blocks requests to `cdn.shopify.com/storefront/` while checking a page, so products are always evaluated in their initial (unloaded) state.
- `raster-ops.js` exports a new `DRIVER_DOCS` object describing each driver's behaviour, including whether its effect is visible at rest.
- `describeOps()` output now includes `driverDocs` (name + summary per driver) and, for ops with a `needs` stage dependency, a `needs` field.
- `validateNodes` now warns with `INERT_RASTER_OP` when a raster op requiring an earlier stage (e.g. `edges` needing a `cell`-stage op like `hexalize`) has no qualifying op earlier in the chain on the same target.
- Image layout: `width()` and `height()` now track which dimensions were explicitly declared via a new internal `declaresDimension(dim)` check (covering options, `keySet` entries, or direct method calls), so setting one dimension no longer resets the other to `"auto"` if that other dimension was explicitly declared.

### Fixed
- Image: a `resprop` breakpoint that set only `height` (or only `width`) no longer silently resets an explicitly-declared `width` (or `height`) to `"auto"`, which previously shrank the image to its intrinsic ratio.
- Live raster mode: the 1500ms "no paint event" fallback-to-snapshot timer no longer starts while the document is hidden (e.g. a tab opened in the background); it now starts once the page becomes visible, so backgrounded pages are no longer forced into snapshot mode by default.
- Snapshot raster mode comment/behavior note corrected: web fonts used by the captured subtree are now fetched and embedded as `data:` URIs rather than never loading (this was already true in code; the doc comment previously said otherwise).

### Changed
- `hexalize` documentation clarifies that cells away from the active driver focus are left untouched (no magnification, no border), so `by: "hover"` effects are pixel-identical at rest.

## 1.3.18 — 2026-10-03

### Fixed
- `Shop`'s loading placeholder now renders with `display: contents` instead of as a plain block, so its static children lay out using the product's own grid/flex and gap instead of stacking in normal flow with inline elements (like price and options) collapsing onto one line.

## 1.3.17 — 2026-10-03

### Added
- New `loop` option for most elements (e.g. `h1`–`h6`, `p`, `img`, `a`, `cards`, `nav`, `sideNav`, `row`, `radio`, `input`, `labelInput`, `filePicker`, `picker`, `button`, `checkbox`, `stack`, `wrap`, `ulist`, `product`): runs a looping Web Animations API animation from a declared `{keyframes, duration, easing, direction, delay}` object, without needing a stylesheet `@keyframes` rule.
- New `Animator.loop(spec)` method that drives this animation, replacing any previously running loop on re-application rather than stacking it.
- Respects `prefers-reduced-motion: reduce` by holding on the first frame instead of animating; also skipped when the Web Animations API (`el.animate`) isn't available.
- Warns via `console.warn` if `loop` is given fewer than two keyframes.

### Changed
- `video`'s existing boolean `loop` (clip restart) is now distinguished from the new animation `loop`: only an object value triggers the new looping animation, so `loop: true` on `video` no longer gets misinterpreted as an animation request.

## 1.3.16 — 2026-10-02

### Added
- MCP `schema` tool: when a specific `type` is requested, the response now includes `summary` (`total`, `readByType`, `throughComponents`, `described`) and a reordered `params` list — own-mapper params first, then described params, then the rest, alphabetised within each group.
- MCP `preview` tool: new `viewport` option (`"phone"` default 390×844, `"desktop"` 1440×900, or a custom `{width, height}`). Response now includes the resolved `viewport`, and an `empty`/`emptyNote` report listing element `id`s that rendered no visible content at the given viewport.
- `nodality link-local --from=<repo> [--no-build]` CLI command: builds a local nodality checkout and swaps it into the current project's `node_modules/nodality` for pre-release testing. `nodality link-local --undo` reverts to the released version via the lockfile. Every other CLI command now prints a warning while a local build is linked.
- `nodality mcp --register [--root=<dir>]` CLI command: writes the MCP server entry into `<dir>/.mcp.json` (defaulting to the current directory), so agent sessions started from a parent folder can still reach the project's installed nodality.
- `install-skill.mjs` now exports `registerMcp(configPath, entry)`, accepting a custom entry object instead of always writing the default.
- `form` element: new `title` param — sets `aria-label` on the form element and is used as the description for the agent surface's submit tool. Documented in the schema as `form.title`.
- `check-page`: new `FAINT_TEXT` diagnostic using APCA perceptual contrast, flagging text under 24px that passes WCAG 2 contrast but reads faint, with suggested repairs.
- `validate-nodes`: new `PARAM_INERT` warning for parameters that a type's schema lists but does not actually use, driven by a new baseline list exported from `lib/known-inert.js` (`KNOWN_INERT`).

### Fixed
- `a` element's `rounded` option now applies a 0.5rem corner radius via `radius("0.5rem")` instead of calling the deprecated, broken `round()` (which set `border-radius` to `undefined` and logged a deprecation warning).
- `text-field`'s `radius` option now calls `radius()` instead of the deprecated `round()`, removing a deprecation warning that fired on every page containing a text field.
- `form` component: string values (e.g. `title`, `action`) are now serialized with `JSON.stringify` instead of naive quoting, fixing generated code that broke when a value contained a quote character.

### Changed
- `check-page`'s internal contrast helper was refactored to expose background colour separately from luminance, enabling the new APCA-based check; no change to existing `LOW_CONTRAST` behavior.

## 1.3.15 — 2026-10-02

### Added
- New `Shop` component (`layout/shop.js`) for building static pages with Shopify Storefront Web Components, exported from `nodality` and available as `window.Shop` / `global.Shop`. One class with a `kind` per element type: `store`, `product`, `price`, `productData`, `productMedia`, `variantPicker`, `buy`, `cart`.
  - Each kind supports a static `fallback: true` form (plain text, image or link) shown until Shopify's data arrives and used by the prerenderer.
  - `Shop` instances support `.set()`, `.add()` (live children), `.fallback()` (static children), `.toCode()`, and `.render(selector)`.
  - Also exports `SHOP_SCRIPT`.
- New declarative element types usable in node specs: `store`, `product`, `price`, `productData`, `productMedia`, `variantPicker`, `buy`, `cart`, mapped via new `ElementMapper` methods (`mapStore`, `mapProduct`, `mapPrice`, `mapProductData`, `mapProductMedia`, `mapVariantPicker`, `mapBuy`, `mapCart`).
  - `product` reads a `children` content slot.
  - New per-type fields documented: `store.domain/token/country/language`, `product.handle/children`, `price.text/query`, `productData.query/text`, `productMedia.query/url/alt/width/height`, `variantPicker.text`, `buy.text/mode/cart/store/url`, `cart.theme/target/discountCodes`.
- New `products` field on the agent-surface node, allow-listing products by id so an agent can read product name/price/options/availability via a generated `get_product_<id>` tool (read-only; no cart/checkout access).
- New `webmcp-adapter` `product` tool handler: reads the live or static text/actions of a mounted product box.
- New validation rules: `UNKNOWN_PRODUCT` (unknown id in `products`), `NO_STORE` and `STORE_AFTER_PRODUCT` (warns when a product is declared with no store, or before the page's store element). `products` is now a recognized `AGENT_SURFACE_FIELDS` entry, and a non-empty `products` list also satisfies the "non-empty agent surface" check (previously only `morph` chains or `forms`).
- `Shop`/commerce param names (`domain`, `token`, `country`, `language`, `handle`, `query`, `mode`, `cart`, `store`, `target`, `discountCodes`, etc.) added to generated `ELEMENT_PARAM_NAMES`, `ELEMENT_PARAMS_BY_TYPE`, and `ELEMENT_PARAM_UNITS` tables.
- CLI (`bin/nodality.mjs`): `Shop` added to the known-component list used for unused-import detection.

### Changed
- Agent-surface manifest tool declarations now also strip the internal `productId` field (alongside existing `kind`, `formId`) before being surfaced publicly.

## 1.3.14 — 2026-10-01

### Added
- `DesktopBar.set()` now applies `obj.color` (to the bar's text colour) and `obj.keySet` after default styles are written, so page-supplied values correctly override defaults.
- `MobileBar.set()` now applies `obj.color`, `obj.pad` and `obj.keySet` after `setStyles()`, so page-supplied values correctly override defaults.
- `MobileBar`'s toggle button now gets `type="button"`, `aria-label` (from new `menuLabel` option, default `"Menu"`), and `aria-expanded`, which is kept in sync in `toggleMobileNav()`. Its nav content gets an `id` when `menuId` is supplied, with the button's `aria-controls` pointing at it.
- Clicking a link inside an open mobile nav now closes the menu automatically.
- New options `menuLabel` and `menuId` for `MobileBar`/`nav`, listed in `ELEMENT_PARAM_NAMES` and `ELEMENT_PARAMS_BY_TYPE.nav`.
- New documented `nav` options: `breakpoint`, `font` (also usable value shapes added to `ELEMENT_PARAM_UNITS` for `nav.breakpoint`, `nav.font`, `nav.hamburgerColour`, `nav.menuLabel`).
- `element-mapper.js` adds a `pageNav(obj, navItems)` static method: when a `nav` element declares `items`, it now builds a real bar (brand, links, background, radius, margin/padding, keySet, hamburger colour, breakpoint, menuLabel/menuId) from those options instead of falling back to the built-in demo navigation.
- `prerender()`'s stubbed `window.matchMedia` now evaluates combined `min-width`/`max-width` ranges (e.g. `"(min-width: 0px) and (max-width: 1199px)"`) instead of only single-clause queries, fixing `nav`/`Switcher` elements rendering as empty boxes during static generation. Comma-separated (OR) queries still resolve to `false`.
- `MultiSwitcher.applyView()` now falls back to rendering the widest breakpoint's view when `window.matchMedia` is not a function, instead of leaving the container empty.

### Changed
- `MobileBar`'s generated `.render()` code (`toCode()`-style output) is now built from a declarative list of serialised options (`background`, `color`, `mar`, `pad`, `resmar`, `respad`, `radius`, `maxHeight`, `hamburgerColour`, `keySet`, `menuLabel`, `menuId`) instead of a fixed template, so previously-dropped options (e.g. `hamburgerColour`) are now included, and `brand` is only emitted when the bar actually has one.
- Removed a `console.log("Appending brand:", ...)` debug statement from mobile bar rendering.

### Fixed
- Internal: tidied stray blank lines in `beta-mobile-bar.js`; no behavioural change.
- Regenerated `ELEMENT_PARAM_NAMES`/`ELEMENT_PARAMS_BY_TYPE`/`ELEMENT_PARAM_UNITS` tables to include the new `nav` options and shapes (internal typo-detection data, keeps drift test passing).

## 1.3.13 — 2026-09-18

### Added
- New `img.reveal` option to reveal an image through an animated mask as it scrolls into view. Accepts `{mask: "square", size, duration, easing, zoom, offset, delay, once}` and animates `clip-path` and `scale` on scroll.
- New `reveal()` method on the image layout for applying the scroll-mask effect programmatically.
- `reveal` recognised as a valid parameter for `img`, `cards`, `nav`, and `sideNav` element types (generated parameter tables updated accordingly).

### Changed
- `img.reveal` mask starts unmasked (no visible effect) when `window`, `IntersectionObserver`, or `prefers-reduced-motion: reduce` conditions make the reveal impossible to undo, so content is never hidden permanently.
- Mask geometry is measured in pixels (via `ResizeObserver`) rather than percentage `clip-path` insets, to keep the mask square on non-square frames.

## 1.3.12 — 2026-09-18

### Added
- `Audio` now supports `set()` (accepting options such as `id`) and `toCode()`, so `{type: "audio"}` elements render instead of throwing a syntax error during mount.
- `Animator`-derived components automatically get their declared `id` applied to their root node after `set()` runs, without each subclass needing to implement it itself.
- `RadioGroup`, `SideNav`, and `AreaSwitcher` (which don't route through the shared `set()` wrapping) now explicitly apply an element's `id` to their respective root nodes.
- `Switcher`-based output (nav, sideNav, multiswitcher) now includes the declared `id` in generated code.
- `Stack.toCode()` now serializes the element's `id` instead of always emitting `set({})`.

### Fixed
- `resprop()` no longer wipes `this.options` when called with only breakpoints (as `image`, `code`, and `container`/`wrap` did), which previously crashed image hydration entirely.
- `reactOnTransform` now validates that a transform node has a `values` array before use, warning and bailing out immediately instead of throwing an uncaught exception later inside a timer.
- `borderRadius()` now converts a bare number to pixels instead of silently doing nothing.
- Element ids are now written to the DOM exactly as declared (including a leading `#`) instead of being stripped, fixing pages that select by `[id="#hero"]`.
- Mapper-built elements that construct their own options object (e.g. table, circle, polygon) now carry the declared `id` into that options object, and a mapper-hardcoded id no longer overrides the element's own declared id (fixed `free` emitting `id: "#3"` for every free element).
- `Polygon` and the wrapper's default element no longer hardcode a fallback id (`"hex"`, `"first"`) that collided across multiple elements on the same page — hash-prefixed ids are also preserved.
- Link elements no longer discard the element's own `font` and `pad` in favor of hardcoded defaults (`"Arial"`, `[{ "a": 10 }]`); those now only apply when the element doesn't specify its own.

### Changed
- Internal: `resprop` calls in `code.js`, `container.js`, and `image.js` now pass the full options object alongside breakpoints.

### Breaking
- Element `id` attributes are now written to the DOM verbatim (including any leading `#`), rather than having the `#` stripped. Code or selectors relying on the previous normalized (no-hash) attribute value will need updating.

## 1.3.11 — 2026-09-17

### Added
- `Animator`-driven style options (`width`, `height`, `maxWidth`, `maxHeight`, `radius`, `top`, `left`, `right`, `bottom`, `gap`, etc.) now accept a bare number and apply it as pixels, instead of silently doing nothing.
- Every element now receives its `id` after rendering, fixing `video` and `table`, which previously accepted an `id` in their options but never applied it to the rendered node.
- `nav` (Switcher-based) elements now apply their `id`.
- `copy` and `polygon` elements now use the `id` passed in options instead of always rendering with a hardcoded id (`"first"` / `"hex"`), so multiple instances on a page can be targeted individually.
- `transform` set directly on an element is no longer discarded when no transform design node exists for it — it is used as a fallback across all mappers that route `transform` through `filtero`.
- `validateNodes` now returns a `warnings` array alongside `errors`, reporting:
  - `PARAM_NOT_ON_TYPE`: a recognised option that the given element `type` does not actually read (e.g. `keySet` on `table`).
  - `BAD_PARAM_VALUE`: a value that doesn't match the parameter's documented shape (e.g. a bare number for a CSS length, an invalid enum value, an out-of-range ratio). Reported as an error for provably inert values (e.g. numeric CSS lengths, bad enums, bad `scale-step`), and as a warning otherwise.
- New generated exports in `element-params.generated.js`: `ELEMENT_PARAMS_BY_TYPE` (per-type parameter vocabulary) and `ELEMENT_PARAM_UNITS` (declared value shape per `type.param`).
- `size` on a text element (`h1`–`h6`, `p`) is documented as picking both the font-size step and the rendered heading tag; setting `size` explicitly no longer changes the tag silently — use `tag` instead.

### Fixed
- `transform` on elements without a matching design node was being overwritten with `undefined` and dropped; it is now preserved.

### Changed
- Inline `//@` documentation comments across `Animator`, `GridOverlay`, `Video`, and `element-mapper.js` now annotate each option with its value shape (e.g. `{css-length}`, `{bool}`, `{color}`, `{enum(...)}`), used to generate `ELEMENT_PARAM_UNITS`.
- `ElementMapper.mapType` is now a thin wrapper around the renamed `ElementMapper.dispatchType`, which does the original dispatching; `mapType` additionally applies `id` post-render.
- `validateNodes` signature unchanged, but its return value gains the `warnings` field described above.

## 1.3.10 — 2026-09-17

### Added

- `video.id`: sets the DOM `id` attribute on a `Video` element, allowing it to be targeted by a node's `target` reference (e.g. for raster ops).

## 1.3.9 — 2026-09-17

### Added
- New `GridOverlay` layout component/export: draws a blueprint-style grid (lines, intersection registration marks, and positioned readout labels) over a page. Configured via `.set()` with options `columns`, `rows`, `inset`, `color`, `lineWidth`, `lineOpacity`, `marks`, `markSize`, `position`, `zIndex`, `font`, `fontSize`, `letterSpacing`, `uppercase`, `breakpoint`, `mobile`, `readouts`, `raster`, `id`. Exposes `readout(id, text)` to update a label live and `geometry()` to read the current grid layout.
- New `"gridOverlay"` element `type` supported by `ElementMapper` (via new `mapGridOverlay`).
- New internal module `lib/grid-geometry.js` exporting `gridGeometry`, `resolveGridOptions`, and `readoutPosition`, the shared grid math used by `GridOverlay`.
- `Video` gains a second "ambient loop" mode alongside its existing player mode, configurable via new `.set()` options: `sources` (multiple encodings, with MIME type inferred from extension), `poster`, `preload`, `controls`, `loop`, `playsinline`, `muted`, `autoplay` (auto-implies `muted` and `playsinline`, pauses off-screen/hidden-tab, cancelled by `prefers-reduced-motion`), `lazy`, `objectFit`, `aspectRatio`, `label`, `decorative`, `background`, `height`, `maxWidth`, `radius`, `width`, `opacity`, `raster`.
- `Video` gains new `play()` and `pause()` methods.
- CLI compiler (`bin/nodality.mjs`) now recognizes `GridOverlay` in its emitted-component tracking.
- `GridOverlay` added to `lib/designer.js`'s `layout` export map.

### Changed
- `Video`'s `toCode()` now omits `null`/`undefined` option values and uses shared `toObjectSource` serialization instead of raw `JSON.stringify`, matching other components' generated-code style.
- `Video.render(el)` now uses optional chaining when querying the selector instead of assuming a match.
- `element-params.generated.js` regenerated to include the many new parameter names introduced by `GridOverlay` and the expanded `Video` (e.g. `columns`, `rows`, `inset`, `readouts`, `sources`, `autoplay`, `muted`, `playsinline`, `poster`, `preload`, `loop`, etc.).

## 1.3.8 — 2026-09-10

### Fixed

- Fixed a snapshot-rendering bug on mobile Chrome and Safari where content rasterised via `foreignObject` could be laid out and scaled incorrectly, causing effects (e.g. headlines) to render undersized and confined to the top-left corner of the output at high `dpr` values. The SVG is now generated at 1:1 CSS size, and the `dpr` upscale is applied explicitly via a canvas `drawImage` call with a stated destination size, so output is now consistent across engines instead of depending on how each browser interprets `foreignObject`/SVG intrinsic sizing.

### Changed

- The snapshot pipeline's internal image-loading step now resolves with a `<canvas>` element instead of an `<img>` element in the high-dpr rasterisation path (falls back to the `<img>` if a 2D context can't be obtained). This may be visible to code that inspects the resolved object's type, though its rendered output is unchanged/corrected.

## 1.3.7 — 2026-09-10

### Fixed
- Snapshot capture (`snapshotToImage`) now freezes `font-size`, `line-height`, `letter-spacing`, and `word-spacing` to their computed pixel values unconditionally, not just when written inline with viewport units. This fixes text (e.g. `clamp()` headlines mixing `rem`/`vw`) rendering at the wrong size in captures, particularly on mobile viewports.
- Web fonts loaded via `@font-face` (including cross-origin sources like Google Fonts) are now embedded into the snapshot as base64 `data:` URIs in an inline `<style>` block, so captured text renders in the correct typeface instead of falling back to a local font. Only font subsets/weights actually used and covering the captured text are embedded, keeping snapshot size down. Any fetch/parse failure silently falls back to prior behaviour (no embedded font).

### Changed
- Font-face CSS rules are parsed and cached once per page (`FACE_RULES`), and fetched font data is cached per URL (`FONT_DATA_CACHE`), so only the first snapshot on a page pays the cost of resolving and downloading fonts.

## 1.3.6 — 2026-09-06

### Added
- `validateNodes` now reports `WRONG_ITEM_SHAPE` for `items` entries that are objects but carry none of the fields the element type expects (e.g. a `nav`/`sideNav`/`cards` entry with no `title`/`link`/`img`, or a `dropdown`/`picker`/`radio` entry with no matching text field). The report includes a suggested replacement where one can be inferred.
- `validate-nodes.js` exports `ITEM_SHAPE`, describing per-type what an `items` entry may be (`cards`, `nav`, `sideNav`, `dropdown`, `picker`, `radio`).
- `CONTENT_SLOT` (in both `element-mapper.js` and `validate-nodes.js`) now recognises `dropdown`, `picker`, and `radio` as reading `items`, and `stack` as reading `children` — these were previously unvalidated.
- `UList.toCode()` now emits a `.set({...})` call reproducing the instance's non-empty options, so generated source for a `UList` no longer silently drops options that were set on it.
- Generated `FlexGrid`, `FlexRow`, `Text`, `Image`, `Wrapper`, and `UList`-backed mapper output now forwards the full set of author-declared options (via a new internal `elOpts` helper) instead of a hand-picked subset — options such as `background`, `align`, `width`, `opacity`, and `radius` on `Text`, and template-level options on `FlexGrid` cards, are no longer dropped when generating source.

### Fixed
- Fixed options being silently discarded during code generation for several element types (`row`/`FlexRow`, `Text`, `Image`, `Wrapper`, `UList`, `cards`/`FlexGrid`): previously an option could be set on a spec, pass validation, and still be absent from the rendered/generated output.
- `Image` and `Wrapper` mapping no longer spreads the raw element spec (`...el`) into component options, which had leaked spec-only bookkeeping fields (`type`, `children`, `items`) into both the component's options and the emitted source.

### Changed
- Internal: added a unit test pinning `CONTENT_SLOT` equal between `element-mapper.js` and `validate-nodes.js` (previously the two had drifted, e.g. over `stack`), and changed the drift test to iterate the element registry rather than one of the two maps, so a type missing from both is now caught.
- Internal: per-element-type option descriptions (`@scoped`/`@` annotations) added as comments in `element-mapper.js` for use by `scripts/generate-schema.mjs`, replacing name-based first-writer-wins documentation lookup that had caused `items` docs for `picker` to be served for `cards`, `nav`, `sideNav`, `table`, and `ulist`.

## 1.3.5 — 2026-09-04

Maintenance release: a rebuilt bundle, with no change to the library.

## 1.3.4 — 2026-09-04

### Added
- Console warning when a composite (`cards`, `table`, `ulist`, `nav`, `sideNav`, `row`, `form`, `stack`, `wrap`) is given content in the slot it doesn't read (e.g. `children` instead of `items`), so the silent "placeholder renders instead of content" failure is now surfaced via `console.warn`.

### Fixed
- Documentation/tooling description (MCP server tool schema) corrected: `stack` is now listed alongside `row` and `form` as using the `children` slot; previously this was misdescribed for `wrap`, which actually reads `children` only.

### Changed
- Internal: added a `CONTENT_SLOT` map in `lib/element-mapper.js` recording which content slot (`items` vs `children`) each composite type reads, used only to power the new warning.

## 1.3.3 — 2026-08-31

### Fixed
- `picker` no longer advertises an option it has never read. `Picker.setup` took the items array in a parameter named `obj`, shadowing the options object every other method calls `obj` — so the array's own `obj.length` on the loop inside was recovered as a picker option called `length` by the schema scanner, and reached `schema.json` and the published API reference. The parameter is now named `items`; `length` is gone from the picker's parameter list.
- Deprecation warnings from `deprecatedOption` (e.g. for `arrayPadding`/`arrayMargin`) are now emitted once per notice per build, instead of twice — components are constructed twice internally during rendering, which was doubling every warning.
- Generated `Picker` markup from the element mapper now uses `pad` instead of the deprecated `arrayPadding`, so generated pickers no longer trigger a deprecation warning for an option the developer didn't write.

### Changed
- `Picker` now warns when `arrayPadding` or `arrayMargin` are used, recommending `pad`/`mar` instead. Both deprecated options continue to work.
- Internal: `Picker.setup`'s first parameter renamed from `obj` to `items`; `Picker.set` restructured to read named options into local variables before use. No behavioral effect beyond the fixes above.

### Added
- New export `resetDeprecationNotices` from `layout/animator.js`, called internally by `Des` at the start of each build so deprecation notices are reported fresh per build rather than suppressed for the process lifetime.

## 1.3.2 — 2026-08-30

### Fixed

- **Picker**: Fixed a bug where `items` entries passed as plain strings or numbers (e.g. `["Sales", "Support"]`) were not handled correctly — they were incorrectly indexed as character pairs (`item[0]`, `item[1]`), producing broken option values/text. Both `[value, text]` pairs and plain string/number items now render correctly.
- **check-page**: `CONTROL_WITHOUT_LABEL` no longer produces false positives for controls named via `<label for>`, `aria-labelledby`, `title`, or a wrapping `<label>` — accessible-name detection now checks all of these via a new internal `hasName` helper, not just `aria-label`.
- **check-page**: `select` and `textarea` elements are now included in the tap-target-size and control-labelling checks (previously excluded, so undersized or unlabelled pickers/textareas went unreported).
- **check-page**: For `select` and `textarea`, the control's own text/value (options list, current value) is no longer mistaken for an accessible name.
- **webmcp-adapter**: Fixed a bug where `fill`/submit tooling could report a field as `filled` even when the underlying control silently rejected the value (e.g. a `<select>` given a value with no matching `<option>`, or a radio group where only the first radio button was ever targeted). Every set field is now read back to confirm the control actually took the value.

### Added

- **Picker**: New support for an accessible name — `label` (or `title`, for parity with `FloatingInput`) is now written to `aria-label` on the underlying `<select>` if one isn't already set.
- **check-page**: `CONTROL_WITHOUT_LABEL` suggestions now mention `picker` alongside `input`/`labelInput` as components accepting `label`.
- **webmcp-adapter**: Fill/submit failures now return a new `FIELD_NOT_SET` refusal listing fields that were rejected by their control or absent from the form entirely, including accepted values for closed-set controls (e.g. `<select>` options) where available. The response also includes `filled` (fields that did succeed) and `submitted: null`.

### Behaviour corrected

- **webmcp-adapter**: Calls that previously returned `ok: true` with an incomplete `filled` list (because a field silently failed to take its value) will now instead return a `FIELD_NOT_SET` refusal and not submit the form. Callers relying on the old lenient behaviour will need to handle this new refusal path. Released as a patch deliberately: the previous `ok: true` was not a contract, it was a wrong answer over a payload that had silently lost a field, and no caller could depend on it.

## 1.3.1 — 2026-08-30

### Added

- `checkPage`: findings now include a `nod` field carrying the originating `data-nod` spec identifier when the checked page was annotated, otherwise `null`.
- `checkPage`: findings' `suggestions` and `valid` fields are now populated per finding code (`TAP_TARGET_TOO_SMALL`, `CONTROL_WITHOUT_LABEL`, `IMAGE_WITHOUT_ALT`, `LOW_CONTRAST`, `HEADING_LEVEL_SKIPPED`, `ELEMENT_OVERFLOWS_VIEWPORT`, `HORIZONTAL_OVERFLOW`, `CONTENT_CLIPPED`) instead of always being empty arrays.
- `checkPage(html, opts)`: new `opts.waitUntil` option (defaults to `"load"`) controlling Playwright's `page.setContent` wait condition, for pages whose styling loads asynchronously (e.g. `"networkidle"`).
- `validate-nodes.js`: new export `SPEC_ITEMS`, the set of element types (currently `ulist`) whose `items` entries are validated as element specs rather than as data.
- `validate-nodes.js`: object entries under `items` for types in `SPEC_ITEMS` are now validated — a missing `type` produces `MISSING_FIELD` (with a suggested replacement when a `text`/`title`/`label` string is present), and an unrecognized `type` produces `UNKNOWN_ELEMENT_TYPE` with near-miss suggestions.
- `element-mapper.js`: `labelInput`-style elements now also fall back to a `text` field for the label when both `title` and `label` are absent (`title` wins, then `label`, then `text`).
- `element-params.generated.js`: regenerated parameter list, adding numerous previously-unlisted parameter names (e.g. `alignTo`, `aligns`, `as`, `centerSelf`, `child`, `colat`, `decoding`, `fetchPriority`, `fitContent`, `hideOverflow`, `isBackground`, `isLink`, `justifo`, `justify`, `loading`, `minHeight`, `objectFit`, `objectPosition`, `owrap`, `sizes`, `srcset`, `stype`, `toColumn`, `wrap`) used for near-miss typo detection.

### Fixed

- `floating-input`: a field with no `title` no longer renders the literal string `"undefined"` as its label, placeholder, and `aria-label`; it now renders as empty/absent.
- `check-page.js`: the internal element selector (`sel`) is now page-unique, walking up to the nearest ancestor `id` (or `document.body`) instead of being computed relative only to the immediate parent. Previously, multiple similar unlabelled elements on a page could produce identical selectors and collapse into a single merged finding.

### Changed

- `check-page.js`: `IN_PAGE`'s internal `add()` helper now takes the element itself rather than a pre-computed selector string, and also resolves the nearest `data-nod` attribute for the element.
- Comment-only clarifications in `element-mapper.js` explaining the `title`/`label`/`text` fallback precedence.

### Breaking

- None noted — all changes are additive or bug fixes to existing behavior.

## 1.3.0 — 2026-08-30

### Added
- New MCP tool `check_page`, backed by new module `lib/check-page.js` and export `checkPage`. Renders HTML (via Playwright, an optional peer dependency) at mobile/desktop viewports and reports horizontal overflow, elements overflowing the viewport, clipped content, images without alt/accessible labels, tap targets under 24px, unlabelled controls, skipped heading levels, and low-contrast text. Returns the same `{ ok, errors: [...] }` shape as `validate_nodes`. Missing Playwright produces a report (`MISSING_PEER_DEPENDENCY`), not a crash.
- New `Des.defs(map)` method for declaring shared, reusable element fragments referenced elsewhere via `{ $ref: "name" }`. Must be called before `.add()`.
- New `lib/resolve-refs.js`: exports `resolveRefs`, `collectRefs`, `isRef`, `REF_KEY`, `unusedDefs`. Expands `$ref` references against `defs`, allows overriding keys alongside a `$ref`, and detects dangling/cyclic references.
- New `lib/normalize-spec.js`: exports `normalizeSpec`, `normalizeAliases`, `aliasConflicts`, `ALIASES`, `ALIAS_NAMES`, `isCanonical`, `normalizeShapes`. Accepts common aliases (`src`/`href` → `url`, `options` → `items`) and normalizes table `items` given as header-first arrays into objects.
- `validate_nodes` / `validateNodes(nodes, elements, defs)` now accepts an optional `defs` argument, validates against resolved `$ref`s and normalized aliases, and reports new error codes `DANGLING_REF`, `CONFLICTING_ALIAS`, and `BAD_CONTENT_SHAPE`.
- `Text` elements (and the `size`/`fluid` option) gain a new `tag` option to set the rendered heading level (`h1`–`h6`/`p`) independently of visual size.
- `Image` elements gain support for `alt` on non-`<img>` (background-image) rendering, adding `role="img"` and `aria-label`.
- `text.js` `addIcon` now always sets an `alt` attribute (empty by default) on generated icon images.
- `TextField` gains a new `label` option, used as an `aria-label` fallback chain (`label` → `title` → `placeholder`).
- `FloatingInput` and `TextField` now set `box-sizing: border-box` to prevent width-plus-padding overflow, and `FloatingInput` sets `aria-label` from `title` when absent.
- Generated card/zoom-card templates now optionally forward `alt` for images when present in the source data.
- `element-params.generated.js` vocabulary now includes `alt` and `tag`.

### Fixed
- **Breaking-adjacent id handling made lenient, not stricter:** `#id` and bare `id` are now treated as equivalent everywhere ids are compared (`animator.js` target matching, `element-mapper.js` `filtero`/`filteroRaster`, new `morph-node.js` export `idMatches`), instead of some subsystems requiring the hash and others stripping it.
- `Dropdown`: setting `title` no longer silently discards the first declared option; the first child is only treated as the trigger when there is no explicit `title`.
- `image-picker.js` and `side-nav-bar.js`: label/button text now set via `textContent` instead of `innerText`, which was previously dropped by jsdom-based prerendering (SSG).
- `side-bar.js` toggle button: size is now set via CSS (`style.width`/`height` plus `minWidth`/`minHeight` of 24px) instead of nonexistent DOM properties (`btn.width`/`btn.height`), which previously produced a 0×0, unclickable button. Also adds a default `aria-label`.
- `side-nav-bar.js` toggle/close buttons now enforce a 24×24px minimum tap target and `lineHeight: 1`.
- `element-mapper.js` `FloatingInput`/`Dropdown` builders now accept `label` as an alias for `title`, so generators/solvers using `label` produce an accessible name / selectable dropdown as intended.
- `nav`/`sideNav` link generation now uses the caller-supplied `link` for each item instead of a hardcoded `#e`/`#myURL` fallback when items were explicitly supplied; placeholder (default) items are unchanged.
- Nav link padding increased (`pad: [{ tb: 8, lr: 4 }]`) so nav links meet the 24px tap-target minimum.
- Several hardcoded colors changed for WCAG contrast compliance: card/table header colors (`#ff6d22` → `#c2410c`), card/zoom-card title color (`#f97316` → `#c2410c`), card/zoom-card link background (`#3498db` → `#1d6fe0`), sidebar hamburger colors (`{opened:"#1abc9c",closed:"#e67e22"}` → `{opened:"#0f766e",closed:"#c2410c"}`).
- `designer.js`: `_elements` is now recorded after nav/sideNav elements are reordered, so morph-node position matching and round-trip annotation now match against the actually-rendered order instead of the pre-reorder author order.

### Changed
- `designer.js` `add()` now resolves `$ref`s and normalizes aliases/shapes (via `resolveRefs`/`normalizeSpec`) before rendering, and throws a descriptive error for a `$ref` with no matching definition instead of the mapper's generic "Unknown element type" failure.
- Card/zoom-card generated template rationale comments moved out of the emitted template string into source-level comments, shrinking generated output size.
- Internal-only: comment/documentation updates with no behavioral effect in several files (e.g. clarifying existing id-hash and innerText/textContent conventions).

### Breaking
- None of the above removes or renames existing options; all new behavior is additive or fixes previously silent failures. Callers relying on the exact previous (broken) output of dropdown first-item consumption, nav link hrefs, or the specific hex colors/positions noted under "Fixed" will see visual/output differences.

## 1.2.11 — 2026-08-29

### Added
- New MCP tool `get_schema`: returns one element type's parameters (mapper, components, recovered parameters) or the whole schema if `type` is omitted; unknown types return an `UNKNOWN_ELEMENT_TYPE` error with `suggestions` and `valid` list.
- New MCP tool `parse_html`: reads rendered HTML back into an E array. Pages rendered with `{annotate: true}` recover exactly; otherwise only headings, paragraphs, links, images and lists are recovered, and the thirteen composite types are reported as `unrecovered`. Requires `jsdom` as a peer dependency at call time.
- `schema-cli.mjs` now falls back to reading the shipped `schema.json` when `scripts/generate-schema.mjs` is not present (i.e. in an installed package), supporting plain and `--type` lookups.
- `lib/validate-nodes.js` exports `CONTENT_SLOT`, a map of which composite types read their content from `items` vs `children` (`cards`, `nav`, `sideNav`, `table`, `ulist` → `items`; `row`, `form`, `wrap` → `children`).
- Validation now reports `WRONG_CONTENT_SLOT` when a composite's content is put in the slot it doesn't read (e.g. `{type:"table", children:[...]}`), naming the correct slot as a suggestion.

### Fixed
- `npx nodality schema` (and `--type`) no longer fails with `MODULE_NOT_FOUND` in installed packages — `schema.json` and `scripts/` are now included in the published tarball, and a packing smoke test guards against this regressing.
- `parse_html`'s recovered spec is now validated (`validateNodes`) before being returned; the report's `ok` is `false` if either recovery is incomplete (`unrecovered`) or validation fails, and validation `errors` are included in the report.

### Changed
- `schema-cli.mjs --check` now only works in a checkout (requires `scripts/generate-schema.mjs`); in an installed package it prints an error and exits non-zero instead of running.

### Breaking
- None noted — the `--check` behavior change only affects installed packages that previously had no working schema command at all (see Fixed).

## 1.2.10 — 2026-08-29

### Added
- New CLI subcommand `nodality schema [type] [--check]`, generating a machine-readable element schema from source at run time; with a `type` argument it prints just that type, and `--check` exits 1 if `schema.json` is stale (for CI).
- New internal script `bin/schema-cli.mjs` implementing the `schema` subcommand, lazily imported so it costs nothing unless invoked.
- `cards`-type grids now accept an `items` option: shorthand `{img, title, link}` objects (rendered with the existing card template), nested element spec arrays (composed via `mapType`/`toCode`), or a mix of both. Omitting `items` renders the same placeholder cards as before.
- `table`-type elements now accept an `items` option supplying row data; omitted, the same placeholder rows render as before.
- `wrap`-type elements now accept a `children` option, mapped as a subtree; omitted, the same placeholder content renders as before.
- Nav-type elements (`nav`, `protoNav`, etc.) now accept an `items` option of `{title, link}` entries (bare strings/numbers also accepted as `title`); omitted, the same placeholder links render as before. Nav's fixed three-slot layout now supports any number of items.
- New `lib/parse-html.js` module exporting `parseHTML`, `parseNode`, `inferNode`, `parseReport`, `annotateRoundTrip`, and `SPEC_ATTR`, implementing round-trip parsing of rendered HTML back into element specs.
  - `annotateRoundTrip` writes each element's descriptor onto its rendered DOM node via a new `set({ annotate: true })` option on the designer, enabling exact round-trip recovery. Opt-in and off by default — existing pages are unaffected unless `annotate` is set.
  - Without annotation, `parseHTML`/`parseNode` recover only structural ("leaf") types from tag alone: headings, `p`, `a`, `img`, `ulist`. Composite types are not guessed.
- `validate-nodes.js` now flags `UNKNOWN_ELEMENT_PARAM` for near-miss/misspelled element parameter names (ranked with a transposition-aware scoring), and `LEGACY_CHILD_STRING` for the old (silently-ignored) bare-string form of `children`, both with corrective suggestions.
- Validation now recurses into spec-shaped entries inside `items` arrays (e.g. card content), reporting errors at their real path.
- New generated file `lib/element-params.generated.js` exporting `ELEMENT_PARAM_NAMES`, the full list of recognized element parameter names, used by the new near-miss validation.
- `lib/suggest.js` now exports `levenshtein` (used by the new near-miss scoring).

### Changed
- Internal: `element-mapper.js`'s hardcoded `.items(...)` card-grid array extracted into `gridItemsSource` (plus new helpers `cardFromSpecs`, `cardFromShorthand`), with default output unchanged.

### Fixed
- Nav rendering no longer throws when `items` supplies a number of entries other than exactly three (previously assumed three fixed slots).

## 1.2.9 — 2026-08-25

### Docs
- README: new sections on requirements, the repository layout, reproducing the published measurements, methodology, citing, and license and contributing.

## 1.2.8 — 2026-08-20

### Added

- `copy` operation now has an `animation` param (`default: false`, `unit: "bool"`) — DOM path only, read by the element mapper for an element of type `"copy"`; ignored by the shader path.

### Changed

- Updated `count` param's summary text to note that its default of 5 is the shader's default, while the DOM path (element of type `"copy"`) uses 3 instead.
- Internal: `animation` param is marked with `readBy: "element-mapper"` so the doc-consistency validator checks `element-mapper` instead of `raster-ops.js` for its usage, fixing a false-positive "unknown parameter" report for a param the mapper already read and the docs already documented.

## 1.2.7 — 2026-08-20

### Fixed

- `gradient` operation no longer renders the target element invisible when a design node names the `gradient` op but supplies no gradient string (no `op.gradient` and no `op.direction`). The gradient effect is now skipped entirely rather than applying a transparent text-fill with nothing behind it.
- `validateNodes` now checks design nodes instead of skipping them outright. It reports:
  - `UNKNOWN_DESIGN_OP` for an object-form design op whose `name` isn't recognized.
  - `UNKNOWN_PARAM` for top-level keys a design node doesn't read, with a hint pointing inside `op.*` when the key is likely misplaced there instead of a typo.
  - `MISSING_FIELD` for an object-form `gradient` op that has neither `op.gradient` nor `op.direction`.
- Bare-string design ops (e.g. `"gradient"`, `"blast"`, `"shadow"`) are now recognized as the `"design"` family instead of being misclassified as `"raster"` and flagged as unknown.

### Changed

- Internal: added `BARE_DESIGN_OPS`, `DESIGN_OP_NAMES`, `DESIGN_FIELDS`, and `BARE_DESIGN_FIELDS` tables in `lib/validate-nodes.js` to drive the new design-node validation. No public API surface.

## 1.2.6 — 2026-08-20

### Added

- `npx nodality skill` installs the `/nodality` skill into agent IDEs — Claude Code (`.claude/skills/`) and Cursor (`.cursor/rules/`) — and registers the MCP server in the project's config. Flags: `--claude`, `--cursor`, `--global`, `--dir=<path>` for any other agent, and `--no-mcp`. Re-running upgrades in place. The MCP already gave a generator the vocabulary; the skill gives it the workflow and the rules the schema cannot encode.
- `skills/` ships inside the package, so an agent reading `node_modules/nodality/` has the authoring workflow to hand offline, beside `API.md`.

### Fixed

- Generated code was a syntax error on any page with more than one element. The Designer joined its statements with `""`, producing `})new Text(` at every boundary, so the output of the code panel could not be pasted anywhere. Joined with `";\n\n"` now — each entry is a complete expression.
- The README's install example rendered its own headline invisible. It wrote a gradient's colours as a top-level `colors:` key, which nothing reads: the gradient string stayed undefined while the gradient path still applied a transparent text-fill, so the example produced a blank line and no error. Corrected to `op: { name: "gradient", gradient: "linear-gradient(...)" }`.

## 1.2.5 — 2026-08-19

### Changed

- Card titles default to `#f97316` rather than the CSS keyword `orange` (`rgb(255, 165, 0)`), a legacy value that reads yellow beside a modern palette. Applied to both the `size`- and `fluidc`-styled title variants in the card generator.

## 1.2.4 — 2026-08-19

### Fixed

- Elements without an id no longer ship `id="undefined"`. Five call sites wrote `setAttribute("id", x)` without checking that `x` existed, and `setAttribute` stringifies, so a missing id neither threw nor showed up in any test. It is invisible until two of them meet: duplicate ids are a conformance error, and the four production deployments were carrying 1, 1, 2 and 15 of them, the last failing the WHATWG checker on 14 counts of `Duplicate ID "undefined"` alone. Guarded in `layout/center.js`, `layout/text.js`, `layout/image.js`, `layout/form-components/image-picker.js` and `lib/keyframe-animation.js`.
- `Center` guarded on `obj.id` and then wrote a bare `id`, which is not in scope. That path threw a `ReferenceError` for every caller who DID supply an id, so the guard could not have worked in either direction.

### Added

- `__tests__/unit/no-undefined-id.test.mjs` covers all three cases, verified against a negative control.

## 1.2.3 — 2026-08-18

### Added

- `list_ops` returns `presets` and `elementTypes`. The transition effects a morph's `effect` may name were never published, so an agent had to guess them from an example in the tool description; the element vocabulary of `E` was likewise undiscoverable. Both halves of the pair can now be learned from one call.
- `validateNodes` checks the `E` array when it is given one. An element whose `type` names nothing is not a silent no-op but a THROW from the mapper at render time, which reaches a generator as a stack trace rather than as a report it can repair from. Reported as `UNKNOWN_ELEMENT_TYPE`, with children walked.
- `{ op: "agent-surface" }` is described in the MCP tool schema. It shipped in 1.2.0 but was invisible to a generator — the same gap that hid `chain` until 1.1.15.

### Fixed

- A morph `effect` naming no preset now reports `UNKNOWN_EFFECT` with a suggestion. `chainFor` swallows the failed lookup and returns an empty chain, so `effect: "t-vhss"` validated clean, rendered, and did nothing: the exact silent omission the validator exists to remove, sitting in its own blind spot.
- A node with both a misspelled op and a misspelled parameter now reports both in one call. Parameter checking used to stop dead at an unknown op, so the op error hid the parameter error until it was fixed and the repair took two round-trips. Where the op is a near miss its parameters are checked against the op that was MEANT and reported with an `assuming` field naming that assumption; where there is no near miss, only the op is reported and nothing is invented.

## 1.2.2 — 2026-08-18

### Fixed

- Placing a morph destination no longer imposes `box-sizing: border-box` on it. That is not positioning — it relaid the author's element out: a card written as `width: min(560px, 92vw)` with padding renders 612px wide in normal flow and 560px once the morph owned it, so the two ends of a transition were different sizes and the handover from the shader to real DOM snapped by the padding. Measured on the chain demo by differencing consecutive frames: the handover frame carried a mean delta of 17.61 against ~1–3 for the animation around it, and 1.46 after the fix, with the frames following it at 0.00.

## 1.2.1 — 2026-08-18

### Fixed

- `read_view` on a derived agent surface returned empty content on precisely the pages that use the live capture backend. Content hosted inside the canvas is deliberately `visibility: hidden` because the canvas is what paints it, so a readback that asked which elements were visible found none while navigation worked perfectly. The current view is now known from the controller rather than inferred from paint.

## 1.2.0 — 2026-08-18

### Added

- `{ op: "agent-surface" }` — one node exposes the page to an AI agent as callable tools: traversing the morph graph, submitting a form named in `forms`, and reading what is on screen. The tools are DERIVED from the pair rather than authored a second time, so they cannot drift from the interface they describe. Opt-in, and no form is exposed unless it is listed, because a derived submit tool is an agent acting.
- Tool registration through the WebMCP browser API where it exists, feature-detecting both `document.modelContext` and the older `navigator.modelContext`. Where the API is absent nothing registers, nothing warns, and the page behaves identically.
- A static declaration either way: prerendering writes the surface into each page as `<script type="application/json" id="nodality-agent-manifest">` and gathers every page's declaration into `agent-manifest.json`. A consumer that executes no JavaScript can read what the site can do — which no script-based registration can offer.
- Validation for the new family (`UNKNOWN_FORM`, `UNKNOWN_STATE`, `EMPTY_SURFACE`), and `preview` now reports the surface a pair would give an operating agent, so a model writing the page sees the tools a model using the page will get.

### Fixed

- `TextField` forwards `name`, `id` and `required` to the input. `name` is not cosmetic: a field without one contributes nothing to `FormData`, so every text input in every Nodality form submitted an empty value — for a person filling it in, not only for an agent.
- `Form` forwards its `id` to the rendered `<form>`, so the element a descriptor named can be found again from outside.

## 1.1.15 — 2026-08-17

### Added

- Element ids may be written bare (`"work"`) or in selector form (`"#work"`) anywhere a morph names one. Both are reduced to one key before anything is resolved, so a chain whose first edge writes `"#home"` and whose second writes `"home"` arrives at ONE state rather than two.

### Fixed

- `validateNodes` learns the `chain` form. It had rejected the multi-edge node the library documents — `UNKNOWN_PARAM` on `chain`, plus `MISSING_FIELD` for the `from`/`to` a chain node correctly does not have — so an agent following the reference was told the reference was wrong. Each edge is now validated at its own path, so a typo reports as `nodes[0].chain[0].duraton → duration`.
- The validator accepted `"#home"` while the runtime resolved only `"home"`, so it passed a node that silently never morphed. The two now agree.
- `from`/`to` written beside a `chain` report `IGNORED_FIELD`. The runtime reads the chain and ignores them, so the page works while the dead pair looks as though it took effect.
- A flag written as a string is caught. `live: "true"` is not `=== true`, so the live backend silently stayed off while the snapshot backend rendered a perfectly good transition.

## 1.1.14 — 2026-08-16

### Fixed

- A live chain hands the DOM back when a reversal lands. The pipeline was left alive after `back` reached its endpoint, so the canvas kept presenting a state the document had already taken over, and the interface went blank part-way through a chain on Chrome 151. Landing now destroys the pipelines the stage owns, which IS the handover.

## 1.1.13 — 2026-08-15

### Fixed

- Reversal geometry and state bookkeeping in a chain: a rebuilt reversal is constructed with the sides swapped so the effect plays backwards rather than playing forwards into an earlier state, and the pipeline is reused only when it is exactly the hop being unwound.

## 1.1.12 — 2026-08-15

### Added

- `chain` on a morph node: one node describes a whole navigation graph. The entries are EDGES, not keyframes — edge two is reachable FROM the state edge one lands on, so a landed state becomes a source in its turn. Settings on the node are defaults each edge may override, and `back` unwinds the path actually traversed rather than looking up an edge. The single-hop form is normalised into a chain of length one, so there is one code path and the older form is not a special case of anything.

## 1.1.11 — 2026-08-15

Documentation only. Identical to 1.1.10 in library code; the release carries a README and changelog update.

## 1.1.10 — 2026-08-15

### Fixed

- `validateNodes`: a misspelled parameter on a `{ op: "morph" }` node is now reported. Unknown keys were checked on raster nodes but not on morph nodes, so `duraton: 900` produced a transition at the default duration and reported nothing — the silent failure the validator exists to remove, in the node most likely to be hand-written.
- MCP server: every tool result is now JSON in the standard report shape. A thrown error — a missing `jsdom` in the consuming project, most commonly — previously returned a prose stack trace where every other result returns an object, which breaks any caller that parses results uniformly. A missing peer dependency now returns `MISSING_PEER_DEPENDENCY` with the install command in `suggestions`.

## 1.1.9 — 2026-08-15

### Added

- `nodality mcp`: a Model Context Protocol server over stdio, exposing the two-array API to agent IDEs. Three tools — `list_ops` (the op registry as data: stages, parameters, units, drivers, easings), `validate_nodes` (a machine-readable report with did-you-mean suggestions), and `preview` (render an `(E, N)` pair to a self-contained HTML file through the prerenderer). Zero dependencies: the JSON-RPC framing is hand-rolled rather than taking the MCP SDK.
- `nodality/validate` → `validateNodes(nodes, elements)` and `describeOps()`. The library validated an op *definition* at registration but never a node *instance*, so an unknown op, an unknown parameter, or a target naming an element that does not exist were all silent no-ops.

### Fixed

- MCP server: all console output is redirected to stderr before serving. In a stdio server stdout carries the protocol, and the component layer prints while rendering — a single log line landed mid-frame and killed the connection with a JSON parse error that named JSON rather than the component that spoke.

## 1.1.8 — 2026-08-15

### Fixed

- Live-backend transitions now hand the source back at `t = 0`. The pipeline stood the canvas down only when it hosted no content, which is right at the end of a morph (the canvas hosts the destination) but wrong at the start (the source is the caller's own element, outside the canvas). A live morph therefore kept the canvas up at both ends: the source layer stayed `display: none`, its links measured 0×0, and what remained on screen was the shader's frozen first frame — a convincing picture of a working interface that ignored every click.

## 1.1.7 — 2026-08-15

### Added

- Pointer retargeting now reaches content hosted inside a canvas. `document.elementFromPoint` cannot see canvas fallback content — it is laid out but never painted, so the browser's hit test walks past it — which left every control inside a live pipeline dead, including a morph's own back button. Hit testing is reconstructed from the layout the engine still computes, deepest match winning.

### Fixed

- Retargeting no longer takes its "nothing moved, defer to the browser" shortcut when the content is canvas-hosted. A settled morph presents 1:1, so the displacement is zero and every event took that early return.

## 1.1.6 — 2026-08-15

No library changes. Identical to 1.1.5 apart from the version banner: an interrupted release had already tagged 1.1.5, and the retry tagged 1.1.6. Both published.

## 1.1.5 — 2026-08-15

### Fixed

- Both foreground capture paths — `morph-node.js` and `raster-ops.js` `toImage()` — now use `document.createElement("img")` instead of `new Image()`. The package exports a component named `Image`, and the documented globals bridge (`Object.assign(globalThis, N)`, which `npm create nodality` scaffolds) replaces the DOM constructor with it page-wide. `new Image()` then returned a component whose `onload` and `src` were inert, so the capture promise never settled and the caller hung with no error and nothing to log. This disabled the snapshot raster backend, not only morphs, on every site using the globals bridge.

## 1.1.4 — 2026-08-14

### Added

- The scaffold CI job launches the generated project in a real browser and asserts that it renders — that the mount refills, the text is correct, and the outline is actually applied. A bundler does not evaluate its output and prerender runs against sources, so a bundle that fails on load passed every prior check.

## 1.1.3 / 1.1.2 — 2026-08-14

Tagged during CI iteration on the scaffold browser check; neither reached npm.

## 1.1.1 — 2026-08-14

### Fixed

- The ESM bundle no longer declares exported bindings that shadow browser globals. It ended with `export const Image=…`, `Text` and `Range`; a consumer's bundler concatenates the module, renames the colliding declaration, and the emitted export clause still names the original, so every scaffolded site died on load with `Export 'Image' is not defined in module`. A post-build pass now routes each export through a private binding, leaving the public names unchanged.

## 1.1.0 — 2026-08-14

### Added

- Per-side effects for transitions: `side: "old" | "new"` scopes a raster op to one half of a morph, so the outgoing and incoming states can be art-directed separately. Colour-stage ops only — both sides share one sampling coordinate, so a sided warp has no meaning.

## 1.0.221 — 2026-08-06

### Changed

- Many previously standalone layout classes (`Base`, `AreaSwitcher`, `GridSwitcher`, `Grid`, `List`, `Cell`, `MetaAdder`, `Modal`, `NavBar`, `Progress`, `Row`, `ScrollVideo`, `SideBar`, `Spacer`, `Stack`, `Switcher`, `Wrap`) now extend `Animator`, inheriting its shared methods. Each sets `this._noTheme = true` so existing rendering behaviour is preserved.
- Common methods `round()`, `toCSS()`, `toHTMLA()`, and `background()` are now defined once on `Animator` and removed from `button.js`, `flex-card.js`, `link.js`, `text.js`, `flex-row.js` — behaviour is unchanged since these duplicated the same implementation.
- `NavBar` and `SideBar` now store their root element on `this.res` instead of `this.ele`.
- `Base` now stores its root element on `this.res` instead of `this.el`.
- `GridSwitcher` (in `grid-switcher.js`) now stores its element on `this.res` instead of `this.el`.

### Removed

- `onTap()` removed from `button.js`, `flex-row.js`, and `text.js` (duplicated the same logic; no longer defined on these classes and not present on `Animator` either).
- `width()` removed from `container.js`, `flex-grid.js`, and `text-field.js` (no equivalent added to `Animator`).

### Breaking

- Code relying on `NavBar.ele` or `SideBar.ele` directly will break — these are now `NavBar.res` / `SideBar.res`.
- Code relying on `Base.el` (set by `mount()`) will break — now set as `Base.res`.
- Calling `.onTap()` on `Button`, `FlexRow`, or `Text` instances will now throw, since the method has been removed from these classes without replacement.
- Calling `.width()` on `Container`, `FlexGrid`, or `TextField` instances will now throw, since the method has been removed from these classes without replacement.

## 1.0.220 — 2026-08-05

### Changed

- `color`, `onTap`, `setArea`, `font`, `radius`, `width`, and `scale` are now defined once on the shared `Animator` base class instead of being duplicated in `Button`, `Card`, `FlexGrid`, `FlexRow`, `Image`, `Link`, `Text`, and `TextField`. Behavior of these methods is unchanged; they are simply inherited now.
- `Checkbox` now stores its root element on `this.res` instead of `this.el`, matching the convention used by other elements.

### Removed

- `Image.getHeight()` and `Image.getWidth()` have been removed.
- `Image.setFilter()` has been removed.

### Breaking

- Code relying on `Image.getHeight()`, `Image.getWidth()`, or `Image.setFilter()` will break, as these methods no longer exist.
- Code accessing `Checkbox.el` directly will break, since the property is now named `res`.

## 1.0.219 — 2026-08-05

### Changed

- `Animator`: internal cleanup only — removed dead/commented-out code and stray console/debug statements. No behavioural changes for consumers.
- `Base`: removed unused `toHTML(el)` method and unused `toNode(htmlString)` helper.
- `Text`: removed `toHTML()` method.
- `Text`: removed `jumbotron()` method.
- `Audio`, `MetaAdder`, `Modal`, `Progress`, `Row`, `SideBar`, `Stack`, `Switcher`, `Grid`, `HScroller`, `List`, `NavBar`, `Slider`, `Spacer`, `ScrollVideo`: removed unused `Animator` imports and other dead code; internal only, no behavioural change.
- `FlexRow`: BOTH `toColumn` definitions removed. The class had two — a 92-line breakpoint version that was silently shadowed, and a 3-line unconditional one that won. Only `toColumnAt(at)` remains, which is what the documented `colat` option uses.
- `prerender-site.js`, `prerender.js`: comment cleanup only.

### Breaking

- `FlexRow.set`: the `toColumn` option no longer collapses the row to a column responsively — it now triggers a deprecation warning via `deprecatedOption("toColumn", "colat")`. Use `colat` instead to get breakpoint-based column collapsing.

## 1.0.218 — 2026-08-04

### Fixed

- Fixed a broken build in `layout/list.js` where malformed syntax left `window.List` and `Cell` incorrectly assigned; now properly sets `window.List` and `window.Cell`, and exports `List, Cell` correctly.
- Fixed a broken build in `layout/nav-bar.js` where malformed syntax referenced a non-existent `Spacer` export; now correctly sets `window.NavBar` and exports only `NavBar`.

### Breaking

- The `Spacer` export from `layout/nav-bar.js` no longer exists (it was never valid due to the prior syntax error, but any workaround relying on it will no longer apply).

## 1.0.217 — 2026-08-04

A dead-code release: 85 files changed, 4,734 lines removed. No feature work, no
behavioural change intended anywhere.

### Breaking

- Removed 75 never-called methods from exported components — `text` (26), `image` (14), `circle` (5), `flex-row` (4), `grid` (4), `animator` (3), `container` (3), `nav-bar` (3), `new-nav-bar` (3), `grid-switcher` (2), `text-field` (2), `ulist` (2), and one each on `base`, `beta-mobile-bar`, `center` and `link`. These were chainable methods on classes the package exports, so this is a public surface reduction even though nothing in this repo or the maintained sites called them.
- Notable names, in case they are in your code: `allRound`, `headline`, `caption`, `square`, `borderAround`, `clipShape`, `autoW`, `fillAvailable`, `toBack`, `flexOne`, `rowCol`, `setGridRow`, `setGridCol`, `openSymbol`, `transluescent`, `keepItem`, `detailView`, `stretchFit`, `freeAreas`, `setAreas`.
- `allRound(v)` was the only one with real-world callers found (8, in frozen legacy pages that vendor their own copy of the library and never load this package). It was `borderRadius = v` — a third alias for `radius()`. Use `radius()`.
- Each name was checked against the four maintained sites, `__tests__/`, `public/` fixtures, the docs, `lib/`, `bin/`, every other `layout/` file, codegen strings, and bare option keys before removal. That last check matters: `animator.js` dispatches `this[key](value)` inside `resprop`, so any method is also reachable as an option key.

### Removed

- Deleted 12 unused component files: `base-2`, `cards`, `external-stylesheet`, `footer`, `group`, `label`, `list-OLD`, `navBar-OLD`, `new-flat-adder`, `offset-container`, `saved-new-nav-bar`, `without-new`. None were in `index.js`, none were webpack entries, and `index.js` is unchanged in this release — so nothing that resolved through the package `exports` map can break.

### Changed

- Stripped ~1,600 lines of commented-out code from `animator.js` (3,717 → 2,134 lines before the method removals). Method count, `//@` annotations and generated docs output were all byte-identical afterwards.
- `container` and `image` no longer redefine `removeQuotesFromFirstWord`, `maxWidth`, or (on `container`) `gpos`. Their bodies were byte-identical to `Animator`'s, so the calls now resolve one level up with no behavioural change.

### Notes

- Verified before release: all 50 remaining `layout/` files parse, the webpack build is clean, 221/221 Playwright tests pass, and the generated docs are byte-identical — confirming nothing removed here was documented.
- Two pre-existing orphans were found but **not** fixed in this release: `list.js` and `nav-bar.js` do not parse. An earlier global rename split identifiers across lines (`window.List\nCell = List\nCell;`). Neither is imported by `index.js` nor is a webpack entry, so neither ships as a module.

## 1.0.216 — 2026-08-04

### Added

- `dimensions(w, h)` — new method on `Container`/`Wrapper` and `Image` for setting width/height (replaces the old `size(w, h)` on these components).
- `radius(v)` — new method on `FlexCard`, `Link`, and `TextField` for corner radius; accepts a number (px) or a string (e.g. `"50%"`), replacing `round()`.
- `background(c)` — new method on `Circle` to set background colour (previously `color()` did this).

### Changed

- `size(w, h)` on `Container`/`Wrapper` and `Image` is now deprecated: it still works but calls `dimensions(w, h)` internally and logs a deprecation notice, since `size` collided with the `size` fluid-type-scale option.
- `round()` on `FlexCard`, `Link`, and `TextField` is deprecated in favour of `radius()`; it still works but logs a deprecation notice.
- `Button`'s `padding`/`margin` set-options are deprecated in favour of `pad`/`mar`; they still work but now log a deprecation notice and are implemented via `pad()`/`mar()`.
- `Polygon`'s `margin`/`padding` set-options now go through `mar()`/`pad()` instead of dedicated `margin()`/`padding()` methods.
- Internal: `Text.headline()` now sets top spacing via `pad([{t: 20}])` instead of `padding("top", 20)`.

### Breaking

- Per-component `padding()`/`margin()` methods have been removed from: `Audio`, `Button`, `Center`, `Checkbox`, `Container`/`Wrapper`, `FlexGrid`, `FlexRow`, `Group`, `Image`, `Link`, `OffsetContainer`, `Polygon`, `TextField`, `Text`, and `UList`. Use `pad()`/`mar()` instead.
- `background()` on `Card`, `FlexCard`, `Group`, and `Link` now sets the `background` shorthand instead of `backgroundColor`. It now clears any previously-set gradient/background-image, whereas before it left it in place.
- `Circle.color()` now sets text colour (`style.color`) instead of background colour. Use the new `Circle.background()` for the old behaviour.
- `Polygon.color()` now sets text colour (`style.color`) instead of background colour.
- Removed exports/classes entirely: `Box`, `CleanRow`, `Header`, `ExactImage`/`Imager`, `Modal`, `GridNew`, `ModernWrap`, `MultiSwitcherBeta`, `Empty`, `DropdownOld`, `AspectImage`, and the demo classes `TopBar`, `NewsHeader`, `ImageRow`, `CenterRow`.

## 1.0.214 — 2026-08-03

### Breaking

- Removed the spacing options `arrayMargin`, `arrayPadding`, `arrpad`, `paddings`, `multipad`, `multimargin`, and Text's `padding`. `mar` and `pad` are now the only options that set margin and padding. Migration: `arrayMargin: {sides: ["top","bottom"], value: "10px"}` becomes `mar: [{tb: "10px"}]`.
- Removed the centering methods `toCenter()`, `flexc()`, `toCol()` and `simpleCenter()`, and the options `centerColumn`, `flexCenter` and `simpleCenter`. Use `center`.
- `center` now means the same thing on every component: centre this element's CHILDREN. On Text it previously set auto margins, centring the element itself — that is now `mar: "center"`.
- `center: true` centres both axes. It previously centred one.
- Removed `layout/styler.js` (the `Style` class) along with `Text.style()` and `Link.style()`. Nothing imported it and it was unreachable through the package `exports` map.
- Removed `padRight` from Link's nested image options. Use `pad`.

### Added

- `center: true | "x" | "y"` — defined once on `Animator` and dispatched from `commonMethods`, so every component accepts it. Axis-aware: in a flex column `"y"` is `justify-content` and `"x"` is `align-items`; a row reverses them; a grid uses `justify-items`/`align-items` without being converted to a flexbox.

### Fixed

- `border` no longer sets `padding: 0.25em`. It ran after `pad()` and silently overwrote it, so `{pad: [{a: 40}], border: {...}}` rendered 4px instead of 40px.
- Wrapper's code export emitted `arrpad` under a `pad:` key in one branch and `arrpad:` in another, and interpolated the sides array into a single string (`sides: ["left,top"]`), so exported code lost its margins.
- Bare numbers now apply. The removed array forms assigned values such as `20` directly to `style.paddingTop`, which is invalid CSS the browser discarded; `mar`/`pad` treat a number as pixels. Calls that silently did nothing will now render — check any layout that passed unitless numbers.

### Changed

- `mboth` is deprecated in favour of `mar: "center"`. It still centres, and now logs a deprecation notice via `Animator.deprecatedOption()`. Removed options log the same way rather than failing silently.

## 1.0.213 — 2026-08-03

### Changed

- Internal: added inline documentation comments for existing `set` options (`resmar`, `hover`, `size`, `resprop`, `noTheme`, `theme`, `hide`) in `Animator`. No behavioral change.

## 1.0.212 — 2026-08-02

### Changed

- Added inline documentation comments for existing `link` options: `fixMobileTap`, `nowrap`, `block`, `rounded`, and `new`. No behavioral changes.

## 1.0.207 — 2026-08-02

### Fixed

- `set()` now applies the `borderObj` option directly when given the `{ width, color }` form, instead of silently ignoring it on components without their own handler (e.g. TextField, Picker, Button, Image, Center) or requiring it to be chained separately via `.borderObj(...)`. The shorthand `{ a: "..." }` form is still left to components that implement it themselves.

## 1.0.206 — 2026-08-02

### Fixed

- `commonMethods` in `Animator` now maps `color` → `color`, so `.set({ color: ... })` works consistently across components. Previously `color` was missing while `background` was present, meaning components that style themselves purely through `commonMethods` (e.g. `Picker`) silently ignored a `color` option and did not update text colour.
- Containers that never handled `color` before (`FlexGrid`, `FlexRow`, `Center`, `UList`) now support it instead of silently no-oping.

### Changed

- All other files: comment/header changes only (copyright year), no functional changes.
