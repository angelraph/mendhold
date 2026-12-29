import { readFileSync, readdirSync } from "node:fs";
import * as art from "./art.mjs";
const json = (n) => JSON.parse(readFileSync(new URL(`data/${n}.json`, import.meta.url), "utf8"));
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const REPO = "https://github.com/angelraph/mendhold";
const RAW = "https://raw.githubusercontent.com/angelraph/mendhold/main/.chainguard/ci/mendhold.yaml";
const examples = json("examples"), incident = json("incident"), live = json("live"), judged = json("judgements");
const replays = readdirSync(new URL("data", import.meta.url)).filter((f) => f.startsWith("replay-")).map((f) => json(f.slice(0, -5)));
const all = replays.flatMap((r) => r.changes.map((c) => ({ ...c, repo: r.repo })));
const blocked = all.filter((c) => c.undone);
const wrong = blocked.filter((c) => !judged[c.sha].right);
const pct = (n) => `${(100 * n / all.length).toFixed(1)}%`;

const INSTALL = `curl --create-dirs -o .chainguard/ci/mendhold.yaml ${RAW}`;
const INSTALL_ONE = `curl -o .chainguard/mendhold.yaml ${RAW}`;
const PROMPT = `Add Mendhold to this repository. It is a Chainguard Check that fails a pull request when it removes an old bug fix.
1. Download ${RAW}
2. If this repository has a .chainguard/ci/ folder, or no Checks yet, save it as .chainguard/ci/mendhold.yaml. If it has a single .chainguard/ci.yaml, save it as .chainguard/mendhold.yaml instead.
3. Read the file so you can tell me what it runs, but don't change it.
4. If chainctl is installed, run: chainctl checks validate .
5. Open a pull request with only that file.`;

const cmd = (text) => `<div class="cmd${text.length > 60 ? " long" : ""}"><pre>${esc(text)}</pre><button type="button" data-copy="${esc(text)}">Copy</button></div>`;
const icon = (ok) => ok
  ? '<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="currentColor"/><path d="M5 9.3l2.7 2.7L13 6.5" fill="none" stroke="#fff" stroke-width="2"/></svg>'
  : '<svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="currentColor"/><path d="M6 6l6 6M12 6l-6 6" stroke="#fff" stroke-width="2"/></svg>';
const diff = (lines) => `<pre>${lines.map((l) => `<span class="d ${/^(@@|--- a\/|\+\+\+ b\/)/.test(l) ? "at" : l[0] === "-" ? "del" : l[0] === "+" ? "add" : ""}">${esc(l) || " "}</span>`).join("")}</pre>`;
const means = {
  removed: "The guard is gone and nothing replaced it. The old fix applies to this code again, so Mendhold stops the merge.",
  moved: "The guard now lives in a helper in the same file. The fix is still in force, so nothing is reported.",
  reformatted: "Only the layout changed. Mendhold compares code without its spacing, so this passes.",
  rewritten: "The guard was replaced by different code. Mendhold can't tell whether it still works, so it passes and leaves a note in the log.",
  deleted: "The function the fix protected is gone too. There is nothing left to protect, so this passes.",
  allowed: "The commit says the removal is intended and why. It passes, and the reason is shown to reviewers.",
};
const term = (e, log = true) => `<div class="term ${e.exit ? "bad" : "ok"}">
<header><span class="verdict">${icon(!e.exit)}${e.exit ? "Blocked" : "Passed"}</span><span>${esc(e.subject)}</span></header>
${diff(e.diff)}${e.body ? `<p class="note mono">${esc(e.body)}</p>` : ""}
<p class="note">${means[e.key]}</p>${log ? `<pre class="log">${esc(e.log.join("\n"))}</pre>` : ""}</div>`;
const feed = (n, list = live.fixes) => `<ul class="feed" data-feed="${n}">${list.slice(0, n).map((f) => `<li><span class="r">${esc(f.repo)}</span><a href="https://github.com/${esc(f.repo)}/commit/${f.sha}">${esc(f.subject)}</a><time datetime="${f.date}">${f.date.slice(0, 10)}</time></li>`).join("")}</ul>`;
const liveData = `<script type="application/json" id="live-data">${JSON.stringify(live).replace(/</g, "\\u003c")}</script>`;
const page = (h1, lead, picture, note = "") => `<header class="page dark wrap"><div><h1>${h1}</h1><p class="lead">${lead}</p></div><figure>${picture}${note ? `<figcaption>${note}</figcaption>` : ""}</figure></header>`;
const DOCS = [["install", "Install"], ["failures", "When it fails"], ["security", "Security"], ["compare", "Compare"], ["changelog", "Changelog"]];
const plain = (html) => html.replace(/<[^>]+>/g, "");
const slugify = (t) => plain(t).toLowerCase().replace(/&[^;]+;/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const doc = (slug, h1, lead, picture, body) => {
  const toc = [], i = DOCS.findIndex(([s]) => s === slug), step = (d, cls, word) => (d ? `<a class="${cls}" href="/${d[0]}"><small>${word}</small>${d[1]}</a>` : "<span></span>");
  body = body.replace(/<h2( [^>]*)?>(.*?)<\/h2>/g, (_, a = "", t) => { toc.push([slugify(t), plain(t)]); return `<h2${a} id="${toc.at(-1)[0]}">${t}</h2>`; });
  return `<header class="page docpage dark wrap"><div><p class="crumb"><a href="/install">Docs</a><span aria-hidden="true">/</span><span>${DOCS[i][1]}</span></p><h1>${h1}</h1><p class="lead">${lead}</p></div><figure>${picture}</figure></header>
<div class="docs wrap"><nav class="side" aria-label="Documentation">${DOCS.map(([s, t]) => `<a href="/${s}"${s === slug ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>
<div class="prose"><div class="text">${body}</div><nav class="turn" aria-label="Previous and next">${step(DOCS[i - 1], "back", "Previous")}${step(DOCS[i + 1], "on", "Next")}</nav></div>
<aside class="toc"><button type="button" class="copypage" data-page>Copy page for your agent</button><nav aria-label="On this page"><b>On this page</b>${toc.map(([id, t]) => `<a href="#${id}">${t}</a>`).join("")}</nav></aside></div>`;
};
const cta = `<section class="band dark wrap"><div class="head" style="margin:0"><h2>Put it on your next pull request</h2><p class="lead">One file, no settings and no network access. It reads the history you already have.</p><div class="row"><a class="btn main" href="/install">Add it to a repository</a><button class="btn ghost" type="button" data-copy="${esc(PROMPT)}">Copy prompt for your agent</button></div></div></section>`;

const FAQ = [
  ["Using it", [
    ["what", "What does Mendhold do?", "<p>It stops a pull request that removes an old bug fix. It looks at the lines the pull request changes, finds the commits that wrote them, and checks whether any of those commits was a bug fix that is now gone.</p>"],
    ["languages", "Which languages does it work with?", "<p>Any language that git tracks as text. It compares lines of code and never runs or parses your program.</p>"],
    ["config", "Do I have to list the fixes I want protected?", "<p>No. The list is your git history. A fix is protected from the moment it is merged.</p>"],
    ["agents", "Does it only matter if I use coding agents?", "<p>No. People undo fixes too, usually by tidying code that looks odd or by merging a stale branch. Agents do it faster, and across more files at once.</p>"],
    ["platform", "Do I need Chainguard?", "<p>Yes, to run it on pull requests. Mendhold is a <a href=\"https://www.chainguard.dev/docs/chainguard/checks\">Chainguard Check</a>. You can also run <code>src/mendhold.py</code> yourself in any clone, with Python and git.</p>"],
  ]],
  ["When it speaks up", [
    ["intended", "What if I meant to remove the fix?", "<p>Use a normal <code>git revert</code>, or add a line to a commit message in the pull request: <code>Mendhold-Allow: &lt;commit&gt; &lt;reason&gt;</code>. The check passes and shows your reason to reviewers. <a href=\"/failures\">See how it looks</a>.</p>"],
    ["repair", "Can a coding agent repair the change by itself?", "<p>It is given what it needs: the file and line, the original commit, and a patch that puts the fix back. We have not yet measured how often agents succeed.</p>"],
    ["refactor", "Will it complain when I move or reformat code?", "<p>It is built not to. Moved, reformatted and deleted code passes. It can still be fooled when code is moved and edited at the same time.</p>"],
    ["wrong", "How often is it wrong?", `<p>In a replay of ${all.length} real merged changes, it blocked ${blocked.length}. We judge ${wrong.length} of those to be wrong, which is ${pct(wrong.length)} of all changes. <a href="/results">Every one is listed</a>.</p>`],
    ["block", "Does a failure stop the merge?", "<p>Only if you tell GitHub to require the check. <a href=\"/install#4-make-it-block-merges\">It takes one rule</a>. Without it, a failure is a warning.</p>"],
    ["warn", "Can it warn without blocking?", "<p>Yes. Add <code>advisory: true</code> under the <code>fixes</code> check in the file.</p>"],
  ]],
  ["Limits and safety", [
    ["miss", "What will it miss?", "<ul><li>A fix whose commit message doesn't say it is one.</li><li>A fix rewritten into something that no longer works.</li><li>A stale branch that undoes a feature instead of a fix.</li><li>Fixes missing from the history, such as in a partial clone.</li></ul>"],
    ["tests", "Is this a replacement for tests?", "<p>No. A regression test is the best protection a fix can have. Mendhold covers the fixes that never got one.</p>"],
    ["code", "Does my code leave the machine?", "<p>Mendhold sends nothing anywhere. It asks for no network access, so the check runs without any. <a href=\"/security\">More on security</a>.</p>"],
    ["cost", "What does it cost?", "<p>Mendhold is free and open source under the MIT licence. Chainguard has its own plans for running Checks.</p>"],
  ]],
];

export const pages = [
{ slug: "index", title: "Mendhold: keep old bug fixes fixed", desc: "A Chainguard Check that fails a pull request when it removes an old bug fix. One file, no settings, no network access.", live: true, body: `
<section class="hero dark wrap"><div class="say"><h1>Keep old bug fixes fixed</h1>
<p class="lead">If an old fix can be applied to your code again, your pull request just removed it. Mendhold catches that before you merge.</p>
<div class="row"><a class="btn main" href="/install">Add it to a repository</a><button class="btn ghost" type="button" data-copy="${esc(PROMPT)}">Copy prompt for your agent</button></div>
<p class="now" data-now>Every thread is a real bug fix from open source</p></div>
<canvas id="cloth" role="img" aria-label="White stitching on indigo cloth. Each thread is a real bug fix. One is pulled out, then sewn back."></canvas>
<p class="tag" aria-hidden="true"></p></section>

<section class="band wrap"><div class="head"><h2>This fix lasted 46 minutes</h2>
<p class="lead">On December 9, the open source project phux merged a fix to its command line errors. The next feature carried old copies of the same files and quietly put the old lines back. phux then <a href="https://github.com/no-phux/phux/pull/3449">shipped two releases</a> without the fix. Mendhold blocks that second change.</p></div>
<div class="clock"><p><b>17:44 UTC</b>Fix merged, <a href="https://github.com/no-phux/phux/pull/3332">#3332</a></p><div class="gap"><span>46 minutes</span></div><p><b>18:30 UTC</b>Fix undone, <a href="https://github.com/no-phux/phux/pull/3338">#3338</a></p></div>
<div class="two"><div class="stack"><h3>${incident.findings} pieces of one fix, gone from ${incident.files.length} files</h3><p class="mute">Each red stitch is a place where Mendhold found the old fix missing. The feature's title, “${esc(incident.subject.replace(/ \(#\d+\)$/, ""))}”, says nothing about command line errors.</p><p><a href="/results">See the full results</a></p></div>
<ul class="files">${incident.files.slice(0, 8).map((f) => `<li><code title="${esc(f.path)}">&lrm;${esc(f.path.split("/").slice(-2).join("/"))}</code><span class="pulls" role="img" aria-label="${f.count} removed">${"<i></i>".repeat(f.count)}</span></li>`).join("")}<li><span class="mute small">and ${incident.files.length - 8} more files</span><span class="pulls" role="img" aria-label="${incident.files.slice(8).reduce((a, f) => a + f.count, 0)} removed">${"<i></i>".repeat(incident.files.slice(8).reduce((a, f) => a + f.count, 0))}</span></li></ul></div></section>

<section class="band tint wrap"><div class="two"><div class="stack"><h2>It looks like tidying up</h2><p class="lead">The line removed here kept expired sessions out. Tests may not cover it. The git history does.</p>
<p>Mendhold names the original fix, shows the exact line, and writes the patch that restores it, so a person or an agent can act at once.</p><div class="row"><a class="btn ink" href="/try">Try other changes</a><a class="btn plain" href="/how-it-works">How it decides</a></div></div>${term(examples[0], false)}</div></section>

<section class="band dark wrap"><div class="head"><h2>Fixes being made right now</h2><p class="lead">Each of these is only as safe as the next pull request. This list comes from <span data-count="projects">${live.projects}</span> open source projects.</p></div>${feed(6)}<p class="mute small" style="margin-top:22px"><span data-at></span> <a href="/live">See all, or check your own repository</a></p></section>

<section class="band wrap"><div class="two"><div class="stack"><h2>Copy one file</h2><p class="lead">There is nothing to configure and no list to maintain.</p></div><div class="stack">${cmd(INSTALL)}<p class="mute">Run it in your repository, commit the file and open a pull request. You need <a href="/install">Chainguard Checks</a> turned on.</p></div></div></section>` },

{ slug: "how-it-works", nav: "How it works", title: "How Mendhold works", desc: "How Mendhold proves that a pull request removed an old bug fix, using only git history.", body: page("How it decides", "Mendhold makes no guesses about what your code means. It asks git one question: does the old fix apply again?", art.steps) + `
<section class="wrap" style="padding-block:24px 72px"><ol class="steps">
<li><h2>Find who wrote the lines</h2><div><p>The pull request changes some lines. Git knows which commit last wrote each of them. Mendhold collects those commits, and recent ones that changed the same files, because some fixes only deleted code.</p><pre class="log">git blame --porcelain -L7,7 &lt;base&gt; -- session.js</pre></div></li>
<li><h2>Keep the bug fixes</h2><div><p>Commits that say they fix a bug, a crash, a vulnerability or a numbered issue are kept. Commits about typos, formatting, docs or tests are dropped.</p><table class="cards"><tbody><tr><td>fix: expired sessions stayed signed in</td><td><b>Kept</b></td></tr><tr><td>Fixes #231, empty route patterns</td><td><b>Kept</b></td></tr><tr><td>fix typo in readme</td><td class="mute">Dropped</td></tr></tbody></table></div></li>
<li><h2>Prove the fix is gone</h2><div><p>All of these must be true before Mendhold blocks a merge:</p><ul><li>The fix was there before the pull request.</li><li>The whole change it made is missing afterwards.</li><li>The lines around it are back to how they were, so the fix applies again.</li></ul></div></li>
<li><h2>Rule out innocent changes</h2><div><p>The fix may have moved within the pull request, been laid out differently, or gone away with the function it protected. Those pass quietly. A fix that was partly rewritten passes with a note in the log.</p><p><a href="/try">See each case with real output</a></p></div></li>
<li><h2>Hand back the repair</h2><div><p>The failure names the original commit and includes a patch that restores it. The fix is already in your history, so nobody has to work it out twice.</p>${diff(examples[0].log.slice(examples[0].log.indexOf("--- a/session.js"), examples[0].log.indexOf("----- end patch -----")))}</div></li></ol></section>` + cta },

{ slug: "try", nav: "Try it", title: "Try Mendhold on six changes", desc: "Six changes to the same bug fix, with the real output Mendhold gave for each one.", body: page("One fix, six pull requests", "A fix from March keeps expired sessions signed out. Pick what a pull request does to it. The output is what Mendhold really printed.", art.verdicts(examples.map((e) => e.exit))) + `
<section class="band wrap" style="padding-top:48px"><div class="pick"><div class="tabs" role="tablist" aria-label="Changes to try">${examples.map((e) => `<button role="tab" type="button" id="tab-${e.key}" aria-controls="${e.key}" aria-selected="${e.key === "removed"}">${e.label}<small>${e.exit ? "Blocked" : "Passed"}</small></button>`).join("")}</div>
<div>${examples.map((e) => `<div role="tabpanel" id="${e.key}" aria-labelledby="tab-${e.key}">${term(e)}</div>`).join("")}<p class="mute small" style="margin-top:16px">The code is an example made for this page. The verdicts and logs were saved from the engine by <a href="${REPO}/blob/main/tools/site_data.py">tools/site_data.py</a>.</p></div></div></section>` },

{ slug: "live", nav: "Live", title: "Live bug fixes from open source", desc: "Bug fixes being merged in open source right now, and a lookup for any public repository.", live: true, body: page("How many fixes are you relying on?", "Type any public GitHub repository. You'll see which of its last 100 commits Mendhold would treat as bug fixes.", art.threads(live.fixes), "Each row is a real fix, stitched from its commit ID") + `
<section class="band wrap" style="padding-top:48px"><form class="look"><label for="repo" style="flex-basis:100%;font-weight:600">Repository</label><input id="repo" name="repo" placeholder="pallets/flask" autocomplete="off" autocapitalize="none" spellcheck="false" required><button class="btn ink" style="min-height:52px">Count its fixes</button></form>
<p class="mute small" style="margin-top:12px">Your browser asks GitHub directly. This site never sees what you type.</p><div id="found" class="stack" style="margin-top:36px" aria-live="polite"></div></section>
<section class="band dark wrap"><div class="head"><h2><span data-count="fixes">${live.fixes.length}</span> fixes in the last <span data-count="commits">${live.commits}</span> commits</h2><p class="lead">From <span data-count="projects">${live.projects}</span> open source projects, newest first. None of them are connected to Mendhold.</p><p class="mute small" data-at></p></div>${feed(30)}</section>` },

{ slug: "results", nav: "Results", title: "Mendhold results on real projects", desc: `Mendhold replayed on ${all.length} merged changes from five open source projects, with every block listed, right or wrong.`, body: page(`${all.length} real changes, ${blocked.length} blocked`, "We replayed merged changes from five projects as if each were a new pull request. Here is every time Mendhold would have stopped one, including when it was wrong.", art.replay(all.map((c) => ({ blocked: c.undone, wrong: c.undone && !judged[c.sha].right }))), "One stitch per change. Green: blocked rightly. Red: blocked by mistake.") + `
<section class="band wrap"><div class="facts"><p><b>${all.length}</b>merged changes replayed</p><p><b>${blocked.length - wrong.length} of ${blocked.length}</b>blocks we judge to be right</p><p><b>${pct(wrong.length)}</b>of all changes blocked by mistake</p></div></section>
<section class="band tint wrap"><div class="head"><h2>Every block, checked by hand</h2></div><table class="cards"><thead><tr><th>Change</th><th>Fix it was said to remove</th><th>Our judgement</th></tr></thead><tbody>${blocked.map((c) => `<tr><td><a href="https://github.com/${c.repo}/commit/${c.sha}">${esc(c.subject)}</a><br><span class="mute small">${c.repo}, ${c.date}</span></td><td data-l="Fix">${c.fixes.map((f) => esc(f.slice(11))).join("<br>")}</td><td data-l="Judgement"><b>${judged[c.sha].right ? "Right" : "Wrong"}.</b> ${esc(judged[c.sha].why)}</td></tr>`).join("")}</tbody></table></section>
<section class="band wrap"><div class="two"><div class="stack"><h2>By project</h2><p class="mute">The latest 100 changes on each project's main branch, up to December 29, 2026. phux changes quickly, so its 100 cover one week.</p></div><div class="scroll"><table><thead><tr><th>Project</th><th>Since</th><th class="n">Blocked</th><th class="n">Wrong</th></tr></thead><tbody>${replays.map((r) => `<tr><td><a href="https://github.com/${r.repo}">${r.repo}</a></td><td class="d">${r.changes.at(-1).date}</td><td class="n">${r.changes.filter((c) => c.undone).length}</td><td class="n">${r.changes.filter((c) => c.undone && !judged[c.sha].right).length}</td></tr>`).join("")}</tbody></table></div></div></section>
<section class="band tint wrap"><div class="two"><div class="stack"><h2>Two known incidents</h2><p class="lead">phux reported two pull requests that silently undid earlier work. They are not part of the ${all.length}.</p></div><div class="stack"><div><h3>Caught: #3338</h3><p>It undid the fix from #3332. Mendhold reports ${incident.findings} places in ${incident.files.length} files, and all of them point to that one fix.</p></div><div><h3>Missed: #3334</h3><p>It undid a feature, and Mendhold only protects fixes today. Catching this is the next thing we plan to build.</p></div><p><a href="https://github.com/no-phux/phux/pull/3449">Read phux's own account</a></p></div></div></section>
<section class="band wrap"><div class="two"><h2>Run it yourself</h2><div class="stack">${cmd("python bench/replay.py /path/to/clone --last 100")}<p class="mute">The script is in the <a href="${REPO}">repository</a>. It works on any clone with full history.</p></div></div></section>` },

{ slug: "install", nav: "Docs", group: true, title: "Install Mendhold", desc: "Add Mendhold to a repository by copying one file.", body: doc("install", "Copy one file", "You need a GitHub repository with Chainguard Checks turned on. Everything Mendhold does is in the file you copy.", art.file, `
<h2 style="margin-top:0">1. Turn on Chainguard Checks</h2><p>Skip this if your repository already uses Checks. Otherwise install <a href="https://www.chainguard.dev/docs/chainguard/chainctl-usage/how-to-install-chainctl">chainctl</a> and run this in your clone:</p>${cmd("chainctl develop init")}
<h2>2. Copy the file</h2><p>If you have no Checks yet, or you use the <code>.chainguard/ci/</code> folder:</p>${cmd(INSTALL)}<p>If you have a single <code>.chainguard/ci.yaml</code>, put it beside that file instead:</p>${cmd(INSTALL_ONE)}
<h2>3. Check it and open a pull request</h2>${cmd("chainctl checks validate .")}<p>Commit the file and open a pull request. Mendhold appears among its checks as <code>presubmit / mendhold / fixes</code>.</p>
<h2>4. Make it block merges</h2><p>Until you do this, a failed check is only a warning and anyone can still merge. On GitHub, open your repository's <b>Settings</b>, then <b>Rules</b> and <b>Rulesets</b>. Add a branch ruleset for your main branch, turn on <b>Require status checks to pass</b> and add:</p>${cmd("Chainguard Checks (presubmit)")}<p>That one covers every Check in the repository. GitHub only lists it after it has run once.</p>
<h2>Or let your agent do it</h2><p>Paste this into the coding agent you use:</p>${cmd(PROMPT)}
<h2>Settings</h2><p>There are none to fill in. To warn without blocking merges, add <code>advisory: true</code> under the <code>fixes</code> check.</p>`) },

{ slug: "failures", group: true, title: "When Mendhold fails your pull request", desc: "What a Mendhold failure means, how to restore the fix, and how to remove one on purpose.", body: doc("failures", "When it fails", "Your pull request removed code that once fixed a bug. Either put it back, or say that you meant it.", art.removed, `
<h2 style="margin-top:0">Read the message</h2><p>It appears on the line where the fix used to be:</p><pre class="log">${esc(examples[0].log.find((l) => l.startsWith("::error")).replace(/^::error file=(.*?),line=(\d+),.*?::/, "$1 line $2\n\n"))}</pre>
<h2>Put the fix back</h2><p>The check's log has a patch for each fix. Save the lines between the markers to a file, then run:</p>${cmd("git apply restore.patch")}<p>Commit and push. The check runs again.</p>
<h2>Or remove it on purpose</h2><p>A normal <code>git revert</code> is accepted as it is. Otherwise add this line to a commit message in the pull request, with your own reason:</p>${cmd(examples.at(-1).body)}<p>The check passes and shows the reason in its summary, so a reviewer sees it.</p>
<h2>If Mendhold is wrong</h2><p>Use the same line to get past it, then <a href="${REPO}/issues">tell us about it</a>. Wrong blocks are the most useful reports we can get.</p>`) },

{ slug: "security", group: true, title: "Mendhold security", desc: "What Mendhold can read, what it can't do, and how it treats untrusted commit messages.", body: doc("security", "Security", "A check that guards your code should be easy to inspect. This one is a single file with no dependencies beyond git and Python.", art.shield, `
<h2 style="margin-top:0">What it can reach</h2><ul class="reach">${[["cut", "No network", "The file asks for no access, and Checks gives none by default."], ["cut", "No secrets", "None are requested, so none can leak."], ["", "Reads your code", "Through git, inside the check's own virtual machine. It never runs it."], ["", "One file, two packages", "Only <code>git</code> and <code>python-3.13</code> are installed."]].map(([c, t, d]) => `<li><svg class="${c}" viewBox="0 0 200 20" aria-hidden="true"><path d="${c ? "M4 10H76M124 10H196" : "M4 10H196"}"/><circle cx="4" cy="10" r="4"/><circle cx="196" cy="10" r="4"/></svg><b>${t}</b><p>${d}</p></li>`).join("")}</ul>
<h2>Commit messages are untrusted</h2><p>Anyone who opens a pull request can write a commit message, and an agent may read Mendhold's output. So messages are cut to one short line, stripped of anything that could act as a log command, and shown as quoted text.</p>
<h2>What it does not defend against</h2><p>Mendhold catches accidents. Someone who wants to remove a fix can add an allow line, or edit the check in their own pull request. Both are visible to a reviewer, so keep reviewing changes to <code>.chainguard</code>.</p>
<h2>This website</h2><p>It sets no cookies and has no analytics or third-party scripts. The repository lookup goes from your browser straight to GitHub.</p>
<h2>Report a problem</h2><p>Open an issue on <a href="${REPO}/issues">GitHub</a>. If it is sensitive, leave out the details and ask for a private way to send them.</p>`) },

{ slug: "compare", group: true, title: "Mendhold compared with other ways to protect fixes", desc: "How Mendhold compares with regression tests, KeepFix, AI review and home-made guards.", body: doc("compare", "Compare", "There are several ways to stop an old bug coming back. They work well together.", art.ways, `
<h2 style="margin-top:0">At a glance</h2><table class="cards"><thead><tr><th>Approach</th><th>When it acts</th><th>What you keep up</th></tr></thead><tbody><tr><td><b>Regression tests</b></td><td data-l="When">Whenever tests run</td><td data-l="You keep up">A test for each fix</td></tr><tr><td><b>KeepFix</b></td><td data-l="When">While code is written</td><td data-l="You keep up">A list of protected fixes</td></tr><tr><td><b>AI code review</b></td><td data-l="When">On the pull request</td><td data-l="You keep up">Usually nothing</td></tr><tr><td><b>Your own guard</b></td><td data-l="When">Wherever you put it</td><td data-l="You keep up">The guard itself</td></tr><tr><td><b>Mendhold</b></td><td data-l="When">On the pull request</td><td data-l="You keep up">Nothing</td></tr></tbody></table>
<h2>Regression tests</h2><p><b>Choose tests first.</b> A test proves that the behaviour still works, however the code is written. Mendhold is for the many fixes that never got a test.</p>
<h2>KeepFix</h2><p><a href="https://github.com/gifts1912/code-refactoring-regression-guardrail-git-bug-fix-keepfix">KeepFix</a> is a plugin for editors and coding agents. It keeps a list of protected fixes in your repository and warns while code is being written. <b>Choose it</b> if you want help before the pull request. Mendhold runs on the pull request itself, keeps no list, and covers everyone who contributes.</p>
<h2>AI code review</h2><p>A reviewer model reads the change and gives an opinion, and can notice problems of many kinds. Mendhold looks for one problem only, and shows the commit and patch that prove it. The same change always gets the same answer.</p>
<h2>A guard you write yourself</h2><p><a href="https://github.com/no-phux/phux/pull/3449">phux</a>, <a href="https://github.com/LTplus-AG/ifc-lite/pull/8399">ifc-lite</a> and <a href="https://github.com/danswett/agent-bridge/pull/4479">agent-bridge</a> each built one after losing merged work. They fit those projects closely and can also protect features. Mendhold is the version you can copy into any repository.</p>`) },

{ slug: "changelog", group: true, title: "Mendhold changelog", desc: "What changed in Mendhold.", body: doc("changelog", "Changelog", "Mendhold is a prototype, built for the Checkmate hackathon.", art.timeline, `
<ol class="log-line"><li><time datetime="2026-12-29">December 29, 2026</time><div>
<h2 style="margin-top:0">First run on Chainguard Checks</h2><p>We planted a pull request that removed an old fix. Mendhold blocked it at the right line. Then we applied the patch it printed, unchanged, and it passed.</p>
<a class="runs" href="${REPO}/pull/2"><span class="bad"><span class="verdict">${icon(false)}Failed</span><code>demo/session.js</code> line 6</span><span class="ok"><span class="verdict">${icon(true)}Passed</span>in 4 seconds, with the fix back</span></a>
<h2>The first version</h2><ul><li>One file that works in both Checks layouts.</li><li>Reports removed fixes with the original commit and a patch that restores them.</li><li>Accepts declared reverts and <code>Mendhold-Allow</code> lines.</li></ul>
<h2>Tested on real history</h2><p>Replayed on ${all.length} merged changes from five projects. It blocked ${blocked.length}, and we judge ${wrong.length} of those to be wrong. <a href="/results">See every one</a>.</p></div></li>
<li class="next"><span class="when">Planned</span><div><h2 style="margin-top:0">Fewer wrong blocks</h2><p>Recognise a fix that was moved and slightly edited. That caused one of our ${wrong.length} wrong blocks.</p>
<h2>Undone features</h2><p>Catch stale branches that undo features as well as fixes.</p>
<h2>Agent repairs</h2><p>Measure how often a coding agent repairs its change from the failure alone.</p></div></li></ol>`) },

{ slug: "faq", nav: "FAQ", title: "Mendhold FAQ", desc: "Answers about using Mendhold, what happens when it blocks a merge, and what it can't see.", body: page("Questions", "Short answers, including the uncomfortable ones.", art.questions) + `<div class="wrap" style="padding-block:24px 72px">${FAQ.map(([g, qs], i) => `<section class="faq"${i ? "" : ' style="border-top:0"'}><h2 style="font-size:28px">${g}</h2><div>${qs.map(([id, q, a]) => `<details id="${id}"><summary>${q}</summary><div>${a}</div></details>`).join("")}</div></section>`).join("")}</div>` + cta },

{ slug: "about", title: "About Mendhold", desc: "Why Mendhold exists, who it credits, and what the stitches mean.", body: page("Mending that holds", "Every codebase is full of small repairs. Most of them are never written down anywhere except in git.", art.patch) + `
<section class="band wrap"><div class="two"><h2>Why it exists</h2><div class="prose"><p>A line that looks odd is often there because something once broke. Someone tidies it away, the tests stay green, and the old bug comes back.</p><p>Coding agents make this more common. They change many files at once, and they don't remember why a line was added. The history does, so Mendhold makes it speak up at the moment it matters.</p></div></div></section>
<section class="band tint wrap"><div class="two"><h2>The stitches</h2><div class="prose"><p>The pattern on the front page follows hitomezashi, a Japanese running stitch once used to strengthen worn cloth. Each thread is a simple on and off line, and the pattern appears where they cross.</p><p>Ours is drawn from data. Every thread is a real bug fix from an open source project, and its commit ID decides where the stitches fall. New fixes change the cloth. Red is a fix being removed, and green is one being put back.</p></div></div></section>
<section class="band wrap"><div class="two"><h2>Credits</h2><div class="prose"><p>Mendhold is being built for <a href="https://www.wemakedevs.org/hackathons/checkmate">Checkmate</a>, a hackathon by WeMakeDevs and Chainguard. It is not a Chainguard product.</p><p>The check follows patterns from <a href="https://github.com/erikaheidi/checks-examples">checks-examples</a> by Erika Heidi. The idea owes a debt to the teams at phux, ifc-lite and agent-bridge, who wrote about losing work this way.</p><p>Type is Hanken Grotesk and Commit Mono, both under the Open Font License.</p></div></div></section>` },

{ slug: "404", title: "Page not found", desc: "This page doesn't exist.", body: `<section class="lost dark wrap"><figure>${art.lost}</figure><h1>A stitch is missing here</h1><p class="lead">This page doesn't exist, or it has moved. These do:</p><ul><li><a href="/">Front page</a><span>What Mendhold is</span></li><li><a href="/install">Install</a><span>Add it to a repository</span></li><li><a href="/try">Try it</a><span>See six real verdicts</span></li><li><a href="/faq">FAQ</a><span>Short answers</span></li></ul></section>` },
];
export { liveData };
