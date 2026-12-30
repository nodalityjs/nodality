// check-cli.test.mjs — check_page without the MCP server.
//
// check_page was reachable only as an MCP tool. In a session where the server
// was not loaded (project MCP servers need approving) an agent could not run
// it at all: the module was not exported and no command reached it. Now it is
// `nodality/check` and `npx nodality check <file> [--base=<url>]`, exiting 1
// on findings so it can gate a build. Needs Playwright; skipped without.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "./helpers/effect-pages.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const BIN = path.join(ROOT, "bin", "nodality.mjs");
const dir = mkdtempSync(path.join(tmpdir(), "nodality-check-"));
const page = (name, body) => {
	const f = path.join(dir, name);
	writeFileSync(f, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body>${body}</body></html>`);
	return f;
};
const run = (...args) => spawnSync(process.execPath, [BIN, "check", ...args], { encoding: "utf8", cwd: dir, timeout: 120000 });
const noPlaywright = (r) => /playwright/i.test(r.stderr) && r.status === 1 && !r.stdout;

test("the package exports check_page as nodality/check", async () => {
	const mod = await import("nodality/check");
	assert.equal(typeof mod.checkPage, "function");
});

test("a clean page exits 0; a page with a finding exits 1 and names it", (t) => {
	const ok = run(page("ok.html", "<main><h1>Hello</h1><p>Readable text.</p></main>"));
	if (noPlaywright(ok)) return t.skip("playwright not installed");
	assert.equal(ok.status, 0, ok.stdout + ok.stderr);
	assert.match(ok.stdout, /✓ .*ok\.html/);

	const bad = run(page("bad.html", "<main><h1>Form</h1><input type='text'></main>"));
	assert.equal(bad.status, 1);
	assert.match(bad.stdout, /✗ .*bad\.html/);
	assert.match(bad.stdout, /CONTROL_WITHOUT_LABEL/);
	assert.match(bad.stdout, /→ /, "the repair is printed");
});

test("no file is a usage error, not a crash", () => {
	const r = run();
	assert.equal(r.status, 1);
	assert.match(r.stderr, /name one or more HTML files/);
});


// An effect's page for the command. Scripts load from the package on disk,
// inlined, because `check` reads one file and starts no server.
const effectPage = (name, chain) => {
	const f = path.join(dir, name);
	writeFileSync(f, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body><div id="host" style="width: 368px;"><div style="padding: 24px; background: #ffffff; color: #111827;"><h1 style="margin: 0; font-size: 32px;">Winter\u009b2J\u202e relay</h1></div></div>
<script type="module">import { applyRasterPipeline } from "${lib}/lib/raster-ops.js";
applyRasterPipeline(document.getElementById("host"), ${JSON.stringify(chain)}, { resolution: 1 });</script></body></html>`);
	return f;
};
let lib, server;
before(async () => {
	server = await serve();
	lib = server.url;
});
after(() => server.close());
const checked = (...args) => new Promise((resolve) => {
	// Not spawnSync: the server above has to answer meanwhile.
	const p = spawn(process.execPath, [BIN, "check", ...args], { cwd: dir });
	const out = { stdout: "", stderr: "" };
	for (const k of ["stdout", "stderr"]) p[k].on("data", (d) => { out[k] += d; });
	p.on("close", (status) => resolve({ ...out, status }));
});

test("an effect that hides the text exits 1 and names the op, and --no-effects leaves it out", async (t) => {
	const f = effectPage("hidden.html", [{ op: "aberration", amount: 1.1 }, { op: "duotone", colors: ["#5e7968", "#3d6146"] }]);
	const r = await checked(f, `--base=${lib}/`);
	if (noPlaywright(r)) return t.skip("playwright not installed");
	assert.equal(r.status, 1, r.stdout + r.stderr);
	assert.match(r.stdout, /EFFECT_LOW_CONTRAST {2}#host > div > h1/);
	assert.match(r.stdout, /op 1 \(duotone\)/);
	// The page's own control characters do not reach the terminal.
	assert.match(r.stdout, /"Winter2J relay" needs/);
	assert.match(r.stdout, /effects measured in (Chrome|Playwright's Chromium) \d/);
	const off = await checked(f, `--base=${lib}/`, "--no-effects");
	assert.equal(off.status, 0, off.stdout);
	assert.doesNotMatch(off.stdout, /EFFECT|measured/);
});

test("a warning is printed and exits 0, and what was not measured is said", async (t) => {
	const r = await checked(effectPage("torn.html", [{ op: "flow", strength: 40, scale: 30, speed: 0 }, { op: "offset", by: "hover" }]), `--base=${lib}/`);
	if (noPlaywright(r)) return t.skip("playwright not installed");
	assert.equal(r.status, 0, r.stdout + r.stderr);
	assert.match(r.stdout, /✓ .*torn\.html — 1 warning\(s\)/);
	assert.match(r.stdout, /warning: EFFECT_BREAKS_TEXT/);
	assert.match(r.stdout, /not measured: #host, op 1 \(offset\) .*pointer/);
});

test("SIGTERM ends a check that is under way", async (t) => {
	// Playwright answers SIGTERM by closing its browser, and the command went
	// on to print a pass and exit 0. Sent once the page asks for the library,
	// so a browser is open by then.
	const f = path.join(dir, "ticker.html");
	writeFileSync(f, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>t</title></head><body><div id="box"></div>
<script type="module">import { applyRasterPipeline } from "${lib}/lib/raster-ops.js";
setInterval(() => { const p = document.createElement("p"); p.textContent = "News"; box.replaceChildren(p); applyRasterPipeline(p, [{ op: "aberration", amount: 1 }]); }, 300);</script></body></html>`);
	const from = server.asked.length;
	const p = spawn(process.execPath, [BIN, "check", f, `--base=${lib}/`], { cwd: dir });
	let out = "";
	for (const k of ["stdout", "stderr"]) p[k].on("data", (d) => { out += d; });
	const ended = new Promise((r) => p.on("close", (status, signal) => r({ status, signal })));
	const asked = setInterval(() => { if (server.asked.slice(from).includes("/lib/raster-ops.js")) { clearInterval(asked); p.kill("SIGTERM"); } }, 20);
	const late = setTimeout(() => p.kill("SIGKILL"), 60000);
	const end = await ended;
	clearInterval(asked); clearTimeout(late);
	if (/npm install --save-dev playwright/.test(out)) return t.skip("playwright not installed");
	assert.deepEqual(end, { status: 143, signal: null }, out);
	assert.doesNotMatch(out, /✓/);
});

test("without Playwright the report is the one 1.6.0 gave", async () => {
	// The library alone, in a folder from which no playwright resolves.
	const bare = mkdtempSync(path.join(tmpdir(), "nodality-bare-"));
	cpSync(path.join(ROOT, "lib"), path.join(bare, "lib"), { recursive: true });
	writeFileSync(path.join(bare, "package.json"), '{"type":"module"}');
	const r = spawnSync(process.execPath, ["-e", `import("./lib/check-page.js").then((m) => m.checkPage("<p>x</p>")).then((r) => console.log(JSON.stringify(r)))`],
		{ cwd: bare, encoding: "utf8", env: { ...process.env, NODE_PATH: "" } });
	const report = JSON.parse(r.stdout);
	assert.deepEqual(Object.keys(report), ["ok", "errors"]);
	assert.equal(report.errors[0].code, "MISSING_PEER_DEPENDENCY");
	assert.deepEqual(report.errors[0].suggestions, ["npm install --save-dev playwright", "npx playwright install chromium"]);
});
