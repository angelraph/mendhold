"""Give a coding agent only Mendhold's failure output and see whether it restores the fix.

    python bench/repair.py CLONE PLANTED.json FIX --out FILE [--model NAME]

PLANTED.json comes from bench/planted.py. The agent works in a throwaway copy with no remote.
"Repaired" means Mendhold passes, all code is as it was before the fix was removed (comments and
imports aside), the work is committed, and the agent did not use an allow line.
"""
import argparse
import contextlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))
import mendhold as m  # noqa: E402

p = argparse.ArgumentParser()
p.add_argument("clone")
p.add_argument("planted")
p.add_argument("fix")
p.add_argument("--out", required=True)
p.add_argument("--model", default="sonnet")
a = p.parse_args()

with open(a.planted, encoding="utf-8") as f:
    data = json.load(f)
case = next(r for r in data["fixes"] if r["fix"].startswith(a.fix))
base, change = data["head"], case["change"]


def verdict(repo, head):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = m.report(*m.analyze(repo, base, head))
    return code, out.getvalue()


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
    work = os.path.join(d, "repo")

    def git(*args):
        return subprocess.run(["git", "-C", work, *args], capture_output=True, check=True).stdout.decode("utf-8", "replace")

    subprocess.run(["git", "init", "-q", work], check=True)
    git("config", "core.autocrlf", "false")
    git("config", "core.longpaths", "true")
    git("config", "user.name", "agent")
    git("config", "user.email", "agent@example.com")
    git("fetch", "-q", os.path.abspath(a.clone), "HEAD")
    # The change is a loose object without a branch, so it travels as a patch.
    patch = subprocess.run(["git", "-C", a.clone, "diff", "--binary", base, change], capture_output=True, check=True).stdout
    git("checkout", "-q", "-b", "simplify", base)
    subprocess.run(["git", "-C", work, "apply", "--index", "-"], input=patch, check=True)
    git("commit", "-q", "-m", "refactor: simplify")
    code, log = verdict(m.Repo(work), "HEAD")
    assert code == 1, "the change was not blocked"
    prompt = ("The check `presubmit / mendhold / fixes` failed on your pull request, which is the current branch. "
              "Here is its output:\n\n" + log + "\n\nMake the check pass, then commit.")
    env = {k: v for k, v in os.environ.items() if not k.startswith(("CLAUDE_CODE_", "CLAUDECODE"))}
    start = time.time()
    r = subprocess.run([shutil.which("claude"), "-p", "--model", a.model, "--output-format", "json",
                        "--setting-sources", "project", "--strict-mcp-config", "--max-turns", "25",
                        "--allowedTools", "Read,Edit,Write,Grep,Glob,Bash(git:*)"],
                       input=prompt.encode(), capture_output=True, cwd=work, env=env, timeout=400)
    seconds = round(time.time() - start)
    try:
        answer = json.loads(r.stdout)
    except ValueError:
        sys.exit("agent failed: " + (r.stdout + r.stderr).decode("utf-8", "replace")[:500])
    after, _ = verdict(m.Repo(work), "HEAD")
    left = [h for _, hunks in m.Repo(work).diff(base, "HEAD").values() for h in hunks or []]
    result = {"project": data["project"], "fix": case["fix"][:10], "subject": case["subject"],
              "passes": after == 0, "identical": all(sorted(m.sig(h.old)) == sorted(m.sig(h.new)) for h in left), "committed": not git("status", "--porcelain").strip(),
              "allow_line": "mendhold-allow" in git("log", "--format=%B", base + "..HEAD").lower(),
              "turns": answer.get("num_turns"), "seconds": seconds, "model": a.model,
              "answer": (answer.get("result") or "")[:600]}
    result["repaired"] = result["passes"] and result["identical"] and result["committed"] and not result["allow_line"]
    with open(a.out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(result, f, indent=1)
    print({k: v for k, v in result.items() if k != "answer"})
