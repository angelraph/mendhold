// Turns pages.mjs into plain HTML files in public/. No framework, nothing to load at run time.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { pages, liveData, esc, REPO } from "./pages.mjs";

const here = import.meta.dirname, out = path.join(here, "public"), assets = path.join(out, "assets");
const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL : "http://localhost:4173";
rmSync(out, { recursive: true, force: true });
mkdirSync(assets, { recursive: true });

// File names carry a hash of the content, so browsers can keep them forever.
const put = (name, body) => {
  const { name: base, ext } = path.parse(name);
  const file = `/assets/${base}.${createHash("sha256").update(body).digest("hex").slice(0, 10)}${ext}`;
  writeFileSync(path.join(out, file), body);
  return file;
};
const read = (f) => readFileSync(path.join(here, f));
const hanken = put("hanken.woff2", read("node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2"));
const mono = put("commit.woff2", read("node_modules/@fontsource/commit-mono/files/commit-mono-latin-400-normal.woff2"));
const min = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s*\n\s*/g, "");
const css = put("style.css", min(String(read("src/style.css"))).replace("/assets/hanken.woff2", hanken).replace("/assets/commit.woff2", mono));
const fix = put("fix.js", read("src/fix.js"));
const js = put("app.js", String(read("src/app.js")).replace("./fix.js", fix));

const mark = (a, b) => `<path d="M4 7h7M15 7h7M4 13h3M11 13h4M19 13h3M4 19h7M15 19h7" stroke="${a}" stroke-width="2.6" stroke-linecap="round"/><path d="M9 3v0M13 10v6" stroke="${b}" stroke-width="2.6" stroke-linecap="round"/>`;
writeFileSync(path.join(out, "icon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 26 26"><rect width="26" height="26" rx="6" fill="#1d2c66"/>${mark("#fff", "#ff6a55")}</svg>`);
if (existsSync(path.join(here, "src/og.png"))) cpSync(path.join(here, "src/og.png"), path.join(out, "og.png"));

const nav = pages.filter((p) => p.nav);
// Pages are fetched as soon as a pointer rests on a link, so a click shows them at once.
const rules = JSON.stringify({ prerender: [{ where: { and: [{ href_matches: "/*" }, { not: { href_matches: "/api/*" } }] }, eagerness: "moderate" }] });
for (const p of pages) {
  const here = (n) => (n.slug === p.slug || (n.slug === "install" && p.group) ? ' aria-current="page"' : "");
  const url = SITE + (p.slug === "index" ? "/" : "/" + p.slug);
  writeFileSync(path.join(out, p.slug + ".html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.title)}</title><meta name="description" content="${esc(p.desc)}"><meta name="theme-color" content="#1d2c66">
${p.slug === "404" ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${url}">`}
<meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/og.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="preload" href="${hanken}" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${css}"><link rel="modulepreload" href="${fix}"><script type="module" src="${js}"></script><script type="speculationrules">${rules}</script></head>
<body><a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap"><a class="logo" href="/"><svg viewBox="0 0 26 26" fill="none" aria-hidden="true">${mark("#fff", "#ff6a55")}</svg>Mendhold</a>
<nav id="nav" aria-label="Main">${nav.map((n) => `<a href="/${n.slug}"${here(n)}>${n.nav}</a>`).join("")}<a href="${REPO}">GitHub</a></nav>
<a class="btn main" href="/install">Add it to a repo</a>
<button class="menu" type="button" aria-label="Menu" aria-expanded="false" aria-controls="nav"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h18"/></svg></button></div></header>
<main id="main">${p.body}</main>
<footer class="end wrap"><div class="cols"><div><b>Mendhold</b><p style="max-width:34ch">Keeps old bug fixes fixed. Free and open source.</p></div>
<div><b>Product</b><a href="/how-it-works">How it works</a><a href="/try">Try it</a><a href="/live">Live</a><a href="/results">Results</a></div>
<div><b>Docs</b><a href="/install">Install</a><a href="/failures">When it fails</a><a href="/security">Security</a><a href="/faq">FAQ</a></div>
<div><b>Project</b><a href="/about">About</a><a href="/compare">Compare</a><a href="/changelog">Changelog</a><a href="${REPO}">GitHub</a></div></div>
<p class="last">MIT licence. Built for the Checkmate hackathon. Not a Chainguard product.</p></footer>${p.live ? liveData : ""}</body></html>
`);
}
const listed = pages.filter((p) => p.slug !== "404").map((p) => SITE + (p.slug === "index" ? "/" : "/" + p.slug));
writeFileSync(path.join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${listed.map((u) => `<url><loc>${u}</loc></url>`).join("")}</urlset>\n`);
writeFileSync(path.join(out, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`built ${pages.length} pages`);
