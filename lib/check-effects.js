/*!
 * nodality v1.7.0
 * (c) 2026 Filip Vabrousek
 * License: MIT
 */

/**
 * What a raster effect does to the text it is drawn over.
 *
 * check_page compares the colours in the page's styles. An effect redraws the
 * element on a canvas, so those colours say nothing about what a visitor sees:
 * a halftone screen can take a 14:1 paragraph under 4.5:1 with every style
 * unchanged. This renders the page with its effects and without them, compares
 * the pixels, and names the op that makes the difference.
 *
 * The method and the measuring code (contrast, letter shape, lost content,
 * leave-one-out attribution) are ported from the checker of paper P12:
 *
 *   Copyright (c) 2026 Filip Vabroušek, Roman Jašek, Radek Vala
 *   Released under the MIT License.
 *   Source: "computers-p12-data-code" v2, data/harness/{checker,contrast,
 *   shape,render}.mjs and runtime.js, https://doi.org/10.5281/zenodo.24307023
 *
 *   Permission is hereby granted, free of charge, to any person obtaining a
 *   copy of this software and associated documentation files (the "Software"),
 *   to deal in the Software without restriction, including without limitation
 *   the rights to use, copy, modify, merge, publish, distribute, sublicense,
 *   and/or sell copies of the Software, and to permit persons to whom the
 *   Software is furnished to do so, subject to the following conditions: The
 *   above copyright notice and this permission notice shall be included in all
 *   copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED
 *   "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT
 *   NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR
 *   PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT
 *   HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN
 *   ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
 *   CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *
 * What it does not do: time a frame, name the parameter at fault, or repair
 * anything. An effect that moves is measured at one moment, and one that
 * follows the pointer is measured at rest. The report says which.
 */
import { REGISTRY } from "./raster-ops.js";

/** WCAG 2.x contrast minimum, and the letter-shape score P12 settled on. */
export const EFFECT_LIMITS = Object.freeze({ normal: 4.5, large: 3, shape: 0.82 });

// The clock every effect is drawn at, in ms. Any fixed value would do.
const FROZEN_MS = 1000;
// A host taller than the window is measured one window at a time.
const MAX_TILES = 12;
// The page counts as started once no effect has attached for this long, and
// at the latest after START_MS: a ticker adds effects for as long as it runs.
const QUIET_MS = 500, START_MS = 8000;
// The whole check, every render of every width.
const LIMIT_MS = 180000;

/* ── In the browser: the measuring maths ─────────────────────────────── */

/**
 * Contrast and letter shape from screenshots. One self-contained function,
 * because it also crosses into the browser as source text. An image is
 * `{ width, height, data }` with RGBA bytes, a box is `{ x, y, w, h }`.
 */
export function effectMath() {
    const CORE_FRACTION = 0.95, MIN_INK = 12;
    const SHAPE = { rel: 0.05, win: 1, search: 12 };
    const LIN = Array.from({ length: 256 }, (_, i) => {
        const c = i / 255;
        return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    const relLum = (r, g, b) => 0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b];
    const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];

    /**
     * `full` is the page as drawn, `bg` the same page with every glyph made
     * transparent. Inside the box, the text is where the two differ. Only the
     * core of the glyphs counts, because their edges are mixtures. The text's
     * luminance is compared with what is drawn behind those same pixels.
     */
    const elementContrast = (full, bg, box) => {
        const W = full.width, H = full.height;
        const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y);
        const x1 = Math.min(W, box.x + box.w), y1 = Math.min(H, box.y + box.h);
        const ds = [], idx = [];
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
            const i = (y * W + x) * 4;
            const dr = full.data[i] - bg.data[i], dg = full.data[i + 1] - bg.data[i + 1], db = full.data[i + 2] - bg.data[i + 2];
            ds.push(Math.sqrt(dr * dr + dg * dg + db * db));
            idx.push(i);
        }
        const dref = ds.length ? quantile([...ds].sort((a, b) => a - b), 0.995) : 0;
        if (!(dref >= MIN_INK)) return { contrast: 1, visible: false };
        const text = [], behind = [];
        for (let k = 0; k < ds.length; k++) {
            if (ds[k] < CORE_FRACTION * dref) continue;
            const i = idx[k];
            text.push(relLum(full.data[i], full.data[i + 1], full.data[i + 2]));
            behind.push(relLum(bg.data[i], bg.data[i + 1], bg.data[i + 2]));
        }
        text.sort((a, b) => a - b);
        behind.sort((a, b) => a - b);
        return { contrast: ratio(quantile(text, 0.5), quantile(behind, 0.5)), visible: true };
    };

    const luma = (img) => {
        const n = img.width * img.height, o = new Float32Array(n);
        for (let i = 0; i < n; i++) o[i] = 0.299 * img.data[4 * i] + 0.587 * img.data[4 * i + 1] + 0.114 * img.data[4 * i + 2];
        return o;
    };
    const blur = (a, W, H, s) => {
        if (!s) return a;
        const r = Math.ceil(3 * s), k = [];
        let t = 0;
        for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * s * s)); k.push(v); t += v; }
        const b = new Float32Array(a.length), c = new Float32Array(a.length);
        const cl = (v, m) => (v < 0 ? 0 : v > m ? m : v);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            let v = 0;
            for (let i = -r; i <= r; i++) v += k[i + r] * a[y * W + cl(x + i, W - 1)];
            b[y * W + x] = v / t;
        }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            let v = 0;
            for (let i = -r; i <= r; i++) v += k[i + r] * b[cl(y + i, H - 1) * W + x];
            c[y * W + x] = v / t;
        }
        return c;
    };

    /**
     * One score per window about a character wide: how well the letters of the
     * page without the effect (T) can be found in the page with it (V).
     * Normalised cross-correlation, best shift within a few pixels, absolute
     * value, so moving or inverting the text is not breaking it.
     */
    const windowScores = (T, V, W, H, box, fontSize) => {
        const w = Math.max(10, Math.round(SHAPE.win * fontSize)), h = Math.max(8, Math.round(1.15 * fontSize)), out = [];
        const x0 = Math.max(0, box.x), y0 = Math.max(0, box.y), x1 = Math.min(W, box.x + box.w), y1 = Math.min(H, box.y + box.h);
        const nx = Math.max(1, Math.round((x1 - x0) / w)), ny = Math.max(1, Math.round((y1 - y0) / h));
        for (let a = 0; a < ny; a++) for (let b = 0; b < nx; b++) {
            const wx = nx === 1 ? x0 : Math.round(x0 + (x1 - x0 - w) * b / (nx - 1));
            const wy = ny === 1 ? y0 : Math.round(y0 + (y1 - y0 - h) * a / (ny - 1));
            const ww = Math.min(w, x1 - wx), hh = Math.min(h, y1 - wy);
            if (ww < 6 || hh < 6) continue;
            const n = ww * hh;
            let mt = 0, ink = 0, mx = 0;
            for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) {
                const v = T[(wy + y) * W + wx + x];
                mt += v;
                mx = Math.max(mx, Math.abs(v));
            }
            if (mx < 8) continue;
            for (let y = 0; y < hh; y++) for (let x = 0; x < ww; x++) if (Math.abs(T[(wy + y) * W + wx + x]) > 0.4 * mx) ink++;
            if (ink < 0.04 * n) continue;
            mt /= n;
            let st = 0;
            const t = new Float32Array(n);
            for (let y = 0, i = 0; y < hh; y++) for (let x = 0; x < ww; x++, i++) { t[i] = T[(wy + y) * W + wx + x] - mt; st += t[i] * t[i]; }
            const at = (dx, dy) => {
                const sx = wx + dx, sy = wy + dy;
                if (sx < 0 || sy < 0 || sx + ww > W || sy + hh > H) return 0;
                let s = 0, ss = 0, st2 = 0;
                for (let y = 0, i = 0; y < hh; y++) {
                    const row = (sy + y) * W + sx;
                    for (let x = 0; x < ww; x++, i++) { const v = V[row + x]; s += v; ss += v * v; st2 += v * t[i]; }
                }
                const vv = ss - s * s / n;
                return vv < 1e-3 * n ? 0 : Math.abs(st2) / Math.sqrt(vv * st);
            };
            let best = at(0, 0), bx = 0, by = 0;
            const R = SHAPE.search, vy = Math.min(R, Math.round(0.7 * fontSize));
            for (let dy = -vy; dy <= vy; dy += 2) for (let dx = -R; dx <= R; dx += 2) { const c = at(dx, dy); if (c > best) { best = c; bx = dx; by = dy; } }
            for (let dy = by - 1; dy <= by + 1; dy++) for (let dx = bx - 1; dx <= bx + 1; dx++) { const c = at(dx, dy); if (c > best) best = c; }
            out.push(best);
        }
        return out;
    };

    /** 1 is the same letters. The lower quartile of the windows decides. */
    const shapeScorer = (base, baseBg, full) => {
        const W = full.width, H = full.height, a = luma(base), b = luma(baseBg), v = luma(full);
        const d = new Float32Array(a.length), cache = new Map();
        for (let i = 0; i < a.length; i++) d[i] = a[i] - b[i];
        return (box, fontSize) => {
            if (!cache.has(fontSize)) cache.set(fontSize, { T: blur(d, W, H, SHAPE.rel * fontSize), V: blur(v, W, H, SHAPE.rel * fontSize) });
            const m = cache.get(fontSize), s = windowScores(m.T, m.V, W, H, box, fontSize);
            if (!s.length) return 1;
            s.sort((x, y) => x - y);
            return s[Math.floor((s.length - 1) * 0.25)];
        };
    };

    return { elementContrast, shapeScorer };
}

/* ── In the browser: driving the page ────────────────────────────────── */

/**
 * Installed before any page script runs. `omit` says which ops to leave out:
 * `{ all: true }`, or `{ [chain path]: [op numbers] }`, or "plain" in place
 * of the numbers for the pipeline with no op in it. `noInk` makes every
 * glyph in an effect's element transparent before the effect starts.
 */
const INSTALL = ({ omit, noInk, now }) => {
    const chains = new Map(), passing = new Set();
    let current = null, seq = 0, lastNew = performance.now();
    const raf = () => new Promise((r) => requestAnimationFrame(() => r()));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const soon = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), sleep(ms)]);

    // The pipeline's own canvas and wrapper are not part of the page.
    const up = (n) => {
        let p = n.parentElement;
        while (p && p.parentElement && p.parentElement.matches("canvas[data-nodality-raster]")) p = p.parentElement.parentElement;
        return p;
    };
    // The same selector check_page writes for its other findings.
    const path = (el) => {
        const parts = [];
        for (let n = el; n && n !== document.body; n = up(n)) {
            // An id two elements share names neither of them.
            if (n.id && document.querySelectorAll(`#${CSS.escape(n.id)}`).length === 1) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
            const sibs = n.parentElement ? [...n.parentElement.children].filter((x) => x.tagName === n.tagName) : [];
            const tag = n.tagName.toLowerCase();
            parts.unshift(sibs.length > 1 ? `${tag}:nth-of-type(${sibs.indexOf(n) + 1})` : tag);
        }
        return parts.join(" > ") || el.tagName.toLowerCase();
    };
    const nod = (el) => { const n = el.closest("[data-nod]"); return (n && n.getAttribute("data-nod")) || null; };

    // Numbered depth first, parent before children, the way the pipeline
    // numbers the ops of a chain (flattenRaster).
    const flat = (nodes, out, parent) => {
        for (const n of nodes || []) {
            if (!n || !n.op) continue;
            const i = out.length;
            const more = { ...(n.live === false ? { live: false } : {}), ...(n.mono ? { mono: true } : {}) };
            out.push({ op: n.op, by: n.by || null, as: n.as || null, masked: n.masked || null, parent, ...more });
            if (n.op === "merge") { flat(n.a, out, i); flat(n.b, out, i); }
        }
        return out;
    };
    const prune = (nodes, drop, c) => {
        const out = [];
        for (const n of nodes || []) {
            if (!n || !n.op) continue;
            const i = c.i++;
            let copy = n;
            if (n.op === "merge") copy = { ...n, a: prune(n.a, drop, c), b: prune(n.b, drop, c) };
            if (!drop.includes(i)) out.push(copy);
        }
        return out;
    };

    const hideInk = (root) => {
        for (const el of [root, ...root.querySelectorAll("*")]) {
            if (!el.style || el.matches("canvas[data-nodality-raster]")) continue;
            const cs = getComputedStyle(el), set = (p, v) => el.style.setProperty(p, v, "important");
            // Gradient text: the ink is the background.
            if (/text/.test(cs.backgroundClip || cs.webkitBackgroundClip || "")) set("background", "none");
            for (const p of ["color", "-webkit-text-fill-color", "-webkit-text-stroke-color", "text-decoration-color", "caret-color"]) set(p, "transparent");
            set("text-shadow", "none");
            if (/^(text|tspan|textPath)$/.test(el.tagName)) { set("fill", "transparent"); set("stroke", "transparent"); }
        }
    };

    // blobs places its drifters with Math.random. The same numbers in every
    // render, or two renders of one page would differ on their own.
    let state = 1;
    Math.random = () => {
        state = (state + 0x6D2B79F5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const nodesFor = (key, nodes) => {
        if (omit.all) return null;
        const drop = omit[key];
        if (!drop) return nodes;
        // The pipeline by itself, drawn the same way: an op at 0 changes no pixel.
        if (drop === "plain") return [{ op: "halftone", amount: 0 }];
        if (drop === "plain snapshot") return [{ op: "halftone", amount: 0, live: false }];
        const left = prune(nodes, drop, { i: 0 });
        return left.length ? left : null;
    };

    const texts = (host) => {
        const out = [], hosts = [...chains.values()].map((c) => c.el);
        const o = host.getBoundingClientRect(), ox = Math.floor(o.left), oy = Math.floor(o.top);
        for (const el of [host, ...host.querySelectorAll("*")]) {
            const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
            if (!own.length || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) continue;
            // An effect inside an effect: the inner one answers for its text.
            let inner = el;
            while (inner && !hosts.includes(inner)) inner = up(inner);
            if (inner !== host) continue;
            const cs = getComputedStyle(el);
            if (cs.visibility === "hidden") continue;
            const range = document.createRange();
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            for (const n of own) {
                range.selectNodeContents(n);
                for (const r of range.getClientRects()) {
                    if (r.width < 1 || r.height < 1) continue;
                    x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
                }
            }
            if (!(x1 > x0)) continue;
            const size = parseFloat(cs.fontSize) || 16, weight = parseInt(cs.fontWeight, 10) || 400;
            out.push({
                path: path(el), tag: el.tagName.toLowerCase(),
                text: own.map((n) => n.textContent.trim()).join(" ").replace(/\s+/g, " ").slice(0, 60),
                box: { x: Math.floor(x0) - ox, y: Math.floor(y0) - oy, w: Math.ceil(x1) - Math.floor(x0), h: Math.ceil(y1) - Math.floor(y0) },
                fontSize: size, large: size >= 24 || (size >= 18.66 && weight >= 700),
            });
        }
        return out;
    };

    /** What a snapshot of this element cannot carry (see snapshotToImage). */
    const losses = async (host) => {
        const out = [], css = [], frames = new Set();
        const imgs = [...host.querySelectorAll("img")];
        const kids = [...host.children];
        const sole = host.tagName === "IMG" ? host : (kids.length === 1 && kids[0].tagName === "IMG" ? kids[0] : null);
        for (const img of imgs) {
            const src = img.currentSrc || img.src || "";
            if (!src || src.startsWith("data:") || img === sole) continue;
            if (!img.getClientRects().length) continue;
            out.push({ path: path(img), lost: "image", what: src.replace(/^https?:\/\/[^/]+/, "").slice(0, 120) });
        }
        const loaded = new Set();
        for (const f of document.fonts) if (f.status === "loaded") loaded.add(f.family.replace(/^['"]|['"]$/g, "").toLowerCase());
        if (loaded.size) {
            for (const sheet of [...document.styleSheets]) {
                let text = "";
                try { text = [...sheet.cssRules].map((r) => r.cssText).join("\n"); } catch (e) {
                    try { const r = await fetch(sheet.href, { mode: "cors" }); if (r.ok) text = await r.text(); } catch (e2) { /* refused */ }
                }
                for (const b of text.match(/@font-face\s*{[^}]*}/gi) || []) {
                    const family = (/font-family\s*:\s*(['"]?)([^;'"]+)\1/i.exec(b) || [])[2];
                    const url = (/url\((['"]?)([^)'"]+)\1\)/i.exec(b) || [])[2];
                    if (family && url) css.push({ family: family.trim().toLowerCase(), url: new URL(url, sheet.href || location.href).href });
                }
            }
        }
        const embeds = new Map();
        const canEmbed = async (family) => {
            if (!embeds.has(family)) {
                let ok = false;
                for (const f of css) {
                    if (ok || f.family !== family) continue;
                    try { ok = (await fetch(f.url, { mode: "cors" })).ok; } catch (e) { /* refused */ }
                }
                embeds.set(family, ok);
            }
            return embeds.get(family);
        };
        for (const sheet of [...document.styleSheets]) {
            try { for (const r of sheet.cssRules) if (r instanceof CSSKeyframesRule) frames.add(r.name); } catch (e) { /* another origin */ }
        }
        for (const el of [host, ...host.querySelectorAll("*")]) {
            if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
                const family = getComputedStyle(el).fontFamily.split(",")[0].trim().replace(/^['"]|['"]$/g, "").toLowerCase();
                if (loaded.has(family) && !(await canEmbed(family))) out.push({ path: path(el), lost: "web font", what: family });
            }
            // Read from the styles, not from getAnimations(): Chrome 159 can
            // leave an animation unstarted for good when its @keyframes arrive
            // late, and the finding then came and went between runs. One that
            // ends is over by the time anybody reads, so only endless ones.
            const cs = getComputedStyle(el), counts = cs.animationIterationCount.split(", ");
            const endless = cs.animationName.split(", ").filter((n, i) => n !== "none" && counts[i % counts.length] === "infinite" &&
                (frames.has(n) || el.getAnimations().some((a) => a.animationName === n)));
            if (endless.length) out.push({ path: path(el), lost: "CSS animation", what: endless.join(", ") });
        }
        return out;
    };

    // A picture of a moving page differs from the next one. What ends is moved
    // to its end, what repeats is taken off.
    const holdStill = () => {
        for (const a of document.getAnimations()) {
            if (a.timeline !== document.timeline) continue;
            try {
                const end = a.effect && a.effect.getComputedTiming().endTime;
                if (Number.isFinite(end)) a.finish();
                else a.cancel();
            } catch (e) { /* no effect, or a playback rate of 0 */ }
        }
        for (const v of document.querySelectorAll("video")) v.pause();
    };

    window.__NODALITY_EFFECT_CHECK__ = {
        now,
        chain(el, nodes, transition) {
            // A view transition or a morph is over in a moment, not a state
            // the text is read in.
            if (transition) { current = null; return nodes; }
            const key = path(el);
            const run = nodesFor(key, nodes);
            state = 1;
            const known = chains.get(key);
            if (known && known.el === el) {
                current = known;
                known.next = flat(nodes, [], null);
                return run;
            }
            current = { key, el, seq: seq++, ops: flat(nodes, [], null), nod: nod(el), run: !!run, handle: null, times: 0 };
            chains.set(key, current);
            lastNew = performance.now();
            if (noInk) hideInk(el);
            return run;
        },
        attached(el, handle) {
            if (!current) { passing.add(handle.canvas); return; } // a transition
            // Started again, the page is no less ready, so that is not news.
            if (!current.handle) lastNew = performance.now();
            if (current.next) current.ops = current.next;
            current.handle = handle;
            current.times++;
            current = null;
        },

        /**
         * Every effect on the page, once it has stopped starting new ones, or
         * after `limitMs`. `dead` are effects an earlier render saw not start.
         */
        async started({ quietMs, limitMs, dead }) {
            const t0 = performance.now(), since = () => performance.now() - t0;
            // Nothing is drawn on an element without a box, a closed menu for
            // one, however long the wait.
            const hidden = (c) => !c.el.getClientRects().length;
            const waiting = () => [...chains.values()].some((c) => c.run && !c.handle && !dead.includes(c.key) && !hidden(c));
            let cut = false;
            const quiet = async (ms) => {
                const busy = () => performance.now() - lastNew < ms || (waiting() && since() < 4500);
                while (since() < limitMs && busy()) await sleep(25);
                cut = cut || busy();
            };
            await quiet(quietMs);
            // Some start when they come into view: once down the page and back.
            const end = document.documentElement.scrollHeight - innerHeight;
            if (end > 1) {
                const step = Math.max(innerHeight * 0.9, end / 30);
                for (let y = step; y < end + step; y += step) {
                    window.scrollTo({ top: Math.min(y, end), left: 0, behavior: "instant" });
                    await raf(); await raf();
                }
                window.scrollTo({ top: 0, left: 0, behavior: "instant" });
                await raf();
                await quiet(quietMs / 2);
            }
            await soon(document.fonts.ready, 5000);
            await soon(Promise.all([...document.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })))), 5000);
            const attached = new Set([...chains.values()].filter((c) => c.handle).map((c) => c.handle.canvas));
            return {
                chains: [...chains.values()].sort((a, b) => a.seq - b.seq).map((c) => ({
                    key: c.key, ops: c.ops, nod: c.nod, started: !!c.handle, hidden: hidden(c),
                    video: !!c.el.querySelector("video"),
                })),
                // Drawn by a copy of the library that does not know this hook.
                foreign: [...document.querySelectorAll("canvas[data-nodality-raster]")].filter((n) => !attached.has(n) && !passing.has(n)).length,
                transitions: [...passing].filter((n) => n && n.isConnected).length,
                cut, // new ones were still starting when the time was up
            };
        },
        async losses(key) { return losses(chains.get(key).el); },
        /** How often the page has started this effect. */
        times(key) { const c = chains.get(key); return c ? c.times : 0; },
        /** Whether the browser has taken this effect's drawing context away. */
        gone(key) {
            const canvas = (chains.get(key).handle || {}).canvas;
            if (!canvas || !canvas.isConnected) return false; // the page ended it
            const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
            return !!gl && gl.isContextLost();
        },

        /** Scroll part `k` of an effect's element into view and wait for it to be drawn. */
        async show(key, k) {
            const c = chains.get(key);
            if (!c || !c.el.isConnected) return null;
            const box = () => c.el.getBoundingClientRect(), times = c.times;
            const step = Math.max(200, innerHeight - 120);
            const top = box().top + scrollY;
            // Centred when it fits, which is also where `by: "scroll"` is halfway.
            const y = box().height <= innerHeight ? top - (innerHeight - box().height) / 2 : top + k * step;
            window.scrollTo({ top: Math.round(y), left: 0, behavior: "instant" });
            await raf(); await raf(); await raf();
            holdStill();
            await raf();
            const b = box();
            const x0 = Math.max(0, Math.floor(b.left)), y0 = Math.max(0, Math.floor(b.top));
            const x1 = Math.min(innerWidth, Math.ceil(b.right)), y1 = Math.min(innerHeight, Math.ceil(b.bottom));
            if (x1 - x0 < 2 || y1 - y0 < 2) return null;
            let drawn = true;
            if (noInk) hideInk(c.el);
            if (c.handle) {
                // A snapshot is taken again, now that fonts and images are in.
                // Live content repaints on its own.
                if (c.handle.backend === "snapshot") await soon(c.handle.refresh(), 8000);
                const t0 = performance.now();
                while (c.handle.sourceAt((x0 + x1) / 2, (y0 + y1) / 2) === null) {
                    // Started anew each time before it could draw: no use waiting.
                    if (performance.now() - t0 > 8000 || c.times > times + 4) { drawn = false; break; }
                    await raf();
                }
            }
            for (let i = 0; i < 4; i++) await raf();
            await sleep(60);
            return {
                drawn, times, backend: c.handle ? c.handle.backend : null,
                clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
                // Where the picture sits inside the element.
                at: { x: x0 - Math.floor(b.left), y: y0 - Math.floor(b.top) },
                tiles: b.height <= innerHeight ? 1 : Math.ceil((b.height - innerHeight) / step) + 1,
                texts: omit.all ? texts(c.el) : [],
            };
        },
    };
};

/** In a blank page: keeps decoded screenshots and compares them. */
const LAB = (mathSource) => {
    const math = (0, eval)(`(${mathSource})`)();
    const images = new Map();
    window.lab = {
        async add(id, base64) {
            const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
            const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }), { colorSpaceConversion: "none" });
            const c = new OffscreenCanvas(bmp.width, bmp.height);
            const ctx = c.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(bmp, 0, 0);
            images.set(id, ctx.getImageData(0, 0, bmp.width, bmp.height));
        },
        clear() { images.clear(); },
        // The four pictures share a size unless the effect resized its element.
        compare({ full, bg, base, baseBg, texts }) {
            const four = [full, bg, base, baseBg].map((id) => images.get(id));
            const w = Math.min(...four.map((i) => i.width)), h = Math.min(...four.map((i) => i.height));
            const [f, b, f0, b0] = four.map((i) => {
                if (i.width === w && i.height === h) return i;
                const data = new Uint8ClampedArray(w * h * 4);
                for (let y = 0; y < h; y++) data.set(i.data.subarray(y * i.width * 4, (y * i.width + w) * 4), y * w * 4);
                return { width: w, height: h, data };
            });
            const shape = full === base ? () => 1 : math.shapeScorer(f0, b0, f);
            return texts.map((t) => ({ ...math.elementContrast(f, b, t.box), shape: shape(t.box, t.fontSize) }));
        },
    };
};

/* ── Here: which renders to make, and what they mean ─────────────────── */

const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
const fieldOf = (op) => (op.masked === true ? "mask" : op.masked || null);
const isField = (op) => !!(REGISTRY[op.op] && REGISTRY[op.op].producesField);

/**
 * The ops that can be left out one at a time. `mask` and `noise` draw nothing
 * themselves, they limit another op, so they are not left out alone: they go
 * with the last op that reads them, and are named beside it.
 */
export function leaveOneOut(ops) {
    const units = [];
    ops.forEach((op, i) => {
        if (isField(op)) return;
        const inside = (j) => { for (let p = j; p != null; p = ops[p].parent) if (p === i) return true; return false; };
        const drop = ops.map((_, j) => j).filter(inside);
        const reads = [...new Set(drop.map((j) => fieldOf(ops[j])).filter(Boolean))];
        const fields = [];
        for (const name of reads) {
            const still = ops.some((o, j) => !drop.includes(j) && fieldOf(o) === name);
            ops.forEach((o, j) => {
                if (!isField(o) || (o.as || "mask") !== name || drop.includes(j)) return;
                fields.push(j);
                if (!still) drop.push(j);
            });
        }
        units.push({ op: i, name: op.op, drop: drop.sort((a, b) => a - b), fields, whole: ops.every((o, j) => drop.includes(j) || isField(o)) });
    });
    return units;
}

/** Ops a page at rest does not show, with the reason. */
function atRest(ops) {
    const out = [];
    ops.forEach((o, i) => {
        const def = REGISTRY[o.op] || {};
        const by = o.by || def.defaultDriver || null;
        if (o.op === "stir") out.push({ op: i, name: o.op, why: "it shows only while the pointer moves" });
        else if (by === "hover") out.push({ op: i, name: o.op, why: "it shows only while the pointer is over the element" });
        else if (by === "mouse" || o.op === "blobs") out.push({ op: i, name: o.op, why: "it follows the pointer, and was measured only at its resting place" });
        else if (o.op === "echo") out.push({ op: i, name: o.op, why: "it shows only while the content changes" });
        else if (by === "scroll") out.push({ op: i, name: o.op, why: "it follows the scroll position, and was measured only with the element in the middle of the window" });
    });
    return out;
}

// `dither` reads its two colours only with `mono`.
const colours = (op) => (op.op === "duotone" ? "the two `colors`"
    : op.op === "halftone" || (op.op === "dither" && op.mono) ? "`ink` and `paper`" : null);

/** Exported for the tests. */
export function suggest(code, unit, ops) {
    const name = `op ${unit.op} (${unit.name})`;
    const params = Object.keys((REGISTRY[unit.name] && REGISTRY[unit.name].doc && REGISTRY[unit.name].doc.params) || {});
    const knob = ["amount", "strength", "size", "lift", "alpha"].find((k) => params.includes(k));
    const out = [];
    const pair = colours(ops[unit.op]);
    if (code === "EFFECT_LOW_CONTRAST" && pair) out.push(`move ${pair} of ${name} further apart`);
    if (knob) out.push(`lower \`${knob}\` on ${name}`);
    out.push(`leave ${name} out, or put the text outside the element it is on`);
    return out;
}

/**
 * Chrome first, because it draws effects from the live page. Playwright's own
 * Chromium goes through the snapshot fallback.
 */
async function openBrowser(chromium, which) {
    // The page is served by the check itself, so Chrome does not count it as
    // local, and would refuse it anything from another port on this machine.
    const args = ["--force-color-profile=srgb", "--disable-features=CalculateNativeWinOcclusion,LocalNetworkAccessChecks"];
    if (which !== "chromium") {
        try { return { browser: await chromium.launch({ channel: "chrome", args }), name: "Chrome" }; }
        catch (e) { if (which === "chrome") throw e; }
    }
    return { browser: await chromium.launch({ args }), name: "Playwright's Chromium" };
}

/** One attribute: its name, and its value in either quotes or in none. */
const ATTRIBUTE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
/** Whether a page has a script that runs. Structured data and import maps do not. */
const hasScript = (doc) => [...doc.matchAll(/<script\b([^>]*)>/gi)].some(([, attrs]) => {
    // Read one by one, so that `data-type` or a value is not taken for `type`.
    const found = [...attrs.matchAll(ATTRIBUTE)].find((a) => a[1].toLowerCase() === "type");
    const type = found && (found[2] ?? found[3] ?? found[4] ?? "").trim();
    return !type || /^module$|javascript|ecmascript/i.test(type);
});

/** Why a page with scripts may show no effect: what did not load, what threw. */
function listen(page, origin, into) {
    const add = (what, text) => into[what].add(String(text).split("\n")[0].replace(origin, "").slice(0, 160));
    const blocked = (u) => /cdn\.shopify\.com\/storefront\//.test(u);
    page.on("requestfailed", (q) => { if (q.resourceType() === "script" && !blocked(q.url())) add("failed", q.url()); });
    page.on("response", (q) => { if (q.status() >= 400 && q.request().resourceType() === "script") add("failed", q.url()); });
    // A server that answers any address with its start page.
    page.on("console", (m) => { const u = /^Failed to load module script/.test(m.text()) && m.location().url; if (u) add("failed", u); });
    page.on("pageerror", (e) => add("threw", (e && e.message) || e));
}
const few = (set) => [...set].slice(0, 3).join(", ") + (set.size > 3 ? ` and ${set.size - 3} more` : "");

/**
 * Measure every effect on a page. `doc` is a full HTML document. Returns null
 * when the page has no script, otherwise `{ errors, warnings, effects }`.
 * After `limitMs` it stops, and returns what it has with a note that says so.
 */
export async function checkEffects(doc, { chromium, viewports, base, waitUntil = "load", browser: which, limitMs = LIMIT_MS, startMs = START_MS } = {}) {
    // Effects are started by scripts. No script, no effect, no browser.
    if (!hasScript(doc)) return null;

    const url = base ? new URL(base).href : "http://nodality-check.invalid/";
    const { browser, name } = await openBrowser(chromium, which);
    const version = browser.version();
    const found = [], notMeasured = [], chainsOut = [], scripts = { failed: new Set(), threw: new Set() };
    let renders = 0;
    const work = async () => {
        const labPage = await browser.newPage();
        await labPage.evaluate(LAB, effectMath.toString());

        // The document is served under its own address, not set as content, so
        // its scripts and fonts count as same-origin and actually load.
        const open = async (vp, omit, noInk, dead = []) => {
            const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
            if (!renders) listen(page, new URL(url).origin, scripts);
            await page.route(/cdn\.shopify\.com\/storefront\//, (r) => r.abort());
            await page.route((u) => u.href === url, (r) => (r.request().isNavigationRequest()
                ? r.fulfill({ contentType: "text/html; charset=utf-8", body: doc }) : r.continue()));
            await page.addInitScript(INSTALL, { omit, noInk, now: FROZEN_MS });
            // A page that never goes quiet is still measured.
            await page.goto(url, { waitUntil }).catch((e) => { if (e.name !== "TimeoutError") throw e; });
            const start = await page.evaluate((q) => window.__NODALITY_EFFECT_CHECK__.started(q), { quietMs: QUIET_MS, limitMs: startMs, dead });
            renders++;
            return { page, start };
        };
        const shoot = async (page, key, id) => {
            const tiles = [];
            for (let k = 0; k < MAX_TILES; k++) {
                let t, png;
                // Again, when the page started the effect anew in between.
                for (let tries = 0; tries < 3; tries++) {
                    t = await page.evaluate(([c, n]) => window.__NODALITY_EFFECT_CHECK__.show(c, n), [key, k]);
                    if (!t) break;
                    png = await page.screenshot({ clip: t.clip, caret: "hide", animations: "allow" });
                    const [times, gone] = await page.evaluate((c) => { const h = window.__NODALITY_EFFECT_CHECK__; return [h.times(c), h.gone(c)]; }, key);
                    t.steady = times === t.times;
                    t.gone = gone;
                    if (t.steady) break;
                }
                if (!t) break;
                await labPage.evaluate(([i, b]) => window.lab.add(i, b), [`${id}/${k}`, png.toString("base64")]);
                tiles.push({ ...t, id: `${id}/${k}` });
                if (k + 1 >= t.tiles) break;
            }
            return tiles;
        };

        for (const vp of viewports) {
            const full = await open(vp, {}, false);
            const skip = (key, why, op) => notMeasured.push({ path: key, viewport: vp.name, why, ...(op || {}) });
            const live = [];
            if (full.start.foreign) skip("page", `${full.start.foreign} effect(s) are drawn by a Nodality older than 1.7.0, which this check cannot steer`);
            if (full.start.transitions) skip("page", `${full.start.transitions} transition(s) or morph(s) are over in a moment, so their text was not measured`);
            if (full.start.cut) skip("page", `effects were still starting after ${startMs / 1000} s, so any that started later were not measured`);
            const dead = full.start.chains.filter((c) => !c.started).map((c) => c.key);
            for (const c of full.start.chains) {
                if (!c.started) skip(c.key, c.hidden ? "its element is hidden, so the effect did not start" : "the effect never started");
                else if (c.video) skip(c.key, "it contains a video");
                else live.push(c);
            }
            if (!live.length) { await full.page.close(); continue; }

            const shots = { full: {}, fullBg: {}, base: {}, baseBg: {} };
            const each = async (session, into, tag, list = live) => {
                try { for (const c of list) into[c.key] = await shoot(session.page, c.key, `${vp.name}/${tag}/${c.key}`); }
                finally { await session.page.close(); }
            };
            await each(full, shots.full, "full");
            const snapshot = new Set(live.filter((c) => shots.full[c.key].some((t) => t.backend === "snapshot")).map((c) => c.key));
            const lost = {};
            await Promise.all([
                open(vp, {}, true, dead).then((s) => each(s, shots.fullBg, "fullBg")),
                open(vp, { all: true }, true).then((s) => each(s, shots.baseBg, "baseBg")),
                open(vp, { all: true }, false).then(async (s) => {
                    for (const key of snapshot) lost[key] = await s.page.evaluate((k) => window.__NODALITY_EFFECT_CHECK__.losses(k), key);
                    await each(s, shots.base, "base");
                }),
            ]);

            // The text of each part of an element, with boxes in that picture.
            const measure = async (key, full, bg) => {
                const out = [];
                for (let k = 0; k < shots.base[key].length; k++) {
                    const ids = [full, bg, shots.base[key], shots.baseBg[key]].map((l) => l[k] && l[k].id);
                    const texts = textsOf(shots.base[key], k);
                    if (!texts.length) continue;
                    if (ids.some((i) => !i)) { texts.forEach((t) => out.push({ ...t, contrast: null })); continue; }
                    const m = await labPage.evaluate((a) => window.lab.compare(a), { full: ids[0], bg: ids[1], base: ids[2], baseBg: ids[3], texts });
                    texts.forEach((t, i) => out.push({ ...t, contrast: r2(m[i].contrast), visible: m[i].visible, shape: r3(m[i].shape) }));
                }
                return new Map(out.map((t) => [t.path, t]));
            };

            const failing = [];
            for (const c of live) {
                const key = c.key, list = shots.full[key], ink = shots.fullBg[key] || [];
                if (!list.length || !(shots.base[key] || []).length) { skip(key, "it was not on screen"); continue; }
                if (!ink.length || !(shots.baseBg[key] || []).length) { skip(key, "the page did not show it every time it was loaded"); continue; }
                // Nothing to measure, and no op to blame. Not an error, because a
                // weak graphics card can lose a context on any page.
                if ([...list, ...ink].some((t) => t.gone)) {
                    const n = full.start.chains.filter((o) => o.started).length + full.start.foreign;
                    found.push({
                        level: "warning", code: "EFFECT_LOSES_CONTENT", path: key, got: "nothing drawn", key: `${key}|gone`,
                        suggestions: ["use fewer effects on one page, or start each one when it comes into view and destroy it when it leaves"],
                        valid: ["about 16 effects at once in Chrome"],
                        detail: `the browser stopped drawing this effect, so visitors may see nothing there. The page has ${n} effects at once, and ${n > 16
                            ? "that is more than a browser keeps drawing, about 16 in Chrome" : "a browser keeps about 16 in Chrome, or fewer on a weak graphics card"}. The text was not measured`,
                        nod: c.nod, op: null, opName: null, backend: list[0].backend, viewport: vp.name, worst: 0, effect: key,
                    });
                    continue;
                }
                if ([...list, ...ink].some((t) => !t.steady)) { skip(key, "the page keeps starting this effect again, so no picture of it holds still"); continue; }
                if ([...list, ...ink].some((t) => !t.drawn)) { skip(key, "the effect drew nothing within 8 s"); continue; }
                if (list[0].tiles > MAX_TILES) skip(key, `only its first ${MAX_TILES} windows were measured`);
                for (const r of atRest(c.ops)) skip(key, r.why, { op: r.op, opName: r.name });
                const before = await measure(key, shots.base[key], shots.baseBg[key]);
                const after = await measure(key, list, ink);
                const need = (t) => (t.large ? EFFECT_LIMITS.large : EFFECT_LIMITS.normal);
                const texts = [...after.values()].filter((t) => t.contrast !== null && before.get(t.path));
                const already = texts.filter((t) => before.get(t.path).contrast < need(t));
                if (already.length) skip(key, `${already.length} text element(s) are below the contrast minimum without the effect, so the effect is not blamed for them`);
                const faint = texts.filter((t) => t.contrast < need(t) && !already.includes(t));
                // A fallback typeface has other letters whatever the ops do.
                // That is the lost font, reported as such, not a broken shape.
                const noFont = new Set((lost[key] || []).filter((l) => l.lost === "web font").map((l) => l.path));
                const broken = texts.filter((t) => t.shape < EFFECT_LIMITS.shape && !noFont.has(t.path));
                if (texts.some((t) => noFont.has(t.path))) skip(key, "the snapshot loses the web font of some text, so the shape of its letters says nothing about the ops");
                chainsOut.push({ path: key, viewport: vp.name, ops: c.ops.map((o) => o.op), backend: list[0].backend,
                    texts: texts.map((t) => ({ path: t.path, contrast: t.contrast, without: before.get(t.path).contrast, shape: t.shape })) });
                if (snapshot.has(key)) {
                    const off = c.ops.findIndex((o) => o.live === false);
                    for (const l of lost[key] || []) {
                        found.push({
                            level: "warning", code: "EFFECT_LOSES_CONTENT", path: l.path, got: l.what, key: `${l.path}|${l.lost}`,
                            suggestions: off >= 0 ? [`remove \`live: false\` from op ${off} (${c.ops[off].op})`] : ["put it outside the element the effect is on"],
                            valid: ["a snapshot carries text, colours, boxes, inlined images and fonts it may fetch"],
                            detail: `drawn from a snapshot, the effect on ${key} loses this ${l.lost}`,
                            nod: c.nod, op: off >= 0 ? off : null, opName: off >= 0 ? c.ops[off].op : null, backend: "snapshot", viewport: vp.name, worst: 0,
                        });
                    }
                }
                if (faint.length || broken.length) failing.push({ c, backend: list[0].backend, before, faint, broken, need, noFont: noFont.size > 0, units: leaveOneOut(c.ops), without: [] });
            }

            // Text that already fails with no op in the pipeline is not the
            // fault of an op: drawing the element on a canvas moved it. A
            // snapshot has no margins, padding or sizes from a stylesheet, and
            // a live canvas lays some elements out at another width.
            if (failing.length) {
                const omit = Object.fromEntries(failing.map((f) => [f.c.key, f.backend === "snapshot" ? "plain snapshot" : "plain"]));
                const a = {}, b = {}, only = failing.map((f) => f.c);
                await Promise.all([
                    open(vp, omit, false, dead).then((s) => each(s, a, "plain", only)),
                    open(vp, omit, true, dead).then((s) => each(s, b, "plainBg", only)),
                ]);
                for (const f of failing) {
                    if ([...a[f.c.key], ...b[f.c.key]].some((t) => t.gone)) continue; // says nothing about where text goes
                    const plain = await measure(f.c.key, a[f.c.key], b[f.c.key]), snapshot = f.backend === "snapshot";
                    const fails = (t, what, limit) => { const p = plain.get(t.path); return !!p && p.contrast !== null && p[what] < limit; };
                    const faint = f.faint.filter((t) => fails(t, "contrast", f.need(t))), broken = f.broken.filter((t) => fails(t, "shape", EFFECT_LIMITS.shape));
                    const moved = [...new Set([...faint, ...broken])];
                    if (!moved.length) continue;
                    f.faint = f.faint.filter((t) => !faint.includes(t));
                    f.broken = f.broken.filter((t) => !broken.includes(t));
                    // Another typeface also moves the text around it.
                    if (f.noFont) continue;
                    const many = moved.length > 1, what = `"${moved[0].text}"${many ? ` and ${moved.length - 1} more text element(s) are` : " is"} not where the page puts ${many ? "them" : "it"}, with any op`;
                    found.push({
                        level: "warning", code: "EFFECT_LOSES_CONTENT", path: moved[0].path, got: "layout", key: `${f.c.key}|layout`,
                        suggestions: [snapshot ? "set the margins, padding and sizes inside that element inline, as Nodality's own elements do"
                            : "put the effect on a plain block around that element, or on the elements inside it"],
                        valid: [snapshot ? "a snapshot carries text, colours, boxes, inlined images and fonts it may fetch"
                            : "text stays where the page without the effect has it"],
                        detail: snapshot ? `drawn from a snapshot, ${what}. A snapshot has no margins, padding or sizes from a stylesheet`
                            : `drawn on a canvas, ${what}. That text was not measured further`,
                        nod: f.c.nod, op: null, opName: null, backend: f.backend, viewport: vp.name, worst: 0, effect: f.c.key,
                    });
                }
                for (let i = failing.length - 1; i >= 0; i--) if (!failing[i].faint.length && !failing[i].broken.length) failing.splice(i, 1);
            }

            // Leave each op out in turn, in every failing chain at once.
            const rounds = Math.max(0, ...failing.map((f) => f.units.length));
            for (let j = 0; j < rounds; j++) {
                const omit = {}, list = [];
                for (const f of failing) {
                    const u = f.units[j];
                    if (!u) continue;
                    if (u.whole) { f.without[j] = f.before; continue; }
                    omit[f.c.key] = u.drop;
                    list.push(f);
                }
                if (!list.length) continue;
                const a = {}, b = {}, only = list.map((f) => f.c);
                await Promise.all([
                    open(vp, omit, false, dead).then((s) => each(s, a, `no${j}`, only)),
                    open(vp, omit, true, dead).then((s) => each(s, b, `no${j}Bg`, only)),
                ]);
                for (const f of list) f.without[j] = await measure(f.c.key, a[f.c.key], b[f.c.key]);
            }

            for (const f of failing) {
                for (const [code, level, list, value, limit] of [
                    ["EFFECT_LOW_CONTRAST", "error", f.faint, "contrast", f.need],
                    ["EFFECT_BREAKS_TEXT", "warning", f.broken, "shape", () => EFFECT_LIMITS.shape],
                ]) {
                    for (const g of attribute(f, list, value, limit)) found.push(finding(code, level, f, g, value, vp.name));
                }
            }
            await labPage.evaluate(() => window.lab.clear());
        }
    };
    const page = (why) => notMeasured.push({ path: "page", viewport: viewports.map((v) => v.name).join(", "), why });
    let timer;
    try {
        const late = new Promise((r) => { timer = setTimeout(r, limitMs, "late"); });
        const run = work();
        run.catch(() => {}); // closing the browser under it is not a second error
        if (await Promise.race([run, late]) === "late") page(`the effect check stopped: it was not done after ${Math.round(limitMs / 1000)} s`);
    } finally {
        clearTimeout(timer);
        await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000).unref())]);
    }

    // Said, because silence would read as a pass.
    if (!chainsOut.length && !notMeasured.length && !found.length) {
        page(["no effect started while the page loaded, so none was measured",
            ...(scripts.failed.size ? [`Did not load: ${few(scripts.failed)}${base ? "" : " (give `base`, the address the page is served from)"}`] : []),
            ...(scripts.threw.size ? [`Stopped with an error: ${few(scripts.threw)}`] : [])].join(". "));
    }
    const list = merge(found);
    return {
        errors: list.filter((f) => f.level === "error").map(strip),
        warnings: list.filter((f) => f.level === "warning").map(strip),
        effects: {
            browser: `${name} ${version}`,
            backends: [...new Set(chainsOut.map((c) => c.backend))],
            renders, chains: chainsOut, notMeasured: mergeNotes(notMeasured),
        },
    };
}

/** Text is measured in the part that shows all of it, else in the part that shows most. */
function textsOf(tiles, k) {
    const seen = (t, tile) => {
        const x = Math.min(t.box.x + t.box.w, tile.at.x + tile.clip.width) - Math.max(t.box.x, tile.at.x);
        const y = Math.min(t.box.y + t.box.h, tile.at.y + tile.clip.height) - Math.max(t.box.y, tile.at.y);
        return x > 0 && y > 0 ? x * y : 0;
    };
    return tiles[k].texts.filter((t) => {
        const area = tiles.map((tile) => seen(t, tile));
        return area[k] > 0 && area.indexOf(Math.max(...area)) === k;
    }).map((t) => ({ ...t, box: { ...t.box, x: t.box.x - tiles[k].at.x, y: t.box.y - tiles[k].at.y } }));
}

/**
 * Which op to name. Every op whose removal brings the text back over the
 * limit, or, when none does alone, the one whose removal brings it nearest.
 * That one is named, as P12 names it, even when it is no better than before:
 * `finding` then says so. Exported for the tests.
 */
export function attribute(f, failing, value, limitOf) {
    const byOp = new Map(), val = (j, t) => { const m = f.without[j] && f.without[j].get(t.path); return m && m[value] != null ? m[value] : -1; };
    for (const t of failing) {
        const all = f.units.map((_, j) => j);
        let ops = all.filter((j) => val(j, t) >= limitOf(t)), restores = true;
        // A merge comes back whenever the branch at fault does. Name the branch.
        ops = ops.filter((j) => !ops.some((i) => i !== j && f.units[j].drop.includes(f.units[i].op)));
        if (!ops.length) {
            ops = [all.reduce((a, b) => (val(b, t) > val(a, t) ? b : a), 0)];
            restores = false;
        }
        for (const j of ops) {
            if (!byOp.has(j)) byOp.set(j, []);
            byOp.get(j).push({ t, got: t[value], limit: limitOf(t), without: val(j, t), restores });
        }
    }
    return [...byOp.entries()].sort((a, b) => a[0] - b[0]).map(([j, els]) => ({
        unit: f.units[j], els, worst: els.reduce((a, b) => (b.got / b.limit < a.got / a.limit ? b : a)),
    }));
}

export function finding(code, level, f, g, value, viewport) {
    const { t, got, limit, without, restores } = g.worst, u = g.unit;
    const show = (v) => (value === "contrast" ? `${v}:1` : String(v));
    const fields = u.fields.map((i) => `op ${i} (${f.c.ops[i].op})`);
    const what = `op ${u.op} (${u.name})${fields.length ? `, limited by ${fields.join(" and ")},` : ""}`;
    const head = value === "contrast"
        ? `"${t.text}" needs ${limit}:1 at ${Math.round(t.fontSize)}px and has ${show(f.before.get(t.path).contrast)} without the effect`
        : `the letters of "${t.text}" score ${got} for shape, below ${limit}. 1 is unchanged`;
    const helps = restores || without > got;
    const tail = restores ? `without ${what} it is ${show(without)}`
        : helps ? `no single op explains it. Leaving out ${what} helps most: ${show(without)}`
        : `no single op explains it, and leaving out any one of them does not help. The nearest is ${what}${without < 0 ? "" : `: ${show(without)}`}`;
    const more = g.els.length - 1;
    return {
        level, code, path: t.path, got: show(got),
        suggestions: helps ? suggest(code, u, f.c.ops) : ["leave the whole effect out, or put the text outside the element it is on"],
        valid: [value === "contrast" ? "4.5:1 for body text, 3:1 at 24px or at 18.66px bold, measured on the drawn pixels"
            : `a shape score of ${limit} or more, where 1 is the text without the effect`],
        detail: `${head}. ${tail[0].toUpperCase()}${tail.slice(1)}${more ? `. ${more} more text element(s) in the same effect` : ""}`,
        nod: f.c.nod, op: u.op, opName: u.name, backend: f.backend, viewport,
        // The elements it is on, for whoever repairs it.
        effect: f.c.key,
        ...(u.fields.length ? { fields: u.fields.map((i) => ({ op: i, opName: f.c.ops[i].op })) } : {}),
        elements: g.els.map((e) => ({ path: e.t.path, text: e.t.text, got: e.got, limit: e.limit, without: e.without, restores: e.restores })),
        key: `${f.c.key}|${u.op}`, worst: got / limit,
    };
}

/** One problem at two widths is one finding, with the worse numbers. */
function merge(list) {
    const out = new Map();
    for (const f of list) {
        const key = `${f.code}|${f.key}`, seen = out.get(key);
        if (!seen) { out.set(key, { ...f, at: [f.viewport] }); continue; }
        const at = [...seen.at, f.viewport];
        out.set(key, { ...(f.worst < seen.worst ? f : seen), at });
    }
    return [...out.values()].map(({ at, ...f }) => ({ ...f, viewport: [...new Set(at)].join(", ") }));
}
function mergeNotes(list) {
    const out = new Map();
    for (const n of list) {
        const key = `${n.path}|${n.why}|${n.op}`;
        if (out.has(key)) out.get(key).viewport += `, ${n.viewport}`;
        else out.set(key, { ...n });
    }
    return [...out.values()];
}
const strip = ({ level, key, worst, ...f }) => f;
