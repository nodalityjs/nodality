// effect-check.test.mjs — what a raster effect does to the text under it.
//
// check_page compared the colours in the page's styles, so an effect that
// made a paragraph unreadable passed. lib/check-effects.js measures the drawn
// pixels, with the effect and without it. These drive a real browser:
// Playwright's Chromium everywhere (the snapshot fallback), installed Chrome
// only where there is one (HTML-in-Canvas). Skipped without Playwright.

import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { checkEffects } from "../../lib/check-effects.js";
import { checkPage } from "../../lib/check-page.js";
import { P12, P12_VIEW, ROOT, box, browsers, p12Page, page, serve } from "./helpers/effect-pages.mjs";

let srv, chromium = null, chrome = null;
before(async () => {
	srv = await serve();
	({ chromium, chrome } = await browsers());
});
after(() => srv && srv.close());

// Small, because a runner without a GPU draws every pixel on its processor.
const ONE = [{ name: "desktop", width: 420, height: 320 }];
const run = (doc, opts = {}) => checkEffects(doc, { chromium, viewports: ONE, base: `${srv.url}/`, browser: "chromium", ...opts });
const codes = (r) => [...r.errors, ...r.warnings].map((f) => `${f.code} ${f.op}`).sort();
const ops = (r, code) => [...r.errors, ...r.warnings].filter((f) => f.code === code).map((f) => f.op).sort();
const skipped = (t) => (chromium ? false : (t.skip("playwright not installed"), true));

// Two near colours that hide any text, and an op that harms none.
const HIDES = { op: "duotone", colors: ["#5e7968", "#3d6146"] }; // P12 contrast-032, op 2
const MILD = { op: "aberration", amount: 1.1 };                   // P12 c017, op 1

// Every op of a failing chain is one more pair of renders. The publish
// workflow has 20 minutes for all its tests, so the long ones stay here.
const LONG = ["contrast-028", "rnd-058", "c010"];

// Two pages at a time: most of a run is waiting for a page to settle.
describe("effect check", { concurrency: 2 }, () => {
	for (const row of P12) {
		test(`P12 ${row.id}, snapshot: the same findings and the same op`, async (t) => {
			if (skipped(t)) return;
			if (process.env.CI && LONG.includes(row.id)) return t.skip("a long chain, measured before each release and not on CI");
			const r = await run(p12Page(srv.url, row.page, row.chain), { viewports: P12_VIEW });
			assert.deepEqual(ops(r, "EFFECT_LOW_CONTRAST"), row.contrastOps, row.source);
			// Shape on CI only where P12 found clear damage or none at all: the
			// score depends on the typeface, and Linux has other ones.
			if (row.shapeOps && !row.shapeOps.length) assert.deepEqual(ops(r, "EFFECT_BREAKS_TEXT"), [], row.source);
			assert.deepEqual(r.effects.backends, ["snapshot"]);
		});
	}

	test("P12, installed Chrome: contrast within 0.05 and the same ops", async (t) => {
		if (skipped(t)) return;
		if (!chrome) return t.skip("no installed Chrome: the live backend needs it");
		if (process.platform !== "darwin") return t.skip("P12 measured on macOS, and other systems have other fonts");
		for (const row of P12) {
			const r = await run(p12Page(srv.url, row.page, row.chain), { viewports: P12_VIEW, browser: "chrome" });
			assert.deepEqual(ops(r, "EFFECT_LOW_CONTRAST"), row.contrastOps, row.source);
			if (row.shapeOps) assert.deepEqual(ops(r, "EFFECT_BREAKS_TEXT"), row.shapeOps, row.source);
			const texts = r.effects.chains[0].texts;
			for (const [i, want] of (row.contrast || []).entries()) {
				assert.ok(Math.abs(texts[i].contrast - want) <= 0.05, `${row.source}, text ${i}: ${texts[i].contrast}, P12 has ${want}`);
			}
			for (const [i, want] of (row.shape || []).entries()) {
				assert.ok(Math.abs(texts[i].shape - want) <= 0.01, `${row.source}, text ${i}: shape ${texts[i].shape}, P12 has ${want}`);
			}
		}
	});

	test("letters torn apart are a warning, not an error", async (t) => {
		if (skipped(t)) return;
		const r = await run(page(srv.url, box("host"), [["host", [MILD, { op: "flow", strength: 40, scale: 30, speed: 0 }]]]));
		assert.deepEqual(codes(r), ["EFFECT_BREAKS_TEXT 1"]);
		assert.equal(r.errors.length, 0);
		assert.equal(r.warnings[0].opName, "flow");
	});

	test("what a snapshot drops is named: an image and a CSS animation (P12 fallbackloss-070)", async (t) => {
		if (skipped(t)) return;
		const row = P12.find((r) => r.lost);
		const r = await run(p12Page(srv.url, row.page, row.chain), { viewports: P12_VIEW });
		const lost = r.warnings.filter((w) => w.code === "EFFECT_LOSES_CONTENT");
		assert.deepEqual(lost.map((w) => w.detail.split("loses this ")[1]).sort(), ["CSS animation", "image"], row.lost.join());
		assert.equal(lost[0].op, 0, "op 0 has live: false");
	});

	test("a mask goes with the op it limits, and both are named", async (t) => {
		if (skipped(t)) return;
		const r = await run(page(srv.url, box("host"), [["host", [
			{ op: "mask", as: "left", from: "horizontal", remap: [0, 0.01] }, MILD, { ...HIDES, masked: "left" },
		]]]));
		assert.deepEqual(codes(r), ["EFFECT_LOW_CONTRAST 2"]);
		assert.deepEqual(r.errors[0].fields, [{ op: 0, opName: "mask" }]);
		assert.match(r.errors[0].detail, /op 2 \(duotone\), limited by op 0 \(mask\)/);
	});

	test("inside a merge the branch at fault is named, not the merge", async (t) => {
		if (skipped(t)) return;
		const r = await run(page(srv.url, box("host"), [["host", [{ op: "merge", mix: 0.9, a: [MILD], b: [HIDES] }]]]));
		// 0 is the merge, 1 its a, 2 its b. With the fonts on Linux the same op breaks the letters too.
		const found = codes(r);
		assert.ok(found.includes("EFFECT_LOW_CONTRAST 2"), `got ${found}`);
		assert.deepEqual(found.filter((c) => !c.endsWith(" 2")), [], "only the branch at fault is named");
	});

	test("three runs of a moving, random effect give the same numbers", async (t) => {
		if (skipped(t)) return;
		const doc = page(srv.url, box("one") + box("two"), [
			["one", [{ op: "flow", strength: 14, scale: 60, speed: 2 }]],
			["two", [{ op: "blobs", count: 5, radius: 60 }]],
		]);
		const all = [];
		for (const browser of ["chromium", ...(chrome ? ["chrome"] : [])]) {
			for (let i = 0; i < 3; i++) {
				const r = await run(doc, { browser });
				assert.equal(r.effects.chains.length, 2);
				all.push(JSON.stringify([r.errors, r.warnings, r.effects.chains]));
			}
			const three = all.splice(0);
			assert.equal(three[1], three[0], browser);
			assert.equal(three[2], three[0], browser);
		}
	});

	test("pointer effects and echo are listed as not measured", async (t) => {
		if (skipped(t)) return;
		const r = await run(page(srv.url, box("host"), [["host", [{ op: "offset", by: "hover", strength: 10 }, MILD, { op: "stir" }]]]));
		assert.deepEqual(r.effects.notMeasured.map((n) => [n.path, n.op, n.opName]), [["#host", 0, "offset"], ["#host", 2, "stir"]]);
		assert.match(r.effects.notMeasured[0].why, /only while the pointer is over/);
		assert.deepEqual(codes(r), []);
	});

	test("several effects on a page that scrolls: the one below the fold is found, at both widths", async (t) => {
		if (skipped(t)) return;
		const doc = page(srv.url, `${box("top")}<div style="height: 1800px"></div>${box("below")}<div style="height: 900px"></div>`,
			[["top", [MILD]], ["below", [MILD, HIDES]]]);
		const r = await run(doc, { viewports: [{ name: "mobile", width: 390, height: 844 }, { name: "desktop", width: 1280, height: 900 }] });
		assert.deepEqual(r.errors.map((e) => [e.code, e.effect, e.op, e.viewport]), [["EFFECT_LOW_CONTRAST", "#below", 1, "mobile, desktop"]]);
		assert.equal(r.effects.chains.length, 4);
		assert.ok(r.effects.chains.every((c) => c.texts.length === 2), "every text was on screen when measured");
	});

	test("text that fails without the effect is not blamed on it", async (t) => {
		if (skipped(t)) return;
		const faint = '<div id="host" style="width: 368px;"><div style="padding: 24px; background: #ffffff;"><p style="margin: 0; font-size: 16px; color: #c4c4c4;">Too pale already.</p></div></div>';
		const r = await run(page(srv.url, faint, [["host", [HIDES]]]));
		assert.deepEqual(codes(r), []);
		assert.match(r.effects.notMeasured[0].why, /below the contrast minimum without the effect/);
	});

	test("a font the snapshot loses is reported once, not also as broken letters", async (t) => {
		if (skipped(t)) return;
		// A face the page has loaded and no stylesheet names cannot be embedded.
		// Its metrics are stretched, so the fallback visibly has other letters.
		const doc = page(srv.url, box("host", "font-family: Gone, serif;"), [["host", [MILD]]])
			.replace("await document.fonts.ready;", `document.fonts.add(await new FontFace("Gone", 'local("Courier New"), local("Liberation Mono"), local("DejaVu Sans Mono")', { sizeAdjust: "170%" }).load());`);
		const r = await run(doc);
		assert.deepEqual(codes(r), ["EFFECT_LOSES_CONTENT null"]);
		assert.equal(r.warnings[0].got, "gone");
		assert.match(r.effects.notMeasured[0].why, /loses the web font/);
	});

	test("a margin from a stylesheet, lost in the snapshot, is not blamed on an op", async (t) => {
		if (skipped(t)) return;
		const loose = '<style>#host h1 { margin: 60px 0 0; }</style><div id="host" style="width: 368px; background: #ffffff;"><h1 style="font-size: 32px;">Winter relay</h1></div>';
		const r = await run(page(srv.url, loose, [["host", [MILD, { op: "dither", levels: 11, amount: 0.48 }]]])); // P12 c017, ops 1 and 2
		assert.deepEqual(codes(r), ["EFFECT_LOSES_CONTENT null"]);
		assert.equal(r.warnings[0].got, "layout");
		const h = await run(page(srv.url, loose, [["host", [MILD, HIDES]]]));
		assert.deepEqual(ops(h, "EFFECT_LOW_CONTRAST"), [1], "an op that hides the text is still found there");
	});

	test("no script that runs means no effect: no second browser is opened", async () => {
		const never = { launch: () => assert.fail("a browser was launched") };
		for (const data of ["", '<script type="application/ld+json">{}</script><script type="importmap">{}</script>']) {
			assert.equal(await checkEffects(`<!doctype html><p>text</p>${data}`, { chromium: never, viewports: ONE }), null);
		}
	});

	test("an effect drawn by an older Nodality is not measured, and says so", async (t) => {
		if (skipped(t)) return;
		const r = await run(page(srv.url, box("host"), [["host", [HIDES]]], "/old/lib/raster-ops.js"));
		assert.ok(r, "silence would read as a pass");
		assert.deepEqual(r.errors, []);
		assert.match(r.effects.notMeasured[0].why, /older than 1\.7\.0/);
	});

	test("the built bundle carries the hook", async (t) => {
		if (skipped(t)) return;
		if (!existsSync(path.join(ROOT, "dist", "index.esm.js"))) return t.skip("dist/ is not built");
		const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body><div id="mount"></div>
<script type="module">
	import { Text } from "${srv.url}/dist/index.esm.js";
	new Text("Winter relay").set({ size: "32px", color: "#111827", background: "#ffffff", raster: ${JSON.stringify([MILD, HIDES])} }).render("#mount");
</script></body></html>`;
		const r = await run(doc);
		assert.ok(r, "the bundle started an effect");
		assert.deepEqual(codes(r), ["EFFECT_LOW_CONTRAST 1"]);
	});

	test("checkPage adds the effect findings to its own, and effects: false leaves them out", async (t) => {
		if (skipped(t)) return;
		const doc = page(srv.url, box("host"), [["host", [HIDES]]]);
		const opts = { base: `${srv.url}/`, viewports: ONE, effectsBrowser: "chromium" };
		const r = await checkPage(doc, opts);
		assert.equal(r.ok, false);
		assert.deepEqual(r.errors.map((e) => e.code), ["EFFECT_LOW_CONTRAST"]);
		const off = await checkPage(doc, { ...opts, effects: false });
		assert.deepEqual([off.ok, off.errors, off.warnings, "effects" in off], [true, [], [], false]);
	});

	test("a page without effects gets the report 1.6.0 gave it, plus `warnings` and a note that none was measured", async (t) => {
		if (skipped(t)) return;
		// plain-1.6.0.json was recorded with v1.6.0's lib/check-page.js (b3db8221).
		const file = (n) => readFileSync(path.join(ROOT, "__tests__", "unit", "fixtures", "effect-check", n), "utf8");
		const { warnings, effects, ...rest } = await checkPage(file("plain.html"));
		assert.deepEqual(rest, JSON.parse(file("plain-1.6.0.json")));
		assert.deepEqual(warnings, []);
		assert.deepEqual(effects.chains, []);
		// Without a script there is no note either, only the empty list.
		const still = await checkPage(file("plain.html").replace(/<script>.*<\/script>/, ""));
		assert.deepEqual(Object.keys(still), ["ok", "errors", "warnings", "viewports", "ids"]);
	});

	test("the hook changes no pixel of an effect that runs whole", async (t) => {
		if (skipped(t)) return;
		// The clock and the random numbers are fixed in both, so only the hook
		// differs. Against v1.6.0 itself this was compared by hand for 1.7.0.
		const chain = [{ op: "mask", as: "m", from: "horizontal" }, { op: "halftone", size: 6, masked: "m" }, { op: "flow", strength: 12, scale: 60, speed: 1 }];
		const browser = await chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks"] });
		try {
			const shoot = async (lib) => {
				const p = await browser.newPage({ viewport: { width: 500, height: 300 } });
				await p.addInitScript(() => { performance.now = () => 5000; });
				if (lib === "/lib/raster-ops.js") await p.addInitScript(() => { window.__NODALITY_EFFECT_CHECK__ = { now: 5000, chain: (el, nodes) => nodes, attached: () => {} }; });
				await p.route("http://hook.invalid/", (r) => r.fulfill({ contentType: "text/html", body: page(srv.url, box("host"), [["host", chain]], lib) }));
				await p.goto("http://hook.invalid/");
				await p.waitForSelector("canvas[data-nodality-raster]", { state: "attached" });
				await p.waitForTimeout(1500);
				const png = await p.screenshot();
				await p.close();
				return png.toString("base64");
			};
			const [a, b] = [await shoot("/lib/raster-ops.js"), await shoot("/old/lib/raster-ops.js")];
			assert.ok(a === b, "the two pictures differ");
		} finally { await browser.close(); }
	});
});
