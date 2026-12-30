// effect-check-edges.test.mjs — the effect check on pages that do not hold
// still, do not finish, or move their own text when drawn on a canvas.
//
// Most of these come from the independent review of 1.7.0 (31/12/2026), whose
// finding is named at each. The first one hung `nodality check` for good.
// Real browsers, as in effect-check.test.mjs, two pages at a time.

import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import { checkEffects } from "../../lib/check-effects.js";
import { checkPage, printable } from "../../lib/check-page.js";
import { box, browsers, page, serve } from "./helpers/effect-pages.mjs";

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
const whys = (r) => r.effects.notMeasured.map((n) => `${n.path}: ${n.why}`);
const skipped = (t) => (chromium ? false : (t.skip("playwright not installed"), true));
// A check that never ends fails here, on an assertion, and not on a timeout.
const within = async (ms, p) => {
	let timer;
	const late = new Promise((r) => { timer = setTimeout(r, ms, "late"); });
	try {
		const r = await Promise.race([p, late]);
		assert.notEqual(r, "late", `still running after ${ms / 1000} s`);
		return r;
	} finally { clearTimeout(timer); }
};

const HIDES = { op: "duotone", colors: ["#5e7968", "#3d6146"] }; // P12 contrast-032, op 2
const MILD = { op: "aberration", amount: 1.1 };                   // P12 c017, op 1

/** A page whose own script gets `A`, the function that starts an effect. */
const scripted = (body, js) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title>
<style>body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #ffffff; }</style></head><body>${body}
<script type="module">import { applyRasterPipeline as A } from "${srv.url}/lib/raster-ops.js";
const $ = (q) => document.querySelector(q);
${js}</script></body></html>`;

describe("effect check, awkward pages", { concurrency: 2 }, () => {
	test("a page that starts its effect again and again ends, and gets no false finding (finding 1)", async (t) => {
		if (skipped(t)) return;
		const again = (ms) => within(60000, run(scripted(box("host"), `let h = A($("#host"), ${JSON.stringify([MILD])});
setInterval(() => { h.destroy(); h = A($("#host"), ${JSON.stringify([MILD])}); }, ${ms});`)));
		// At 300 ms a picture can fit in between, at 50 ms none does.
		const [slow, fast] = [await again(300), await again(50)];
		assert.deepEqual([codes(slow), codes(fast)], [[], []]);
		assert.equal(slow.effects.chains.length + slow.effects.notMeasured.length, 1);
		assert.match(whys(fast).join(), /#host: the page keeps starting this effect again/);
	});

	test("a page that adds an effect every 300 ms is measured with what is there by then (finding 1)", async (t) => {
		if (skipped(t)) return;
		const r = await within(60000, run(scripted(`${box("host")}<div id="more"></div>`, `A($("#host"), ${JSON.stringify([HIDES])});
setInterval(() => { const d = document.createElement("p"); d.textContent = "News"; $("#more").replaceChildren(d); A(d, ${JSON.stringify([MILD])}); }, 300);`), { startMs: 1000 }));
		assert.ok(whys(r).includes("page: effects were still starting after 1 s, so any that started later were not measured"), JSON.stringify(whys(r)));
		assert.ok(r.errors.some((e) => e.effect === "#host" && e.code === "EFFECT_LOW_CONTRAST"), JSON.stringify(codes(r)));
	});

	test("after the time limit the check stops, closes its browser and keeps the ordinary findings (finding 1)", async (t) => {
		if (skipped(t)) return;
		const doc = page(srv.url, `${box("host")}<button id="tiny" aria-label="Send" style="width: 12px; height: 12px; padding: 0;"></button>`, [["host", [MILD]]]);
		const r = await checkPage(doc, { base: `${srv.url}/`, viewports: ONE, effectsBrowser: "chromium", effectsLimitMs: 300 });
		assert.deepEqual(r.errors.map((e) => e.code), ["TAP_TARGET_TOO_SMALL"]);
		assert.match(whys(r).join(), /page: the effect check stopped: it was not done after/);
		let opened;
		await run(doc, { limitMs: 300, chromium: { launch: async (o) => (opened = await chromium.launch(o)) } });
		assert.equal(opened.isConnected(), false, "the browser is closed");
	});

	test("an effect check that fails says so, and keeps the ordinary findings", async (t) => {
		if (skipped(t)) return;
		const r = await checkPage('<img src="data:,"><script>1</script>', { viewports: ONE, base: "not an address" });
		assert.deepEqual(r.errors.map((e) => e.code), ["IMAGE_WITHOUT_ALT"]);
		assert.ok(r.effects, "a report without `effects` reads as nothing to say");
		assert.match(whys(r).join(), /page: the effect check stopped: .*URL/);
	});

	test("more effects than the browser keeps drawing: said plainly, as a warning, and no op is blamed (second pass, C)", async (t) => {
		if (skipped(t)) return;
		// Chrome and Chromium keep 16 drawing contexts and drop the oldest.
		const ids = Array.from({ length: 18 }, (_, i) => `r${i}`);
		const small = (id) => `<div id="${id}" style="width: 160px;"><p style="margin: 0; font-size: 16px; background: #ffffff; color: #111827;">Lap</p></div>`;
		const doc = page(srv.url, ids.map(small).join(""), ids.map((id) => [id, [{ op: "aberration", amount: 0.1 }]]));
		for (const browser of chrome ? ["chromium", "chrome"] : ["chromium"]) {
			const r = await run(doc, { browser });
			assert.deepEqual(r.errors, [], browser);
			assert.deepEqual(r.warnings.map((w) => [w.code, w.got, w.op, w.path]),
				[["EFFECT_LOSES_CONTENT", "nothing drawn", null, "#r0"], ["EFFECT_LOSES_CONTENT", "nothing drawn", null, "#r1"]], browser);
			assert.match(r.warnings[0].detail, /visitors may see nothing there.* 18 effects.* about 16 in Chrome/);
			assert.doesNotMatch(r.warnings[0].detail, /not where the page puts/);
			assert.equal(r.effects.chains.length, 16, browser);
		}
	});

	test("an effect the page itself ends is not one the browser stopped drawing (second pass, C)", async (t) => {
		if (skipped(t)) return;
		// destroy() gives the drawing context back too. Here right after the first drawn frame is seen.
		const r = await run(scripted(box("host"), `const h = A($("#host"), ${JSON.stringify([MILD])}), at = h.sourceAt;
h.sourceAt = (...p) => { const hit = at(...p); if (hit) h.destroy(); return hit; };`));
		assert.deepEqual(r.warnings.filter((w) => w.got === "nothing drawn"), []);
	});

	test("live Chrome: a table and a flex row an effect moves are a warning, and no op is blamed (finding 2)", async (t) => {
		if (skipped(t)) return;
		if (!chrome) return t.skip("no installed Chrome: only the live backend moves them");
		const css = "<style>* { box-sizing: border-box; } .row > div { flex: 1 1 200px; background: #eeeeee; padding: 16px; } small { font-size: 12px; }</style>";
		const table = '<table id="table" style="width: 100%;"><tr><th>Day</th><th>Minutes</th><th>Pace</th></tr><tr><td>Monday</td><td>45</td><td>5:30</td></tr></table>';
		const row = '<div id="row" class="row" style="display: flex; gap: 12px; padding: 24px;"><div><small>This week</small></div><div><small>Time</small></div><div><small>Level</small></div></div>';
		const r = await run(page(srv.url, css + table + row, [["table", [{ op: "aberration", amount: 0.1 }]], ["row", [{ op: "aberration", amount: 0.1 }]]]), { browser: "chrome", viewports: [{ name: "desktop", width: 700, height: 600 }] });
		assert.deepEqual(r.effects.backends, ["live"]);
		assert.deepEqual(r.errors, []);
		assert.deepEqual(r.warnings.map((w) => [w.code, w.got, w.op, w.effect]),
			[["EFFECT_LOSES_CONTENT", "layout", null, "#table"], ["EFFECT_LOSES_CONTENT", "layout", null, "#row"]]);
	});

	test("live Chrome: the plain block the warning suggests around them is clean, and an op there is still blamed (finding 2)", async (t) => {
		if (skipped(t)) return;
		if (!chrome) return t.skip("no installed Chrome");
		const table = (id) => `<div id="${id}"><table style="width: 100%; background: #ffffff; color: #111111;"><tr><th>Day</th><th>Minutes</th></tr><tr><td>Monday</td><td>45</td></tr></table></div>`;
		const r = await run(page(srv.url, table("mild") + table("bad"), [["mild", [MILD]], ["bad", [MILD, HIDES]]]), { browser: "chrome" });
		assert.deepEqual(r.errors.map((e) => [e.code, e.effect, e.op]), [["EFFECT_LOW_CONTRAST", "#bad", 1]]);
		assert.ok(!r.warnings.some((w) => w.got === "layout"), JSON.stringify(codes(r)));
	});

	test("scripts and no effect: one line, naming what did not load and what threw (finding 5)", async (t) => {
		if (skipped(t)) return;
		// The last one is what a server that answers any address with its
		// start page does to a module.
		const r = await run(`<!doctype html><p>text</p><script src="./gone.js"></script><script>nowhere();</script>
<script type="module" src="${srv.url}/p12/pages/city.html"></script>`);
		assert.deepEqual([r.errors, r.warnings, r.effects.chains], [[], [], []]);
		assert.equal(r.effects.notMeasured.length, 1);
		const { why } = r.effects.notMeasured[0];
		assert.match(why, /^no effect started while the page loaded/);
		assert.match(why, /Did not load: .*\/gone\.js/);
		assert.match(why, /\/p12\/pages\/city\.html/);
		assert.match(why, /Stopped with an error: nowhere is not defined/);
	});

	test("an effect that starts when it is scrolled to is measured (finding 5)", async (t) => {
		if (skipped(t)) return;
		const r = await run(scripted(`<div style="height: 1500px;"></div>${box("host")}`, `new IntersectionObserver((seen, o) => {
	if (seen[0].isIntersecting) { o.disconnect(); A($("#host"), ${JSON.stringify([MILD])}); } }).observe($("#host"));`));
		assert.deepEqual(r.effects.chains.map((c) => [c.path, c.texts.length]), [["#host", 2]]);
	});

	test("two elements with one id are two effects (finding 7)", async (t) => {
		if (skipped(t)) return;
		const r = await run(scripted(box("host") + box("host"), `const two = document.querySelectorAll("#host");
A(two[0], ${JSON.stringify([MILD])}); A(two[1], ${JSON.stringify([HIDES])});`));
		assert.equal(r.effects.chains.length, 2);
		assert.deepEqual(r.errors.map((e) => [e.code, e.effect]), [["EFFECT_LOW_CONTRAST", "div:nth-of-type(2)"]]);
		assert.deepEqual(whys(r), []);
	});

	test("a visitor's page may have an element with the hook's name (finding 9)", async (t) => {
		if (skipped(t)) return;
		const browser = await chromium.launch({ args: ["--disable-features=LocalNetworkAccessChecks"] });
		try {
			const p = await browser.newPage(), threw = [];
			p.on("pageerror", (e) => threw.push(e.message));
			await p.route("http://hook.invalid/", (r) => r.fulfill({ contentType: "text/html",
				body: scripted(`<i id="__NODALITY_EFFECT_CHECK__"></i>${box("host")}`, `window.started = !!A($("#host"), ${JSON.stringify([MILD])});`) }));
			await p.goto("http://hook.invalid/");
			assert.deepEqual(threw, []);
			assert.equal(await p.evaluate(() => window.started), true);
		} finally { await browser.close(); }
	});

	test("an effect in a hidden element is not waited for (finding 11)", async (t) => {
		if (skipped(t)) return;
		const t0 = performance.now();
		const r = await run(page(srv.url, `<div style="display: none;">${box("menu")}</div>`, [["menu", [HIDES]]]));
		assert.deepEqual(whys(r), ["#menu: its element is hidden, so the effect did not start"]);
		// It took 4.5 s to give up. A busy runner says nothing about that.
		if (!process.env.CI) assert.ok(performance.now() - t0 < 4400, `${Math.round(performance.now() - t0)} ms`);
	});

	test("an effect that never starts is said to be so", async (t) => {
		if (skipped(t)) return;
		const r = await run(scripted(box("host"), `HTMLCanvasElement.prototype.getContext = () => null; A($("#host"), ${JSON.stringify([HIDES])});`));
		assert.deepEqual(whys(r), ["#host: the effect never started"]);
		assert.deepEqual(codes(r), []);
	});

	test("a transition is left to run and is not measured", async (t) => {
		if (skipped(t)) return;
		const r = await run(scripted(box("host"), `const old = new OffscreenCanvas(368, 100), at = { x: 0, y: 0, w: 368, h: 100, width: 368, height: 100, left: 0, top: 0 };
old.getContext("2d").fillRect(0, 0, 368, 100);
window.pipe = A($("#host"), ${JSON.stringify([HIDES])}, { transition: { oldImage: old, oldRect: at, newRect: at } });`));
		assert.deepEqual([codes(r), r.effects.chains], [[], []]);
		assert.match(whys(r).join(), /^page: 1 transition\(s\) or morph\(s\) are over in a moment/);
	});

	test("of a very tall element the first 12 windows are measured, and that is said", async (t) => {
		if (skipped(t)) return;
		const tall = `<div id="host" style="width: 200px;">${'<p style="margin: 0; height: 200px; font-size: 16px; background: #ffffff; color: #111827;">Lap</p>'.repeat(14)}</div>`;
		const r = await run(page(srv.url, tall, [["host", [MILD]]]), { viewports: [{ name: "low", width: 220, height: 200 }] });
		assert.deepEqual(whys(r), ["#host: only its first 12 windows were measured"]);
		assert.equal(r.effects.chains[0].texts.length, 12);
	});

	test("a CSS animation is stopped for the picture, or no two of them would match", async (t) => {
		if (skipped(t)) return;
		const moving = `<style>@keyframes slide { from { transform: translateX(0); } to { transform: translateX(300px); } } #host p { animation: slide 0.9s linear infinite; }</style>${box("host")}`;
		const r = await run(page(srv.url, moving, [["host", [MILD]]]));
		assert.deepEqual(r.warnings.map((w) => [w.code, w.got]), [["EFFECT_LOSES_CONTENT", "slide"]]);
		assert.deepEqual(r.errors, []);
		// 17.74 by the colours. Fonts on Linux draw thinner strokes and measure 17.61.
		const { without } = r.effects.chains[0].texts[1];
		assert.ok(Math.abs(without - 17.74) < 0.5, `#111827 on white is 17.74, measured ${without}`);
	});
});

test("which script tags count as a script that runs (second pass, A)", async () => {
	// Opening the browser is the first thing the check does for one.
	const runs = async (tag) => {
		const launch = async () => { throw new Error("opened"); };
		try { return await checkEffects(`<p>text</p>${tag}1</script>`, { chromium: { launch }, viewports: ONE }) !== null; }
		catch (e) { assert.equal(e.message, "opened"); return true; }
	};
	const yes = ["<script>", '<script type="module">', "<script type='module'>", "<script type=module>", '<SCRIPT TYPE="MODULE">', '<script\n\ttype = "module"\n>',
		'<script type="">', '<script type=" text/javascript ">', '<script data-type="app" type="module">', '<script data-type="app">', "<script data-type=app src=a.js>",
		'<script type="module" data-type="application/json">', '<script title="a type=text/plain b" type="module">', '<script nonce="x"type="module">'];
	const no = ['<script type="application/ld+json">', "<script type='application/json'>", "<script type=importmap>", '<SCRIPT TYPE="Application/JSON">',
		'<script\ntype="application/json">', '<script id="x"\n\ttype\n=\n"application/json">', '<script data-type="module" type="application/json">', '<script id="x"type="application/json">'];
	const got = { yes: [], no: [] };
	for (const tag of [...yes, ...no]) got[await runs(tag) ? "yes" : "no"].push(tag);
	assert.deepEqual(got, { yes, no });
});

test("control characters of the page do not reach a terminal (finding 10)", () => {
	const nasty = "Hi\u001b[31mRED\u0007 a\u009b2Jb \u202Etxt\nnext";
	assert.deepEqual(printable({ errors: [{ detail: nasty, op: 0, nod: null }] }), { errors: [{ detail: "Hi[31mRED a2Jb txt next", op: 0, nod: null }] });
});
