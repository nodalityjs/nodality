// Pages with raster effects for the effect-check tests, and a server for the
// library they import. Not a test file.

import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const FIXTURES = path.join(ROOT, "__tests__", "unit", "fixtures", "effect-check");
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".html": "text/html" };

/** P12's deposited chains with the values measured there. See `about` in the file. */
export const P12 = JSON.parse(readFileSync(path.join(FIXTURES, "p12.json"), "utf8")).rows;

/**
 * The package at /, P12's page assets at /p12/. `/old/lib/` is the library
 * without the hook, which is what a page built with Nodality 1.6.0 loads.
 */
export async function serve() {
	const asked = [];
	const srv = http.createServer((req, res) => {
		const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
		asked.push(url);
		const old = url.startsWith("/old/");
		const file = url.startsWith("/p12/") ? path.join(FIXTURES, url.slice(5)) : path.join(ROOT, old ? url.slice(5) : url);
		if (!existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
		res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "access-control-allow-origin": "*", "cache-control": "no-store" });
		const body = readFileSync(file);
		res.end(old ? body.toString("utf8").replace("window.__NODALITY_EFFECT_CHECK__", "null") : body);
	});
	await new Promise((r) => srv.listen(0, "127.0.0.1", r));
	return { url: `http://127.0.0.1:${srv.address().port}`, asked, close: () => srv.close() };
}

/**
 * Playwright's chromium (null without Playwright), and installed Chrome's
 * version where there is one. NODALITY_SOFTWARE_GL=1 draws the way a CI
 * runner without a GPU does.
 */
export async function browsers() {
	let chromium, chrome = null;
	try { ({ chromium } = await import("playwright")); } catch { return { chromium: null, chrome }; }
	if (process.env.NODALITY_SOFTWARE_GL) {
		const real = chromium;
		chromium = { launch: (o = {}) => real.launch({ ...o, args: [...(o.args || []), "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }) };
	}
	try {
		const b = await chromium.launch({ channel: "chrome" });
		chrome = b.version();
		await b.close();
	} catch { /* CI has only Playwright's Chromium */ }
	return { chromium, chrome };
}

const start = (lib, chains) => `<script type="module">
import { applyRasterPipeline } from "${lib}";
await document.fonts.ready;
await Promise.all([...document.images].map((im) => im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })));
for (const [id, chain] of ${JSON.stringify(chains)}) applyRasterPipeline(document.getElementById(id), chain, { resolution: 1 });
</script>`;

/** One of P12's pages with a chain on its #host, as its harness builds it. */
export const p12Page = (base, name, chain) => readFileSync(path.join(FIXTURES, "pages", `${name}.html`), "utf8")
	.replaceAll("__FOREIGN__", `${base}/p12`).replaceAll('"/pages/', `"${base}/p12/pages/`)
	.replace('<script type="module" src="/runtime.js"></script>', () => start(`${base}/lib/raster-ops.js`, [["host", chain]]));
export const P12_VIEW = [{ name: "p12", width: 760, height: 480 }];

/** A page of our own: `body` is HTML, `chains` is [[element id, chain], ...]. */
export const page = (base, body, chains, lib = "/lib/raster-ops.js") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title>
<style>body { margin: 0; font-family: Arial, Helvetica, sans-serif; background: #ffffff; }</style></head><body>${body}
${start(base + lib, chains)}</body></html>`;

/**
 * A white box with large and small dark text. The box is inside the effect's
 * element, whose own background is not part of a live canvas, and every margin
 * is inline, because a snapshot has no stylesheet.
 */
export const box = (id, h1 = "") => `<div id="${id}" style="width: 368px;"><div style="padding: 24px; background: #ffffff; color: #111827;">
<h1 style="margin: 0; font-size: 32px; line-height: 1.2; ${h1}">Winter relay</h1><p style="margin: 0; font-size: 16px; line-height: 1.5;">Three steady sessions and one long one.</p></div></div>`;
