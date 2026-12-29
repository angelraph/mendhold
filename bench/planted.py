"""Remove real fixes from a real project, one at a time, and count how many Mendhold catches.

    python bench/planted.py CLONE [--fixes N] [--seconds N] [--save FILE]

For each recent commit that Mendhold reads as a fix, this undoes the commit on top of the
latest code and checks the result as a pull request. Fixes that no longer undo cleanly,
because the code has changed since, are skipped. Nothing in the clone's files or branches changes.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))
import mendhold as m  # noqa: E402

p = argparse.ArgumentParser()
p.add_argument("clone")
p.add_argument("--fixes", type=int, default=40)
p.add_argument("--seconds", type=float, default=55)
p.add_argument("--save")
a = p.parse_args()

ENV = dict(os.environ, GIT_AUTHOR_NAME="bench", GIT_AUTHOR_EMAIL="bench@example.com",
           GIT_COMMITTER_NAME="bench", GIT_COMMITTER_EMAIL="bench@example.com")


def git(*args, stdin=None, env=ENV):
    r = subprocess.run(["git", "-C", a.clone, "-c", "core.autocrlf=false", *args],
                       input=stdin, capture_output=True, env=env)
    return r.stdout if r.returncode == 0 else None


def undo(sha, head, index):
    """A commit on top of head without sha's changes to code, or None."""
    names = git("diff-tree", "-r", "--no-commit-id", "--name-only", "--diff-filter=M", sha).decode().split("\n")
    paths = [x for x in names if x and not m.SKIP_PATH.search(x)]
    if not paths:
        return None
    env = dict(ENV, GIT_INDEX_FILE=index)
    patch = git("diff-tree", "-r", "-p", "--no-commit-id", "--binary", sha, "--", *paths)
    git("read-tree", head, env=env)
    if not patch or git("apply", "-R", "--cached", "-", stdin=patch, env=env) is None:
        return None
    tree = git("write-tree", env=env).decode().strip()
    return git("commit-tree", tree, "-p", head, "-m", "refactor: simplify").decode().strip()


repo, start = m.Repo(a.clone), time.time()
head = repo.git("rev-parse", "HEAD").strip()
found, rows = 0, []
with tempfile.TemporaryDirectory() as d:
    for sha in repo.git("log", "--no-merges", "-n4000", "--format=%H", head).split():
        if found >= a.fixes or time.time() - start > a.seconds:
            break
        if not m.is_fix(repo.commit(sha)):
            continue
        change = undo(sha, head, os.path.join(d, "index"))
        if not change:
            continue
        found += 1
        kept, _ = m.analyze(repo, head, change)
        mine = [f.rule for f in kept if f.commit.sha == sha]
        verdict = "caught" if "fix-undone" in mine else "noted" if mine else "missed"
        rows.append({"fix": sha, "subject": repo.commit(sha).subject[:100], "change": change, "verdict": verdict})
count = {v: sum(r["verdict"] == v for r in rows) for v in ("caught", "noted", "missed")}
if a.save:
    with open(a.save, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"project": os.path.basename(os.path.abspath(a.clone)), "head": head, **count, "fixes": rows}, f, indent=1)
print(f"{os.path.basename(os.path.abspath(a.clone))}: {found} fixes removed, {count['caught']} caught, "
      f"{count['noted']} noted, {count['missed']} missed")
