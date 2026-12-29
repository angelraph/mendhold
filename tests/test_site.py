"""The website must agree with the engine, link to pages that exist, and treat commit text as text."""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SITE = os.path.join(ROOT, "site")
sys.path.insert(0, os.path.join(ROOT, "src"))
import mendhold as m  # noqa: E402

MESSAGES = [
    "fix: expired sessions stayed signed in", "Fixes #231, empty route patterns", "fix typo in readme",
    "docs: fix link", "feat(api)!: fix nothing", "chore: bump", "Update deps\n\nCloses #12", "Update deps\n\nSee #12",
    "CVE-2026-1234 patched", "lint fixes", "Handle crash on start", "prefix handling", "ci: fix cache", "",
    "Resolve race condition in pool", "Fix flaky test", "refactor: tidy\n\nfixes #9", "GHSA-abcd-1234 mitigated",
]


def node(code, *args):
    p = subprocess.run(["node", "--input-type=module", "-e", code, *args], cwd=SITE, capture_output=True)
    if p.returncode:
        raise AssertionError(p.stderr.decode("utf-8", "replace"))
    return p.stdout.decode("utf-8")


@unittest.skipUnless(shutil.which("node"), "needs Node.js")
class Site(unittest.TestCase):
    def test_same_rules_as_the_engine(self):
        with open(os.path.join(SITE, "data", "live.json"), encoding="utf-8") as f:
            saved = [x["subject"] for x in json.load(f)["fixes"]]
        for name in os.listdir(os.path.join(SITE, "data")):
            if name.startswith("replay-"):
                with open(os.path.join(SITE, "data", name), encoding="utf-8") as f:
                    saved += [c["subject"] for c in json.load(f)["changes"]]
        messages = MESSAGES + saved
        got = json.loads(node(
            'import {isFix} from "./src/fix.js"; import {readFileSync} from "node:fs";'
            'console.log(JSON.stringify(JSON.parse(readFileSync(process.argv[1],"utf8")).map(isFix)))',
            self.write(messages)))
        for message, js in zip(messages, got):
            subject, _, body = message.partition("\n")
            self.assertEqual(js, m.is_fix(m.Commit("", "", subject, body)), message)

    def write(self, data):
        f = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8")
        self.addCleanup(os.remove, f.name)
        with f:
            json.dump(data, f)
        return f.name

    def test_links_and_escaping(self):
        pages = json.loads(node('import {pages} from "./pages.mjs"; console.log(JSON.stringify(pages))'))
        slugs = {"/" + p["slug"] for p in pages} | {"/"}
        ids = {"/" + p["slug"]: re.findall(r'id="([^"]+)"', p["body"]) for p in pages}
        for p in pages:
            self.assertEqual(len(ids["/" + p["slug"]]), len(set(ids["/" + p["slug"]])), p["slug"])
            for path, part in re.findall(r'href="(/[a-z0-9-]+)?#([^"]+)"', p["body"]):
                self.assertIn(part, ids[path or "/" + p["slug"]], p["slug"])
            for href in re.findall(r'href="(/[^"#]*)', p["body"]):
                self.assertIn(href, slugs, p["slug"])
            self.assertEqual(p["body"].count("<h1"), 1, p["slug"])
            self.assertNotIn("undefined", p["body"], p["slug"])

    def test_feed_text_stays_text(self):
        out = json.loads(node(
            'import {parseFeed} from "./api/_feed.js";'
            'const e=(s)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;");'
            'const html="<pre>"+e("fix: <img src=x onerror=alert(1)> & more")+"</pre>";'
            'const x=`<entry><id>tag:github.com,2008:Grit::Commit/${"a".repeat(40)}</id><updated>2026-01-01T00:00:00Z</updated>'
            '<content type="html">${e(html)}</content></entry>`;'
            'console.log(JSON.stringify(parseFeed(x,"a/b")))'))
        self.assertEqual(out[0]["message"], "fix: <img src=x onerror=alert(1)> & more")


if __name__ == "__main__":
    unittest.main()
