"""Embed src/mendhold.py in the Check file, so people copy one file.

    python tools/build.py          write .chainguard/ci/mendhold.yaml
    python tools/build.py --check  fail if the file is out of date
"""
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TARGET = ROOT / ".chainguard" / "ci" / "mendhold.yaml"
HEADER = """\
# Mendhold: fails a pull request that removes an old bug fix.
# Works in any repository and any language. It reads only git history and needs no network.
# To report without blocking merges, add `advisory: true` under the check.
# Generated from src/mendhold.py by tools/build.py. Licence: MIT.
version: 1
environment:
  packages: [git, python-3.13]

checks:
  fixes:
    description: >-
      Finds old bug fixes that this pull request removes, using the repository's own git
      history. Each finding names the original commit and comes with a patch to restore it.
    timeout: 10m
    shell: python-3.13
    script: |
"""


def render():
    source = (ROOT / "src" / "mendhold.py").read_text(encoding="utf-8")
    return HEADER + "".join("      " + x + "\n" if x else "\n" for x in source.rstrip("\n").split("\n"))


if __name__ == "__main__":
    if "--check" in sys.argv:
        ok = TARGET.exists() and TARGET.read_text(encoding="utf-8") == render()
        print("up to date" if ok else "out of date: run python tools/build.py")
        sys.exit(not ok)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(render(), encoding="utf-8", newline="\n")
    print(f"wrote {TARGET.relative_to(ROOT)}, {TARGET.stat().st_size} bytes")
