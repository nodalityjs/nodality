/*!
 * nodality v1.7.0
 * (c) 2026 Filip Vabrousek
 * License: MIT
 */



import { Theme } from "../lib/theme.js";
import { applyRasterPipeline } from "../lib/raster-ops.js";

import { keyPattern } from "../lib/codegen.js";
import { applyBehaviours } from "./behaviours/index.js";
import { settleAnimationOp, prefersReducedMotion, writeFrame } from "./behaviours/motion.js";
// 22/08/2020 - 16:30
/**
 * Deprecation notices already emitted for the build in progress.
 * See `deprecatedOption` below for why this exists at all.
 */
const notified = new Set();

/** Called by `Des` at the start of a build so each page reports afresh. */
export function resetDeprecationNotices() {
	notified.clear();
}

// ── Style options ────────────────────────────────────────────────────
//
// The CSS-named options every component accepts: option name → style
// property. Lived inside commonMethods until 1.3.21, which hid it twice over:
// the schema generator, which credits options a component reads by name,
// never saw a key read through this map, so `get_schema p` omitted
// `lineHeight` and the validator reported working options as PARAM_NOT_ON_TYPE
// ("accepted and ignored") — and components that do not run commonMethods
// (the nav bars, the shop elements) could not apply them at all. Pages fell
// back to keySet for properties the library already had.
const STYLE_OPTIONS = {
    // ── Typography / sizing (pre-existing) ─────────────────────────
    exact: "fontSize",
    cursor: "cursor",
    width: "width",
    maxWidth: "maxWidth",
    height: "height",
    maxHeight: "maxHeight",
    radius: "borderRadius",
    lineHeight: "lineHeight",
    background: "background",
    // `color` was missing while `background` was present, so a
    // component that styles itself ONLY through commonMethods could be
    // given a background but not a text colour. Picker was exactly
    // that: `new Picker().set({ color: "#0d1117" })` silently did
    // nothing and the <select> fell back to the browser's black, while
    // a TextField beside it — which handles obj.color itself — took
    // the colour. The two rendered differently from identical options.
    //
    // Components that already handle obj.color (Text, Link, Image,
    // Wrapper, Button) now simply set the same property to the same
    // value. Containers that never handled it (FlexGrid, FlexRow,
    // Center, UList) gain it, where it was previously a silent no-op.
    color: "color",
    font: "fontFamily",
    opacity: "opacity",
    gap: "gap",
    minHeight: "minHeight",

    // ── Positioning ────────────────────────────────────────────────
    position: "position",
    inset: "inset",
    top: "top",
    right: "right",
    bottom: "bottom",
    left: "left",
    zIndex: "zIndex",

    // ── Flex item / wrapping ───────────────────────────────────────
    flex: "flex",
    flexShrink: "flexShrink",
    flexGrow: "flexGrow",
    flexBasis: "flexBasis",
    flexWrap: "flexWrap",
    alignSelf: "alignSelf",
    // `display` accepts any value: "inline-flex", "grid", "block", etc.
    display: "display",

    // ── Grid ───────────────────────────────────────────────────────
    gridTemplateColumns: "gridTemplateColumns",
    gridTemplateRows: "gridTemplateRows",
    rowGap: "rowGap",
    columnGap: "columnGap",
    // Extended 2026-08-11 — the shell vocabulary `bones` speaks, so a
    // generated grid needs no keySet. `cols`/`rows` are short names for
    // the two above; `areas` had no option at all, and `area` existed
    // only on the three components that happened to dispatch it
    // themselves (Wrapper, Text, Image) — those now set the same
    // property to the same value, and everything else gains it.
    //@ cols {css-track-list}: grid-template-columns, verbatim — e.g. "240px 1fr".
    cols: "gridTemplateColumns",
    //@ rows {css-track-list}: grid-template-rows, verbatim.
    rows: "gridTemplateRows",
    //@ areas {css-areas}: grid-template-areas, verbatim — e.g. '"nav main" "nav main"'.
    areas: "gridTemplateAreas",
    //@ area {text}: This element's grid-area — the name of a cell declared in the parent's `areas`.
    area: "gridArea",

    // ── Typography (extended) ──────────────────────────────────────
    letterSpacing: "letterSpacing",
    textTransform: "textTransform",
    whiteSpace: "whiteSpace",
    // Wrapping behaviour for long words. `overflowWrap: "break-word"` (or
    // "anywhere") lets a label that's longer than its flex-shrunken cell
    // break mid-word instead of overflowing horizontally.
    overflowWrap: "overflowWrap",
    wordBreak: "wordBreak",
    wordWrap: "wordWrap",

    // ── Shadows / effects ──────────────────────────────────────────
    boxShadow: "boxShadow",
    backdropFilter: "backdropFilter",
    WebkitBackdropFilter: "WebkitBackdropFilter",

    // ── Overflow ───────────────────────────────────────────────────
    overflow: "overflow",
    overflowX: "overflowX",
    overflowY: "overflowY",
    WebkitOverflowScrolling: "WebkitOverflowScrolling",
    WebkitTapHighlightColor: "WebkitTapHighlightColor",

    // ── Sizing (extended) ──────────────────────────────────────────
    minWidth: "minWidth",
    boxSizing: "boxSizing",

    // ── Pointer / selection ────────────────────────────────────────
    pointerEvents: "pointerEvents",
    userSelect: "userSelect",
    WebkitUserSelect: "WebkitUserSelect",

    // ── Convenience extras ─────────────────────────────────────────
    // textAlign here lets non-Text classes (Wrapper, FlexRow) align
    // child text without falling through to keySet. Text already
    // exposes `align` separately.
    textAlign: "textAlign",
    transition: "transition",
    // ── Added in 1.3.21: the properties pages still reached for keySet for ──
    // Grid and flex alignment, side borders, aspect ratio and text decoration.
    // With these, a page can say every property the suitcase site used as an
    // option, so keySet is left for what no option names.
    alignContent: "alignContent",
    alignItems: "alignItems",
    justifyContent: "justifyContent",
    justifyItems: "justifyItems",
    justifySelf: "justifySelf",
    aspectRatio: "aspectRatio",
    borderTop: "borderTop",
    borderRight: "borderRight",
    borderBottom: "borderBottom",
    borderLeft: "borderLeft",
    textDecoration: "textDecoration",
    objectFit: "objectFit",
    objectPosition: "objectPosition",
    // Font weight. Was applied only inside commonMethods (beside `bold`), so
    // the nav bars and shop elements, which do not run commonMethods, had no
    // way to take it. `bold` still wins where both are given.
    weight: "fontWeight",
    //@ colorScheme: CSS color-scheme, e.g. "light": the scheme the browser draws this element's native parts in (form controls, the option list of a select) and its descendants'. A page that declares `<meta name="color-scheme" content="light dark">` to keep Chrome's auto dark mode off still gets dark controls for visitors in dark mode; colorScheme "light" on its sections keeps them light.
    colorScheme: "colorScheme",

    // ── Added with page defaults and resprop ranges: scroll snapping, multi-column, and the typography and
    // compositing properties pages still reached keySet for. Each name was
    // checked against every type's vocabulary (schema.json) before it was
    // added here, because a STYLE_OPTIONS key is applied to EVERY component
    // that runs commonMethods, on top of whatever the component already does
    // with the same name:
    //   - `filter` is NOT here: wrap reads a truthy `filter` as "frosted glass"
    //     (backdrop-filter: blur(3px)), and `filter`/`filtera` are also the
    //     design op's names. The CSS property is `cssFilter`.
    //   - `columns` is free on every type that runs commonMethods; gridOverlay
    //     reads its own `columns` (a cell count) and does not run it.
    //   - `clipPath`: img reads SVG path data under that name and checkbox the
    //     checkmark's shape (checkbox does not run commonMethods). applyStyleOptions
    //     writes only a value that IS CSS (see CSS_CLIP_PATH), so img's path
    //     data still goes to its own handler.
    //   - `flexDirection` is the CSS name of wrap's `flexDir`; on a wrap it
    //     behaves exactly like flexDir (also sets display:flex).
    //@ flexDirection: CSS flex-direction ("row", "column", …). On a wrap it is `flexDir` by its CSS name and also sets display:flex.
    flexDirection: "flexDirection",
    //@ scrollSnapType: CSS scroll-snap-type on the scroll container, e.g. "x mandatory".
    scrollSnapType: "scrollSnapType",
    //@ scrollSnapAlign: CSS scroll-snap-align on a child, e.g. "start" or "center".
    scrollSnapAlign: "scrollSnapAlign",
    //@ scrollSnapStop: CSS scroll-snap-stop, "normal" or "always".
    scrollSnapStop: "scrollSnapStop",
    scrollMargin: "scrollMargin",
    scrollMarginTop: "scrollMarginTop",
    scrollMarginRight: "scrollMarginRight",
    scrollMarginBottom: "scrollMarginBottom",
    scrollMarginLeft: "scrollMarginLeft",
    scrollPadding: "scrollPadding",
    scrollPaddingTop: "scrollPaddingTop",
    scrollPaddingRight: "scrollPaddingRight",
    scrollPaddingBottom: "scrollPaddingBottom",
    scrollPaddingLeft: "scrollPaddingLeft",
    overscrollBehavior: "overscrollBehavior",
    overscrollBehaviorX: "overscrollBehaviorX",
    overscrollBehaviorY: "overscrollBehaviorY",
    scrollBehavior: "scrollBehavior",
    //@ columns: CSS columns (multi-column text), e.g. "2" or "18em 3". On gridOverlay `columns` is its own cell count.
    columns: "columns",
    columnWidth: "columnWidth",
    columnCount: "columnCount",
    columnFill: "columnFill",
    columnRule: "columnRule",
    breakInside: "breakInside",
    breakBefore: "breakBefore",
    breakAfter: "breakAfter",
    //@ textWrap: CSS text-wrap, e.g. "balance" for headings or "pretty" for paragraphs.
    textWrap: "textWrap",
    //@ fontStretch: CSS font-stretch — a variable font's width, e.g. "125%" for wide letters (the font must load that width range).
    fontStretch: "fontStretch",
    //@ fontVariationSettings: CSS font-variation-settings — set a variable font's axes directly, e.g. "'wdth' 151, 'GRAD' 50".
    fontVariationSettings: "fontVariationSettings",
    //@ fontVariantNumeric: CSS font-variant-numeric, e.g. "tabular-nums" for aligned figures.
    fontVariantNumeric: "fontVariantNumeric",
    mixBlendMode: "mixBlendMode",
    isolation: "isolation",
    //@ clipPath: CSS clip-path, e.g. "inset(0 round 12px)" or "circle(50%)". On img a value that is not CSS is read as SVG path data, as before.
    clipPath: "clipPath",
    textUnderlineOffset: "textUnderlineOffset",
    textDecorationThickness: "textDecorationThickness",
    outline: "outline",
    outlineOffset: "outlineOffset",
    //@ cssFilter: CSS filter, verbatim — e.g. "blur(4px) saturate(1.2)". Named cssFilter because `filter` on a wrap means frosted glass, and the `filter` design op is a node.
    cssFilter: "filter",
};

// A clip-path value CSS can parse starts with one of these. Anything else —
// img's historical SVG path data, "M 20 240 C …" — is left to the
// component's own handler instead of being written verbatim, which a browser
// drops but jsdom (the prerenderer) would keep.
const CSS_CLIP_PATH = /^\s*(none|inherit|initial|unset|revert|(inset|circle|ellipse|polygon|path|rect|xywh|shape|url)\s*\(|(margin|border|padding|content|fill|stroke|view)-box)/;

// Apply styles safely
// A bare number where CSS wants a length is dropped by the CSSOM without
// a word, so `radius: 12` did nothing while `radius: "12px"` worked — and
// the documentation promised the opposite ("a bare number, not a CSS
// length"). Rather than correct the docs to match an awkward behaviour,
// the number is read as pixels, which is what every caller meant.
const PIXELS_WHEN_BARE = new Set([
    "radius", "width", "height", "maxWidth", "maxHeight", "minWidth",
    "minHeight", "top", "left", "right", "bottom", "gap",
]);

// "hand" is Internet Explorer's name for the pointer cursor. Every other
// browser rejects it and keeps the default arrow, so `cursor: "hand"` — which
// Text wrote for any truthy cursor, and the mapper passed to its dropdown
// labels — did nothing. `true` means "this is clickable", as Text documented.
const cursorValue = (v) => (v === true || v === "hand") ? "pointer" : v;

/**
 * Wrap a rendered element in a link — the nav bars' `brandLink`. The anchor
 * only lines its content up, so the brand looks as it did, and its
 * accessible name is the brand's own (an image's alt, a text's words).
 */
function linkWrap(node, href) {
    if (!href || !node) return node;
    const a = document.createElement("a");
    a.setAttribute("href", href);
    // flex, not inline-flex: an inline box sits on a text line, and the
    // line's descender space made a phone's bar 3px taller.
    a.style.display = "flex";
    a.style.alignItems = "center";
    a.style.textDecoration = "none";
    a.style.color = "inherit";
    a.appendChild(node);
    return a;
}

/**
 * The style options present on an element spec — what a mapper forwards to a
 * component that builds its own options object (the nav bars, the shop
 * elements) so that the element's own CSS-named options still reach it.
 */
function styleOptionsOf(el) {
    const out = {};
    if (!el || typeof el !== "object") return out;
    for (const key in STYLE_OPTIONS) if (el[key] != null) out[key] = el[key];
    return out;
}

/** The last frame of a keyframe list (array or property-indexed form). */
function lastFrameOf(kf) {
    if (Array.isArray(kf)) {
        const frames = kf.filter((k) => k && typeof k === "object");
        return frames.length ? frames[frames.length - 1] : null;
    }
    if (kf && typeof kf === "object") {
        const f = {};
        for (const k in kf) f[k] = Array.isArray(kf[k]) ? kf[k][kf[k].length - 1] : kf[k];
        return f;
    }
    return null;
}

/**
 * `el.animate(keyframes, options)` that honours prefers-reduced-motion: for a
 * visitor who asked for less motion the same keyframes run with no duration,
 * delay or repeat, so the element lands on its end state at once (and the
 * returned Animation still finishes, so `.finished`/`onfinish` code runs).
 * Without reduced motion it is exactly `el.animate(keyframes, options)`.
 * The nav bars open and close through this.
 */
function motionAnimate(el, keyframes, options) {
    if (!prefersReducedMotion()) return el.animate(keyframes, options);
    const o = options && typeof options === "object" ? { ...options } : {};
    o.duration = 0; o.delay = 0; o.endDelay = 0; o.iterations = 1;
    return el.animate(keyframes, o);
}

// Tags whose default display is inline (the ones a wrap or text can become).
const INLINE_TAGS = new Set(["a", "abbr", "b", "bdi", "bdo", "cite", "code", "data", "dfn", "em", "i",
    "kbd", "label", "mark", "q", "s", "samp", "small", "span", "strong", "sub", "sup", "time", "u", "var"]);

/** A design node: `{op: {name, …}, target?, range?}`. Anything else is an option value. */
function isDesignNode(v) {
    return !!(v && typeof v === "object" && !Array.isArray(v) && v.op && typeof v.op === "object");
}

class Animator {
    
    constructor(){
         // While a Des builds a page it collects every component made on its
         // behalf, nested ones included, so Des.destroy() can release them.
         if (Animator._owner) Animator._owner.push(this);
         this.state = {
           isExpanded: false,
             isMovedUp: false,
              isMovedDown: false
        }

		// Every element may carry an `id`, and it has to survive the path a page
		// actually takes: Des does not mount the instance the mapper built, it
		// re-runs that instance's generated code. So the id cannot be written
		// once onto a node; it has to be applied by `set()` whenever it runs.
		// Rather than trust thirty-odd subclasses to remember — seventeen did
		// not — the base class wraps whatever `set` the subclass defines and
		// applies `obj.id` afterwards, unless the subclass already set one.
		// `this.set` here resolves to the most-derived prototype, because the
		// prototype chain exists before any constructor runs.
		const ownSet = this.set;
		if (typeof ownSet === "function" && !ownSet.__appliesId) {
			const wrapped = function (obj, ...rest) {
				const out = ownSet.call(this, obj, ...rest);
				const id = obj && obj.id;
				const node = this.res;
				if (id != null && id !== "" && node && typeof node.setAttribute === "function" && !node.getAttribute("id")) {
					node.setAttribute("id", String(id));
				}
				//@ loop {object}: Animate the element forever, with no stylesheet: {keyframes: [{…css}, {…css}], duration: ms, easing, direction, delay}. Keyframes are CSS properties in camelCase, e.g. [{backgroundPosition: "0px 0"}, {backgroundPosition: "99px 0"}]. Skipped for prefers-reduced-motion and where the browser has no Web Animations (the prerender).
				// An OBJECT only: `video` has its own boolean `loop` (restart the
				// clip), and treating `loop: true` as an animation warned on every
				// looping video.
				if (obj && obj.loop && typeof obj.loop === "object") this.loop(obj.loop);
				if (obj && typeof obj === "object") applyBehaviours(this, obj);
				return out;
			};
			wrapped.__appliesId = true;
			this.set = wrapped;
		}

		// `nodality dev` only: remember where the page created this component
		// (pages/index.js:60:5), so the inspector can point at code in a page
		// written with the imperative layer, where there is no (E, N) pair and
		// usually no id. Skipped while Des runs its generated code — those
		// elements are addressed by id — and absent the dev flag entirely.
		const dev = typeof globalThis !== "undefined" && globalThis.__NODALITY_DEV__;
		if (dev && !dev.inDes && typeof dev.sourceOf === "function") {
			try { this.__nodSrc = dev.sourceOf(new Error().stack); } catch (e) { /* no source, no pointer */ }
			if (this.__nodSrc) {
				const tagged = this.set;
				const src = this.__nodSrc;
				this.set = function (obj, ...rest) {
					const out = tagged.call(this, obj, ...rest);
					const node = this.res;
					if (node && typeof node.setAttribute === "function" && !node.hasAttribute("data-nod-src")) node.setAttribute("data-nod-src", src);
					return out;
				};
				this.set.__appliesId = true;
			}
		}

		this.openedElements = new WeakMap();

		// Auto-subscribe every component to Theme so dark-mode "just works"
		// even when the user never declared a per-component theme map.
		// in a microtask, by which time the synchronous chain has finished.
		if (typeof document !== "undefined") {
			this._themeUnsub = Theme.subscribe((mode) => this._applyTheme(mode));
			// Two steps. The first marks this component's node as a Nodality
			// node; the second, queued behind every first step of the same
			// synchronous build, applies the theme. By then every ancestor is
			// marked, so a child can tell that a component above it will carry
			// the colour and inherit it instead of getting the default inline.
			Promise.resolve().then(() => {
				this._markThemeNode();
				return Promise.resolve().then(() => this._applyTheme(Theme.mode));
			});
		}
    }

	// The theme reads this marker off ancestors (see _themeCoveredAbove).
	_markThemeNode(){
		const node = this.res;
		if (node && typeof node === "object") {
			try { node.__nodTheme = this; } catch (e) { /* frozen host object */ }
		}
	}

	// Raster ops (lib/raster-ops.js) are a display-time effect: the
	// element carries `raster: [{op, ...}, ...]` in its set() options
	// (injected by ElementMapper.filteroRaster from the Des nodes, or
	// written by hand), and the GPU pipeline attaches to this.res only
	// AFTER the element actually renders — i.e. once res is connected
	// to the document and has a layout box. Safe no-op headless.
	rasterize(list){
		if (!list || list.length === 0 || this._rasterHandle) return;
		if (this._rasterCancelled) return; // destroy() ran before we attached
		if (typeof document === "undefined" || typeof setTimeout === "undefined") return;
		// setTimeout, not requestAnimationFrame: rAF is throttled to a
		// standstill in backgrounded tabs, which would leave the effect
		// permanently unattached there.
		let attempts = 0;
		const tryAttach = () => {
			if (this._rasterHandle || this._rasterCancelled) return;
			if (this.res && this.res.isConnected) {
				try {
					this._rasterHandle = applyRasterPipeline(this.res, list);
				} catch (e) {
					console.warn("[nodality] raster pipeline skipped:", e);
					return;
				}
				if (this._rasterHandle) return; // attached
				// null: layout box not ready yet (or WebGL/motion
				// unavailable) - keep retrying within the budget.
			}
			if (++attempts < 80) this._rasterTimer = setTimeout(tryAttach, 50);
		};
		this._rasterTimer = setTimeout(tryAttach, 0);
		this._track(() => clearTimeout(this._rasterTimer));
	}

	isHidden(hide){
		if (hide){
			this.res.style.display = "none";
		}
	}

	// Nodality dark-mode hook.
	// Usage: .theme({ light: {color: "#111", background: "#fff"},
	//                 dark:  {color: "#eee", background: "#111"} })
	// Or:    .set({ theme: {...same shape...} })
	// Listens for "nodality:theme" events on document and re-applies inline styles.
	theme(map){
		if (!map || typeof map !== "object") return this;
		this._themeMap = map;
		this._applyTheme(Theme.mode);
		if (!this._themeUnsub) {
			this._themeUnsub = Theme.subscribe((mode) => this._applyTheme(mode));
		}
		return this;
	}

	// Register a teardown callback. Everything this component attaches to a
	// long-lived target (window, document, an observer, the GPU pipeline)
	// should go through _track/_on so destroy() can actually release it.
	_track(fn){
		if (typeof fn !== "function") return fn;
		(this._disposables || (this._disposables = [])).push(fn);
		return fn;
	}

	// addEventListener + automatic removal on destroy(). Element-level
	// listeners are collected with the element, but window/document ones
	// outlive it and pin the component (and its DOM subtree) forever.
	_on(target, type, handler, opts){
		if (!target || typeof target.addEventListener !== "function") return handler;
		target.addEventListener(type, handler, opts);
		this._track(() => target.removeEventListener(type, handler, opts));
		return handler;
	}

	// A composite (wrap, row, stack, grid, card…) records the child components
	// it renders, so its destroy() releases them too — before this only
	// Des.destroy() could, and a composite built by hand leaked every child.
	_adopt(list){
		const kids = this._childComponents || (this._childComponents = []);
		for (const c of [].concat(list || [])) {
			if (c && c !== this && typeof c.destroy === "function" && !kids.includes(c)) kids.push(c);
		}
		return list;
	}

	// The design node of op `name` that the mapper handed this component. It
	// arrives under the internal key `<name>Op` (shadowOp); the bare key is
	// still read for pages built before that, but only when it holds a design
	// node — so an element's OWN `shadow` option is never mistaken for one.
	_designNode(name){
		const o = this.options || {};
		if (isDesignNode(o[name + "Op"])) return o[name + "Op"];
		return isDesignNode(o[name]) ? o[name] : undefined;
	}

	// Run keyframes on res; where there is no Web Animations (jsdom, the
	// prerender, old WebViews) write the last frame as inline style instead.
	_playFrames(keyframes, options){
		const el = this.res;
		if (!el) return null;
		if (typeof el.animate === "function") return el.animate(keyframes, options);
		writeFrame(el, lastFrameOf(keyframes));
		return null;
	}

	// Tear down everything this component attached: theme subscription, the
	// raster GPU pipeline, window/document listeners and observers. Call it
	// when removing a component from the DOM in a long-lived app.
	//
	// Previously this released only the theme subscription, so each mounted
	// component leaked its resize/scroll handlers and — for raster elements —
	// an entire WebGL context, RAF loop and two observers. raster-ops has had
	// a complete destroy() all along; nothing ever called it.
	destroy(){
		if (typeof this._themeUnsub === "function") {
			this._themeUnsub();
			this._themeUnsub = null;
		}

		if (this._rasterHandle && typeof this._rasterHandle.destroy === "function") {
			try { this._rasterHandle.destroy(); } catch (e) { /* already gone */ }
		}
		this._rasterHandle = null;
		this._rasterCancelled = true;

		// A running `loop` is a Web Animation with infinite iterations: left
		// alone it keeps the node (and this component) alive and ticking.
		if (this._loop && typeof this._loop.cancel === "function") {
			try { this._loop.cancel(); } catch (e) { /* already gone */ }
		}
		this._loop = null;

		if (this._disposables) {
			for (const off of this._disposables) {
				try { off(); } catch (e) { /* keep draining */ }
			}
			this._disposables.length = 0;
		}
		this._responsiveTasks = null;
		this._responsiveHandler = null;

		// Child components a composite built (see _adopt). Spliced out first,
		// so a second destroy() — Des.destroy() reaches the children itself
		// too — finds nothing left to release.
		if (this._childComponents) {
			for (const c of this._childComponents.splice(0)) {
				try { if (c && c !== this && typeof c.destroy === "function") c.destroy(); } catch (e) { /* keep releasing the rest */ }
			}
		}

		if (this.res && this.res.parentNode) {
			this.res.parentNode.removeChild(this.res);
		}
		return this;
	}

	_applyTheme(mode){
		if (this._noTheme || !this.res) return;

		// Explicit per-component map wins outright.
		if (this._themeMap) {
			const styles = this._themeMap[mode];
			if (!styles) return;
			for (const k in styles) {
				this.res.style[k] = styles[k];
			}
			return;
		}

		// Fallback: Theme.defaults. Only fill in properties the user hasn't
		// already set inline, so user styles always win.
		//
		// Snapshot is taken lazily, per-key, the first time each key shows up
		// in Theme.defaults. This matters because Theme.setDefaults() can be
		// called AFTER components are constructed; when a new key appears we
		// capture the current inline style (which still reflects what the
		// user set in .set({...})) before applying any default.
		//
		// Only where nothing above sets the property. The default used to be
		// written inline onto EVERY component, so a section's own `color`
		// never reached its children: each child carried `color: #111` of its
		// own. Now a component under a themed Nodality ancestor, or under any
		// element with that property inline, inherits it; the default lands on
		// the outermost components only — the roots of the tree.
		const defaults = Theme.defaults && Theme.defaults[mode];
		if (!defaults) return;
		this._markThemeNode();
		if (!this._themeOriginal) this._themeOriginal = {};
		if (!this._themeApplied) this._themeApplied = {};
		for (const k in defaults) {
			if (!(k in this._themeOriginal)) {
				this._themeOriginal[k] = this.res.style[k] || "";
			}
			if (this._themeOriginal[k]) continue; // user set this — never touch
			if (this._themeCoveredAbove(k)) {
				// Put back a default written while this node had no parent
				// (built first, inserted later), so it inherits from now on.
				if (this._themeApplied[k] && this.res.style[k] === this._themeApplied[k]) this.res.style[k] = "";
				delete this._themeApplied[k];
				continue;
			}
			this.res.style[k] = defaults[k];
			this._themeApplied[k] = this.res.style[k];
		}
	}

	/**
	 * Does something above this component decide `key` already? True for an
	 * ancestor with the property inline, and for an ancestor that is itself a
	 * themed Nodality component (it gets the user's value or the default).
	 */
	_themeCoveredAbove(key){
		let p = this.res && this.res.parentNode;
		while (p && p.nodeType === 1) {
			const comp = p.__nodTheme;
			if (comp && comp !== this && !comp._noTheme) return true;
			if (p.style && p.style[key]) return true;
			p = p.parentNode;
		}
		return false;
	}

	// Custom properties. `style[name]` does not work for them — the CSSOM
	// only reaches a `--*` property through setProperty — which is why an
	// axis default written like every other style silently did nothing.
	vars(map){
		if (!map || typeof map !== "object") return this;
		for (const name in map) {
			this.res.style.setProperty(name, String(map[name]));
		}
		return this;
	}

	keySet(obj){
		this.temporaryVal = 1;
		if (Array.isArray(obj)) {
			for (let i = 0; i < obj.length; i++) {
				if (obj[i] && obj[i].key != null) {
					this.res.style[obj[i].key] = obj[i].value;
				}
			}
			return this;
		}
		this.res.style[obj.key] = obj.value;
		return this;
	}

	// 08/10/2025

	/*
	id (in super class)
	pad, mar
	respad, resmar
	resprop, hover
	exact, zIndex,
	position, top,
	hover, size,
	width, maxWidth,
	height, maxHeight,

	*/
	/**
	 * Apply the CSS-named options (STYLE_OPTIONS) present on `obj`. Run by
	 * commonMethods; callable on its own by components that build their own
	 * options and would otherwise skip them.
	 */
	applyStyleOptions(obj){
	    if (!obj || !this.res) return this;
	    for (const key in STYLE_OPTIONS) {
	        if (obj[key] != null) {
	            if (key === "clipPath" && !(typeof obj[key] === "string" && CSS_CLIP_PATH.test(obj[key]))) continue;
	            const value = (typeof obj[key] === "number" && obj[key] !== 0 && PIXELS_WHEN_BARE.has(key))
	                ? `${obj[key]}px`
	                : key === "cursor" ? cursorValue(obj[key]) : obj[key];
	            this.res.style[STYLE_OPTIONS[key]] = value;
	        }
	    }
	    return this;
	}

		commonMethods(obj){ // define in anim

    // CSS-named options (first-class since 2026-04-27, so callers need no
    // keySet): see STYLE_OPTIONS at the top of this file.
    this.applyStyleOptions(obj);

    // `transform` is overloaded: a string is a plain CSS transform, an
    // object is a Nodality animation descriptor handled by reactOnTransform
    // (called further below). Strings are applied here so they reach the
    // DOM without going through the animation system.
    if (typeof obj.transform === "string") {
        this.res.style.transform = obj.transform;
    }
//alert(obj.respad);
    // Special methods
    //@ width {css-length}: CSS width — a length with a unit, e.g. "100%" or "320px". A bare number is not a CSS length and is ignored.
    //@ height {css-length}: CSS height — a length with a unit.
    //@ maxWidth {css-length}: CSS max-width — a length with a unit.
    //@ maxHeight {css-length}: CSS max-height — a length with a unit.
    //@ color {color}: Text colour — any CSS colour.
    //@ background {color}: Background — any CSS colour or background shorthand.
    //@ opacity {ratio}: 0 to 1.
    //@ zIndex {count}: Stacking order, a whole number.
    //@ radius {px-or-length}: Corner radius. A bare number is read as pixels; a string is used verbatim.
    //@ exact {css-length}: Font size as an exact CSS length, e.g. "0.875rem".
    //@ cursor {css-cursor}: CSS cursor keyword, e.g. "pointer". `true` means "pointer".
    //@ pad {sides}: Padding. An array of side objects: `pad: [{a: 40}]`. Keys are `a` all, `t` top, `r` right, `b` bottom, `l` left. Keys combine, so `{tb: 12}` sets top and bottom. A bare number is treated as px; any string is passed through, so `{a: "2rem"}` works.
    obj.pad && this.pad(obj.pad);
    //@ mar {sides}: Margin. The same array-of-side-objects form as `pad`: `mar: [{a: 40}]`, keys `a t r b l`, combinable. Additionally `mar: "center"` sets left and right to auto, as does `{a: "auto"}` or `{center: true}`.
    obj.mar && this.mar(obj.mar);
    //@ respad {breakpoints}: Responsive padding — per-breakpoint overrides of `pad`, in the same form.
    obj.respad && this.respad(obj.respad);

    // `borderObj` was never dispatched from here, so a component with no
    // handler of its own — TextField, Picker, Button, Image, Center —
    // silently ignored it in set(). The only other place it is applied is
    // inside hover(), which means it appeared to work on components that
    // happened to declare a hover and to do nothing on those that did not.
    //
    // Callers had to reach for the method instead:
    //     new Picker().set({ ... }).borderObj({ width: "1px", color: LINE })
    // which is why the Relays form controls chain it rather than passing
    // it with everything else.
    //
    // Guarded on `width` deliberately. Wrapper also accepts a shorthand
    // `borderObj: { a: "1px solid #eee" }` that it handles itself; that
    // shape has no width, and passing it to Animator.borderObj would build
    // "undefined solid undefined". Requiring width means only the
    // {width, color} form is handled here and the shorthand is left to the
    // component that understands it. Components that already apply this
    // option set the same property to the same value, so it stays
    // idempotent for them.
    //@ borderObj {object}: Border as {width, color, type?, radius?}. Width carries its unit, e.g. "1px".
    obj.borderObj && obj.borderObj.width && this.borderObj(obj.borderObj);
    //@ border {css-border}: A plain CSS border shorthand, e.g. "1px solid #0B0B0C", on every element. Object forms a component knows ({width, color}, a design node) keep working where they did.
    // A string is applied here, once, for every component; the components
    // with an object form of their own leave strings alone (see Animator.cssBorder).
    if (typeof obj.border === "string" && obj.border.trim()) this.res.style.border = obj.border;
    //@ resmar {breakpoints}: Responsive margin — per-breakpoint overrides of `mar`, in the same form.
    obj.resmar && this.resmar(obj.resmar);
    //@ hover {object}: Styles applied on pointer hover and on keyboard focus, e.g. {color, background, animation: "0.2s ease"}. Any CSS property; see behaviours/interaction.js.
    obj.hover && this.hover(obj.hover);
    //@ size {scale-step}: Fluid type scale step (S1…S6) — font size that scales with the viewport. On a text element (h1…h6, p) the element TYPE picks the step and this is ignored; use `tag` to change the heading level without changing the size.
    obj.size && this.fluidCopy(obj.size);
    //@ resprop {breakpoints}: Per-breakpoint style overrides — [{breakpoint, ...css}], {min, max, ...css}, {container: {min, max}, ...css}, or {media: "(prefers-reduced-motion: reduce)", ...css} for any media query (reduced motion, hover, orientation). Precedence: container, then media, then width. `exact` is font size.
    obj.resprop && this.resprop(obj.resprop, obj);
    //@ vars {object}: Custom CSS properties on this element — {"--nod-split": 0.2}. Custom properties inherit, so writing them on a root drives its whole subtree with one declaration; that is how the morph axes reach every generated element without a stylesheet.
    obj.vars && this.vars(obj.vars);
    //@ keySet {keyset}: Escape hatch — {key, value} written straight to element.style, or an array of them.
    obj.keySet && this.keySet(obj.keySet);
    //@ noTheme {bool}: Opt this element out of Theme.setDefaults light/dark colouring.
    obj.noTheme && (this._noTheme = true);
    //@ theme {object}: Explicit light/dark overrides — {light: {...}, dark: {...}}.
    obj.theme && this.theme(obj.theme);
    //@ hide {bool}: Hide the element without removing it from the tree.
    obj.hide && this.isHidden(obj.hide);
    //@ raster {nodes}: Attach a WebGL raster pipeline. Array of op nodes; see the Raster section.
    obj.raster && this.rasterize(obj.raster);

  //@ center: Centres this element's CHILDREN. `true` for both axes, `"x"` horizontal, `"y"` vertical. Axis-aware: in a flex column `"y"` is justify-content, in a row it is align-items; a grid uses justify-items/align-items. To centre the element itself inside its parent, use `mar: "center"`.
    // Dispatched here rather than per component, so it means the same thing
    // on all of them. It was wired only into Wrapper before, while other
    // components either had their own copy with a different meaning or no
    // centring at all.
    obj.center && this.center(obj.center, {display: obj.disp || obj.display, flexDirection: obj.flexDir || obj.flexDirection});
	// Only route to the animation system for object-shaped transforms.
	// String transforms are applied above via the styleMap path.
 //@ transform {css-transform}: A CSS transform string applied verbatim, or an object handled by reactOnTransform(). Composed with `scale` when both are given.
	(obj.transform && typeof obj.transform === "object") && this.reactOnTransform(obj.transform);

	(obj.opacity !== undefined) && (this.res.style.opacity = obj.opacity);

    // Font weight handling
    //@ bold {bool}: font-weight: bold. Wins over `weight` when both are given.
    if (obj.bold) {
        this.res.style.fontWeight = "bold";
    } else if (obj.weight != null) {
        this.res.style.fontWeight = obj.weight;
    }

	

			return this;
	}

	 hover(obj){
		


		if (obj.border){
			//alert("IHO")
			// // console.log("BORDERA IS ");
			// // console.log(obj.border);

			let w = obj.border.width;
			this.res.style.border = w ? `${w}px solid transparent` : "1px solid transparent";

		}


		let bops = this.options && this.options.borderObj;

		if (bops){
			//alert("PP")
			this.res.style.border = `${bops.width}px solid ${bops.color}`;
		}
		
        this.prevColor = this.res.style.backgroundColor;
		this.foreColor = this.res.style.color;
		this.prevBorder = this.res.style.border;
		this.prevBoxShadow = this.res.style.boxShadow;


  

	
		if (obj.animation) {

			// A bare number is seconds (`animation: 0.3` → "0.3s"); a string
			// is CSS already ("0.3s ease") and is used as written. The number
			// used to be written verbatim, and "0.3" is not a valid transition.
			this.res.style.transition = typeof obj.animation === "number" ? `${obj.animation}s` : `${obj.animation}`;
			// This used to be misspelled `transionProperty`, which CSSOM
			// silently discards — so the shipped behaviour was the shorthand's
			// default, `all`. Fixing the spelling narrows what animates, so the
			// list has to name every property hover() actually changes
			// (see the onmouseover/onmouseout handlers below) or those would
			// start snapping instead of easing.
			this.res.style.transitionProperty =
				`background-color, color, border, box-shadow, transform`;
		}

		// remember the pre-hover transform so scale-on-hover can be undone cleanly
		this.prevTransform = this.res.style.transform;

        this.res.onmouseout = () => {
		//	alert("OJHOIH")
			this.res.style.backgroundColor = `${this.prevColor}`;
			this.res.style.color = `${this.foreColor}`;
		    this.res.style.border = this.prevBorder;
		    if (obj.scale != null || obj.transform != null) {
		        this.res.style.transform = this.prevTransform || "";
		    }
		    if (obj.boxShadow != null) {
		        this.res.style.boxShadow = this.prevBoxShadow || "";
		    }


			
			
			
		}
        
        // Which node these handlers live on. The interaction behaviour
        // (behaviours/interaction.js) reads it to tell that hover() already
        // handles the mouse here — and not on a node a later tag swap made.
        this._legacyHover = this.res;

        this.res.onmouseover = () => {
			//alert("OJHOIH")
		//	alert(obj.background);
			this.res.style.color = obj.color;
			this.res.style.backgroundColor = obj.background;

			if (obj.border){
				//alert("IHO")

				let w = obj.border.width;
				let color = obj.border.color ?? "#2ECC71";
				//console.log("WO", w, color);
				//alert(obj.border.color);
				this.res.style.border = w ? `${w}px solid ${color}` : "1px solid #2ECC71";
			}

			if (obj.scale != null || obj.transform != null) {
				const base = this.prevTransform ? `${this.prevTransform} ` : "";
				const parts = [];
				if (obj.transform != null) parts.push(obj.transform);
				if (obj.scale != null) parts.push(`scale(${obj.scale})`);
				this.res.style.transform = `${base}${parts.join(" ")}`;
			}

			if (obj.boxShadow != null) {
				this.res.style.boxShadow = obj.boxShadow;
			}

				
			//}

			// // // console.log(`OVER: ${obj.background}`);
		}
        
        return this;
    } // hover from Link central
    
	
	//@ onScroll {object}: Tie a style to the scroll position: {value: "opacity" | "scale" | "trn", from, to (scrollY px), valMin, valMax} — for "trn", valMin/valMax are {tx, ty}. Under prefers-reduced-motion it does nothing: no scroll listener, and the element keeps its own style.
	onScroll(data){
		// Reduced motion: no effect at all, rather than the end state. Either
		// end can be a state that hides or displaces content — a fade-out
		// ends at opacity 0, a fade-in starts there, a parallax ends off its
		// place — and a visitor who asked for less motion must still be able
		// to read the page. The element's own style is the one state that is
		// always readable, so nothing is written and nothing listens. The
		// query is read once, as `loop` reads it: a scroll effect cannot be
		// half-applied mid-page when the preference changes.
		if (!data || typeof data !== "object") return this;
		if (typeof window !== "undefined" && typeof window.matchMedia === "function"
			&& window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			return this;
		}
		const parseUnit = (val) => {
			if (val == null) return { num: 0, unit: "px" };
			const m = String(val).match(/^(-?[\d.]+)(.*)$/);
			return m ? { num: parseFloat(m[1]), unit: m[2] || "px" } : { num: 0, unit: "px" };
		};

		const applyTrn = (valObj) => {
			const tx = valObj && valObj.tx != null ? valObj.tx : "0px";
			const ty = valObj && valObj.ty != null ? valObj.ty : "0px";
			this.res.style.transform = `translate3d(${tx}, ${ty}, 0)`;
		};

		// Set the element valMin offset on page load
		if (data.value === "opacity") {
			this.res.style.opacity = data.valMin;
		} else if (data.value === "scale") {
			this.res.style.transform = `scale(${data.valMin})`;
		} else if (data.value === "trn") {
			applyTrn(data.valMin);
		}

		const compute = () => {
			if (data.value === "trn") {
				const result = {};
				const axes = ["tx", "ty"];
				for (let i = 0; i < axes.length; i++) {
					const k = axes[i];
					const hasMin = data.valMin && data.valMin[k] != null;
					const hasMax = data.valMax && data.valMax[k] != null;
					if (hasMin || hasMax) {
						const a = parseUnit(hasMin ? data.valMin[k] : (hasMax ? data.valMax[k] : "0px"));
						const b = parseUnit(hasMax ? data.valMax[k] : (hasMin ? data.valMin[k] : "0px"));
						const num = this.smartRange(window.scrollY, {
							min: data.from,
							max: data.to
						}, {
							min: a.num,
							max: b.num
						});
						result[k] = `${num}${a.unit}`;
					}
				}
				applyTrn(result);
				return;
			}

			let resa = this.smartRange(window.scrollY, {
				min: data.from,
				max: data.to
			}, {
				min: data.valMin,
				max: data.valMax
			});

			if (data.value === "opacity") {
				this.res.style.opacity = resa;
			} else if (data.value === "scale") {
				this.res.style.transform = `scale(${resa})`;
			}
		};

		this._on(window, "scroll", compute);

		// Fire at the beginning if user sets "from" value to 0
		if (data.from === 0) {
			compute();
		}
	}


	setAny(obj){
		this[Object.keys(obj)[0]] = [Object.values(obj)[0]];
	}

	setID(id){
		this.id = id;
	}

	setPrevText(prevText){ // 12:12:43 20/03/25 OK :)
		this.prevText = prevText;
	}


	// [{ breakpoint: "sm" , values: [...]}]


/**
 * @private
 * Sets up the single resize listener and runs all registered tasks.
 */

/**
 * @private
 * The viewport range of one resprop/respad/resmar entry, as [lo, hi]
 * inclusive px. Named and numeric `breakpoint`s keep exactly the meaning
 * they always had — including the historical asymmetry that a bare "800px"
 * is a MAX width in resprop and a MIN width in respad/resmar (`bare`).
 *
 * New: an entry with no `breakpoint` may say `min` and/or `max` (either
 * bound optional), which is the only form that reads the same in all three.
 * A container-only entry (`{ container: {…} }`) is unconstrained by the
 * viewport. An entry with none of these still gets the [0, NaN] / [NaN, …]
 * range it always got, which matches nothing.
 */
static _entryRange(item, breakpoints, bare) {
    if (breakpoints[item.breakpoint] !== undefined) return breakpoints[item.breakpoint];
    if (Array.isArray(item.breakpoint) && item.breakpoint.length === 2) {
        return [parseInt(item.breakpoint[0], 10), parseInt(item.breakpoint[1], 10)];
    }
    if (item.breakpoint === undefined && (item.min !== undefined || item.max !== undefined || item.container || item.media)) {
        const lo = item.min === undefined ? 0 : Number(item.min);
        const hi = item.max === undefined ? 100000 : Number(item.max);
        return [lo, hi];
    }
    const n = parseInt(item.breakpoint, 10);
    return bare === "min" ? [n, 100000] : [0, n];
}

/**
 * @private
 * Does `bp` apply at this viewport width and container width? A container
 * entry needs a measured container: where there is none to measure (no
 * ResizeObserver — jsdom and the prerenderer — or no parent yet) it does not
 * apply, so a prerendered page shows the base values rather than a guess.
 */
static _entryMatches(bp, width, containerWidth) {
    const [min, max] = bp.range;
    // Ranges are integers; a zoomed visual viewport can be fractional.
    // Matching its integer part makes [lo, hi] cover [lo, hi + 1), so
    // adjacent ranges such as [0, 640] and [641, 900] leave no gap.
    if (!(Math.floor(width) >= min && Math.floor(width) <= max)) return false;
    if (!bp.container) return true;
    if (containerWidth == null) return false;
    const c = bp.container;
    const lo = c.min === undefined ? 0 : Number(c.min);
    const hi = c.max === undefined ? 100000 : Number(c.max);
    return Math.floor(containerWidth) >= lo && Math.floor(containerWidth) <= hi;
}

/**
 * @private
 * The content-box width of this element's parent — what a `container`
 * entry is measured against — or null when it cannot be measured.
 */
_containerWidth() {
    const p = this.res && this.res.parentElement;
    if (!p || typeof window === "undefined" || typeof window.ResizeObserver !== "function") return null;
    const cs = typeof window.getComputedStyle === "function" ? window.getComputedStyle(p) : null;
    const pad = cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 0;
    return Math.max(0, p.clientWidth - pad);
}

/**
 * @private
 * Watch the parent's size for `container` entries: one ResizeObserver per
 * component, re-running every responsive task when the parent's width
 * changes. The parent usually does not exist yet when set() runs — the
 * component is mounted afterwards — so attaching retries briefly, the way
 * rasterize() waits for a connected node. Without ResizeObserver nothing is
 * attached and container entries simply never apply.
 *
 * Limit, documented: a container entry that changes the PARENT's width can
 * oscillate; the observer re-runs only when the width actually changed and
 * tasks write only values that differ, which settles every case where the
 * entry styles the element itself.
 */
_watchContainer() {
    if (this._containerWatch || typeof window === "undefined" || typeof window.ResizeObserver !== "function") return;
    // Prerender: container entries are not applied (no layout), so nothing to watch.
    if (window.__NODALITY_PRERENDER__) return;
    let attempts = 0, last = null, attached = false, pending = false;
    // Also called by each task run (the first one is usually the moment the
    // parent exists), so it is idempotent and keeps one retry in flight.
    const attach = () => {
        if (attached || !this._responsiveTasks) return;  // done, or destroyed
        const p = this.res && this.res.parentElement;
        if (!p) {
            if (!pending && ++attempts < 40) {
                pending = true;
                const t = setTimeout(() => { pending = false; attach(); }, 50);
                this._track(() => clearTimeout(t));
            }
            return;
        }
        attached = true;
        const ro = new window.ResizeObserver(() => {
            const w = this._containerWidth();
            if (w === last) return;
            last = w;
            if (this._responsiveHandler) this._responsiveHandler();
        });
        ro.observe(p);
        this._track(() => ro.disconnect());
    };
    this._containerWatch = attach;
    attach();
}

/**
 * @private
 * Sets up the single resize listener and runs all registered tasks.
 * Ensures setup logic runs only ONCE.
 */
_setupResponsiveManager() {
    // 1. Initialize tasks list if it doesn't exist
    this._responsiveTasks = this._responsiveTasks || [];

    // 2. Define the reactor function
    const react = () => {
        if (!this._responsiveTasks) return; // destroyed before the deferred run
        this._responsiveTasks.forEach(taskFn => {
            taskFn();
        });
    };

    // 3. Setup Event Listener (ONLY ONCE)
    // We check if the handler is already assigned to avoid duplicate listeners
    if (!this._responsiveHandler) {
        this._responsiveHandler = react;
        this._on(window, "resize", react);
    }

    // 4. Trigger Execution (ALWAYS)
    // Every registration runs the tasks once, after the component's set()
    // has finished (a task reads the element's own values, which set() is
    // still writing when it calls resprop). A MICROtask, not setTimeout(0):
    // a timer lets the browser paint the element first without its
    // breakpoint values, and the next frame corrects them — on a
    // prerendered page that is a visible layout shift at hydration (a hero
    // photo painted at its phone shape on a desktop for one frame).
    let cancelled = false;
    Promise.resolve().then(() => { if (!cancelled) react(); });
    this._track(() => { cancelled = true; });
}


resprop(arr, op) {

	// The second argument is the component's options. Three components called
	// this with the breakpoints alone — image, code and container (`wrap`) —
	// which set this.options to undefined. For an image that crashed the page:
	// its toCode() then ran Object.entries(undefined), Des threw during
	// hydration, and the whole mount was left empty. Passing the breakpoints
	// alone must not wipe what set() just stored.
	if (op && typeof op === "object") this.options = op;
	else if (!this.options || typeof this.options !== "object") this.options = {};

	// The same array registered twice is one registration. Wrapper, Image and
	// Code call resprop from their own set() AND through commonMethods, with
	// the same `obj.resprop`; the second task then read its "own value" AFTER
	// the first had written the matching entry, so leaving the range restored
	// the entry's value instead of the element's — `{min: 900, position:
	// "sticky"}` on a wrap stayed sticky at every width once rendered wide.
	if (Array.isArray(arr)) {
		if (!this._respropSeen) this._respropSeen = new WeakSet();
		if (this._respropSeen.has(arr)) return;
		this._respropSeen.add(arr);
		// Work on a copy: the normalisation below adds a default entry, writes
		// `range` into each entry and sorts — and the array is the AUTHOR'S
		// (it is also serialised into the code Des runs).
		arr = arr.map((e) => (e && typeof e === "object" ? { ...e } : e));
	}

    // --- 1. CONFIGURATION & NORMALIZATION ---
    const breakpoints = {
        default: [0, 100000], xs: [0, 575], sm: [576, 767], md: [768, 991],
        lg: [992, 1199], xl: [1200, 1399], xxl: [1400, 100000]
    };
    // `min`, `max` and `container` place an entry (see _entryRange); they are
    // not properties to write.
    const excludedKeys = ['resprop', 'breakpoint', 'value', 'values', 'range', 'min', 'max', 'container', 'media'];

    // Shorthand → CSSOM property names. Values are written with
    // `element.style[prop] = …`, which silently discards any key that is not a
    // real CSSOM property — so `flexDir: "column"` used to do nothing at all,
    // with no error. Map the shorthands people actually write, and warn on
    // anything else that is neither a CSSOM property nor an internal method.
    const PROP_ALIASES = {
        flexDir: "flexDirection",
        dir: "flexDirection",
        justify: "justifyContent",
        align: "alignItems",
        wrap: "flexWrap",
        bg: "background",
        radius: "borderRadius",
        z: "zIndex",
        // `exact` is THE alias for font size in set() across every
        // component, so writing it inside a resprop breakpoint is the
        // natural thing to do — and it was silently dropped, warning that
        // a first-class Nodality key "is not a CSS property". One key
        // meaning fontSize in set() and nothing in resprop is the bug.
        exact: "fontSize",
    };

    const resolveProp = (key) => {
        const mapped = PROP_ALIASES[key] || key;
        if (
            typeof console !== "undefined" &&
            typeof this[key] !== "function" &&
            !(mapped in this.res.style)
        ) {
            console.warn(
                `[nodality] resprop: "${key}" is not a CSS property or component method — ignored.` +
                (PROP_ALIASES[key] ? "" : ` Did you mean one of: ${Object.keys(PROP_ALIASES).join(", ")}?`)
            );
        }
        return mapped;
    };

    // Two names for one CSS property are one responsive property. `exact` and
    // `fontSize` were tracked as two keys, and each took its value from the
    // entries that named it: at a width whose entry said `fontSize: "7rem"`,
    // the `exact` key matched no entry of its own, fell back to the element's
    // value ("") and wrote that over the 7rem. Whichever key came later in the
    // sorted list won, so a heading with `fontSize` at wide widths and `exact`
    // at `sm` lost its size everywhere above 767px. Aliases that are component
    // methods (called with the breakpoint's value) keep their own name.
    const canonicalKey = (key) => key === "exact" ? "fontSize"
        : (PROP_ALIASES[key] && typeof this[key] !== "function" ? PROP_ALIASES[key] : key);
    arr.forEach((item) => {
        if (!item || typeof item !== "object") return;
        for (const key of Object.keys(item)) {
            if (excludedKeys.includes(key)) continue;
            const canon = canonicalKey(key);
            if (canon === key) continue;
            if (!(canon in item)) item[canon] = item[key];   // the property's own name wins
            delete item[key];
        }
    });
    // The element's option under any name for that property (`exact` for fontSize).
    const optionFor = (key) => {
        if (this.options[key] != null) return this.options[key];
        for (const alias of ["exact", ...Object.keys(PROP_ALIASES)]) {
            if (canonicalKey(alias) === key && alias !== key && this.options[alias] != null) return this.options[alias];
        }
        return undefined;
    };

    // A. Normalize ranges: Treat "800px" as [0, 800] (Max-Width logic);
    // `{min, max}` as the inclusive px range it says.
    arr.forEach(item => {
        item.range = Animator._entryRange(item, breakpoints, "max");
    });

    // B. SORTING: Sort by MAX value ascending.
    // This ensures that if width is 500px, "800px" is checked before "1060px".
    arr.sort((a, b) => a.range[1] - b.range[1]);

    // Container entries are matched in their own pass, narrowest container
    // range first, and win over viewport entries key by key: a container
    // query is the more specific statement about where the element sits.
    const containerEntries = arr.filter((e) => e && e.container)
        .sort((a, b) => (a.container.max ?? 100000) - (b.container.max ?? 100000));

    // Media entries ({media: "(prefers-reduced-motion: reduce)", …}) answer
    // what a width cannot — reduced motion, hover, orientation — and are
    // matched in their own pass, first match in the order written. They win
    // over width entries and lose to container entries. No matchMedia (the
    // prerender) → none applies, so the HTML holds the plain values.
    const mediaEntries = arr.filter((e) => e && e.media && !e.container);

    // C. Ensure the default/fallback is present
    let defaultItem = arr.find(item => item.breakpoint === "default");
    if (!defaultItem) {
        defaultItem = { breakpoint: "default", range: breakpoints.default };
        arr.unshift(defaultItem);
    }
    
    // --- 2. STATE CAPTURE ---

    // NOTE: the full-style snapshot that used to live here (this.prevStyles)
    // was write-only — the only readers are in commented-out earlier versions
    // of resprop below. It walked every CSSOM property on every resprop() call
    // for nothing, so it has been dropped.

    const responsiveProps = new Set();
    arr.forEach(bp => {
        Object.keys(bp).forEach(key => {
            if (!excludedKeys.includes(key) && key !== 'range') {
                responsiveProps.add(key);
            }
        });
    });

    // Fill defaultItem with fallback values: the option set() was given,
    // else the element's own value — what set() has already written, or ""
    // for none, which hands the property back to the stylesheet. It used to
    // be "initial", the CSS initial value, which is not the element's own:
    // display: initial is inline, so a div given `display` at one
    // breakpoint became an inline box at every other width.
    //
    // The own value is read on the task's first run, not here: set() has not
    // finished when it calls resprop (Text applies its scale step and then
    // `exact` after commonMethods), so a value read now could be one set()
    // is about to replace.
    //
    // Kept here, not in defaultItem: the breakpoints array is the page's own
    // and is serialised into the code Des runs, so a marker stored in it
    // would reach the second build as a value.
    const own = new Map();          // key -> its own value, once read
    responsiveProps.forEach(key => {
        if (defaultItem[key] !== undefined) return;
        const opt = optionFor(key);
        if (opt != null) { defaultItem[key] = opt; return; }
        if (key === "keySet") return;
        own.set(key, undefined);
    });
    const ownProp = (key) => key === "exact" ? "fontSize" : (PROP_ALIASES[key] || key);

    // --- 3. CORE LOGIC ---
    // Each responsive key takes ONE value at a given width — the matched
    // breakpoint's, else the default — and is written once, and only when
    // it differs from what is there. The task used to reset every key to its
    // default and then overwrite it: two writes per key on every resize
    // event, and on a phone the address bar fires one per scroll gesture.
    const write = (prop, value) => {
        const v = value == null ? "" : value;
        if (this.res.style[prop] !== String(v)) this.res.style[prop] = v;
    };
    const respropTask = () => {
        for (const [key, value] of own) {
            if (value !== undefined) continue;
            let v = this.res.style[ownProp(key)];
            // Prerender: jsdom drops values it cannot parse (clamp(), min()…)
            // and keeps an older one; the prerenderer's style log has what
            // was actually written last.
            if (typeof window !== "undefined" && typeof window.__NODALITY_RAW_STYLE__ === "function") {
                const raw = window.__NODALITY_RAW_STYLE__(this.res.style, ownProp(key));
                if (raw) v = raw;
            }
            own.set(key, typeof v === "string" ? v : "");
        }
        const width = Animator.viewportWidth();
        let applied = defaultItem;

        // 1. Find the first matching range.
        // Because we sorted ascending, the smallest matching "max-width" wins.
        for (let i = 0; i < arr.length; i++) {
            const bp = arr[i];
            if (bp.breakpoint === "default" || bp.container || bp.media) continue;
            if (Animator._entryMatches(bp, width, null)) {
                applied = bp;
                break;
            }
        }

        // 1b. The matching container entry, if any (measured only when there
        // is one to match, so a page without container entries reads nothing).
        let appliedC = null;
        // Not at prerender: jsdom has no layout, every container measures 0px,
        // and baking the narrowest container's values into the HTML would be
        // wrong for every real width. The browser applies them on hydration.
        const prerendering = typeof window !== "undefined" && window.__NODALITY_PRERENDER__;
        if (containerEntries.length && !prerendering) {
            if (typeof this._containerWatch === "function") this._containerWatch();
            const cw = this._containerWidth();
            appliedC = containerEntries.find((bp) => Animator._entryMatches(bp, width, cw)) || null;
        }

        let appliedM = null;
        if (mediaEntries.length && typeof window !== "undefined" && typeof window.matchMedia === "function") {
            appliedM = mediaEntries.find((bp) => {
                try { return window.matchMedia(bp.media).matches; } catch (e) { return false; }
            }) || null;
        }

        responsiveProps.forEach(key => {
            const src = appliedC && key in appliedC ? appliedC
                : appliedM && key in appliedM ? appliedM
                : (applied !== defaultItem && key in applied ? applied : null);
            const fromBreakpoint = src !== null;
            const value = fromBreakpoint ? src[key] : (own.has(key) ? own.get(key) : defaultItem[key]);
            // keySet: {key: "...", value: "..."} — one property it names.
            if (key === "keySet") {
                if (value && value.key) write(value.key, value.value);
                return;
            }
            // `exact` is a font size. Applied directly rather than through
            // this.set(), which re-ran the whole set() pipeline on every resize.
            if (key === "exact") { write("fontSize", value); return; }
            // A component method (e.g. this.width("300px")) for a breakpoint's
            // value; defaults are plain style, as they always were.
            if (fromBreakpoint && typeof this[key] === "function") { this[key](value); return; }
            write(resolveProp(key), value);
        });
        if (prerendering && !mediaEmitted) { mediaEmitted = true; emitPrerenderMedia(); }
    };

    // Prerender: the saved HTML is rendered at ONE width, so the inline
    // values above are that width's. For every other width the page would
    // show them until hydration corrected them — a layout shift. So each
    // width range's values are recorded against this element's data-nod-rp
    // marker, and layout/prerender.js writes them into the page with a small
    // inline script that sets them as inline styles while the page parses,
    // before the first paint — no stylesheet. The live page builds new
    // elements without the marker. Viewport entries only: media and
    // container entries need the live page.
    let mediaEmitted = false;
    const kebab = (n) => n.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
    const emitPrerenderMedia = () => {
        const vp = arr.filter((bp) => bp && bp.breakpoint !== "default" && !bp.container && !bp.media);
        if (!vp.length || !this.res || typeof this.res.setAttribute !== "function") return;
        const cuts = new Set([0]);
        for (const bp of vp) { cuts.add(Math.max(0, bp.range[0])); if (bp.range[1] < 100000) cuts.add(bp.range[1] + 1); }
        const points = [...cuts].sort((a, b) => a - b);
        const store = window.__NODALITY_PRERENDER_RULES__ || (window.__NODALITY_PRERENDER_RULES__ = []);
        const id = (window.__NODALITY_RP_N__ = (window.__NODALITY_RP_N__ || 0) + 1);
        this.res.setAttribute("data-nod-rp", String(id));
        points.forEach((lo, i) => {
            const hi = i + 1 < points.length ? points[i + 1] - 1 : null;
            const applied = vp.find((bp) => Animator._entryMatches(bp, lo, null)) || defaultItem;
            const decls = {};
            responsiveProps.forEach((key) => {
                if (key === "keySet" || (key !== "exact" && typeof this[key] === "function")) return;
                const value = applied !== defaultItem && key in applied ? applied[key]
                    : (own.has(key) ? own.get(key) : defaultItem[key]);
                const css = key === "exact" ? "font-size" : kebab(PROP_ALIASES[key] || key);
                const v = value == null || value === "" ? "unset" : String(value);
                decls[css] = v;
            });
            if (!Object.keys(decls).length) return;
            store.push({ rp: String(id), lo, hi, style: decls });
        });
    };

    // --- 4. REGISTRATION ---
    this._responsiveTasks = this._responsiveTasks || [];
    this._responsiveTasks.push(respropTask);
    this._setupResponsiveManager();
    // A media query can change without a resize (reduced motion switched in
    // the system settings, a mouse plugged in): re-run when one does.
    if (mediaEntries.length && typeof window !== "undefined" && typeof window.matchMedia === "function") {
        for (const bp of mediaEntries) {
            let mql;
            try { mql = window.matchMedia(bp.media); } catch (e) { continue; }
            if (!mql) continue;
            const on = () => respropTask();
            if (typeof mql.addEventListener === "function") {
                mql.addEventListener("change", on);
                typeof this._track === "function" && this._track(() => mql.removeEventListener("change", on));
            } else if (typeof mql.addListener === "function") {
                mql.addListener(on);
                typeof this._track === "function" && this._track(() => mql.removeListener(on));
            }
        }
    }
    if (containerEntries.length) this._watchContainer();
}


respad(arr) {
    // Padding per breakpoint. Base value: the element's `pad` option.
    return this._responsiveBox(arr, "pad", (this.options && this.options.pad) || null);
}


resmar(arr) {
    // Margin per breakpoint. Base value: the element's `mar` option (falling
    // back to `pad`, as it always has).
    return this._responsiveBox(arr, "mar", (this.options && (this.options.mar || this.options.pad)) || null);
}

/**
 * @private
 * respad and resmar, which were two copies of one function differing in the
 * method they called. Entries: `{breakpoint, values}` exactly as before (a
 * bare "800px" is a MIN width here, unlike resprop), plus `{min, max, values}`
 * and `{container: {min, max}, values}` — the forms resprop takes.
 *
 * One entry applies at a time: the first viewport match in ascending-min
 * order, overridden by a matching container entry. With no entry applying,
 * the base option is applied; with no base option either, the sides an entry
 * wrote are handed back to their own value (what was inline before the first
 * run) — previously they kept the last breakpoint's value forever once the
 * window left it, which is the same stuck-value bug resprop's "own value"
 * semantics fixed.
 *
 * `this.options` is only populated by callReact()/resprop(), both of which
 * run AFTER commonMethods() dispatches here — so on components like Wrapper
 * it is still undefined at this point; a missing base simply means there is
 * nothing to apply.
 */
_responsiveBox(arr, method, base) {
    if (!Array.isArray(arr)) return;
    // One registration per array, for the reason resprop keeps one.
    if (!this._boxSeen) this._boxSeen = { pad: new WeakSet(), mar: new WeakSet() };
    if (this._boxSeen[method].has(arr)) return;
    this._boxSeen[method].add(arr);
    const breakpoints = {
        default: [0, 100000], xs: [0, 575], sm: [576, 767], md: [768, 991],
        lg: [992, 1199], xl: [1200, 1399], xxl: [1400, 100000]
    };
    arr.forEach(item => {
        item.range = Animator._entryRange(item, breakpoints, "min");
    });
    // Sort by the minimum value of the range.
    arr.sort((a, b) => a.range[0] - b.range[0]);

    let defaultItem = arr.find(item => item.breakpoint === "default");
    if (!defaultItem) {
        defaultItem = { breakpoint: "default", range: breakpoints.default };
        arr.unshift(defaultItem);
    }
    if (defaultItem.values === undefined) defaultItem.values = base;

    const containerEntries = arr.filter((e) => e && e.container)
        .sort((a, b) => (a.container.max ?? 100000) - (b.container.max ?? 100000));
    const prefix = method === "pad" ? "padding" : "margin";
    const sides = ["Top", "Right", "Bottom", "Left"].map((s) => prefix + s);
    let own = null;          // the four sides as they were before any entry
    let wroteEntry = false;  // an entry's values are on the element now

    const task = () => {
        if (own === null) own = sides.map((p) => this.res.style[p] || "");
        const width = Animator.viewportWidth();
        let applied = defaultItem;
        for (let i = 0; i < arr.length; i++) {
            const bp = arr[i];
            if (bp.breakpoint === "default" || bp.container) continue;
            if (Animator._entryMatches(bp, width, null)) { applied = bp; break; }
        }
        if (containerEntries.length) {
            if (typeof this._containerWatch === "function") this._containerWatch();
            const cw = this._containerWidth();
            const c = containerEntries.find((bp) => Animator._entryMatches(bp, width, cw));
            if (c && c.values !== undefined) applied = c;
        }
        const value = applied.values !== undefined ? applied.values : defaultItem.values;
        if (value !== undefined && value !== null) {
            this[method](value);
            wroteEntry = applied !== defaultItem;
        } else if (wroteEntry) {
            sides.forEach((p, i) => { this.res.style[p] = own[i]; });
            wroteEntry = false;
        }
    };

    this._responsiveTasks = this._responsiveTasks || [];
    this._responsiveTasks.push(task);
    // Ensure the unified handler is set up and starts listening.
    this._setupResponsiveManager();
    if (containerEntries.length) this._watchContainer();
}




	/**
	 * Tells the caller they passed an option that no longer exists as the
	 * way to do this, and what to use instead.
	 *
	 * console.error only, deliberately. alert() is banned in live modules
	 * (see the "no live module calls alert()" invariant): alerts had sat in
	 * ordinary paths and blocked the page for every visitor, and the ban is
	 * worth more than making this one warning louder.
	 */
	color(color){
		this.res.style.color = color;
		return this;
	}

	onTap(handler){
		this.res.addEventListener("click", handler);
		return this;
	}

	setArea(area){
		this.res.style.gridArea = area;
		return this;
	}


	font(font){
		this.res.style.fontFamily = font;
		return this;
	}

	/**
	 * A looping animation, declared on the element. Pages used to need a
	 * @keyframes rule in a stylesheet for anything that moves on its own; this
	 * runs the same keyframes through the Web Animations API, owned by the
	 * component like every other option. Re-applying replaces the running loop
	 * rather than stacking another. Reduced-motion visitors get the first frame,
	 * held still.
	 */
	loop(spec) {
		// `el` for the form groups (RadioGroup) that keep their node there.
		const el = this.res || (this.el && this.el.nodeType === 1 ? this.el : null);
		const o = spec && typeof spec === "object" ? spec : {};
		const frames = Array.isArray(o.keyframes) ? o.keyframes.filter((k) => k && typeof k === "object") : [];
		if (!el || frames.length < 2) {
			if (frames.length < 2) console.warn("nodality: loop needs at least two keyframes");
			return this;
		}
		if (this._loop && typeof this._loop.cancel === "function") this._loop.cancel();
		this._loop = null;
		if (typeof window === "undefined" || typeof el.animate !== "function") return this;
		const reduced = typeof window.matchMedia === "function" &&
			window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		if (reduced) return this;
		this._loop = el.animate(frames, {
			duration: Number(o.duration) > 0 ? Number(o.duration) : 10000,
			easing: o.easing || "linear",
			direction: o.direction || "normal",
			delay: Number(o.delay) || 0,
			iterations: Infinity,
		});
		return this;
	}

	radius(v) {
		this.res.style.borderRadius = typeof v === "number" ? `${v}px` : v;
		return this;
	}

	width(percentage){
		this.res.style.width = percentage;
		return this;
	}

    scale(obj){
        
        let previousWidth = this.res.style.width;
          
        this.res.style.transition= "0.5s all";
      //  alert(previousWidth);
        
        this.res.addEventListener("mouseover", () => {
            let previousWidth = this.res.style.width;
             this.res.style.transform = "scale(1.04)";
        });
        
         this.res.addEventListener("mouseout", () => {
            let previousWidth = this.res.style.width;
              this.res.style.transform = "scale(1.0)";
        });
        
        
        return this;
    }

	round(v) {
		this.deprecatedOption("round()", "radius()");
		return this.radius(v);
	}

	toCSS(){
		return this.css; 
	}

	toHTMLA(){
		return this.html;
	}

	background(color){
		this.res.style.background = color;
		return this;
	}

	deprecatedOption(name, replacement) {
		// Once per notice per page build, not once per construction.
		//
		// Every component is built TWICE on the way to the page: the mapper
		// constructs one to obtain `toCode()`, and `Des.set()` then executes
		// that emitted source with `new Function`, which constructs it again —
		// and the second one is what mounts. Any side effect in `set()` is
		// therefore doubled, so a developer who wrote one deprecated option
		// was told about it twice and had no way to tell that from having
		// written it in two places.
		//
		// Keyed on the message, so two DIFFERENT deprecated options still
		// produce two notices. `Des` clears this at the start of each build,
		// so a dev server that rebuilds says it again — the notice is not
		// swallowed for the rest of the process.
		const notice = `nodality: \`${name}\` is deprecated — use \`${replacement}\` instead.`;
		if (notified.has(notice)) return this;
		notified.add(notice);
		console.error(notice);
		return this;
	}

	/**
		 * Centres this element's CHILDREN.
		 *
		 *   center: true    both axes
		 *   center: "x"     horizontally only
		 *   center: "y"     vertically only
		 *
		 * Replaces six overlapping methods — toCenter(), toCenter("both"),
		 * flexc(), toCol(), centerColumn and simpleCenter(). flexc() was
		 * byte-identical to toCenter() and toCol() to toCenter("both"), so the
		 * same behaviour had four names and the two that differed did so by
		 * one property each.
		 *
		 * To centre the element ITSELF inside its parent, that is `mar:
		 * "center"` — a different thing, and the reason the old names were so
		 * easy to confuse.
		 *
		 * Axis-aware rather than fixed. justify-content runs along the main
		 * axis, so in a flex column it is the VERTICAL one and align-items is
		 * horizontal — the opposite of a flex row. The old methods hardcoded
		 * flex-direction: column and so only ever worked one way round; this
		 * reads the direction already set and centres the axis you asked for.
		 * A grid gets justify-items/align-items instead, which is what
		 * simpleCenter() was reaching for without setting a display at all.
		 */
		center(axis = true, hint = {}){
			const s = this.res.style;
			// The hints matter because this runs from commonMethods, before a
			// component applies its own `disp`/`flexDir` aliases. Without them
			// center() sees a bare element, assumes a flex column, and puts the
			// centring on the wrong property for every row and grid.
			const display = s.display || hint.display || "";
			const direction = s.flexDirection || hint.flexDirection || "";
			const grid = display.includes("grid");
	
			const x = axis === true || axis === "both" || axis === "x";
			const y = axis === true || axis === "both" || axis === "y";
	
			if (grid){
				if (x){ s.justifyItems = "center"; s.justifyContent = "center"; }
				if (y){ s.alignItems = "center"; s.alignContent = "center"; }
				return this;
			}
	
			if (!display.includes("flex")) s.display = "flex";
			if (!s.flexDirection) s.flexDirection = direction || "column";
	
			const column = (s.flexDirection || "column").startsWith("column");
			const mainIsY = column;
	
			if (mainIsY ? y : x) s.justifyContent = "center";
			if (mainIsY ? x : y) s.alignItems = "center";
			return this;
		}

	isNumber(value) {
		return typeof value === 'number' && !isNaN(value);
	}

	// Single source of truth for "how wide is the viewport". See the note in
	// chainReact — visualViewport is preferred (it tracks pinch-zoom) but is
	// not universally present.
	/**
	 * Whether an element lays out as an inline box: its own inline display
	 * says "inline", or it has none and its tag is inline by default (span,
	 * time, a, …, and custom elements, which are inline until styled).
	 */
	static applyDatetime(el, value) {
		// Only <time> has a datetime attribute; elsewhere it is meaningless,
		// and is dropped quietly (no warning per element per render).
		if (value == null || value === "" || !el || typeof el.setAttribute !== "function") return;
		if (String(el.tagName || "").toLowerCase() !== "time") return;
		el.setAttribute("datetime", String(value));
	}

	static isInlineBox(el) {
		if (!el || !el.style) return false;
		const d = el.style.display;
		if (d) return d === "inline";
		const tag = String(el.tagName || "").toLowerCase();
		return INLINE_TAGS.has(tag) || tag.includes("-");
	}

	static viewportWidth() {
		if (typeof window === "undefined") return 0;
		const vv = window.visualViewport;
		return (vv && typeof vv.width === "number") ? vv.width : window.innerWidth;
	}
 
	pad(arr){

		for(let i = 0; i < arr.length; i++) {
	
			let keys = Object.keys(arr[i]);
			for(let j = 0; j < keys.length; j++) {
				let key = keys[j];
				let value = arr[i][key];
				for(let k = 0; k < key.length; k++) {
					switch(key[k]) {
						case 'a':
							
							//alert("OIHOI")
							this.res.style.padding = this.isNumber(value) ? `${value}px` : value;
							break;
						case 't':
							this.res.style.paddingTop =  this.isNumber(value) ? `${value}px` : value;
							break;
						case 'l':
							this.res.style.paddingLeft =  this.isNumber(value) ? `${value}px` : value;
							break;
						case 'r':
							this.res.style.paddingRight =  this.isNumber(value) ? `${value}px` : value;
							break;
						case 'b':
							this.res.style.paddingBottom =  this.isNumber(value) ? `${value}px` : value;
							break;
						default:
							// console.log(`Invalid key: ${key[k]}`);
					}
				}
			}
		}
		return this;
	}


	as(asa){
		this.res.style.alignSelf = asa;
		return this;
	}


	mar(arr){

		// Shorthand: mar: "center" → margin: 0 auto
		if (arr === "center"){
			this.res.style.marginLeft = "auto";
			this.res.style.marginRight = "auto";
			return this;
		}

		for(let i = 0; i < arr.length; i++) {
			let keys = Object.keys(arr[i]);
			for(let j = 0; j < keys.length; j++) {
				let key = keys[j];
				let value = arr[i][key];
				for(let k = 0; k < key.length; k++) {
					switch(key[k]) {
						case 'a':
							// mar: [{ a: "auto" }] → margin: 0 auto (centers block-level elements)
							if (value === "auto"){
								this.res.style.marginLeft = "auto";
								this.res.style.marginRight = "auto";
							} else {
								this.res.style.margin = this.isNumber(value) ? `${value}px` : value;
							}
							break;
						case 't':
							this.res.style.marginTop = this.isNumber(value) ? `${value}px` : value;
							break;
						case 'l':
							this.res.style.marginLeft = this.isNumber(value) ? `${value}px` : value;
							break;
						case 'r':
							this.res.style.marginRight = this.isNumber(value) ? `${value}px` : value;
							break;
						case 'b':
							this.res.style.marginBottom = this.isNumber(value) ? `${value}px` : value;
							break;
						default:
							// console.log(`Invalid key: ${key[k]}`);
					}
				}

				// Per-entry shorthand: { center: true } → marginLeft/Right = auto
				if (key === "center" && value === true){
					this.res.style.marginLeft = "auto";
					this.res.style.marginRight = "auto";
				}

				// Value-based detection: if any value === "auto" on l/r/lr keys, force centering
				if (value === "auto" && (key.includes("l") || key.includes("r"))){
					if (key.includes("l")) this.res.style.marginLeft = "auto";
					if (key.includes("r")) this.res.style.marginRight = "auto";
				}
			}
		}
		return this;
	}


 smartRange(val, from, to) {

    if (val < from.min) {
        val = from.min;
    }

    if (val > from.max) {
        val = from.max;
    }

    let percent = (val - from.min) / (from.max - from.min);

    if (from.min > from.max) {
        percent = (val - from.max) / (from.min - from.max);
    }

    // Linear interpolation across the OUTPUT range. The old form added
    // |to.min| to to.max instead of subtracting it, so any range whose
    // minimum was above zero overshot: 0.2 -> 1 produced 0.2 + 1.2p = 1.4
    // at full scroll. Correct only when to.min <= 0, which is why the
    // 0 -> 1 demos never showed it.
    return to.min + (to.max - to.min) * percent;
}


	gpos(obj){
		// Only the axes given. `gpos: {col: "1 / -1"}` wrote gridRow = undefined,
		// and a browser reads the string "undefined" as a grid LINE NAME, so the
		// element left its place in the auto-flow for an implicit row at the end
		// of the grid. Found in 1.3.21, converting a page's keySet gridColumn.
		if (obj && obj.col != null) this.res.style.gridColumn = obj.col;
		if (obj && obj.row != null) this.res.style.gridRow = obj.row;
		return this;
	  }

	fluidCopy(name){


		if (name instanceof Object){
			this.prevStylex = this.res.style;
			this.res = document.createElement("h1");
			this.res.style.cssText = this.prevStylex.cssText;
			let node = document.createTextNode(this.text);
			this.res.appendChild(node);
             this.res.style.fontSize = name.exact;

			 // alert(name.exact);

			return this;
		}
        
        const display1 = "calc(1.625rem + 5.075vw)";
        
        if (name === "S1"){
			this.prevStylex = this.res.style;
			this.res = document.createElement("h1");
			this.res.style.cssText = this.prevStylex.cssText;
			let node = document.createTextNode(this.text);
			this.res.appendChild(node);
             this.res.style.fontSize = display1;
        }
         
        const display2 = "calc(1.500rem + 4.3vw)";
        
        if (name === "S2"){
			this.prevStylex = this.res.style;
			this.res = document.createElement("h2");
			this.res.style.cssText = this.prevStylex.cssText;
			let node = document.createTextNode(this.text);
			this.res.appendChild(node);
             this.res.style.fontSize = display2;
        }
        
        
        const display3 = "calc(1.375rem + 3.525vw)";
        
        if (name === "S3"){
			this.prevStylex = this.res.style;
			this.res = document.createElement("h3");
			this.res.style.cssText = this.prevStylex.cssText;
			let node = document.createTextNode(this.text);
			this.res.appendChild(node);
             this.res.style.fontSize = display3;
        }

		const display4 = "calc(1.250rem + 2.75vw)";
        
        if (name === "S4"){
			this.prevStylex = this.res.style;
			this.res = document.createElement("h4");
			this.res.style.cssText = this.prevStylex.cssText;
			let node = document.createTextNode(this.text);
			this.res.appendChild(node);
             this.res.style.fontSize = display4;
        }

		const display5 = "calc(1.125rem + 1.975vw)";
        
        if (name === "S5"){
			this.prevStylex = this.res.style;
			this.res = document.createElement("h5");
			this.res.style.cssText = this.prevStylex.cssText;
			let node = document.createTextNode(this.text);
			this.res.appendChild(node);
            this.res.style.fontSize = display5;
        }


		const display6 = "calc(1rem + 0.5vw)"; // calc(1rem + 1.2vw)
        
        if (name === "S6"){
             this.res.style.fontSize = display6;
        }
        
              return this;
    }


	
    
    setIndex(idx){
		this.index = idx;
	}

	borderObj(options){
		let type = options.type ?? "solid";
		this.res.style.border = `${options.width} ${type} ${options.color}`
		// Only touch borderRadius when the caller actually provided one.
		// Otherwise we'd clobber the radius set via the styleMap (e.g.
		// `radius: "50%"` on a circle) with `undefined`, which clears it.
		if (options.radius !== undefined) {
			this.res.style.borderRadius = options.radius;
		}
		return this;
	}
    


setPref(id){
	this.preffersId = id;
}


setClass(id){
	this.class = id;
}


  //--------- START OF INDEPENDENT


// React without condition 
// loop through queries 
// to make all CSS immediatelly...

setTags(obj){
	//alert("TAGS SET")
	this.openTag = obj.open;
	this.closeTag = obj.close;

}

  chainReact(queries, id, keep) { // we use this

	this.ap = false;
	this.cta = 0;
	this.once = false;


	// REPLACE WITH DEFAULT RANGE INSIDE FOR LOOP IF NONE IS FOUND 
	// FOR LET QUEYR OF Q
	// if !q.range => q.range = ["0px", "99999px"]
	for (let q of queries){
		if (!q.range){
			// console.log("NOPA");
			q.range = ["0px", "999999px"];
		}
	}

	queries.sort((a, b) => parseInt(a.range[0]) - parseInt(b.range[0]));
  
	// Which queries were active on the last run. A resize that leaves the
	// set unchanged has nothing to apply: nothing below reads the width.
	// Resize fires continuously while a window is dragged, and almost no
	// event crosses a range boundary, so this skips nearly every run.
	let lastActive;

	// Function to check and log queries based on screen size
	const checkQueries = (qban) => {
		//alert("/P")
	  // One width source for the whole library. visualViewport is absent in
	  // jsdom and older WebViews (TypeError), and disagrees with innerWidth
	  // during pinch-zoom — which used to make chainReact breakpoints flip at
	  // different widths than resprop/respad breakpoints on the same page.
	  const screenSize = Animator.viewportWidth();
	  let ops = "";
	  let operations = [];
	  let globalQueries = [];

	  this.resCopy = this.res;

	  this.storedQueries = queries.map(el => el.target).filter(el => el != undefined);
  
	  for (const query of queries) {
		this.counterIndex++;

		const [startRange, endRange] = query.range;
		const startSize = parseInt(startRange);
		const endSize = parseInt(endRange);
		let all = true;

		if (query.target){

			all = false;


			for (var i = 0; i < query.target.length; i++){

				// Both spellings match. This compared by exact string equality
				// and the comment said "#id is required", so a node written
				// `target: ["docs"]` silently matched nothing while
				// `target: ["#docs"]` worked — and morph-node.js had already
				// chosen the OPPOSITE convention, stripping the hash before
				// comparing. The library held two incompatible id conventions
				// at once, and which one you needed depended on which
				// subsystem you happened to be talking to.
				//
				// Neither side is made canonical here: both are normalised at
				// the point of comparison, so every existing page keeps
				// working whichever spelling it used.
				const bare = (v) => typeof v === "string" && v.charAt(0) === "#" ? v.slice(1) : v;
				if (bare(query.target[i]) === bare(id)){
				
					all = true;
				}
			}
		} 
  
		if (screenSize >= startSize && screenSize <= endSize && all) { // NEED TO COMMENT ALL
		  operations.push(query.log);
		  globalQueries.push(query);

		  if (query.op && query.op.margin){
			this.useMargin = query.op.margin;
		  }

		} 

	  }

	  const active = globalQueries.map((q) => queries.indexOf(q)).join(",");
	  if (active === lastActive) return;
	  lastActive = active;


	  if (keep && !keep.includes("background")){
		this.res.style.background = "";
		this.res.style.backgroundColor = "";
	  }
	 
	 
	  this.res.style.textShadow = "";

	  if (keep && !keep.includes("border")){
		this.res.style.border = "";
	  }


	  if (keep && !keep.includes("margin")){
		this.res.style.margin = "";
	  }
	

	  this.res.style['-webkit-text-fill-color'] = '';
	  this.res.style['-webkit-text-stroke-color'] = "";
	  this.res.style['-webkit-text-stroke-width'] = "";
	  this.res.style.filter = "";
	 
	 


	
 if (this.options.background){

		 this.res.style.background = this.options.background; 
	  } else {
				//alert("/")
				//console.log("///-Hello-///")
	  }
	 // }
	  
	 
	 
	  //"";
	  //}

if (operations.includes("gradient")){
//	alert("IHOIH")
}
	  // NO CONITION, ALWAYS!!!!
	  if (operations.includes("gradient") || operations.includes("shadow")){
			this.res.style.position = "relative";
			// Navigation might go over it give nav higher zIndex
	  } // FIX 23:31:56 10/11/24

	

	  if (operations.includes("blast")){
		
		let gl = globalQueries.filter(x => x.log === "blast")[0].op.color;
		// console.log(gl);

		let w = globalQueries.filter(x => x.log === "blast")[0].op.width ?? "1px";
	

		if (this.getType() === "FlexRowLayoutElement" || this.getType() === "LayoutWrapperElement"){
			// alert("///")
			//alert(`${w}px solid orange`);
			this.res.style.border = `${typeof w === 'number' ? w + 'px' : w} solid orange`;
 // inline-block only where the element is inline: a transform does
 // nothing on an inline box. It used to be forced on EVERY wrapper,
 // which shrank block wrappers to their content and broke the flex/grid
 // layout of scrollers, tabs and marquees. A display the element
 // already has (block, flex, grid…) is kept.
		if (this.getType() === "FlexRowLayoutElement"){
			this.res.style.display = "flex";
		} else if (Animator.isInlineBox(this.res)) {
			this.res.style.display = "inline-block";
		}

    this.res.style.boxSizing = "border-box";
    this.res.style.transformOrigin = "center"; // makes rotations/translations look correct
	this.blastTarget = this.res;
} else {
			if (this.text){

			
			}
			this.res.style['-webkit-text-fill-color'] = 'transparent';
	
			this.res.style['-webkit-text-stroke-color'] =  gl;//"orange";
			this.res.style['-webkit-text-stroke-width'] = `${w}`;
			//alert("HIOH")
		}
	  }

	  if (operations.includes("filter")){
		let w = globalQueries.filter(x => x.log === "filter")[0]
		// console.log(w);
		let filterName = w.op.filter;
			this.res.style.filter = filterName;
	  }

	  if (operations.includes("background")){
		this.res.style.backgroundColor = "green";
	 }

	  if (operations.includes("gradient") && this.globalGradient){
		// not working with blast

		// Children are cleared when setting gradient to wrap and resizing

		// FAIL CLOSED on `this.globalGradient`. It is read from the node's
		// `op.gradient`, so a design node that names the op but carries no
		// gradient string leaves it undefined — and the transparent
		// text-fill below then paints the element out with NOTHING behind
		// it, so the target goes invisible rather than merely unstyled.
		// That is not hypothetical: the README's own install example wrote
		// the colours as a top-level `colors:` key, which nothing reads,
		// and so rendered its own headline invisible through several
		// releases. Leaving the element untouched makes the same mistake
		// visible as "no gradient" instead of as a blank page.

	    // Set gradient to text
		if (this.getType() !== "LayoutWrapperElement" && this.getType() !== "FlexRowLayoutElement"){
			this.res.style['-webkit-text-fill-color'] = 'transparent';
		}

		// globalGradient is set in element "set" method
		this.res.style.background = this.globalGradient;// "linear-gradient(to left, #3498db, #1abc9c)";
		
		
	//	console.log("LGT");
		if (this.getType() !== "LayoutWrapperElement" && this.getType() !== "FlexRowLayoutElement" ){
		// alert("OJIOJIOIO")
			this.res.style['background-clip'] = 'text'; // 19:23:05 05/05/2024 -webkit was a problem here!
		}
	
		

		// In Safari background linear gradient sets background-clip to border-box; this ai automatically put after		
	
	}

	
	  // The shadow op comes from the active query itself (built from the
	  // design node); this.options.shadow is no longer read, so an element
	  // may have a `shadow` option of its own. _designNode is the fallback.
	  const shadowQuery = operations.includes("shadow") ? globalQueries.find((x) => x.log === "shadow") : null;
	  const shadowNode = shadowQuery ? null : this._designNode("shadow");
	  const shadowOpObj = (shadowQuery && shadowQuery.op) || (shadowNode && shadowNode.op);
	  if (operations.includes("shadow") && shadowOpObj){
const op = shadowOpObj;

const steps = op.steps ?? 1;
const colors = op.colors ?? ["gray"];
let movements = op.movements ?? ["3px", "3px"];
const radius = op.radius ?? "3px";

// If movements only contains one value, duplicate it for x and y
if (movements.length === 1) {
  movements = [movements[0], movements[0]];
}

if (this.getType() === "FlexRowLayoutElement" || this.getType() === "LayoutWrapperElement") {
  // use box-shadow for layout containers
  const shadowParts = [];
  for (let i = 0; i < steps; i++) {
    const color = colors[i] ?? colors[0];
    const offsetX = movements[0];
    const offsetY = movements[1];
    shadowParts.push(`${offsetX} ${offsetY} ${radius} ${color}`);
  }
  this.res.style.boxShadow = shadowParts.join(", ");
} else {
  // use drop-shadow for other element types (e.g., text, images)
  const filters = [];
  for (let i = 0; i < steps; i++) {
    const color = colors[i] ?? colors[0];
    const offsetX = movements[0];
    const offsetY = movements[1];
    filters.push(`drop-shadow(${offsetX} ${offsetY} ${radius} ${color})`);
  }
  this.res.style.filter = filters.join(" ");
}


			//} else {
				
				
	//	}
	  }

	  if (operations.includes("margin")){
		for (var i = 0; i < queries.length; i++){
			if (!queries[i].op){
				continue;
			}
			
			const off  = queries[i].op.offsets;
			
			if (off && this.index !== undefined){
				this.res.style.margin = off[Number(this.index)] + "px";
			}
		}
  }


	if ((operations.includes("spana") || operations.includes("span")) && typeof this.setup !== "function") {
		// Span parts are built with this.constructor(...).setup(), which only
		// Text has; on other types the op cannot apply, so it is skipped.
		console.warn(`[nodality] span applies to text elements only; ignored on ${this.constructor.name}.`);
	} else if (operations.includes("spana") || operations.includes("span")) {

	const overlay = document.createElement("div");
	overlay.setAttribute("id", "oroa");
Object.assign(overlay.style, {
  position: "absolute",
  inset: "0",
  background: "linear-gradient(90deg, rgb(52,152,219), rgb(26,188,156))",
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
  pointerEvents: "none",
});


		// 🛑 prevent re-creating spans on resize
  if (this.res && this.res.querySelector('span')) return;

  
    this.res = this.resCopy;
    this.res.textContent = ""; // clear current content

    // The parts are components of their own. A rebuild replaces them, so
    // release the previous set; destroy() releases the last one.
    if (this._spanParts) this._spanParts.splice(0).forEach((p) => p.destroy());
    else { this._spanParts = []; this._track(() => this._spanParts.splice(0).forEach((p) => p.destroy())); }
    const buildPart = (text, setupOpts, opts) => {
        const c = new this.constructor(text);
        this._spanParts.push(c);
        return c.setup(setupOpts).set(opts).render();
    };

    if (this.options.span) {
        let spansArray = Array.isArray(this.options.span)
            ? this.options.span
            : [this.options.span]; // wrap single span in array

        spansArray.forEach(spanObj => {
            if (spanObj.op && spanObj.op.name === "span" && Array.isArray(spanObj.op.parts)) {
                let cursor = 0;
                const fullText = this.prevText || "";

                spanObj.op.parts.forEach(part => {
                    const partText = part.text;
 let opts = part.style || {};
                    // 1️⃣ Append any text before this span
                    if (cursor < fullText.length) {
                        const index = fullText.indexOf(partText, cursor);
                        if (index > cursor) {
                            const plainText = fullText.substring(cursor, index);
                            this.res.appendChild(buildPart(plainText, {type: "span", id: opts.id, animation: opts.animation}, {}));
                        }
                        cursor = index + partText.length;
                    }

                    // 2️⃣ Append the styled span part
                   
                    let spanEl = buildPart(partText, {type: "span", id: opts.id, animation: opts.animation}, opts);
                    this.res.appendChild(spanEl);
                });

                // 3️⃣ Append remaining text after the last span
                if (cursor < fullText.length) {
                    const remainingText = fullText.substring(cursor);
                    this.res.appendChild(buildPart(remainingText, {type: "span"}, {}));
                }
            }
        });
    }

} else {
    // Rebuilding the text is Text's business (Text.rebuildText). This used
    // to build `new this.constructor(this.prevText)` here for EVERY
    // component — an Image got a copy built from its URL slot — and threw
    // it away unless the condition below held.
    this.rebuildText(qban);
}


  

  
	
  // Reduced motion: settleAnimationOp shows the end state instead (layout/behaviours/motion.js).
  if (operations.includes("animation") && !settleAnimationOp(this, this.options.animation)) {	
//	alert(this.openTag)
	

if (this.options.animation && !this.hasAnimated && !this.options.animation.op.fireAt){

this.hasAnimated = true;
let ass = this.options.animation.op;

 this._on(window, /*this.openTag*/"sidebar:open", () => {
		
    this._playFrames(ass.keyframesOpen, ass.openOptions);
  });

   this._on(window, /*this.closeTag*/ "sidebar:closed", () => {
	
    this._playFrames(ass.keyframesClose, ass.closeOptions);
  });


	this._playFrames(ass.keyframesClose, {
		duration: 0,
		fill: "forwards"
	   });


	   if (this.openTag && this.closeTag){
		
this._on(window, this.openTag, () => {
		this._playFrames(ass.keyframesOpen, ass.openOptions);
	});
// "sidebar:opened" "sidebar:closed"
	this._on(window, this.closeTag, () => {
		this._playFrames(ass.keyframesClose, ass.closeOptions);
	});
	   }
	

}

// 18:42:30 it works! 02/02/2025
// Thanks ChatGPT!
	  if (this.options.animation && this.options.animation.op.fireAt && this.options.animation.op.fireAt.endsWith("px")) {

		  let ass = this.options.animation.op;

		  this._playFrames(ass.keyframesClose, {
			  duration: 0,
			  fill: "forwards"
		  });

		  const scrollHandler = () => {
			  if (window.scrollY > parseFloat(ass.fireAt)) {
				  this._playFrames(ass.keyframesOpen, ass.openOptions);
				  window.removeEventListener("scroll", scrollHandler);
			  }
		  };

		  this._on(window, "scroll", scrollHandler);

	  } 

	  if (this.options.animation && this.options.animation.op.fireAt === "inview") {
  let ass = this.options.animation.op;
  // No IntersectionObserver (jsdom, the prerender, old WebViews): nothing
  // would ever report the element in view, and `new IntersectionObserver`
  // threw. Show the end state instead — content must not stay hidden.
  const IO = (typeof window !== "undefined" && window.IntersectionObserver) || globalThis.IntersectionObserver;
  if (typeof IO !== "function") {
    this._playFrames(ass.keyframesOpen, { duration: 0, fill: "forwards" });
  } else {
  this._playFrames(ass.keyframesClose, { duration: 0, fill: "forwards" });

  let hasOpened = false;

  const observer = new IO((entries, observer) => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !hasOpened) {
        hasOpened = true;
        this._playFrames(ass.keyframesOpen, ass.openOptions);
        observer.disconnect();
      }
    });
  });

  observer.observe(this.res);
  this._track(() => observer.disconnect());
  }
}


	
		
	}

	}
  
	// Add an event listener to check queries on window resize
	
	if (!this.options.animation /*&& this.getType() !== "LayoutWrapperElement"*/){
	
	this._on(window, 'resize', () => checkQueries());
	}
	
	checkQueries();
  }
  
  //--------- END OF INDEPENDENT

  // Rebuild the component's text after chainReact cleared it. Only text has
  // any (see Text.rebuildText); every other component has nothing to do.
  rebuildText(qban) {}
  
  reactOnTransform = (obj) => {
//alert("///"); // UL DOES NOT REACH THIS DESPITE SAME SYNTAX

//console.log(obj.op.transform); // I need obj.op.transform
// 


	if (obj.transform || (obj.op /*&& obj.op.transform*/)){
		


		let transform = obj.op;//transform; 

		if (!obj.transform ){ // 21:48:05 Nice!!! 30/03/25
			transform = obj.op;
		}

		// A transform node without a `values` array used to be dereferenced
		// here and again inside a timer, so the crash surfaced seconds later,
		// as an uncaught exception far from the node that caused it — in every
		// release back to at least 1.3.10.
		if (!transform || !Array.isArray(transform.values)) {
			console.warn('[nodality] reactOnTransform: a transform node needs a `values` array, e.g. ["ty:-20px"] - ignored');
			return;
		}

		// A copy: the default used to be written back into the node the
		// caller passed, so the page's own data changed under it.
		if (!transform.duration){
			transform = { ...transform, duration: "3s-ease-in-out" };
		}


	
		//  {static: true, keep: true, values: Array(4), duration: '3s-ease-in-out'
		// SIMPLE
		
		// COMPLEX
		// {static: true, keep: true, values: Array(4), duration: '3s-ease-in-out'}
		
		
		this.setDefault = (value, defaultValue = "0px") => {
			return value.length === 0 ? defaultValue + " " : value;
		}

		const convertRotateString = (input)  => {
			const match = input.match(/rotate\(([^)]+)\)/);
			if (!match) return input; // Return unchanged if no match found
		
			const values = match[1].split(',').map(v => v.trim());
		
			if (values.length === 1) {
				return `rotate(${values[0]})`;
			} else if (values.length === 2) {
				return `rotateX(${values[0]}) rotateY(${values[1]})`;
			} else if (values.length === 3) {
				return `rotateX(${values[0]}) rotateY(${values[1]}) rotate(${values[2]})`;
			}
		
			return input; // Return unchanged if more than 3 values
		}
		
	
	const perform = () => {
		
	let translateX = '';
	let translateY = '';
	let translateZ = '';
	let scale = '';
	let skew = '';
	let rotate = '';
	let perspective = '';
	let matrix = '';
	let opacity = '';

	// There is still nested transform object

	// Check if the transform values array is empty
	if (transform.values.length === 0) { 
		return; // If the array is empty, exit the function
	}


	// Loop through the transform values and extract the needed ones
	transform.values.forEach(value => {
		if (value.startsWith('tx:')) {
			translateX = value.replace('tx:', ''); // Extract -20px from ty:-20px
		} if (value.startsWith('ty:')) {
			translateY = value.replace('ty:', ''); // Extract -20px from ty:-20px
		} if (value.startsWith('tz:')) {
			translateZ = value.replace('tz:', ''); // Extract -20px from ty:-20px
		} else if (value.startsWith('scale(')) {
			scale = value; // Extract scale(3) or any other scale
		} else if (value.startsWith("skew(")) {
			skew = value;
		}  else if (value.startsWith("rotate(")) {
			rotate = convertRotateString(value);
		} else if (value.startsWith("perspective(")) {
			perspective = value;
		} else if (value.startsWith("matrix(")) {
			matrix = value;
		} else if (value.startsWith("opacity:")) {
			opacity = value.replace('opacity:', '');
			//alert(opacity);
		}
	});

	

	translateX = this.setDefault(translateX);
	translateY = this.setDefault(translateY);
	translateZ = this.setDefault(translateZ);

	// Apply the transform to the element, only if translateY or scale is present
	let transformValue = '';
	// PROBLEM HERE
	// transformValue += `translate(30px, 0px, 0px)`; // CSS translate has only two vals  (need trans3D for 3)
	
	
	if (translateY != "0px" && translateX != "0px" && translateZ != "0px") {
		transformValue += `translate3d(${translateX}, ${translateY}, ${translateZ})`;
	} else if (translateY != "0px" || translateX != "0px") {
		transformValue += `translate(${translateX}, ${translateY})`
	};


	if (scale) transformValue += ` ${scale}`;
	if (rotate) transformValue += ` ${rotate}`;
	if (skew) transformValue += ` ${skew}`;
	if (perspective) transformValue += ` ${perspective}`;
	if (matrix) transformValue += ` ${matrix}`;

	if (transformValue) {
		// alert("/") 

		if (transform.duration){ // transform 3s in and out takes 8 secs instead of 6....
			let newStr = String(transform.duration).replace(/^(\d+)(s)-/, (_, n, s) => n / 2 + s + " "); 
//alert(newStr);

			//newStr = "6s";
			let trans = `transform ${newStr}, opacity  ${newStr}`; // Reset transition
			this.res.style.transition = trans;
		
		} else {
			
			this.res.style.transition = "transform 3s ease-in-out, opacity 3s ease-in-out"; // Reset transition
		}

		if (obj.op.static){
			this.res.style.transition = "";
		}

		// 17:37:15 a comma was missing
		(this.blastTarget || this.res).style.transform = transformValue;
		this.res.style.opacity = opacity;
	} else {
		console.warn("[nodality] transform produced no geometric value - check `values`")
	}
	}


	if (transform.on){
		this.res.addEventListener(transform.on, () => {
			if (transform.delay) {
				setTimeout(() => {
					perform();
				}, transform.delay);

			} else {
				perform()
			}
		});
		
	} else {
		
		this._on(window, "load", () => {
			if (transform.delay) {

				setTimeout(() => {
					perform();
				}, transform.delay);
			} else {
				perform();
			}
		})
		
		
	}


	const reset = () => {
		let resetTransformValue = '';

		transform.values.forEach(value => {
			if (value.startsWith('tx:')) {
				resetTransformValue += "translateX(0) ";
			} else if (value.startsWith('ty:')) {
				resetTransformValue += "translateY(0) ";
			} else if (value.startsWith('tz:')) {
				resetTransformValue += "translateZ(0) ";
			} else if (value.startsWith('scale(')) {
				resetTransformValue += "scale(1) ";
			} else if (value.startsWith('skew(')) {
				resetTransformValue += "skew(0, 0) "; // Assuming 2D skew reset
			} else if (value.startsWith('rotate(')) {
				resetTransformValue += "rotate(0) ";
			} else if (value.startsWith('perspective(')) {
				resetTransformValue += "perspective(0) "; // Assuming 0 for perspective
			} else if (value.startsWith('matrix(')) {
				resetTransformValue += "matrix(1, 0, 0, 1, 0, 0) "; // Reset to identity matrix
			}

			this.res.style.opacity = "1";


		});
	
		// Apply reset transform if any values were provided
		if (resetTransformValue) {
			this.res.style.transform = resetTransformValue.trim(); // Remove trailing space
		}
	}


if (transform.on){

	this.res.addEventListener("mouseout", () => {
		if (!transform.keep){
			reset();
		}
		
	});
} else {
	let duration = parseFloat(transform.duration) * 1000;
	let resetAfter = transform.closeAfter ? transform.closeAfter : 0;

	setTimeout(() => {
		if (!transform.keep) {
			reset();
		}
	}, duration / 2 + resetAfter); // 15:16:26 Nice!!!
}

	if (transform.hardCSS){
		// alert("PI")
		this.res.style.transform = transform.hardCSS;
	}
	
	} else {
		console.warn("[nodality] reactOnTransform: unrecognised transform descriptor - ignored");
	}

	}


maxWidth(w){
    this.res.style.maxWidth = w;
    return this;
}

removeQuotesFromFirstWord(jsonString) {
	const modifiedJSON = jsonString.replace(keyPattern(), "$1:");
	return modifiedJSON;
  }
  


    
} // 2600-1870

export { Animator, STYLE_OPTIONS, styleOptionsOf, linkWrap, motionAnimate, isDesignNode };
