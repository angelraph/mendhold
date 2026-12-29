"""Replay merged changes from a real project and show what Mendhold would have said.

    python bench/replay.py CLONE [--last N] [--skip N] [--commits SHA ...] [--seconds N]

Each commit on the main line is treated as a pull request against its first parent.
"""
import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))
import mendhold as m  # noqa: E402

p = argparse.ArgumentParser()
p.add_argument("clone")
p.add_argument("--last", type=int, default=100)
p.add_argument("--skip", type=int, default=0)
p.add_argument("--commits", nargs="*", default=[])
p.add_argument("--seconds", type=float, default=55)
a = p.parse_args()

repo = m.Repo(a.clone)
if a.commits:
    shas = [repo.git("rev-parse", x).strip() for x in a.commits]
else:
    shas = repo.git("log", "--first-parent", f"-n{a.last}", f"--skip={a.skip}", "--format=%H", "HEAD").split()
start, done, blocked, noticed, slowest = time.time(), 0, 0, 0, 0
for sha in shas:
    if time.time() - start > a.seconds:
        break
    t = time.time()
    kept, excused = m.analyze(repo, sha + "^1", sha)
    slowest = max(slowest, time.time() - t)
    done += 1
    undone = [f for f in kept if f.rule == "fix-undone"]
    blocked += bool(undone)
    noticed += bool(kept) and not undone
    for f in undone:
        print(json.dumps({"pr": sha[:10], "subject": repo.commit(sha).subject[:90], "file": f"{f.path}:{f.line}",
                          "fix": f.commit.sha[:10], "fix_subject": f.commit.subject[:90],
                          "removed": f.removed[:4], "put_back": f.restored[:4]}, ensure_ascii=True))
print(f"{os.path.basename(os.path.abspath(a.clone))}: {done}/{len(shas)} replayed, {blocked} blocked, "
      f"{noticed} notice only, slowest {slowest:.1f}s")
