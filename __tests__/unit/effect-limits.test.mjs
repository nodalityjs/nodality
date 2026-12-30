// effect-limits.test.mjs — PARAM_OUT_OF_RANGE, and which op a chain blames.
//
// `size: 0` on a hexalize draws the default 24, `ink: "#fff"` draws a colour
// nobody chose, `count: 40` draws 24 copies: each passed validation and showed
// something else. The limits are the ones the op's own code has (clamps, a
// `|| default` that swallows 0, what hexToRgb can parse), kept in REGISTRY as
// `doc.params.<name>.limit`. A warning, because the page still renders.
//
// The second half needs no browser either: the rules by which the effect check
// leaves ops out, and its two measures on pictures made here.

import { test } from "node:test";
import assert from "node:assert/strict";
import { validateNodes, describeOps } from "../../lib/validate-nodes.js";
import { PRESETS } from "../../lib/raster-presets.js";
import { REGISTRY } from "../../lib/raster-ops.js";
import { attribute, effectMath, finding, leaveOneOut, suggest } from "../../lib/check-effects.js";

const outside = (nodes, elements) => validateNodes(nodes, elements).warnings
	.filter((w) => w.code === "PARAM_OUT_OF_RANGE").map((w) => w.path);

// Where in raster-ops.js each limit comes from: the code that ignores,
// clamps or replaces the value on the left.
const CASES = [
	[{ op: "hexalize", size: 0 }, "size", "node.size || 24"],
	[{ op: "hexalize", lift: 1 }, "lift", "a cell of infinite size"],
	[{ op: "offset", strength: 0 }, "strength", "node.strength || 20"],
	[{ op: "flow", scale: 0.2 }, "scale", "max(scale, 1.0), in device pixels"],
	[{ op: "duotone", colors: ["red", "#ffffff"] }, "colors", "hexToRgb"],
	[{ op: "duotone", colors: ["#ffffff"] }, "colors", "both colours are read"],
	[{ op: "edges", color: "#fff" }, "color", "hexToRgb"],
	[{ op: "halftone", size: 0.5 }, "size", "max(size, 1.0), in device pixels"],
	[{ op: "halftone", amount: [0, 1.4, 0] }, "amount", "clamp(amount, 0.0, 1.0), one value of a keyframed list"],
	[{ op: "dither", levels: 2.5 }, "levels", "whole steps"],
	[{ op: "particles", reach: 9 }, "reach", "Math.min(6, ...)"],
	[{ op: "copy", count: 40 }, "count", "Math.min(24, ...)"],
	[{ op: "stir", resolution: 16 }, "resolution", "Math.max(32, ...)"],
];
for (const [node, key, why] of CASES) {
	test(`${JSON.stringify(node)} is out of range: ${why}`, () => {
		assert.deepEqual(outside([node]), [`nodes[0].${key}`]);
		assert.equal(validateNodes([node]).ok, true, "a warning, not an error");
	});
}

test("the warning says whether the code replaces the value or uses it and breaks", () => {
	const says = (node) => validateNodes([node]).warnings.find((w) => w.code === "PARAM_OUT_OF_RANGE").detail;
	const replaced = /does not use .* as written/, used = /is outside the range .* is made for \(/;
	for (const [node, want] of [
		[{ op: "copy", count: 40 }, replaced],      // Math.min(24, ...)
		[{ op: "hexalize", size: 0 }, replaced],    // node.size || 24
		[{ op: "dither", levels: 0.5 }, replaced],  // max(levels, 1.0)
		[{ op: "dither", levels: 2.5 }, used],      // floor(col * lv + ...) / lv
		[{ op: "hexalize", size: -3 }, used],       // -3 || 24 is -3
		[{ op: "copy", amount: 1.5 }, used],        // the four with no clamp in the shader
		[{ op: "copy", fade: 1.2 }, used],
		[{ op: "stir", sheen: 2 }, used],
		[{ op: "edges", strength: 2 }, used],
		[{ op: "hexalize", lift: -0.2 }, used],
	]) assert.match(says(node), want, JSON.stringify(node));
});

test("a value the shader takes at any size has no upper limit", () => {
	// softness is one end of a smoothstep, radius a splat's width, and of dye
	// only the product is clamped: 1 and 1.5 draw different pictures.
	assert.deepEqual(outside([{ op: "halftone", softness: 1.5 }, { op: "stir", radius: 1.5, dye: 1.5 }]), []);
});

test("a limit is found inside merge branches", () => {
	assert.deepEqual(outside([{ op: "merge", a: [{ op: "halftone", size: 0.2 }], b: [{ op: "merge", a: [{ op: "copy", count: 40 }], b: [] }] }]),
		["nodes[0].a[0].size", "nodes[0].b[0].a[0].count"]);
});

test("a copy ELEMENT may have more than 24 copies: only the shader stops there", () => {
	const node = [{ op: "copy", count: 40, target: ["#c"] }];
	assert.deepEqual(outside(node, [{ type: "copy", id: "c", children: [] }]), []);
	assert.deepEqual(outside(node, [{ type: "h1", id: "c", text: "x" }]), ["nodes[0].count"]);
});

test("every default and every preset is inside the limits", () => {
	for (const [op, def] of Object.entries(REGISTRY)) {
		for (const [name, p] of Object.entries((def.doc && def.doc.params) || {})) {
			if (p.limit) assert.deepEqual(outside([{ op, [name]: p.default }]), [], `${op}.${name}`);
		}
	}
	for (const [name, p] of Object.entries(PRESETS)) assert.deepEqual(outside(p.nodes), [], name);
});

test("large and negative values nothing in the code stops are left alone", () => {
	assert.deepEqual(outside([{ op: "offset", strength: -300 }, { op: "flow", strength: 900, scale: 4000 }, { op: "aberration", amount: -60 },
		{ op: "mask", radius: -5 }, { op: "noise", scale: 0 }, { op: "blobs", count: 0 }]), []);
});

test("list_ops states a limit in words", () => {
	const size = describeOps().ops.find((o) => o.op === "copy").params.find((p) => p.name === "count");
	assert.equal(size.limit, "1 to 24, a whole number");
});

/* ── which ops are left out together ─────────────────────────────────── */

const units = (ops) => leaveOneOut(ops.map((o) => ({ parent: null, masked: null, as: null, ...o }))).map((u) => [u.op, u.drop, u.fields]);

test("a mask is never left out alone, and goes with its last reader", () => {
	assert.deepEqual(units([{ op: "mask", as: "m" }, { op: "halftone", masked: "m" }, { op: "aberration" }]),
		[[1, [0, 1], [0]], [2, [2], []]]);
	assert.deepEqual(units([{ op: "noise", as: "n" }, { op: "halftone", masked: "n" }, { op: "duotone", masked: "n" }]),
		[[1, [1], [0]], [2, [2], [0]]], "one of two readers leaves the field to the other");
});

test("a merge goes with its branches, a branch by itself", () => {
	assert.deepEqual(units([{ op: "merge" }, { op: "flow", parent: 0 }, { op: "duotone", parent: 0 }]),
		[[0, [0, 1, 2], []], [1, [1], []], [2, [2], []]]);
});

/* ── what the report says ────────────────────────────────────────────── */

test("dither is told to move ink and paper only with mono: without it they do nothing", () => {
	const first = (op) => suggest("EFFECT_LOW_CONTRAST", { op: 0, name: op.op }, [op])[0];
	assert.match(first({ op: "dither", mono: true }), /move `ink` and `paper`/);
	assert.match(first({ op: "dither" }), /lower `amount` on op 0/);
	assert.match(first({ op: "halftone" }), /move `ink` and `paper`/);
});

test("when leaving out any op leaves the text as it was, the report says so", () => {
	// Shape 0.075 with the effect and 0.075 without op 1: independent review
	// of 1.7.0, 31/12/2026, finding 8.
	const t = { path: "#t", text: "Relay", fontSize: 16, shape: 0.075 };
	const chain = (without) => ({
		c: { key: "#h", nod: null, ops: [{ op: "flow" }, { op: "edges" }] }, before: new Map([["#t", { contrast: 21 }]]), backend: "live",
		units: two, without: without.map((shape) => new Map([["#t", { shape }]])),
	});
	const two = leaveOneOut([{ op: "flow", parent: null }, { op: "edges", parent: null }]);
	const says = (without) => {
		const f = chain(without), [g] = attribute(f, [t], "shape", () => 0.82);
		return finding("EFFECT_BREAKS_TEXT", "warning", f, g, "shape", "desktop");
	};
	const none = says([0.07, 0.075]);
	assert.match(none.detail, /leaving out any one of them does not help/);
	assert.doesNotMatch(none.detail, /helps most/);
	assert.match(none.suggestions[0], /leave the whole effect out/);
	assert.match(says([0.07, 0.4]).detail, /Leaving out op 1 \(edges\) helps most: 0\.4/);
});

/* ── the two measures ────────────────────────────────────────────────── */

const W = 60, H = 24;
const picture = (at) => {
	const data = new Uint8ClampedArray(W * H * 4);
	for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...at(x, y), 255], (y * W + x) * 4);
	return { width: W, height: H, data };
};
const letter = (x, y) => y > 5 && y < 19 && (x % 12 < 3 || (y > 10 && y < 14 && x % 12 < 8));
const BOX = { x: 0, y: 0, w: W, h: H };
const math = effectMath();
const white = picture(() => [255, 255, 255]), inked = (ink) => picture((x, y) => (letter(x, y) ? ink : [255, 255, 255]));

test("contrast is WCAG's ratio, read from the pixels", () => {
	// #767676 on white is 4.54:1, the WCAG 2 example of just passing.
	assert.equal(math.elementContrast(inked([0x76, 0x76, 0x76]), white, BOX).contrast.toFixed(2), "4.54");
	assert.deepEqual(math.elementContrast(white, white, BOX), { contrast: 1, visible: false });
});

test("recoloured or moved letters keep their shape, sheared ones do not", () => {
	const score = (full) => math.shapeScorer(inked([0, 0, 0]), white, full)(BOX, 16);
	assert.ok(score(inked([180, 40, 40])) > 0.99);
	assert.ok(score(picture((x, y) => (letter(x - 3, y) ? [0, 0, 0] : [255, 255, 255]))) > 0.9);
	const torn = score(picture((x, y) => (letter(x + ((y * 7) % 11), (y * 5) % H) ? [0, 0, 0] : [255, 255, 255])));
	assert.ok(torn < 0.82, `torn letters score ${torn}`);
});
