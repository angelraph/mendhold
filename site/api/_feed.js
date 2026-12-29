// Reads the public commit feeds of a fixed list of projects. No token, no visitor data.
import { isFix } from "../src/fix.js";

export const PROJECTS = [
  "denoland/deno", "vercel/next.js", "pallets/flask", "gin-gonic/gin", "astral-sh/uv",
  "rust-lang/rust-analyzer", "django/django", "rails/rails", "vitejs/vite", "neovim/neovim",
];

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (all, e) => {
  if (e[0] !== "#") return NAMED[e] ?? all;
  const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
});

export function parseFeed(xml, repo) {
  const out = [];
  for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const sha = entry.match(/Commit\/([0-9a-f]{40})</)?.[1];
    const date = entry.match(/<updated>([^<]+)</)?.[1];
    // The content is HTML that was escaped once more, so it is decoded twice.
    const html = decode(entry.match(/<content[^>]*>([\s\S]*?)<\/content>/)?.[1] ?? "");
    const message = decode(html.replace(/<[^>]+>/g, "")).trim();
    if (sha && date && message) out.push({ repo, sha, date, message });
  }
  return out;
}

export async function readFeeds() {
  const lists = await Promise.all(PROJECTS.map(async (repo) => {
    try {
      const r = await fetch(`https://github.com/${repo}/commits.atom`, { signal: AbortSignal.timeout(6000) });
      return r.ok ? parseFeed(await r.text(), repo) : null;
    } catch {
      return null;
    }
  }));
  const read = lists.filter(Boolean);
  if (!read.length) throw new Error("no feed could be read");
  const commits = read.flat();
  // Merge commits repeat the fix they bring in, so they are left out.
  const fixes = commits.filter((c) => isFix(c.message) && !/^Merge /.test(c.message))
    .map(({ repo, sha, date, message }) => ({ repo, sha, date, subject: message.split("\n")[0].slice(0, 140) }))
    .sort((a, b) => b.date.localeCompare(a.date));
  return { at: new Date().toISOString(), projects: read.length, commits: commits.length, fixes };
}
