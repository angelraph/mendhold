import { isFix } from "./fix.js";

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const make = (tag, props = {}, ...kids) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
};
const ago = (iso) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  const [n, unit] = s < 90 ? [1, "minute"] : s < 5400 ? [Math.round(s / 60), "minute"]
    : s < 129600 ? [Math.round(s / 3600), "hour"] : [Math.round(s / 86400), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
};
const commitUrl = (repo, sha) => `https://github.com/${repo}/commit/${encodeURIComponent(sha)}`;

/* menu */
const top = $(".top"), menu = $(".menu");
menu.onclick = () => menu.setAttribute("aria-expanded", top.classList.toggle("open"));
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && top.classList.contains("open")) { menu.click(); menu.focus(); }
});

/* keep the other pages at hand: they are small, and a click then needs no network */
if (!navigator.connection?.saveData && !document.prerendering) {
  const idle = window.requestIdleCallback ?? ((f) => setTimeout(f, 300));
  addEventListener("load", () => idle(() => {
    const paths = new Set($$("a[href^='/']").map((a) => a.pathname).filter((x) => x !== location.pathname));
    for (const path of paths) fetch(path, { priority: "low" }).catch(() => {});
  }));
}

/* copy buttons */
const copier = (b, text) => {
  const label = b.textContent;
  let timer;
  b.onclick = async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(text()); } catch { ok = false; }
    b.textContent = ok ? "Copied" : "Couldn't copy";
    b.classList.toggle("done", ok);
    clearTimeout(timer);
    timer = setTimeout(() => { b.textContent = label; b.classList.remove("done"); }, 1800);
  };
};
for (const b of $$("[data-copy]")) copier(b, () => b.dataset.copy);

/* a docs page as Markdown, for pasting into an agent */
const markdown = (n) => {
  if (n.nodeType === 3) return n.textContent.replace(/\s+/g, " ");
  if (n.nodeType !== 1 || /^(BUTTON|svg)$/.test(n.tagName)) return "";
  const kids = () => [...n.childNodes].map(markdown).join("");
  switch (n.tagName) {
    case "H2": return `\n\n## ${kids().trim()}\n\n`;
    case "P": return `\n\n${kids().trim()}\n\n`;
    case "PRE": return `\n\n\`\`\`\n${n.textContent.trim()}\n\`\`\`\n\n`;
    case "CODE": return `\`${n.textContent}\``;
    case "A": if (n.className === "runs") return `\n\n${[...n.children].map((x) => x.textContent.replace("ed", "ed: ")).join("\n\n")}\n\n`; return `[${kids().trim()}](${n.href})`;
    case "LI": if ($("h2", n)) return `\n\n${kids().trim()}\n\n`; return `\n- ${kids().trim().replace(/\n\n+/g, " ")}`;
    case "TR": return `\n- ${[...n.cells].map((c) => markdown(c).trim()).join(": ")}`;
    default: return kids() + (n.tagName === "TIME" || n.className === "when" ? "\n" : "");
  }
};
for (const b of $$("[data-page]")) copier(b, () =>
  `# ${$("h1").textContent}\n\n${$(".page .lead").textContent}\n${markdown($(".text"))}\n\nSource: ${location.origin}${location.pathname}\n`.replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+(?=\n)/g, "\n").replace(/\n{3,}/g, "\n\n"));

/* "On this page" follows the reader */
const toc = $$(".toc nav a");
if (toc.length) {
  const heads = toc.map((a) => document.getElementById(a.hash.slice(1)));
  let queued = false;
  const mark = () => {
    queued = false;
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const at = end ? heads.length - 1 : heads.findLastIndex((h) => h.getBoundingClientRect().top < 140);
    toc.forEach((a, i) => a.classList.toggle("here", i === Math.max(0, at)));
  };
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(mark); } }, { passive: true });
  mark();
}

/* tabs */
for (const list of $$("[role=tablist]")) {
  const tabs = $$("[role=tab]", list);
  const show = (tab, focus) => {
    for (const t of tabs) {
      t.setAttribute("aria-selected", t === tab);
      t.tabIndex = t === tab ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = t !== tab;
    }
    if (focus) tab.focus();
  };
  tabs.forEach((t, i) => {
    t.onclick = () => show(t);
    t.onkeydown = (e) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (step) { e.preventDefault(); show(tabs[(i + step + tabs.length) % tabs.length], true); }
    };
  });
  show(tabs.find((t) => "#" + t.getAttribute("aria-controls") === location.hash) ?? tabs[0]);
}

/* open the question a link points at */
const openHash = () => { const d = location.hash && document.getElementById(location.hash.slice(1)); if (d?.tagName === "DETAILS") d.open = true; };
addEventListener("hashchange", openHash);
openHash();

/* the cloth: every thread is a real fix, and its commit ID decides where its stitches fall */
function cloth(canvas, tag, fixes) {
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion:reduce)");
  let W, H, G, cols, rows, threads = [], shade = null, start = performance.now(), visible = true, hover = null, pulled = null, timer, frame = 0;
  const PAD = 8, bit = (sha, i) => (parseInt(sha[i % 40], 16) >> (i % 4)) & 1;

  function lay() {
    const box = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    W = box.width; H = box.height;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    G = W < 600 ? 20 : 27;
    cols = Math.ceil(W / G) + 1; rows = Math.ceil(H / G) + 1;
    threads = [];
    for (let i = 0; i < cols + rows; i++) {
      const fix = fixes[i % fixes.length], down = i < cols;
      threads.push({ fix, down, at: down ? i : i - cols, shift: bit(fix.sha, i) });
    }
    // Stitches divide the cloth into closed shapes. Crossing a stitch changes the shade.
    shade = new Path2D();
    for (let y = -1; y < rows; y++) {
      let on = 0;
      for (let k = 0; k <= y; k++) on ^= threads[cols + k].shift ^ 1;
      for (let x = -1; x < cols; x++) {
        if (x >= 0) on ^= (y & 1) === threads[x].shift ? 1 : 0;
        if (on) shade.rect(x * G + PAD, y * G + PAD, G, G);
      }
    }
  }
  const ease = (t) => 1 - (1 - t) ** 3;
  function draw(now) {
    frame = 0;
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    const age = still.matches ? 1e9 : now - start;
    let busy = age < 3200;
    ctx.globalAlpha = Math.min(1, Math.max(0, (age - 900) / 1600));
    ctx.fillStyle = "#2a3c86";
    ctx.fill(shade);
    ctx.globalAlpha = 1;
    for (const [i, t] of threads.entries()) {
      const n = t.down ? rows : cols;
      const sewn = ease(Math.min(1, Math.max(0, (age - (i * 37 % 900)) / 2200))) * n;
      let out = 0;
      if (pulled?.thread === t) {
        const p = Math.min(1, (now - pulled.at) / 1100);
        out = pulled.back ? 1 - ease(p) : ease(p);
        if (p < 1) busy = true;
      }
      const hot = pulled?.thread === t, on = hover === t;
      ctx.strokeStyle = hot ? (pulled.back ? "#46ea74" : "#ff6a55") : on ? "#ffffff" : t.down ? "#dfe5ff" : "#aebbf0";
      ctx.lineWidth = hot || on ? 5 : 3;
      ctx.beginPath();
      for (let k = t.shift; k < n; k += 2) {
        if (k > sewn) break;
        // A pulled thread leaves stitch by stitch, from its far end.
        if (hot && k > n * (1 - out)) continue;
        const a = k * G + PAD + 3, b = Math.min(k + 1, sewn + 1) * G + PAD - 3, c = t.at * G + PAD;
        if (b <= a) continue;
        if (t.down) { ctx.moveTo(c, a); ctx.lineTo(c, b); } else { ctx.moveTo(a, c); ctx.lineTo(b, c); }
      }
      ctx.stroke();
    }
    if (busy) ask();
  }
  const ask = () => { if (!frame && visible) frame = requestAnimationFrame(draw); };
  const say = (t, title, bad) => {
    tag.classList.toggle("bad", bad === true);
    tag.classList.toggle("good", bad === false);
    tag.replaceChildren(make("b", { textContent: title }), t.fix.subject);
  };
  function cycle() {
    clearTimeout(timer);
    if (still.matches || !visible || document.hidden) return;
    if (!hover) {
      if (!pulled || pulled.back) {
        // Only long threads near the middle, so the pull is easy to see.
        const near = threads.filter((t) => t.down ? t.at > cols * .25 && t.at < cols * .8 : t.at > rows * .2 && t.at < rows * .8);
        pulled = { thread: near[Math.floor(Math.random() * near.length)], at: performance.now(), back: false };
        say(pulled.thread, "A pull request removes this fix", true);
        timer = setTimeout(cycle, 2600);
      } else {
        pulled = { ...pulled, at: performance.now(), back: true };
        say(pulled.thread, "Mendhold gets it put back", false);
        timer = setTimeout(() => { pulled = null; ask(); timer = setTimeout(cycle, 1600); }, 2200);
      }
      ask();
    } else timer = setTimeout(cycle, 1500);
  }
  canvas.onpointermove = (e) => {
    if (e.pointerType === "touch") return;
    const x = e.offsetX - PAD, y = e.offsetY - PAD, c = Math.round(x / G), r = Math.round(y / G);
    const down = Math.abs(x - c * G) < Math.abs(y - r * G);
    const next = threads.find((t) => t.down === down && t.at === (down ? c : r)) ?? null;
    if (next && next !== hover) { hover = next; pulled = null; say(next, "A real fix in " + next.fix.repo); ask(); }
  };
  canvas.onpointerleave = () => { hover = null; ask(); };
  new ResizeObserver(() => { lay(); ask(); }).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { ask(); cycle(); } else clearTimeout(timer); }).observe(canvas);
  document.addEventListener("visibilitychange", cycle);
  lay(); ask();
  say(threads[0], "A real fix in " + threads[0].fix.repo);
  clearTimeout(timer);
  timer = setTimeout(cycle, 3600);
  return (fresh) => { fixes = fresh; lay(); ask(); };
}

/* live data: the page ships with a saved copy, then swaps in the current one */
function showLive(data, saved) {
  const first = data.fixes[0];
  for (const el of $$("[data-now]")) {
    el.replaceChildren(make("span", {}, "Latest fix we saw: ",
      make("a", { href: commitUrl(first.repo, first.sha), textContent: first.subject }), ` in ${first.repo}, ${ago(first.date)}`));
  }
  for (const el of $$("[data-feed]")) {
    el.replaceChildren(...data.fixes.slice(0, Number(el.dataset.feed)).map((f) => make("li", {},
      make("span", { className: "r", textContent: f.repo }),
      make("a", { href: commitUrl(f.repo, f.sha), textContent: f.subject }),
      make("time", { dateTime: f.date, textContent: ago(f.date) }))));
  }
  for (const [name, value] of [["fixes", data.fixes.length], ["commits", data.commits], ["projects", data.projects]])
    for (const el of $$(`[data-count=${name}]`)) el.textContent = value;
  for (const el of $$("[data-at]")) el.textContent = saved ? `Showing a saved copy from ${ago(data.at)}.` : `Read from GitHub ${ago(data.at)}.`;
}
const seed = $("#live-data");
if (seed) {
  let data = JSON.parse(seed.textContent), saved = true;
  const canvas = $("#cloth");
  const redraw = canvas && cloth(canvas, $(".tag"), data.fixes);
  showLive(data, true);
  const load = async () => {
    try {
      const r = await fetch("/api/live");
      if (!r.ok) throw 0;
      const fresh = await r.json();
      if (!fresh.fixes?.length) throw 0;
      const changed = fresh.fixes[0].sha !== data.fixes[0].sha;
      data = fresh; saved = false;
      if (changed) redraw?.(data.fixes);
    } catch { /* keep what is on screen, with its age */ }
    showLive(data, saved);
  };
  load();
  setInterval(() => { if (!document.hidden) load(); }, 300000);
  setInterval(() => showLive(data, saved), 60000);
}

/* look up any public repository, straight from the visitor's browser */
const look = $("form.look");
if (look) {
  const out = $("#found"), input = $("input", look);
  look.onsubmit = async (e) => {
    e.preventDefault();
    const repo = input.value.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/(\.git)?\/?$/, "").split("/").slice(0, 2).join("/");
    const fail = (text) => out.replaceChildren(make("p", { textContent: text }));
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return fail("Type a repository as owner/name, such as pallets/flask.");
    out.replaceChildren(make("p", { className: "mute", textContent: `Reading the last 100 commits of ${repo}` }));
    let r;
    try { r = await fetch(`https://api.github.com/repos/${repo}/commits?per_page=100`); }
    catch { return fail("GitHub couldn't be reached. Check your connection and try again."); }
    if (r.status === 404) return fail(`GitHub has no public repository called ${repo}.`);
    if (r.status === 403 || r.status === 429) return fail("GitHub limits how often this can be used from one connection. Try again in an hour.");
    if (!r.ok) return fail(`GitHub couldn't list the commits of ${repo}. It may be empty.`);
    const list = (await r.json()).filter((c) => (c.parents?.length ?? 1) < 2);
    const fixes = list.filter((c) => isFix(c.commit.message));
    const subject = (c) => c.commit.message.split("\n")[0].slice(0, 140);
    out.replaceChildren(
      make("h2", { textContent: fixes.length ? `${fixes.length} of the last ${list.length} commits are bug fixes` : `None of the last ${list.length} commits say they fix a bug` }),
      make("div", { className: "strip" }, ...list.map((c) => {
        const a = make("a", { href: commitUrl(repo, c.sha), title: subject(c), className: isFix(c.commit.message) ? "f" : "" });
        a.setAttribute("aria-label", subject(c));
        return a;
      })),
      make("p", { className: "mute small", textContent: "Newest first. Tall blue stitches are fixes. Merge commits are left out." }),
      make("ul", { className: "feed" }, ...fixes.slice(0, 12).map((c) => make("li", {},
        make("span", { className: "r mono", textContent: c.sha.slice(0, 10) }),
        make("a", { href: commitUrl(repo, c.sha), textContent: subject(c) }),
        make("time", { dateTime: c.commit.author.date, textContent: ago(c.commit.author.date) })))));
  };
}
