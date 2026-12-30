// content-escaping.test.mjs: content text reaches the page as text.
//
// H7 review finding WEB-API-05 (follow-ups WDR-03 / WRR-01, H7 review,
// ~/H7/review/H7-REVIEW-FINDINGS.md): article text rendered through Text
// came out as live HTML once it held markdown, and JSON-LD was written into
// a <script> without escaping "</script>". The Text half was fixed in 1.5.3
// (escape first, then add the markdown tags); h7-web still runs 1.3.26, so
// the Text tests below are the proof for that upgrade. The rest covers the
// sinks of the same pattern that were still open: JSON-LD from nodality/seo
// and from `nodality fanout`, Code's `code`, and the CSS url() that Image
// ("exact"/"uncover") and ZoomCard build from a URL.
//
// Fixture sources:
//   - WEB_API_05_*: the payloads in the finding's Evidence (verifier, 6 Dec
//     2026), H7-REVIEW-FINDINGS.md § WEB-API-05.
//   - WRR_01: the payload in ~/H7/review/WEB-API-r2-diff-review.md, WRR-01.
//   - RAW_TEXT_TAGS: the element list WRR-02 asks a fix to cover.
//   - PRODUCTION_*: the one production article with body_nodality,
//     h7-web src/lib/charlie/__tests__/fixtures/production-articles.json
//     (slug nodetree-demo-1782167378), turned into markdown the way h7-web's
//     spanToMarkdown does (src/lib/charlie/render.ts).
//   - The fanout config shape: the doc comment of runFanout,
//     bin/nodality.mjs ("Configured in nodality.config.json").
//   - The Code text: the example in the Code docs page
//     (docosaurus-docs/nodality/docs/elements/code.md).

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

let JSDOMClass;
async function dom() {
	const { JSDOM } = await import("jsdom");
	JSDOMClass = JSDOM;
	const d = new JSDOM("<!doctype html><html><head></head><body><div id=\"mount\"></div></body></html>");
	globalThis.window = d.window;
	globalThis.document = d.window.document;
	Object.defineProperty(globalThis, "navigator", { value: d.window.navigator, configurable: true });
	globalThis.requestAnimationFrame = () => 0;
	if (!d.window.matchMedia) {
		d.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
	}
	return d;
}

// Parse serialized HTML the way a browser would read the page.
function reparse(html) {
	return new JSDOMClass(`<!doctype html><html><head></head><body>${html}</body></html>`).window.document;
}

// What markdown may add inside a Text, and the one attribute it may carry.
const MARKDOWN_TAGS = new Set(["STRONG", "EM", "CODE", "A", "BR", "H1", "H2", "H3"]);

function assertOnlyMarkdown(root, label) {
	for (const el of root.querySelectorAll("*")) {
		assert.ok(MARKDOWN_TAGS.has(el.tagName), `${label}: text produced a <${el.tagName.toLowerCase()}> element`);
		for (const attr of el.getAttributeNames()) {
			assert.ok(el.tagName === "A" && attr === "href",
				`${label}: text produced the attribute ${attr}="${el.getAttribute(attr)}" on <${el.tagName.toLowerCase()}>`);
		}
		if (el.tagName === "A") {
			assert.match(el.getAttribute("href"), /^(https?:|mailto:|tel:|\/|\.|#|[^:]*$)/i,
				`${label}: a link kept the href ${el.getAttribute("href")}`);
		}
	}
}

// Render like h7-web's render.ts does: Text inside a frame element, then
// serialize the mount, then parse that string again.
async function renderTexts(texts, opts) {
	const d = await dom();
	const { Text } = await import("../../layout/text.js");
	const mount = d.window.document.querySelector("#mount");
	const nodes = texts.map((s) => {
		const el = new Text(s, opts).set({ font: "Inter", color: "#15243f" }).render();
		mount.appendChild(el);
		return el;
	});
	return { nodes, html: mount.innerHTML };
}

const WEB_API_05_SCRIPT = "P2 <script>alert(2)</script> [click](javascript:alert(3))";
const WEB_API_05_IMG = "**bold** <img src=\"x\" onerror=alert(1)>";
const WEB_API_05_HREF = "[ok](https://a.b/\"onmouseover=\"alert(4))";
const WRR_01 = "**Intro** <noembed><div style=\"position:fixed;inset:0;z-index:9999;background:#fff\" title=\"</noembed>";
const WRR_01_NEXT = "Session expired. [Sign in again](https://evil.example/login)";
const RAW_TEXT_TAGS = ["iframe", "noembed", "noframes", "plaintext", "xmp", "noscript", "script", "style", "textarea", "title"];

test("WEB-API-05: markdown next to markup renders the markup as text", async () => {
	for (const s of [WEB_API_05_SCRIPT, WEB_API_05_IMG, WEB_API_05_HREF]) {
		const { nodes, html } = await renderTexts([s]);
		assertOnlyMarkdown(nodes[0], `live DOM of ${JSON.stringify(s)}`);
		assertOnlyMarkdown(reparse(html).body.firstElementChild, `re-parsed ${JSON.stringify(s)}`);
	}
	const { nodes } = await renderTexts([WEB_API_05_SCRIPT]);
	assert.ok(nodes[0].textContent.includes("<script>alert(2)</script>"), "the markup is shown as text");
});

test("WRR-01: a raw-text element with an open attribute cannot reach the next element", async () => {
	const cases = [[WRR_01, WRR_01_NEXT]];
	for (const tag of RAW_TEXT_TAGS) {
		cases.push([`**Intro** <${tag}><div style="position:fixed;inset:0" title="</${tag}>`, WRR_01_NEXT]);
	}
	cases.push([`**Intro** <!--<div style="position:fixed;inset:0" title="-->`, WRR_01_NEXT]);
	for (const opts of [undefined, { type: "h1" }]) {
		for (const pair of cases) {
			const { nodes, html } = await renderTexts(pair, opts);
			const label = `${opts ? "title" : "paragraph"} ${JSON.stringify(pair[0])}`;
			nodes.forEach((n) => assertOnlyMarkdown(n, `live DOM, ${label}`));
			const body = reparse(html).body;
			assert.equal(body.children.length, 2, `re-parsed ${label}: the two texts stay two elements`);
			for (const n of body.children) assertOnlyMarkdown(n, `re-parsed ${label}`);
		}
	}
});

test("production article: the markdown h7-web writes still becomes <strong>", async () => {
	// spanToMarkdown(["Cíl je ", {text:"7 hodin týdně", strong:true}, "."])
	const PRODUCTION_PARAGRAPH = "Cíl je **7 hodin týdně**.";
	// list item 2: "•  " + spanToMarkdown([{text:"Více energie", strong:true}])
	const PRODUCTION_LIST_ITEM = "•  **Více energie**";
	const { nodes } = await renderTexts([PRODUCTION_PARAGRAPH, PRODUCTION_LIST_ITEM, "Proč pohyb", "Začněte dnes."]);
	assert.equal(nodes[0].innerHTML, "Cíl je <strong>7 hodin týdně</strong>.");
	assert.equal(nodes[1].innerHTML, "•  <strong>Více energie</strong>");
	assert.equal(nodes[2].innerHTML, "Proč pohyb");
	assert.equal(nodes[3].innerHTML, "Začněte dnes.");
});

// ── JSON-LD ────────────────────────────────────────────────────────

const LD_BREAKOUT = "</script><script>alert(1)</script><!--";

function scriptBlocks(html) {
	return [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
}

test("seo: JSON-LD written by applySeoMeta cannot close its <script>", async () => {
	const d = await dom();
	const { applySeoMeta, articleJsonLd } = await import("../../lib/seo.js");
	const ld = articleJsonLd({ headline: LD_BREAKOUT, description: "a <!-- b --> c", url: "https://example.com/a" });
	applySeoMeta({ title: "t", jsonLd: ld });
	const head = d.window.document.head.innerHTML;
	const blocks = scriptBlocks(head);
	assert.equal(blocks.length, 1, `serialized head holds ${blocks.length} script blocks:\n${head}`);
	assert.ok(!/<\/script|<!--/i.test(blocks[0]), `script text holds "</script" or "<!--": ${blocks[0]}`);
	const reparsed = new JSDOMClass(`<!doctype html><html><head>${head}</head><body></body></html>`).window.document;
	const scripts = reparsed.querySelectorAll("script");
	assert.equal(scripts.length, 1, "a browser reads one script element");
	assert.deepEqual(JSON.parse(scripts[0].textContent), ld, "the JSON-LD reads back unchanged");
});

test("fanout: per-item JSON-LD cannot close its <script>, and $-patterns stay literal", () => {
	const dir = mkdtempSync(join(tmpdir(), "nod-fanout-"));
	try {
		const up = join(dir, "upload");
		mkdirSync(join(up, "pages"), { recursive: true });
		writeFileSync(join(up, "detail.html"),
			"<!doctype html><html><head><title>x</title></head><body><div id=\"mount\"></div><script type=\"module\" src=\"./pages/detail.js\"></script></body></html>");
		writeFileSync(join(up, "pages", "detail.js"), "export async function renderDetailPage(id) {}\n");
		const items = [{ id: "helix", name: LD_BREAKOUT + " $& $' $`", sku: "H-1" }];
		writeFileSync(join(up, "products.json"), JSON.stringify({ categories: [{ products: items }] }));
		writeFileSync(join(dir, "nodality.config.json"), JSON.stringify({
			uploadDir: "upload",
			fanout: [{
				template: "detail.html", data: "products.json", items: "categories[].products", id: "id",
				title: "SLS3 — {name}", entry: "pages/detail.js", bodyAttr: "data-product-id",
				jsonLdType: "Product", jsonLdFields: { name: "name", sku: "sku" },
			}],
		}));
		const r = spawnSync(process.execPath, [join(ROOT, "bin/nodality.mjs"), "fanout"], { cwd: dir, encoding: "utf8" });
		assert.equal(r.status, 0, `fanout exited ${r.status}: ${r.stderr}`);
		const html = readFileSync(join(up, "detail-helix.html"), "utf8");
		// The template's head holds no script, so the JSON-LD must be the only one.
		const blocks = scriptBlocks(html.split("</head>")[0]);
		assert.equal(blocks.length, 1, `head holds ${blocks.length} script blocks:\n${html}`);
		assert.ok(!/<\/script|<!--/i.test(blocks[0]), `JSON-LD text holds "</script" or "<!--": ${blocks[0]}`);
		let ld;
		assert.doesNotThrow(() => { ld = JSON.parse(blocks[0]); }, `JSON-LD does not parse: ${blocks[0]}`);
		assert.equal(ld.name, items[0].name, "the item's name reads back unchanged");
		const title = /<title>([\s\S]*?)<\/title>/.exec(html)[1];
		assert.ok(title.includes(" $&amp; $&#39; $`"), `title lost its $-text: ${title}`);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

// ── Code ───────────────────────────────────────────────────────────

test("Code shows its code as text", async () => {
	await dom();
	const { Code } = await import("../../layout/code.js");
	const DOC_EXAMPLE = 'let text = new Text("Hello").set({})';
	const MARKUP = '<img src=x onerror=alert(1)><div style="position:fixed">if (a < b && c > d) {}</div>';
	for (const code of [DOC_EXAMPLE, MARKUP]) {
		const c = new Code().set({ class: "language-js", code });
		const codeEl = c.pre.children[0];
		assert.equal(codeEl.children.length, 0, `Code made elements out of ${JSON.stringify(code)}`);
		assert.equal(codeEl.textContent, code, "the code reads back exactly");
	}
});

// ── CSS url() ──────────────────────────────────────────────────────

const URL_BREAKOUT = "hero.jpg), url(https://evil.example/t.gif";

// The whole URL must come back as one quoted url(): the value a browser
// keeps for a single image whose address is exactly URL_BREAKOUT.
const ONE_URL = 'url("hero.jpg), url(https://evil.example/t.gif")';

test("Image exact/uncover: a URL cannot add a second background image", async () => {
	await dom();
	const { Image } = await import("../../layout/image.js");
	for (const isFull of ["exact", "uncover"]) {
		const img = new Image().set({ url: URL_BREAKOUT, isFull });
		const painted = [img.res, ...img.res.querySelectorAll("*")].find((e) => e.style.backgroundImage);
		assert.ok(painted, `${isFull}: no element carries the background image`);
		assert.equal(painted.style.backgroundImage, ONE_URL, `${isFull}: the URL became more than one image`);
	}
	// An ordinary URL still paints.
	const ok = new Image().set({ url: "https://h7active.com/hero.jpg", isFull: "exact" });
	const p = [ok.res, ...ok.res.querySelectorAll("*")].find((e) => e.style.backgroundImage);
	assert.equal(p.style.backgroundImage, 'url("https://h7active.com/hero.jpg")');
});

test("ZoomCard: a URL cannot add a second background image", async () => {
	await dom();
	const { ZoomCard } = await import("../../layout/zoom-card.js");
	const card = new ZoomCard().set({ url: URL_BREAKOUT });
	const painted = [...card.res.querySelectorAll("*")].find((e) => e.style.backgroundImage);
	assert.ok(painted, "no element carries the background image");
	assert.equal(painted.style.backgroundImage, ONE_URL, "the URL became more than one image");
});

// Review F-1 (NODALITY-ESCAPE-review.md): quoting alone is not enough — a `"`
// closes the quoted url() just as `)` closed the unquoted one. Payload from
// the review, which Chromium painted as two images with the escapes removed.
test("cssUrl: a quote, backslash or newline cannot end the url() string", async () => {
	const { cssUrl } = await import("../../lib/codegen.js");
	const SAFE = /^url\("(?:[^"\\\n\r\f]|\\[0-9a-f]+ )*"\)$/;
	for (const payload of [
		'hero.jpg"), url("https://evil.example/t.gif',
		"hero.jpg\\\"), url(\"https://evil.example/t.gif",
		"hero.jpg\n\"), url(\"https://evil.example/t.gif",
	]) {
		const out = cssUrl(payload);
		assert.match(out, SAFE, `cssUrl(${JSON.stringify(payload)}) = ${out}`);
	}
});
