// Local preview with the same URLs as Vercel: node dev.mjs [port]
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import "./build.mjs";
import { readFeeds } from "./api/_feed.js";

const root = path.resolve(import.meta.dirname, "public");
const conf = JSON.parse(await readFile(path.join(import.meta.dirname, "vercel.json"), "utf8"));
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".xml": "application/xml", ".txt": "text/plain" };
const port = Number(process.argv[2]) || 4173;
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost").pathname;
  for (const h of conf.headers.at(-1).headers) res.setHeader(h.key, h.value);
  if (url === "/api/live") {
    try { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(await readFeeds())); }
    catch { res.statusCode = 502; res.end("{}"); }
    return;
  }
  const file = path.join(root, url === "/" ? "index.html" : path.extname(url) ? url : url + ".html");
  try {
    if (!file.startsWith(root + path.sep)) throw 0;
    const body = await readFile(file);
    res.setHeader("Content-Type", types[path.extname(file)] ?? "application/octet-stream");
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(await readFile(path.join(root, "404.html")));
  }
}).listen(port, "127.0.0.1", () => console.log("http://localhost:" + port));
