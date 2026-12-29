"""Collect the real engine output that the website shows.

    python tools/site_data.py examples
    python tools/site_data.py incident PHUX_CLONE
    python tools/site_data.py replay CLONE OWNER/NAME [--last N] [--seconds N]

Nothing on the site's Try and Results pages is written by hand: it is saved here.
"""
import argparse
import collections
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import time

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
sys.path.insert(0, os.path.join(ROOT, "src"))
import mendhold as m  # noqa: E402

START = """import { store } from "./store.js";

export function readSession(req) {
  const token = req.cookies.session;
  const session = store.get(token);
  if (!session) return null;
  return session.user;
}

export function signOut(req) {
  const token = req.cookies.session;
  store.delete(token);
}
"""
GUARD = "  if (session.expiresAt < Date.now()) return null;\n"
FIXED = START.replace("  return session.user;\n", GUARD + "  return session.user;\n")
FIX = "fix: expired sessions stayed signed in"
CHANGES = [
    ("removed", "Remove the fix", "refactor: tidy session lookup", "",
     FIXED.replace(GUARD, "").replace("store.delete(token);", "return store.delete(token);")),
    ("moved", "Move it to a helper", "refactor: load sessions in one place", "",
     FIXED.replace(GUARD, "").replace("  const session = store.get(token);\n  if (!session) return null;\n",
                                      "  const session = loadSession(token);\n  if (!session) return null;\n")
     + "\nfunction loadSession(token) {\n  const session = store.get(token);\n  if (!session) return null;\n"
     + GUARD + "  return session;\n}\n"),
    ("reformatted", "Reformat it", "style: wrap long lines", "",
     FIXED.replace(GUARD, "  if (session.expiresAt < Date.now())\n    return null;\n")),
    ("rewritten", "Rewrite it", "refactor: name the expiry rule", "",
     FIXED.replace(GUARD, "  if (hasExpired(session)) return null;\n")
     + "\nfunction hasExpired(session) {\n  return Date.now() > session.expiresAt;\n}\n"),
    ("deleted", "Delete the whole function", "feat: sessions now live in the gateway", "",
     START[:START.index("export function readSession")] + START[START.index("export function signOut"):]),
    ("allowed", "Remove it on purpose", "feat: the gateway checks expiry now",
     "Mendhold-Allow: {fix} the gateway rejects expired sessions", FIXED.replace(GUARD, "")),
]


def save(name, data):
    path = os.path.join(ROOT, "site", "data", name + ".json")
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
        f.write("\n")
    print("saved", os.path.relpath(path, ROOT))


def examples():
    out = []
    for key, label, subject, body, text in CHANGES:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
            def git(*args, date="2026-12-01"):
                env = dict(os.environ, GIT_AUTHOR_DATE=date + "T12:00:00Z", GIT_COMMITTER_DATE=date + "T12:00:00Z")
                return subprocess.run(
                    ["git", "-C", d, "-c", "user.name=example", "-c", "user.email=example@example.com",
                     "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", *args],
                    capture_output=True, check=True, env=env).stdout.decode()

            def commit(content, message, date):
                with open(os.path.join(d, "session.js"), "w", encoding="utf-8", newline="") as f:
                    f.write(content)
                git("add", "-A")
                git("commit", "-q", "-m", message, date=date)
                return git("rev-parse", "HEAD").strip()

            git("init", "-q", "-b", "main")
            commit(START, "feat: sessions", "2026-02-02")
            fix = commit(FIXED, FIX, "2026-03-14")
            commit(text, subject + ("\n\n" + body.format(fix=fix[:10]) if body else ""), "2026-12-01")
            kept, excused = m.analyze(m.Repo(d), fix, "HEAD")
            log = io.StringIO()
            with contextlib.redirect_stdout(log):
                code = m.report(kept, excused)
            diff = git("diff", "-U2", fix, "HEAD").split("\n")
            first = next(i for i, x in enumerate(diff) if x.startswith("@@"))
            out.append({"key": key, "label": label, "subject": subject, "body": body.format(fix=fix[:10]),
                        "fix": {"sha": fix[:10], "date": "2026-03-14", "subject": FIX, "line": GUARD.strip()},
                        "diff": diff[first:-1], "exit": code, "log": log.getvalue().strip().split("\n"),
                        "rules": [f.rule for f in kept], "allowed": [why for _, why in excused]})
            print(key, "exit", code, out[-1]["rules"], out[-1]["allowed"])
    save("examples", out)


def incident(clone):
    repo = m.Repo(clone)
    sha = repo.git("rev-parse", "40eab78c5").strip()
    kept, _ = m.analyze(repo, sha + "^1", sha)
    undone = [f for f in kept if f.rule == "fix-undone"]
    files = collections.Counter(f.path for f in undone)
    save("incident", {"repo": "no-phux/phux", "pr": 3338, "sha": sha, "subject": repo.commit(sha).subject,
                      "findings": len(undone), "fixes": sorted({f.commit.sha[:10] for f in undone}),
                      "fix_pr": 3332, "fix_subject": undone[0].commit.subject,
                      "files": [{"path": p, "count": n, "lines": [f.line for f in undone if f.path == p]}
                                for p, n in files.most_common()]})
    print(len(undone), "findings in", len(files), "files")


def replay(clone, name, last, seconds):
    repo, rows, start = m.Repo(clone), [], time.time()
    shas = repo.git("log", "--first-parent", f"-n{last}", "--format=%H", "HEAD").split()
    for sha in shas:
        if time.time() - start > seconds:
            break
        kept, _ = m.analyze(repo, sha + "^1", sha)
        undone = [f for f in kept if f.rule == "fix-undone"]
        rows.append({"sha": sha[:10], "date": repo.commit(sha).date, "subject": repo.commit(sha).subject[:120],
                     "undone": len(undone), "noted": len(kept) - len(undone),
                     "fixes": sorted({f"{f.commit.sha[:10]} {f.commit.subject[:100]}" for f in undone})})
    save("replay-" + name.split("/")[1], {"repo": name, "asked": len(shas), "changes": rows})
    print(name, len(rows), "of", len(shas), "blocked", sum(bool(r["undone"]) for r in rows),
          f"{time.time() - start:.0f}s")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("what", choices=["examples", "incident", "replay"])
    p.add_argument("clone", nargs="?")
    p.add_argument("name", nargs="?")
    p.add_argument("--last", type=int, default=100)
    p.add_argument("--seconds", type=float, default=55)
    a = p.parse_args()
    if a.what == "examples":
        examples()
    elif a.what == "incident":
        incident(a.clone)
    else:
        replay(a.clone, a.name, a.last, a.seconds)
