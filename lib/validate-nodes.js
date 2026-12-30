/*!
 * nodality v1.7.0
 * (c) 2026 Filip Vabrousek
 * License: MIT
 */

/*!
 * validate-nodes.js — check an `N` array before it is applied.
 *
 * The library already validates an op DEFINITION when it is registered
 * (`validateRasterOp`), which catches a bad op author. Nothing checked a
 * node INSTANCE — the thing a page, or an agent, actually writes. A
 * misspelled op name, a parameter that belongs to a different op, a
 * driver that does not exist: all of these were silent, and a silent
 * no-op is the worst possible failure for a generator that cannot see
 * the screen.
 *
 * The report shape is deliberately identical to the one `layout/morph.js`
 * `validate()` returns — `{ ok, errors: [{ code, path, got, suggestions,
 * valid }] }` — so that a consumer, human or agent, learns one shape and
 * reads every diagnostic this library produces with it.
 *
 * Suggestions are the point. An agent that writes "dithr" should be told
 * "dither" and repair itself in one turn, rather than receiving nothing
 * and concluding the effect simply does not work.
 */

import {
    REGISTRY, RASTER_OP_NAMES, DRIVER_NAMES, DRIVER_DOCS, RASTER_UNITS,
    FRAMEWORK_DOC, EASING_NAMES, POINTER_GATE_NAMES,
} from "./raster-ops.js";
import { OP_SEMANTICS, shadowedNodes } from "./op-semantics.js";
import { presetNames, presetInfo } from "./raster-presets.js";
import { collectRefs, isRef, resolveRefs } from "./resolve-refs.js";
import { normalizeSpec, aliasConflicts, ALIASES } from "./normalize-spec.js";
import { ELEMENT_TYPES } from "./element-mapper.js";
import {
    DESIGN_OP_PARAMS, DESIGN_NODE_FIELDS, TRANSFORM_STYLES, LINK_STYLE_TOKENS,
} from "./design-ops.js";
import { applyPageDefaults, checkPageDefaults } from "./page-defaults.js";
import { nestedSpecs } from "./spec-walk.js";
import {
    ELEMENT_PARAM_NAMES, ELEMENT_PARAMS_BY_TYPE, ELEMENT_PARAM_UNITS,
} from "./element-params.generated.js";

// ── Value shapes ─────────────────────────────────────────────────────
//
// Until now this file checked NAMES and never values, so `{width: 7}`,
// `{mar: 7}` and `{columns: "four"}` all validated clean and all rendered
// nothing — the same silent no-op the name checking exists to remove, one
// level down.
//
// A violation is an ERROR only where the value is provably inert: a CSS
// length written as a bare number is dropped by the CSSOM, and a value
// outside an enum falls through to a default. Everything else is a WARNING,
// because several components accept looser input than they document and an
// error would stop `preview` rendering a page that works — the costlier
// direction to be wrong in, as 1.2.7 established.
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const SHAPES = {
    "css-length": {
        want: 'a CSS length with a unit, e.g. "320px", "100%" or "2rem"',
        bad: (v) => typeof v === "number" && v !== 0,
        level: "error",
        fix: (v) => [`"${v}px"`],
    },
    "css-length-or-array": {
        want: 'a CSS length with a unit ("80vh"), {length, media}, or an array of {length, media} variants',
        bad: (v) => (typeof v === "number" && v !== 0) || (typeof v !== "string" && typeof v !== "number" && !isPlainObject(v) && !Array.isArray(v)),
        level: "error",
        fix: () => ['"80vh"', '{ length: "200vh", media: "(min-width: 900px)" }'],
    },
    "px-or-length": {
        want: "a number of pixels, or a CSS length string",
        bad: (v) => typeof v !== "number" && typeof v !== "string",
        level: "warning",
        fix: () => ["12", '"12px"'],
    },
    "css-aspect-ratio": {
        want: 'a CSS aspect ratio, e.g. "16 / 9"',
        bad: (v) => typeof v !== "string" || !/\d\s*\/\s*\d/.test(v),
        level: "warning",
        fix: () => ['"16 / 9"'],
    },
    "px-number": {
        want: "a bare number of pixels, e.g. 12",
        bad: (v) => typeof v === "string" && /[a-z%]/i.test(v) && !/^\d+(\.\d+)?px$/.test(v),
        level: "warning",
        fix: (v) => [String(parseFloat(v) || 0)],
    },
    ratio: {
        want: "a number from 0 to 1",
        bad: (v) => typeof v !== "number" || v < 0 || v > 1,
        level: "warning",
        fix: () => ["0.5"],
    },
    count: {
        want: "a whole number",
        bad: (v) => typeof v !== "number" || !Number.isFinite(v) || Math.floor(v) !== v,
        level: "warning",
        fix: (v) => (typeof v === "string" && /^\d+$/.test(v) ? [v] : ["4"]),
    },
    bool: { want: "true or false", bad: (v) => typeof v !== "boolean", level: "warning", fix: () => ["true"] },
    color: { want: "a CSS colour", bad: (v) => typeof v !== "string", level: "warning", fix: () => ['"#0B1B2B"'] },
    url: { want: "a URL string", bad: (v) => typeof v !== "string", level: "warning", fix: () => ['"/path/to/file"'] },
    text: { want: "a string", bad: (v) => typeof v !== "string", level: "warning", fix: () => ['"…"'] },
    "css-cursor": { want: 'a CSS cursor keyword, e.g. "pointer"', bad: (v) => typeof v !== "string" && v !== true, level: "warning", fix: () => ['"pointer"'] },
    "css-transform": { want: 'a CSS transform, e.g. "rotate(3deg)"', bad: (v) => typeof v !== "string" && !isPlainObject(v), level: "warning", fix: () => ['"rotate(3deg)"'] },
    "css-track-list": { want: 'a CSS track list, e.g. "repeat(4, 1fr)"', bad: (v) => typeof v !== "string", level: "warning", fix: () => ['"repeat(4, 1fr)"'] },
    "css-areas": { want: 'CSS grid-template-areas, e.g. \'"nav main"\'', bad: (v) => typeof v !== "string", level: "warning", fix: () => ['\'"nav main"\''] },
    array: { want: "an array", bad: (v) => !Array.isArray(v), level: "warning", fix: () => ["[…]"] },
    nodes: { want: "an array of op nodes", bad: (v) => !Array.isArray(v), level: "warning", fix: () => ['[{ op: "dither" }]'] },
    // resprop / respad / resmar. Each entry needs SOMETHING that says where
    // it applies — a named or numeric `breakpoint`, a `min`/`max` viewport
    // range, or a `container: {min, max}` range — and the bounds must be
    // numbers: an entry with none, or with `min: "900px"`, matches no width
    // at all and was accepted in silence.
    breakpoints: {
        want: "an array of overrides, each placed by `breakpoint`, `min`/`max` (px, inclusive), `container: {min, max}` or `media: \"(prefers-reduced-motion: reduce)\"`",
        bad: (v) => !Array.isArray(v) || v.some((e) => !respropEntryOk(e)),
        level: "warning",
        fix: () => ['[{ breakpoint: 768, gridTemplateColumns: "1fr" }]', '[{ min: 900, position: "sticky" }]'],
    },
    object: { want: "an object", bad: (v) => !isPlainObject(v), level: "warning", fix: () => ["{ … }"] },
    // `reveal: true` / `count: true` take every default; a scrub may be one
    // object or an array of per-media variants.
    "object-or-bool": { want: "true or an object", bad: (v) => !isPlainObject(v) && typeof v !== "boolean", level: "warning", fix: () => ["true", "{ … }"] },
    "object-or-array": { want: "an object, or an array of {media, …} variants", bad: (v) => !isPlainObject(v) && !Array.isArray(v), level: "warning", fix: () => ["{ keyframes: […] }"] },
    keyset: {
        want: "{key, value}, or an array of them",
        bad: (v) => !isPlainObject(v) && !Array.isArray(v),
        level: "warning",
        fix: () => ['[{ key: "display", value: "grid" }]'],
    },
    sides: {
        want: 'an array of side objects, e.g. [{a: 40}] — or "center" for `mar`',
        bad: (v) => !Array.isArray(v) && !isPlainObject(v) && v !== "center",
        level: "warning",
        fix: (v) => (typeof v === "number" ? [`[{ a: ${v} }]`] : ["[{ a: 40 }]"]),
    },
    "scale-step": {
        want: "a fluid type step, S1 through S6",
        bad: (v) => typeof v !== "string" || !/^S[1-6]$/.test(v),
        level: "error",
        fix: () => ['"S3"'],
    },

    // ── Shapes of DESIGN-op parameters (lib/design-ops.js) ──────────
    // Each `bad` is what the reading code cannot use, not a style
    // preference: chainReact plays nothing for a `fireAt` that is neither
    // "inview" nor "<n>px"; `${x} ${y}` builds an invalid shadow from bare
    // numbers; Element.animate() throws on keyframes that are a string.
    "fire-at": {
        want: '"inview", or a scroll offset like "400px"',
        bad: (v) => v !== "inview" && !(typeof v === "string" && /^\d+(\.\d+)?px$/.test(v)),
        level: "warning",
        fix: () => ['"inview"', '"400px"'],
    },
    keyframes: {
        want: "Web Animations keyframes: an array of {css} frames, or {property: [values]}",
        bad: (v) => !Array.isArray(v) && !isPlainObject(v),
        level: "warning",
        fix: () => ['[{ opacity: 0 }, { opacity: 1 }]'],
    },
    "anim-options": {
        want: "Web Animations options {duration, delay, easing, fill}, or a duration in ms",
        bad: (v) => !isPlainObject(v) && !(typeof v === "number" && v >= 0),
        level: "warning",
        fix: () => ['{ duration: 600, fill: "forwards" }'],
    },
    "css-lengths": {
        want: 'an array of one or two CSS lengths, e.g. ["4px", "6px"]',
        bad: (v) => !Array.isArray(v) || v.length < 1 || v.length > 2
            || v.some((x) => typeof x !== "string" && x !== 0),
        level: "warning",
        fix: (v) => (Array.isArray(v) ? [JSON.stringify(v.map((x) => (typeof x === "number" ? `${x}px` : String(x))))] : ['["3px", "3px"]']),
    },
    colors: {
        want: 'an array of CSS colours, e.g. ["#000", "#333"]',
        bad: (v) => !Array.isArray(v) || !v.length || v.some((x) => typeof x !== "string"),
        level: "warning",
        fix: (v) => (typeof v === "string" ? [JSON.stringify([v])] : ['["#000"]']),
    },
    numbers: {
        want: "an array of numbers (px)",
        bad: (v) => !Array.isArray(v) || v.some((x) => typeof x !== "number"),
        level: "warning",
        fix: () => ["[0, 24, 48]"],
    },
    "span-parts": {
        want: "an array of { text, style } — text a string found in the element's text",
        bad: (v) => !Array.isArray(v) || v.some((p) => !isPlainObject(p) || typeof p.text !== "string"
            || (p.style !== undefined && !isPlainObject(p.style))),
        level: "warning",
        fix: () => ['[{ text: "Moon", style: { color: "#f90" } }]'],
    },
    "link-style-ops": {
        want: `dash-joined tokens from ${LINK_STYLE_TOKENS.join(", ")}, e.g. "air-round-hover"`,
        bad: (v) => typeof v !== "string" || !v.split("-").every((t) => LINK_STYLE_TOKENS.includes(t)),
        level: "warning",
        fix: () => ['"round-full-hover"'],
    },
    "css-gradient": {
        want: 'a CSS gradient, e.g. "linear-gradient(90deg, #1d6fe0, #7fd1ff)"',
        bad: (v) => typeof v !== "string" || !/gradient\s*\(/.test(v),
        level: "warning",
        fix: () => ['"linear-gradient(90deg, #1d6fe0, #7fd1ff)"'],
    },
    // A transform's duration, top-level or inside `op`. designer.js expands
    // the three words; reactOnTransform halves "<n>s-<easing>" into the
    // transition (an integer n only: "1.5s-ease" is written verbatim and is
    // not a CSS transition) and reads the total with parseFloat.
    "transform-duration": {
        want: '"fast" | "medium" | "slow", or "<n>s-<easing>" with a whole n, e.g. "4s-ease-in-out", or "<n>s"',
        bad: (v) => typeof v !== "string"
            || !/^(fast|medium|slow|default|\d+s-[a-z][a-z-]*|\d+(\.\d+)?s)$/i.test(v.trim()),
        level: "warning",
        fix: (v) => (typeof v === "number" && v > 0
            ? [`"${Math.max(1, Math.round(v > 50 ? v / 1000 : v))}s-ease-in-out"`]
            : ['"medium"', '"4s-ease-in-out"']),
    },
    // `border`: a CSS shorthand string on every element (commonMethods); the
    // object and array forms some components read ({width, color} on a
    // circle, ["top", "2px"] on a row, a hover's border) are theirs to judge
    // and pass here. A number is no border at all (0 aside).
    "css-border": {
        want: 'a CSS border shorthand — width, style and colour in any order, e.g. "1px solid #0B0B0C"',
        bad: (v) => (typeof v === "string" ? !cssBorderOk(v)
            : typeof v === "number" ? v !== 0
            : !(Array.isArray(v) || isPlainObject(v))),
        level: "warning",
        fix: (v) => (typeof v === "number" ? [`"${v}px solid currentColor"`] : ['"1px solid #0B0B0C"']),
    },
    // A CSS box-shadow string (circle's own `shadow`; the design node comes
    // in as shadowOp).
    "css-shadow": {
        want: 'a CSS box-shadow string, e.g. "0 4px 12px rgba(0,0,0,.2)"',
        bad: (v) => typeof v !== "string" && !isPlainObject(v),
        level: "warning",
        fix: () => ['"0 4px 12px rgba(0,0,0,.2)"'],
    },
    "css-filter": {
        want: 'a CSS filter, e.g. "grayscale(0.7)"',
        bad: (v) => typeof v !== "string" || !(/\w\s*\(/.test(v) || v === "none"),
        level: "warning",
        fix: () => ['"grayscale(0.7)"'],
    },
};

// ── CSS border shorthand ────────────────────────────────────────────────
// What `border: "<string>"` must be for element.style.border to take it: at
// most one width, one style and one colour, in any order, or a global
// keyword. The CSSOM drops anything else without a word, so a typo
// ("2px solidd red", "2 solid red") rendered no border and validated clean.
const CSS_NAMED_COLORS = new Set(("aliceblue antiquewhite aqua aquamarine azure beige bisque black " +
    "blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue " +
    "cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki " +
    "darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue " +
    "darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue " +
    "firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow " +
    "grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon " +
    "lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink " +
    "lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime " +
    "limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen " +
    "mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose " +
    "moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen " +
    "paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red " +
    "rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue " +
    "slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white " +
    "whitesmoke yellow yellowgreen transparent currentcolor canvas canvastext linktext graytext " +
    "buttonface buttontext buttonborder field fieldtext highlight highlighttext accentcolor accentcolortext " +
    "mark marktext visitedtext activetext").split(" "));
const BORDER_STYLES = new Set(["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset"]);
const CSS_GLOBALS = new Set(["inherit", "initial", "unset", "revert", "revert-layer"]);
const CSS_LENGTH_UNIT = "px|em|rem|vw|vh|vi|vb|vmin|vmax|svw|svh|lvw|lvh|dvw|dvh|cqw|cqh|cqi|cqb|cqmin|cqmax|pt|pc|cm|mm|q|in|ch|ex|ic|cap|lh|rlh";
const BORDER_WIDTH = new RegExp(`^(thin|medium|thick|[+-]?0*\\.?0+|[+-]?(\\d+\\.?\\d*|\\.\\d+)(${CSS_LENGTH_UNIT}))$`, "i");
const COLOR_FN = /^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i;
const LENGTH_FN = /^(calc|min|max|clamp)\(/i;

/** Split on whitespace outside parentheses; null when they do not balance. */
function cssTokens(v) {
    const out = [];
    let depth = 0, cur = "";
    for (const c of v) {
        if (c === "(") depth++;
        if (c === ")") { depth--; if (depth < 0) return null; }
        if (/\s/.test(c) && depth === 0) { if (cur) out.push(cur); cur = ""; continue; }
        cur += c;
    }
    if (depth !== 0) return null;
    if (cur) out.push(cur);
    return out;
}

/** Is `v` a border shorthand element.style.border accepts? */
function cssBorderOk(v) {
    const t = cssTokens(String(v).trim());
    if (!t || !t.length || t.length > 3) return false;
    if (t.length === 1 && CSS_GLOBALS.has(t[0].toLowerCase())) return true;
    // A custom property can stand for any part; it cannot be checked here.
    if (t.some((x) => /var\(/i.test(x))) return true;
    const seen = { width: 0, style: 0, color: 0 };
    for (const x of t) {
        const lx = x.toLowerCase();
        if (BORDER_STYLES.has(lx)) seen.style++;
        else if (BORDER_WIDTH.test(x) || LENGTH_FN.test(x)) seen.width++;
        else if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(x) || COLOR_FN.test(x) || CSS_NAMED_COLORS.has(lx)) seen.color++;
        else return false;
    }
    return seen.width <= 1 && seen.style <= 1 && seen.color <= 1;
}

/** One resprop/respad/resmar entry: placed somewhere, with numeric bounds. */
function respropEntryOk(e) {
    if (!isPlainObject(e)) return false;
    const num = (x) => x === undefined || (typeof x === "number" && Number.isFinite(x) && x >= 0);
    if (!num(e.min) || !num(e.max)) return false;
    if (e.min !== undefined && e.max !== undefined && e.min > e.max) return false;
    if (e.container !== undefined) {
        if (!isPlainObject(e.container) || !num(e.container.min) || !num(e.container.max)) return false;
        if (e.container.min !== undefined && e.container.max !== undefined && e.container.min > e.container.max) return false;
        return true;
    }
    if (e.media !== undefined) return typeof e.media === "string" && e.media.trim() !== "";
    return e.breakpoint !== undefined || e.min !== undefined || e.max !== undefined;
}

/** `enum(a|b|c)` is declared inline rather than listed here. */
function shapeFor(unit) {
    if (!unit) return null;
    const m = /^enum\(([^)]*)\)$/.exec(unit);
    if (m) {
        const allowed = m[1].split("|").map((x) => x.trim()).filter(Boolean);
        return {
            want: `one of ${allowed.map((a) => `"${a}"`).join(", ")}`,
            bad: (v) => !allowed.includes(v),
            level: "error",
            fix: () => allowed.slice(0, 3).map((a) => `"${a}"`),
        };
    }
    return SHAPES[unit] || null;
}
import { didYouMean, suggest, levenshtein } from "./suggest.js";
import { KNOWN_INERT } from "./known-inert.js";

/**
 * Every key a morph node reads. Anything else on the node is ignored by
 * the runtime, which is why it has to be reported here.
 */
const MORPH_FIELDS = [
    "op", "target", "from", "to", "chain",
    "effect", "duration", "back", "live", "fade",
];

/**
 * Every key an entry in `chain` reads. `from` and `to` make the edge; the
 * rest are the node's own settings, overridable per edge — which is why
 * this list is MORPH_FIELDS without `op`, `target` or `chain`, an edge
 * being able to carry neither an op nor a nested chain of its own.
 */
const EDGE_FIELDS = [
    "from", "to", "effect", "duration", "back", "live", "fade",
];

/**
 * Every key an `agent-surface` node reads. The node is small on purpose:
 * what it exposes is DERIVED, so there is nothing here to describe the
 * tools with — only which parts of the page may be reached.
 */
const AGENT_SURFACE_FIELDS = ["op", "name", "forms", "exclude", "products"];

/**
 * Design ops that may be written as a BARE STRING, `{ op: "gradient" }`,
 * and are expanded against a table of defaults by `Des.add`. This list is
 * that table's key set (`ops` in designer.js) and must track it: a string
 * outside it is never expanded, so it reaches the renderer as a node
 * nothing matches and does nothing at all.
 *
 * None of these collide with a raster op name, which is what makes the
 * two string families separable at all.
 */
const BARE_DESIGN_OPS = [
    "blast", "gradient", "shadow", "filter", "animation", "transform", "span",
];

/**
 * Design ops written in object form, `{ op: { name: "gradient", … } }`.
 *
 * Assembled from the dispatch sites rather than from the documentation,
 * because the two disagree: the reference calls one of these "LinkStyle"
 * while the runtime matches `"link-style"`. Deliberately generous — a
 * name missing from this list produces a false UNKNOWN_DESIGN_OP on a
 * node that works, and `preview` refuses to render an invalid pair, so
 * over-reporting costs more than under-reporting.
 */
/** Element fields the renderer cannot do without, per type. */
const REQUIRED_FIELDS = {
    video: [["url", "the video's URL"]],
    audio: [["url", "the audio file's URL"]],
    multiswitcher: [["breakpoints", "a non-empty array of { at, view }"]],
    simple: [["react", "a non-empty array of { at, template }"]],
    model: [["url", "the .glb / .gltf file's URL (`src` is accepted too)"]],
    // An empty tablist is a broken widget, not an empty one: a screen reader
    // announces a tab list with no tabs in it.
    tabs: [["items", "a non-empty array of { label, children }"]],
};

/**
 * Fields the element renders without, but should not: reported as WARNINGS
 * (the page renders), with the same code, so one repair loop handles both.
 */
const RECOMMENDED_FIELDS = {
    model: [["alt", "a text description of what the model shows — its accessible name"]],
};

export const DESIGN_OP_NAMES = [
    "animation", "arrange", "background", "blast", "card-style", "filter", "gradient",
    "layout", "link-style", "margin", "navStyle", "shadow", "slayout",
    "span", "transform",
];

/** What an `arrange` node can switch its target to inside its range. */
const ARRANGE_MODES = ["row", "column", "expand", "collapse"];

/**
 * Every top-level key a design node reads.
 *
 * Both forms read `op`, `target`, `range`, and — from the loop that runs
 * over every node, not just the expanded ones — `style` and `duration`.
 * Anything else on the object form is ignored in silence, which is
 * precisely how the README's `colors: [...]` survived.
 *
 * The bare-string form reads four more, because its expansion lifts them
 * INTO the op it substitutes: that is how
 * `{ op: "gradient", gradient: "linear-gradient(…)" }` customises the
 * default, and it is documented, so the two forms cannot share one list.
 *
 * Assembled by reading every `customOptions[i].x` and `protoOptions[i].x`
 * in designer.js, then swept against the e2e fixtures — which is how
 * `style` and `duration` were caught. Guessing this list produces false
 * positives on working pages, and `preview` refuses an invalid pair.
 */
const DESIGN_FIELDS = ["op", "target", "range", "style", "duration"];
// `direction` too: designer.js reads `node.direction === "radial"` off every
// node and substitutes a radial gradient, which the shorthand then lifts into
// its op — so `{ op: "gradient", direction: "radial" }` works, and was being
// reported as an unknown parameter.
const BARE_DESIGN_FIELDS = [
    ...DESIGN_FIELDS, "filter", "gradient", "color", "width", "direction",
];

// Which op parameter a shorthand's top-level key is lifted into, per op —
// read off the expansion in designer.js. `filter` and `gradient` are lifted
// into whatever op the shorthand names (only the op that reads them uses
// them); `color` and `width` into `blast` alone. A lifted key the op does not
// read is dropped, which is reported rather than accepted in silence.
const BARE_LIFTS = { filter: "filter", gradient: "gradient", color: "color", width: "width", direction: "gradient" };
const bareLiftReaches = (op, key) =>
    (key === "color" || key === "width") ? op === "blast"
        : !!(DESIGN_OP_PARAMS[op] && DESIGN_OP_PARAMS[op].params[BARE_LIFTS[key]]);

/** Node families, told apart exactly the way the runtime tells them apart. */
const familyOf = (node) => {
    if (!node || typeof node !== "object") return "invalid";
    const op = node.op;
    if (typeof op === "string") {
        if (op === "morph") return "morph";
        if (op === "agent-surface") return "agent-surface";
        // Checked BEFORE falling through to raster. A bare-string design
        // op is not a raster op, and reporting it as an unknown one was a
        // false positive on documented usage: `{ op: "gradient" }` is on
        // the gradient page, renders the default gradient, and validated
        // as UNKNOWN_OP suggesting a raster op that would not do it.
        if (BARE_DESIGN_OPS.includes(op)) return "design";
        return "raster";
    }
    if (op && typeof op === "object" && typeof op.name === "string") return "design";
    return "invalid";
};

/** A param's `limit` (raster-ops.js REGISTRY) in words, e.g. "1 to 24, a whole number". */
const limitText = (l) => {
    if (l.hex) return l.hex > 1 ? `an array of ${l.hex} "#rrggbb" colours` : 'a "#rrggbb" colour';
    if (l.not !== undefined) return `any number except ${l.not}`;
    const low = l.above !== undefined ? `above ${l.above}` : l.min !== undefined ? `${l.min}` : null;
    const high = l.below !== undefined ? `below ${l.below}` : l.max !== undefined ? `${l.max}` : null;
    const range = low && high ? (l.below === undefined && l.above === undefined ? `${low} to ${high}`
        : `${l.above === undefined ? `from ${low}` : low} and ${l.below === undefined ? `up to ${high}` : high}`)
        : low ? (l.above === undefined ? `${low} or more` : low) : `${high} or less`;
    return range + (l.whole ? ", a whole number" : "");
};

/** Whether `value` is in the range the op works in. */
const withinLimit = (l, value) => {
    if (l.hex) {
        const list = l.hex > 1 ? value : [value];
        return Array.isArray(list) && list.length >= l.hex &&
            list.slice(0, l.hex).every((c) => typeof c === "string" && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c));
    }
    const n = typeof value === "string" && value.trim() ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) && n !== l.not &&
        !(n < l.min) && !(n <= l.above) && !(n > l.max) && !(n >= l.below) &&
        (!l.whole || Number.isInteger(n));
};

/**
 * Values the effect's own code clamps, replaces or cannot read, and values it
 * takes and then draws badly (`meant`, see raster-ops.js). A warning,
 * because the page still renders, only not as written: `size: 0` on a
 * hexalize draws the default 24, and `ink: "#fff"` draws no known colour. Ops
 * and params without a `limit` (mask, noise, merge, echo, blobs, among others)
 * are not checked. Reaches into the branches of a merge.
 */
function checkRasterLimits(node, path, warn, skip) {
    const params = (REGISTRY[node.op] && REGISTRY[node.op].doc && REGISTRY[node.op].doc.params) || {};
    for (const key in node) {
        const p = params[key], value = node[key];
        if (!p || !p.limit || value == null || (skip && skip(node, key))) continue;
        // A keyframed param is a list of values, each one drawn in its turn.
        const list = Array.isArray(value) && !p.limit.hex ? value : [value];
        const bad = list.find((v) => !withinLimit(p.limit, v));
        if (bad === undefined) continue;
        const n = Number(bad), l = p.limit;
        // Below `above: 0` the code swallows only the 0, and a fraction under
        // `whole` is rounded everywhere but in dither, which steps by it.
        const used = l.meant || n < l.above || (l.whole && !(n < l.min) && !(n > l.max) && node.op === "dither");
        const nearest = l.hex || !Number.isFinite(n) ? null
            : n < l.min ? l.min : n > l.max ? l.max : l.whole && !Number.isInteger(n) ? Math.round(n) : null;
        warn("PARAM_OUT_OF_RANGE", `${path}.${key}`, value,
            nearest !== null ? [`${key}: ${nearest}`] : [`${key}: ${JSON.stringify(p.default)}`], [limitText(l)],
            l.hex ? `"${node.op}" reads only ${limitText(l)} here, so this one is not the colour it draws.`
                : used ? `${JSON.stringify(bad)} is outside the range "${node.op}" is made for (${limitText(l)}), so the effect may break or overshoot.`
                    : `the code of "${node.op}" does not use ${JSON.stringify(bad)} as written, so the page will not show what this says.`);
    }
    for (const branch of node.op === "merge" ? ["a", "b"] : []) {
        if (Array.isArray(node[branch])) node[branch].forEach((n, i) => {
            if (n && typeof n === "object") checkRasterLimits(n, `${path}.${branch}[${i}]`, warn, skip);
        });
    }
}

/**
 * The keys INSIDE a design node's `op` (and the shorthand's lifted top-level
 * keys), against lib/design-ops.js. Everything here is a WARNING: the page
 * renders either way, and 1.2.7 established that refusing a page that
 * renders is the costlier mistake. But it no longer renders "as written" in
 * silence — `{ name: "shadow", colours: [...] }` used to validate clean and
 * paint a grey shadow.
 *
 *   UNKNOWN_OP_PARAM  a key no code reads for this op; did-you-mean from the
 *                     op's own parameters first, then any design op's (a key
 *                     that belongs to a DIFFERENT op is the likelier mistake).
 *   PARAM_INERT       a key that is read and provably changes nothing.
 *   BAD_PARAM_VALUE   a value the reading code cannot use.
 */
function checkDesignParams(node, name, bare, path, warn) {
    const spec = DESIGN_OP_PARAMS[name];
    if (!spec) return;                       // unknown op: reported already
    const known = Object.keys(spec.params);
    const everyParam = [...new Set(Object.values(DESIGN_OP_PARAMS).flatMap((s) => Object.keys(s.params)))];

    const checkValue = (key, value, at) => {
        const p = spec.params[key];
        if (!p) return;
        if (p.inert) {
            warn("PARAM_INERT", at, key, [], [p.summary], `"${name}" reads "${key}" but it has no effect: ${p.inert}.`);
            return;
        }
        // arrange's mode is an ERROR (BAD_FIELD) already; one report is enough.
        if (name === "arrange" && key === "mode") return;
        const shape = shapeFor(p.unit);
        if (shape && value !== undefined && shape.bad(value)) {
            warn("BAD_PARAM_VALUE", at, value, shape.fix(value), [shape.want]);
        }
    };

    if (!bare) {
        for (const key in node.op) {
            if (key === "name") continue;
            const at = `${path}.op.${key}`;
            if (!known.includes(key)) {
                const own = suggest(key, known);
                const other = suggest(key, everyParam).filter((k) => !own.includes(k));
                warn("UNKNOWN_OP_PARAM", at, key, [...own, ...other].slice(0, 3),
                    known.length ? known : ["(this op reads no options)"],
                    `${didYouMean(key, known, `"${name}" option`)}${spec.readIn.length ? ` Read in ${spec.readIn.join("; ")}.` : ""}`);
                continue;
            }
            checkValue(key, node.op[key], at);
        }
    } else {
        // The shorthand: its documented top-level keys are lifted into the op.
        for (const key of Object.keys(BARE_LIFTS)) {
            if (node[key] === undefined) continue;
            const at = `${path}.${key}`;
            if (!bareLiftReaches(name, key)) {
                warn("PARAM_INERT", at, key, [], [`"${key}" is lifted into ${key === "color" || key === "width" ? "blast" : BARE_LIFTS[key]} only`],
                    `"${key}" on a "${name}" shorthand is dropped: "${name}" does not read it.`);
                continue;
            }
            if (key === "direction") {
                if (node.direction !== "radial") {
                    warn("BAD_PARAM_VALUE", at, node.direction, ['"radial"'], ['"radial" — any other value is ignored']);
                }
                continue;
            }
            checkValue(BARE_LIFTS[key], node[key], at);
        }
    }

    // Top-level `style`/`duration` are read off every design node and USED by
    // transform alone (designer.js picks the preset with `style`).
    if (name === "transform") {
        if (node.style !== undefined && !TRANSFORM_STYLES.includes(node.style)) {
            warn("BAD_PARAM_VALUE", `${path}.style`, node.style,
                suggest(String(node.style), TRANSFORM_STYLES), TRANSFORM_STYLES,
                "an unknown preset falls through to the default motion");
        }
        // Top-level `duration` sets the op's duration (unless `op.duration`
        // is given), so its value is checked like the op's own.
        if (node.duration !== undefined) checkValue("duration", node.duration, `${path}.duration`);
    } else {
        for (const key of ["style", "duration"]) {
            if (node[key] === undefined) continue;
            warn("PARAM_INERT", `${path}.${key}`, key, [], ["used by transform nodes only"],
                `"${key}" is read off every design node but only a transform uses it; on "${name}" it does nothing.`);
        }
    }
}

/**
 * Check an array of nodes against the registry.
 *
 * @param {Array} nodes  the `N` array
 * @param {Array} [elements] the `E` array; when given, `target` and a
 *   morph's `from`/`to` are checked to name ids that actually exist,
 *   which is the other half of the "silent no-op" problem: a correctly
 *   spelled op aimed at an element that is not there does nothing at all.
 */
// Which key actually carries a composite's content.
//
// GROUND TRUTH, DERIVED BY RENDERING, not by reading the source. A static scan
// got this wrong: `mapRow` appears to read `items` because a helper it calls
// does, and that helper's `items` belongs to a different element entirely. So
// each type was rendered with a distinctive payload in `items` and again in
// `children`, and only the slot the output actually followed is recorded here.
// `__tests__/unit/content-slots.test.mjs` re-derives it the same way and fails
// if this table drifts, which is the arrangement Stage 2 established for the
// schema.
//
// ONLY types with positive evidence appear. A type whose content slot could not
// be demonstrated is absent, and absent means silent: reporting a slot that
// might work would stop `preview` rendering a page that renders, which 1.2.7
// established is the costlier direction to be wrong in.
//
// Four types had that evidence and were missing anyway. `stack` was declared in
// the mapper's copy of this table and not in this one, so the two had already
// drifted -- which is what the comment on SPEC_ITEMS below warns about, one
// table over. `dropdown`, `picker` and `radio` read `items` as choices and were
// in neither. The omission was invisible to the drift test because the test
// iterated THIS map, so a type absent from it was a type it never checked; the
// test now iterates the element registry instead.
export const CONTENT_SLOT = {
    cards: "items", nav: "items", sideNav: "items", table: "items", ulist: "items",
    dropdown: "items", picker: "items", radio: "items",
    row: "children", form: "children", stack: "children", wrap: "children",
    product: "children",
    disclosure: "children", tabs: "items", scroller: "children", marquee: "children",
};

// Of the types that read `items`, which read the entries as ELEMENT SPECS
// rather than as data. `ulist` maps every object entry through the mapper;
// `cards`, `nav`, `sideNav` and `table` read theirs as data — nav entries are
// `{title, link}`, table entries are rows — and walking those as elements
// would report every correct page. Pinned against the mapper by a test rather
// than trusted, because a hand-kept table beside a mapper is exactly what
// drifted before 1.2.8.
export const SPEC_ITEMS = new Set(["ulist"]);

// Types whose mapper maps `children` entry by entry through
// ElementMapper.mapType, where a plain string (or number) renders as a `p` of
// that text. Everywhere else a string child is ignored (or the slot is data),
// and LEGACY_CHILD_STRING still reports it. Pinned by rendering a string child
// on every element type (round2-mapper.test.mjs). A tab's children and the
// page's own top-level list take strings too.
export const STRING_CHILD_TYPES = new Set([
    ...Object.keys(CONTENT_SLOT).filter((t) => CONTENT_SLOT[t] === "children"),
    "simple",
]);

// Of the types that read `items` but NOT as flat element specs, what an entry
// may be. Measured by rendering every shape against every type rather than read
// off the mappers, because the mappers disagree: `table` takes an element spec,
// `cards` takes one only inside a nested array, and `nav` takes neither.
//
// This guards the expensive kind of failure rather than the cheap one. An entry
// carrying `type` IS a well-formed element spec, so nothing here is a typo and
// near-miss detection cannot reach it: `cards` renders an empty card, `nav`
// drops the entry, both pages render, and the content is simply gone. That is
// the "validates and is wrong" case, and it is the one shape a generator
// reaches for first, because every other slot in the format takes element
// specs.
//
// `keys` are the fields that prove an entry was MEANT as data. A report fires
// only when none of them is present -- i.e. only when the entry cannot render
// anything at all -- because a false report does not annotate the page, it
// prevents it.
export const ITEM_SHAPE = {
    cards: {
        nest: true, keys: ["title", "link", "img"],
        valid: 'a data object -- { title, link, img } -- or an ARRAY of element specs, which renders as one card containing them',
    },
    nav: {
        nest: false, keys: ["title", "link"],
        valid: '{ title, link }, or a plain string',
    },
    sideNav: {
        nest: false, keys: ["title", "link"],
        valid: '{ title, link }, or a plain string',
    },
    dropdown: { nest: false, keys: [], valid: 'a plain string, or a [value, text] pair' },
    picker:   { nest: false, keys: [], valid: 'a plain string, or a [value, text] pair' },
    radio:    { nest: false, keys: [], valid: 'a plain string' },
    // A tab is { label, children }. An element spec written straight into
    // `items` renders as an empty "Tab n" — so the repair hands back the spec
    // wrapped as that tab's content, labelled with its own text when it has
    // some. `fix` is used instead of the {title, link} suggestion below.
    tabs: {
        nest: false, keys: ["label", "title", "children"],
        valid: '{ label, children: [element specs] }, or a plain string (a tab with no content yet)',
        fix: (entry, text) => ({ label: text === undefined ? "…" : text, children: [entry] }),
    },
};

// `options.defaults`: the page defaults the pair will be rendered with
// (`new Des().defaults(...)`). Optional; see lib/page-defaults.js.
export function validateNodes(nodes, elements, defs, options) {
    const errors = [];
    // Findings that describe a page which will render, but not as written.
    // They are kept apart from `errors` so `ok` keeps meaning "this will
    // render", and a caller that only knows about errors is unaffected.
    const warnings = [];
    const push = (code, path, got, suggestions, valid) => {
        errors.push({
            code, path, got,
            suggestions: suggestions || [],
            valid: valid || [],
        });
    };
    const warn = (code, path, got, suggestions, valid, detail) => {
        warnings.push({
            code, path, got,
            suggestions: suggestions || [],
            valid: valid || [],
            ...(detail ? { detail } : {}),
        });
    };

    if (!Array.isArray(nodes)) {
        push("BAD_NODES", "nodes", nodes, [], ["an array of node objects"]);
        return { ok: false, errors, warnings };
    }

    // Ids declared by E, including children, since `target` may name any
    // of them. Absent E, id checking is skipped rather than guessed at.
    // Every spec-shaped slot counts (lib/spec-walk.js): children, a card's
    // nested specs, a list's spec items, a tab's content, a disclosure's
    // summary, a nav's actions and brand. Walking `children` alone reported
    // a node aimed at an element inside a card or a list UNKNOWN_TARGET,
    // though the element rendered with its id and the node applied.
    const ids = [];
    // Elements of type "copy" build their copies in the DOM, where the
    // shader's limit of 24 does not hold.
    const domCopies = new Set();
    const copiesInDom = (node) => [].concat(node.target || [])
        .some((t) => domCopies.has(String(t).replace(/^#/, "")));
    const walk = (list) => {
        if (!Array.isArray(list)) return;
        for (const el of list) {
            if (!el || typeof el !== "object" || Array.isArray(el)) continue;
            if (typeof el.id === "string") ids.push(el.id);
            if (el.type === "copy" && typeof el.id === "string") domCopies.add(el.id);
            walk(nestedSpecs(el).map((n) => n.spec));
        }
    };
    if (elements !== undefined) walk(elements);
    const idsKnown = elements !== undefined;

    const checkTargets = (value, path) => {
        if (value === undefined) return;
        const list = Array.isArray(value) ? value : [value];
        list.forEach((t, i) => {
            const at = Array.isArray(value) ? `${path}[${i}]` : path;
            if (typeof t !== "string") {
                push("BAD_TARGET", at, t, [], ["an element id"]);
                return;
            }
            // An id may be written bare ("home") or in selector form
            // ("#home"). Both are accepted here because both are accepted
            // by the runtime — `bareId` in morph-node.js reduces them to
            // one key before anything is resolved. The two must agree: for
            // a while this check tolerated "#home" while the runtime did
            // not, so the validator passed a node that silently never
            // morphed, which is the exact failure it exists to prevent.
            const bare = t.startsWith("#") ? t.slice(1) : t;
            if (idsKnown && !ids.includes(bare)) {
                push("UNKNOWN_TARGET", at, t, suggest(bare, ids), ids);
            }
        });
    };

    // ── the E array ─────────────────────────────────────────────────
    //
    // Checked here because half the pair was previously unvalidated: an
    // element whose `type` names nothing is not a silent no-op but a THROW
    // from the mapper at render time, which reaches a generator as a stack
    // trace rather than as a report it can repair from.
    // Tier 3: a reference with no definition. Reported here as well as
    // refused at render, because a report is repairable in one turn and a
    // throw is not — the Stage 3 contract applied to the newest way of being
    // wrong. `defs` is optional: without it references are left alone rather
    // than all reported missing, since a caller may validate a page before
    // deciding what to share.
    if (defs && typeof defs === "object" && Array.isArray(elements)) {
        const defined = Object.keys(defs);
        for (const { name, path } of collectRefs(elements)) {
            if (!Object.prototype.hasOwnProperty.call(defs, name)) {
                push("DANGLING_REF", path, name, suggest(name, defined), defined);
            }
        }
    }

    // Walk the RESOLVED tree when definitions are available. A reference
    // with keys beside it is a real element once merged, and only the merged
    // form can be checked: `{ $ref: "nav", itms: [] }` is a typo in an
    // override, and validating the unexpanded reference would miss it —
    // a silent no-op inside the mechanism built to remove silent no-ops.
    let toWalk = (defs && typeof defs === "object" && Array.isArray(elements))
        ? resolveRefs(elements, defs)
        : elements;

    // Commerce order. A `product` looks for the page's `store` the moment
    // it is attached; Des attaches in array order, so a product rendered
    // before the store stays empty, and the only report is a console error
    // in the browser. Found by building a product page with the store at the
    // end, where it looked tidy.
    if (Array.isArray(toWalk)) {
        let storeAt = null;
        const products = [];
        const visit = (list, base) => {
            if (!Array.isArray(list)) return;
            list.forEach((el, i) => {
                if (!el || typeof el !== "object") return;
                const p = `${base}[${i}]`;
                if (el.type === "store" && storeAt === null) storeAt = p;
                if (el.type === "product") products.push({ p, before: storeAt === null });
                visit(el.children, `${p}.children`);
            });
        };
        visit(toWalk, "elements");
        if (products.length && storeAt === null) {
            warn("NO_STORE", products[0].p, "product", ["{ type: \"store\", domain: \"https://your-shop.example\" }"],
                ["a store element placed before the first product"]);
        } else {
            for (const { p } of products.filter((x) => x.before)) {
                warn("STORE_AFTER_PRODUCT", p, "product", [`move ${storeAt} before this product`],
                    ["the store element first: a product finds its store when it is attached"]);
            }
        }
    }

    // An alias and its canonical name both present, disagreeing: one of them
    // is going to be ignored. The author hears it here rather than finding it
    // in the page.
    for (const c of aliasConflicts(Array.isArray(elements) ? elements : [])) {
        push("CONFLICTING_ALIAS", c.path, c.alias, [c.canonical],
            [`"${c.alias}" is accepted as "${c.canonical}"; give one of them, not both`]);
    }

    // Walk the normalised tree, so `{type:"img", src:"..."}` is checked as the
    // element it actually becomes rather than reported as an unknown parameter.
    if (Array.isArray(toWalk)) toWalk = normalizeSpec(toWalk);

    // Page defaults (`new Des().defaults({...})`), filled in exactly as Des
    // fills them, so the elements checked are the elements that render: a
    // default only lands where the type takes it, which is why it can never
    // be the cause of a PARAM_NOT_ON_TYPE here.
    const pageDefaults = options && typeof options === "object" ? options.defaults : undefined;
    for (const f of checkPageDefaults(pageDefaults)) warnings.push(f);
    if (Array.isArray(toWalk)) toWalk = applyPageDefaults(toWalk, pageDefaults);

    if (idsKnown) {
        // `textOk`: the list is one the mapper maps entry by entry, where a
        // plain string renders as a paragraph of that text (the page's own
        // list, the children of STRING_CHILD_TYPES, a tab's children).
        const walkEls = (list, at, textOk = false) => {
            if (!Array.isArray(list)) return;
            list.forEach((el, i) => {
                const p = `${at}[${i}]`;
                if (textOk && (typeof el === "string" || (typeof el === "number" && Number.isFinite(el)))) return;
                if (!el || typeof el !== "object" || Array.isArray(el)) {
                    // A bare string where it cannot render is almost always
                    // the pre-S1 way of gesturing at a composite's shape —
                    // `children: ["image","text","link"]` on a cards grid.
                    // The mapper ignores it, which is the silent no-op this
                    // validator exists to remove, so name the working form
                    // rather than emitting a generic shape error.
                    if (typeof el === "string") {
                        push("LEGACY_CHILD_STRING", p, el, [`items: [[{ type: "${el}", ... }]]`],
                            ["an element descriptor, or a composite's `items` for card content"]);
                        return;
                    }
                    push("BAD_ELEMENT", p, el, [], ["{ type: \"<element type>\", ... }"]);
                    return;
                }
                // A reference is not an element and has no `type` by design.
                // Its validity is whether the name resolves, which the
                // DANGLING_REF pass above decides; reporting MISSING_FIELD
                // here rejected every correct `$ref` there is.
                if (isRef(el)) return;

                if (typeof el.type !== "string") {
                    push("MISSING_FIELD", `${p}.type`, el.type, [],
                        ["an element type, e.g. \"h1\", \"wrap\", \"nav\""]);
                } else if (!ELEMENT_TYPES.includes(el.type)) {
                    push("UNKNOWN_ELEMENT_TYPE", `${p}.type`, el.type,
                        suggest(el.type, ELEMENT_TYPES), ELEMENT_TYPES);
                }
                // Fields without which the renderer refuses the element.
                // Validating clean and then throwing at render time is the
                // failure the conformance test exists to rule out.
                const need = REQUIRED_FIELDS[el.type];
                if (need) {
                    for (const [field, what] of need) {
                        const v = el[field];
                        if (v == null || v === "" || (Array.isArray(v) && !v.length)) {
                            push("MISSING_FIELD", `${p}.${field}`, v, [], [what]);
                        }
                    }
                }
                const advised = RECOMMENDED_FIELDS[el.type];
                if (advised) {
                    for (const [field, what] of advised) {
                        const v = el[field];
                        if (v == null || v === "") warn("MISSING_FIELD", `${p}.${field}`, v, [], [what]);
                    }
                }
                // Content declared in the slot this type does not read.
                // `{type:"table", children:[...]}` validated clean and then
                // rendered its placeholders — the exact silent no-op Stage 1
                // removed for `cards`, surviving one slot over. It is not a
                // typo, so near-miss detection cannot reach it.
                const wants = CONTENT_SLOT[el.type];
                if (wants) {
                    // A content slot that is present but not a list. The
                    // mapper tests `Array.isArray(...) && length`, so
                    // `items: {…}` and `items: "x"` fall through to the
                    // placeholders — content declared, content ignored, no
                    // error. Same family as WRONG_CONTENT_SLOT: the key is
                    // right and the value cannot carry anything.
                    const given = el[wants];
                    if (given !== undefined && given !== null && !Array.isArray(given)) {
                        push("BAD_CONTENT_SHAPE", `${p}.${wants}`, given, [],
                            [`an array — "${el.type}" reads \`${wants}\` as a list`]);
                    }
                }
                if (wants) {
                    const other = wants === "items" ? "children" : "items";
                    const filled = (v) => Array.isArray(v) ? v.length > 0 : v != null;
                    // All-strings is the pre-S1 gesture and already gets its own
                    // diagnostic from the walk below; do not report it twice.
                    const allStrings = Array.isArray(el[other])
                        && el[other].every((x) => typeof x === "string");
                    if (filled(el[other]) && !filled(el[wants]) && !allStrings) {
                        push("WRONG_CONTENT_SLOT", `${p}.${other}`, other, [wants],
                            [`"${el.type}" carries its content in \`${wants}\``]);
                    }
                }

                walkEls(el.children, `${p}.children`, STRING_CHILD_TYPES.has(el.type));
                // Element specs held in a tab's `children` and in a
                // disclosure's `summary`: checked like any others.
                if (el.type === "tabs" && Array.isArray(el.items)) {
                    el.items.forEach((tab, k) => {
                        if (isPlainObject(tab)) walkEls(tab.children, `${p}.items[${k}].children`, true);
                        // An array entry is the tab's content itself.
                        else if (Array.isArray(tab)) walkEls(tab, `${p}.items[${k}]`, true);
                    });
                }
                if (el.type === "disclosure" && isPlainObject(el.summary)) {
                    walkEls([el.summary], `${p}.summary`);
                }

                // Phase S3: a misspelled element parameter. `{type:"cards",
                // itms:[…]}` used to validate clean and then render a grid
                // with no items — the silent no-op this validator exists to
                // remove, one level up from the node vocabulary it already
                // checked.
                //
                // Reported ONLY for a near miss of a known parameter name.
                // An unrecognised name with no close match is left alone on
                // purpose: several mappers spread the whole element into
                // their component, so they accept names no static scan can
                // enumerate, and rejecting one would stop `preview` from
                // rendering a page that works. Detection here, full per-type
                // vocabulary from `npx nodality schema <type>`.
                if (typeof el.type === "string") {
                    const vocab = ELEMENT_PARAMS_BY_TYPE[el.type];
                    for (const key in el) {
                        // Known library-wide, but not something THIS type
                        // reads. It is not a typo, so the near-miss check
                        // below never fires; it simply does nothing, which is
                        // how `keySet` on a `table` silently failed to place
                        // it in a grid. A warning, not an error: the page
                        // renders, just not as written.
                        if (vocab && ELEMENT_PARAM_NAMES.includes(key) && !vocab.includes(key)) {
                            warn("PARAM_NOT_ON_TYPE", `${p}.${key}`, key, [],
                                [`run \`npx nodality schema ${el.type}\` for what this type reads`],
                                `"${el.type}" does not read "${key}" — it is accepted and ignored`);
                        }

                        // Advertised by the schema for this type, and known to
                        // do nothing (the conformance baseline). Same failure
                        // as above — accepted, ignored — but the name IS in
                        // the type's vocabulary, so only this list knows.
                        if (KNOWN_INERT.has(`${el.type}.${key}`)) {
                            warn("PARAM_INERT", `${p}.${key}`, key, [],
                                [key === "size" && /^(h[1-6]|p)$/.test(el.type)
                                    ? "the element type sets the scale step; use `tag` for the heading level and `exact` for an exact size"
                                    : `see \`npx nodality schema ${el.type}\`; wrap the element in a \`wrap\` to style or place it`],
                                `"${el.type}" lists "${key}" but ignores it — a known gap, recorded in lib/known-inert.js`);
                        }

                        // A value the parameter cannot use. Checked only where
                        // the source declares a shape, so this grows with the
                        // annotations and never guesses.
                        const shape = shapeFor(ELEMENT_PARAM_UNITS[`${el.type}.${key}`]);
                        if (shape && el[key] !== undefined && shape.bad(el[key])) {
                            const report = shape.level === "error" ? push : warn;
                            report("BAD_PARAM_VALUE", `${p}.${key}`, el[key],
                                shape.fix(el[key]), [shape.want]);
                        }

                        if (ELEMENT_PARAM_NAMES.includes(key)) continue;
                        // Ranked, closest first, capped at three. `suggest`
                        // returns everything within distance 2 in list order,
                        // so `txt` offered ["at","text","tint","top","x"] with
                        // the answer second — five guesses is not a one-turn
                        // repair, which is Stage 3's acceptance test.
                        // Ranked by a transposition-aware score. Plain
                        // Levenshtein calls `ulr`→`url` distance 2, the same
                        // as `ulr`→`mar`, so the alphabetical tiebreak put
                        // the wrong word first. A swapped pair of letters is
                        // the commonest typo there is, so a candidate built
                        // from exactly the same characters ranks ahead of an
                        // equal-distance one that is not.
                        // And a candidate that holds every letter of the typo
                        // in order — the typo DROPPED letters, the next most
                        // common slip — ranks ahead of an equal-distance one
                        // that needs a letter changed: `colr` is `color` short
                        // an o, not `cols` with an s for an r.
                        const sorted = (w) => [...w].sort().join("");
                        const within = (small, big) => { let i = 0; for (const ch of big) if (ch === small[i]) i++; return i === small.length; };
                        const score = (c) => levenshtein(key, c)
                            - (sorted(c) === sorted(key) ? 1.5 : 0)
                            - (c.length > key.length && within(key, c) ? 0.5 : 0)
                            - (c[0] === key[0] ? 0.25 : 0);
                        const near = suggest(key, ELEMENT_PARAM_NAMES)
                            .sort((a, b) => score(a) - score(b)
                                         || a.length - b.length
                                         || a.localeCompare(b))
                            .slice(0, 3);
                        if (!near.length) continue;
                        push("UNKNOWN_ELEMENT_PARAM", `${p}.${key}`, key, near,
                            [`run \`npx nodality schema ${el.type}\` for this type's parameters`]);
                    }
                }

                // Phase S1: a composite's `items` carries either element
                // specs (a card's children) or shorthand data objects. Walk
                // the spec form so a typo inside a card is reported at its
                // real path; leave the shorthand alone, since it is data for
                // the emitted template rather than elements to validate.
                //
                // Checked here rather than in a per-type table because
                // `items` means the same thing wherever a composite accepts
                // it, and a table would drift from the mapper the way the
                // op registry did before 1.2.8.
                if (Array.isArray(el.items) && el.type !== "tabs") {
                    el.items.forEach((entry, k) => {
                        if (Array.isArray(entry)) walkEls(entry, `${p}.items[${k}]`);
                    });
                }

                // Phase S7: an object entry with no `type`, in a slot whose
                // entries ARE elements. `{type:"ulist", items:[{text:"Fast"}]}`
                // validated clean and then threw from deep in the mapper —
                // `Unknown element type "undefined"` — which is the Stage 3
                // contract exactly inverted: validate-then-render handed the
                // agent a stack trace in the one place the tool exists to
                // prevent it.
                //
                // Tier 7 measured what that cost. The throw names every valid
                // type and not one word about WHICH entry, so it is the same
                // string for every fault of this shape on any page; the weaker
                // of the two models repaired none of them and returned a
                // byte-identical spec. The suggestion below therefore hands
                // back the replacement rather than describing it.
                //
                // A string entry is the shorthand and stays valid.
                if (SPEC_ITEMS.has(el.type) && Array.isArray(el.items)) {
                    el.items.forEach((entry, k) => {
                        const at = `${p}.items[${k}]`;
                        if (typeof entry === "string" || typeof entry === "number") return;
                        if (Array.isArray(entry)) return;
                        if (!entry || typeof entry !== "object") {
                            push("BAD_ELEMENT", at, entry, [],
                                ["a string, or { type: \"<element type>\", ... }"]);
                            return;
                        }
                        if (isRef(entry)) return;
                        if (typeof entry.type !== "string") {
                            const text = ["text", "title", "label"]
                                .map((k2) => entry[k2]).find((v) => typeof v === "string");
                            push("MISSING_FIELD", `${at}.type`, entry.type,
                                text === undefined ? []
                                    : [JSON.stringify(text),
                                       `{ "type": "p", "text": ${JSON.stringify(text)} }`],
                                [`"${el.type}" reads each item as an element; a plain string is the shorthand`]);
                        } else if (!ELEMENT_TYPES.includes(entry.type)) {
                            push("UNKNOWN_ELEMENT_TYPE", `${at}.type`, entry.type,
                                suggest(entry.type, ELEMENT_TYPES), ELEMENT_TYPES);
                        }
                    });
                }

                // Phase S8: an entry in the wrong SHAPE for a type that reads
                // `items` as something other than element specs. The sibling
                // check above walks entries that ARE specs; this one reports
                // entries that are specs where a spec renders nothing.
                //
                // Fires only when the entry carries none of the fields the type
                // reads, so an entry meant as data is never reported, and a
                // `$ref` -- resolved later -- is left alone. The suggestion
                // hands back the replacement rather than describing it, which
                // 8.7.4 measured as the difference between a report a model can
                // act on and one it cannot.
                const shape = ITEM_SHAPE[el.type];
                if (shape && Array.isArray(el.items)) {
                    el.items.forEach((entry, k) => {
                        const at = `${p}.items[${k}]`;
                        if (entry === null || typeof entry !== "object") return;
                        if (Array.isArray(entry)) return;   // nested spec, or a [value, text] pair
                        if (isRef(entry)) return;
                        if (shape.keys.some((key) => entry[key] !== undefined)) return;

                        const text = ["text", "title", "label"]
                            .map((key) => entry[key]).find((v) => typeof v === "string");
                        const suggestions = [];
                        if (typeof shape.fix === "function") {
                            suggestions.push(JSON.stringify(shape.fix(entry, text)));
                        } else if (shape.nest && typeof entry.type === "string") {
                            suggestions.push(JSON.stringify([entry]));
                        } else if (shape.keys.length) {
                            suggestions.push(JSON.stringify({
                                title: text === undefined ? "..." : text,
                                link: entry.url || entry.link || "#",
                            }));
                        } else if (text !== undefined) {
                            suggestions.push(JSON.stringify(text));
                        }
                        push("WRONG_ITEM_SHAPE", at, entry, suggestions, [shape.valid]);
                    });
                }
            });
        };
        walkEls(toWalk, "elements", true);
    }

    nodes.forEach((node, i) => {
        const path = `nodes[${i}]`;
        const family = familyOf(node);

        if (family === "invalid") {
            push("BAD_NODE", path, node, [],
                ["{ op: \"<raster op>\" }", "{ op: { name: \"<design op>\" } }",
                 "{ op: \"morph\", from, to }"]);
            return;
        }

        checkTargets(node.target, `${path}.target`);

        if (family === "design") {
            // Was `return` — "design nodes carry their own vocabulary", which
            // was true and yet left the whole family unchecked. The cost was
            // paid in the reference: a design option written in the wrong
            // place is not a no-op with a warning, it is a no-op in silence,
            // and the gradient one made the target INVISIBLE. Checked here at
            // the two levels the runtime actually reads.
            const bare = typeof node.op === "string";
            const name = bare ? node.op : node.op.name;

            if (!bare && !DESIGN_OP_NAMES.includes(name)) {
                push("UNKNOWN_DESIGN_OP", `${path}.op.name`, name,
                    suggest(name, DESIGN_OP_NAMES), DESIGN_OP_NAMES);
            }

            // Top-level keys. The object form reads three; the bare-string
            // form reads four more because its expansion lifts them into the
            // op it substitutes.
            const allowed = bare ? BARE_DESIGN_FIELDS : DESIGN_FIELDS;
            for (const key in node) {
                if (allowed.includes(key)) continue;
                // A near miss of a real top-level field is a typo and gets
                // the usual suggestion. Anything else, on the object form,
                // is almost always an option written one level too high —
                // design options live INSIDE `op` — so say where it goes
                // rather than only listing what may sit out here. That is
                // the whole of the README's `colors` mistake.
                const near = suggest(key, allowed);
                const hint = near.length || bare ? near : [`op.${key}`];
                push("UNKNOWN_PARAM", `${path}.${key}`, key, hint, allowed);
            }

            // A gradient with nothing to paint. `op.gradient` is the CSS
            // string and `op.direction: "radial"` substitutes a built-in
            // one; with neither, the node names an effect that cannot
            // happen. It renders as nothing since 1.2.7 and rendered as an
            // invisible element before that, so it is worth a report either
            // way. The bare-string form is exempt: its whole purpose is to
            // take the default.
            if (!bare && name === "gradient" &&
                node.op.gradient === undefined && node.op.direction === undefined) {
                push("MISSING_FIELD", `${path}.op.gradient`, undefined, [],
                    ["a CSS gradient, e.g. \"linear-gradient(#1d6fe0, #7fd1ff)\"",
                     "or direction: \"radial\" to take the built-in one"]);
            }

            // An `arrange` node does nothing without a target and a range, and
            // a mode outside the two it knows would be dropped in silence.
            if (!bare && name === "arrange") {
                const mode = node.op.mode;
                if (mode !== undefined && !ARRANGE_MODES.includes(mode)) {
                    push("BAD_FIELD", `${path}.op.mode`, mode,
                        suggest(String(mode), ARRANGE_MODES), ARRANGE_MODES);
                }
                const r = node.range;
                const num = (x) => (typeof x === "number" ? x : parseInt(x, 10));
                const rangeOk = Array.isArray(r) && r.length === 2 &&
                    r.every((x) => Number.isFinite(num(x))) && num(r[0]) >= 0 && num(r[0]) <= num(r[1]);
                if (!rangeOk) {
                    push("BAD_FIELD", `${path}.range`, r, [],
                        ["[lo, hi] viewport widths in CSS px, 0 <= lo <= hi"]);
                }
                if (!Array.isArray(node.target) || node.target.length === 0) {
                    push("MISSING_FIELD", `${path}.target`, node.target, [],
                        ["the id of the row, cards or nav it switches"]);
                }
            }

            checkDesignParams(node, name, bare, path, warn);
            return;
        }

        if (family === "agent-surface") {
            // The ids this node names must exist, for the usual reason:
            // a surface that silently exposes nothing is the agentic
            // form of the silent no-op, and an agent has no way to see
            // that the tool it expected was never registered.
            const formIds = [];
            const productIds = [];
            const walkForms = (list) => {
                if (!Array.isArray(list)) return;
                for (const el of list) {
                    if (!el || typeof el !== "object") continue;
                    if (el.type === "form" && typeof el.id === "string") formIds.push(el.id);
                    if (el.type === "product" && typeof el.id === "string") productIds.push(el.id.replace(/^#/, ""));
                    walkForms(el.children);
                }
            };
            if (idsKnown) walkForms(elements);

            if (node.name !== undefined && typeof node.name !== "string") {
                push("BAD_FIELD", `${path}.name`, node.name, [],
                    ["a string used to prefix every derived tool name"]);
            }

            for (const key of ["forms", "exclude", "products"]) {
                if (node[key] === undefined) continue;
                if (!Array.isArray(node[key])) {
                    push("BAD_FIELD", `${path}.${key}`, node[key], [], ["an array of ids"]);
                    continue;
                }
                node[key].forEach((v, k) => {
                    const at = `${path}.${key}[${k}]`;
                    if (typeof v !== "string") {
                        push("BAD_TARGET", at, v, [], ["an element id"]);
                        return;
                    }
                    const bare = v.startsWith("#") ? v.slice(1) : v;
                    if (key === "forms") {
                        // Checked against FORMS, not against every id: a
                        // node naming a heading would otherwise pass here
                        // and derive no tool at all.
                        if (idsKnown && !formIds.includes(bare)) {
                            push("UNKNOWN_FORM", at, v, suggest(bare, formIds), formIds);
                        }
                    } else if (key === "products") {
                        if (idsKnown && !productIds.includes(bare)) {
                            push("UNKNOWN_PRODUCT", at, v, suggest(bare, productIds), productIds);
                        }
                    } else if (idsKnown && !ids.includes(bare)) {
                        push("UNKNOWN_STATE", at, v, suggest(bare, ids), ids);
                    }
                });
            }

            // A surface with no graph and no forms still derives
            // `read_view`, which is legitimate — a page can be worth
            // reading and nothing else. Reported so that a node written
            // in the expectation of more says so.
            const hasChain = nodes.some((n) => n && n.op === "morph");
            const hasForms = Array.isArray(node.forms) && node.forms.length > 0;
            const hasProducts = Array.isArray(node.products) && node.products.length > 0;
            if (!hasChain && !hasForms && !hasProducts) {
                push("EMPTY_SURFACE", path, node, [],
                    ["add a { op: \"morph\" } node, or name a form in `forms`"]);
            }

            for (const key in node) {
                if (AGENT_SURFACE_FIELDS.includes(key)) continue;
                push("UNKNOWN_PARAM", `${path}.${key}`, key,
                    suggest(key, AGENT_SURFACE_FIELDS), AGENT_SURFACE_FIELDS);
            }
            return;
        }

        if (family === "morph") {
            // `from` and `to` are what make a hop; without them it is
            // inert. Factored out because a chain edge has exactly the
            // same two ends as a single-hop node, and the diagnostics
            // should not differ by where the edge was written.
            const checkEnds = (o, at) => {
                if (typeof o.from !== "string") {
                    push("MISSING_FIELD", `${at}.from`, o.from, [],
                        ["the id of the element that morphs"]);
                } else {
                    checkTargets(o.from, `${at}.from`);
                }
                if (o.to === undefined) {
                    push("MISSING_FIELD", `${at}.to`, undefined, [],
                        ["[\"id\", ...]", "{ \"Link label\": \"id\" }"]);
                } else if (Array.isArray(o.to)) {
                    checkTargets(o.to, `${at}.to`);
                } else if (o.to && typeof o.to === "object") {
                    for (const label in o.to) {
                        checkTargets(o.to[label], `${at}.to.${label}`);
                    }
                } else {
                    push("BAD_FIELD", `${at}.to`, o.to, [],
                        ["an array of ids, or a map of link label to id"]);
                }
            };

            // The settings, which are hoisted defaults on the node and
            // overrides on an edge, so both are checked the same way.
            // `back` and `live` are compared against `false`/`true` by
            // identity in the runtime, which makes a STRING the dangerous
            // mistake: `live: "true"` is not `=== true`, so the live
            // backend silently stays off and the page still works, on the
            // other backend, looking as though the flag took.
            const checkOpts = (o, at) => {
                if (o.duration !== undefined &&
                    (typeof o.duration !== "number" || !(o.duration > 0))) {
                    push("BAD_VALUE", `${at}.duration`, o.duration, [],
                        ["a positive number of milliseconds"]);
                }
                if (o.effect !== undefined &&
                    typeof o.effect !== "string" && !Array.isArray(o.effect)) {
                    push("BAD_FIELD", `${at}.effect`, o.effect, [],
                        ["a preset name, or an inline array of raster nodes"]);
                } else if (typeof o.effect === "string" &&
                           !presetNames().includes(o.effect)) {
                    // A preset that does not exist resolves to an EMPTY chain
                    // and the transition runs with no effect at all: it
                    // validates, renders, and does nothing. That is the silent
                    // omission this validator exists to remove, and it sat
                    // inside the validator's own blind spot until 1.2.3.
                    push("UNKNOWN_EFFECT", `${at}.effect`, o.effect,
                        suggest(o.effect, presetNames()), presetNames());
                }
                for (const flag of ["back", "live"]) {
                    if (o[flag] !== undefined && typeof o[flag] !== "boolean") {
                        push("BAD_VALUE", `${at}.${flag}`, o[flag], [],
                            ["true", "false"]);
                    }
                }
                if (o.fade !== undefined && typeof o.fade !== "string") {
                    push("BAD_FIELD", `${at}.fade`, o.fade, [],
                        ["a fade mode, as a string"]);
                }
            };

            // A node is either one hop or a chain, and the runtime decides
            // by looking at `chain` FIRST: `normalizeEdges` takes a
            // non-empty chain and never reads node-level `from`/`to`. The
            // check mirrors that order, so what passes here is what runs.
            const chained = Array.isArray(node.chain) && node.chain.length > 0;

            if (node.chain !== undefined && !Array.isArray(node.chain)) {
                push("BAD_FIELD", `${path}.chain`, node.chain, [],
                    ["an array of edges: [{ from, to }, ...]"]);
            } else if (Array.isArray(node.chain) && !node.chain.length) {
                // The runtime does not reject this — it falls back to the
                // single-hop fields — but it is never what was meant.
                push("BAD_VALUE", `${path}.chain`, node.chain, [],
                    ["at least one edge, or no `chain` key at all"]);
            }

            checkOpts(node, path);

            if (chained) {
                // `from`/`to` written BESIDE a chain are dead, not merged.
                // Worth reporting precisely because the page still works,
                // using the chain, so the ignored pair looks as though it
                // took effect.
                for (const key of ["from", "to"]) {
                    if (node[key] !== undefined) {
                        push("IGNORED_FIELD", `${path}.${key}`, node[key], [],
                            ["remove it, or drop `chain` and keep the single hop"]);
                    }
                }
                node.chain.forEach((edge, j) => {
                    const at = `${path}.chain[${j}]`;
                    if (!edge || typeof edge !== "object" || Array.isArray(edge)) {
                        push("BAD_FIELD", at, edge, [], ["{ from, to }"]);
                        return;
                    }
                    checkEnds(edge, at);
                    checkOpts(edge, at);
                    for (const key in edge) {
                        if (EDGE_FIELDS.includes(key)) continue;
                        push("UNKNOWN_PARAM", `${at}.${key}`, key,
                            suggest(key, EDGE_FIELDS), EDGE_FIELDS);
                    }
                });
            } else {
                checkEnds(node, path);
            }

            // Unknown keys, checked here for the same reason they are
            // checked on a raster node: a morph silently ignores what it
            // does not recognise, so `duraton: 900` produces a transition
            // that runs at the default speed and reports nothing. Found by
            // driving the published server end to end, which is precisely
            // the mistake an agent makes.
            for (const key in node) {
                if (MORPH_FIELDS.includes(key)) continue;
                push("UNKNOWN_PARAM", `${path}.${key}`, key,
                    suggest(key, MORPH_FIELDS), MORPH_FIELDS);
            }
            return;
        }

        // ── raster nodes ────────────────────────────────────────────
        const def = REGISTRY[node.op];
        if (!def) {
            const guesses = suggest(node.op, RASTER_OP_NAMES);
            push("UNKNOWN_OP", `${path}.op`, node.op, guesses, RASTER_OP_NAMES);

            // Parameters cannot be judged without a definition — but where the
            // op is a near miss, they can be judged against the op that was
            // MEANT, and reported as provisional. Without this a node with a
            // misspelled op AND a misspelled parameter takes two round-trips:
            // the op error hides the parameter error until it is fixed. The
            // `assuming` field says which definition the check used, so a
            // consumer can tell a certain finding from a conditional one.
            const meant = guesses.length ? REGISTRY[guesses[0]] : null;
            if (meant) {
                const known = Object.keys((meant.doc && meant.doc.params) || {});
                const shared = Object.keys(FRAMEWORK_DOC);
                for (const key in node) {
                    if (key === "op" || shared.includes(key) || known.includes(key)) continue;
                    errors.push({
                        code: "UNKNOWN_PARAM", path: `${path}.${key}`, got: key,
                        suggestions: suggest(key, known.concat(shared)),
                        valid: known.concat(shared),
                        assuming: guesses[0],
                    });
                }
            }
            return;
        }

        const params = (def.doc && def.doc.params) || {};
        const known = Object.keys(params);
        const shared = Object.keys(FRAMEWORK_DOC);

        for (const key in node) {
            if (key === "op") continue;
            if (shared.includes(key) || known.includes(key)) continue;
            // A parameter that belongs to no op is a typo; one that belongs
            // to a DIFFERENT op is the more interesting mistake, and the
            // suggestion list covers both because it is drawn from this
            // op's vocabulary plus the shared one.
            push("UNKNOWN_PARAM", `${path}.${key}`, key,
                suggest(key, known.concat(shared)), known.concat(shared));
        }

        checkRasterLimits(node, path, warn, (n, key) => n.op === "copy" && key === "count" && copiesInDom(node));

        if (node.by !== undefined && !DRIVER_NAMES.includes(node.by)) {
            push("UNKNOWN_DRIVER", `${path}.by`, node.by,
                suggest(node.by, DRIVER_NAMES), DRIVER_NAMES);
        }
        if (node.ease !== undefined && typeof node.ease === "string" &&
            !EASING_NAMES.includes(node.ease)) {
            push("UNKNOWN_EASING", `${path}.ease`, node.ease,
                suggest(node.ease, EASING_NAMES), EASING_NAMES);
        }
        // The `pointer:` device gate. The runtime fails closed on a name it
        // does not know — the node is dropped on every device — so a typo is
        // provably inert: an error. Read from the gate table itself
        // (raster-ops.js POINTER_GATE_NAMES) plus "any", which the gate
        // treats as "no gate".
        if (node.pointer !== undefined && node.pointer !== null) {
            const gates = [...POINTER_GATE_NAMES, "any"];
            if (!gates.includes(node.pointer)) {
                push("BAD_PARAM_VALUE", `${path}.pointer`, node.pointer,
                    suggest(String(node.pointer), gates), gates);
            }
        }
        if (node.side !== undefined && !["old", "new"].includes(node.side)) {
            push("BAD_VALUE", `${path}.side`, node.side,
                suggest(String(node.side), ["old", "new"]), ["old", "new"]);
        }
    });

    // An op that only colours what an earlier stage produced draws nothing
    // without it: `edges` reads the cell borders a cell op (hexalize) writes.
    // The chain is per target — raster nodes on one element compile into one
    // pass, in array order — so the producer must come earlier on the same
    // target. Declared on the op (`needs`), not listed here.
    const stagesOf = (d) => [].concat((d && d.stage) || []);
    const seen = new Map(); // target key -> stages written so far
    nodes.forEach((node, i) => {
        if (!node || typeof node.op !== "string") return;
        const d = REGISTRY[node.op];
        if (!d) return;
        const key = Array.isArray(node.target) ? node.target.map((t) => String(t).replace(/^#/, "")).sort().join(",") : "";
        const have = seen.get(key) || new Set();
        if (d.needs && !have.has(d.needs)) {
            const producers = RASTER_OP_NAMES.filter((n) => stagesOf(REGISTRY[n]).includes(d.needs));
            warn("INERT_RASTER_OP", `nodes[${i}].op`, node.op, producers, producers,
                `"${node.op}" draws nothing unless a ${d.needs}-stage op (${producers.join(", ")}) comes before it on the same target.`);
        }
        stagesOf(d).forEach((s) => have.add(s));
        seen.set(key, have);
    });

    // Nodes that can never apply under the declared combine rules
    // (lib/op-semantics.js): a later node an earlier one shadows, and ops no
    // renderer code reads. Warnings, because the page still renders.
    for (const f of shadowedNodes(nodes)) {
        warn(f.code, `nodes[${f.index}]`, f.lost, [], [], f.detail);
    }

    return { ok: errors.length === 0, errors, warnings };
}

/**
 * The vocabulary, as data — what an agent needs before writing anything.
 * Assembled from the registry rather than maintained separately, so it
 * cannot drift from what the pipeline actually accepts.
 */
export function describeOps() {
    const ops = RASTER_OP_NAMES.map((name) => {
        const def = REGISTRY[name] || {};
        const doc = def.doc || {};
        const params = doc.params || {};
        return {
            op: name,
            stage: Array.isArray(def.stage) ? def.stage : [def.stage].filter(Boolean),
            summary: doc.summary || "",
            // What must come before it on the same target for it to draw.
            ...(def.needs ? { needs: def.needs } : {}),
            params: Object.keys(params).map((p) => ({
                name: p,
                default: params[p].default,
                unit: params[p].unit,
                ...(params[p].limit ? { limit: limitText(params[p].limit) } : {}),
                structural: !!params[p].structural,
                summary: params[p].summary || "",
            })),
        };
    });
    return {
        ops,
        // The transition presets a morph's `effect` may name. Absent from
        // this reply until 1.2.3, which left an agent to guess them from an
        // example in the tool description.
        presets: presetNames().map((name) => {
            const info = presetInfo(name) || {};
            return { name, summary: info.summary || "", live: info.live };
        }),
        // The vocabulary of E, so both halves of the pair are discoverable
        // from one call rather than only the half that is transformed.
        elementTypes: ELEMENT_TYPES,
        shared: Object.keys(FRAMEWORK_DOC).map((k) => ({
            name: k,
            default: FRAMEWORK_DOC[k].default,
            unit: FRAMEWORK_DOC[k].unit,
            summary: FRAMEWORK_DOC[k].summary || "",
        })),
        drivers: DRIVER_NAMES,
        // Names stay a plain list above for existing readers; this says what
        // each does, including whether anything shows at rest.
        driverDocs: DRIVER_NAMES.map((name) => ({ name, summary: DRIVER_DOCS[name] || "" })),
        easings: EASING_NAMES,
        units: RASTER_UNITS,
        // How the nodes of each op combine: first (later ones ignored),
        // sequence (all apply in order) or inert. See lib/op-semantics.js.
        semantics: OP_SEMANTICS,
        // The design family, which this reply did not describe at all until
        // now: an agent could learn that `shadow` exists and not one option
        // it takes. Same per-param shape as `ops`, from lib/design-ops.js.
        // `inert` params are listed WITH the reason, because they are read
        // and an author will meet them in old pages.
        designOps: DESIGN_OP_NAMES.map((name) => {
            const spec = DESIGN_OP_PARAMS[name] || { summary: "", params: {} };
            return {
                op: name,
                summary: spec.summary,
                shorthand: BARE_DESIGN_OPS.includes(name),
                params: Object.keys(spec.params).map((p) => ({
                    name: p,
                    unit: spec.params[p].unit,
                    summary: spec.params[p].summary,
                    ...(spec.params[p].inert ? { inert: spec.params[p].inert } : {}),
                })),
            };
        }),
        // The top-level keys of a design node, and what the shorthand lifts.
        designFields: Object.keys(DESIGN_NODE_FIELDS).map((k) => ({ name: k, summary: DESIGN_NODE_FIELDS[k] })),
        transformStyles: TRANSFORM_STYLES,
    };
}

export { didYouMean };
