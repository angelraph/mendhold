"""The Check file people copy must match the source, and run the way Checks runs it."""
import os
import pathlib
import subprocess
import sys
import textwrap
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


class CheckFile(unittest.TestCase):
    def test_up_to_date(self):
        p = subprocess.run([sys.executable, str(ROOT / "tools" / "build.py"), "--check"], capture_output=True)
        self.assertEqual(p.returncode, 0, p.stdout)

    def test_embedded_script_is_the_source(self):
        text = (ROOT / ".chainguard" / "ci" / "mendhold.yaml").read_text(encoding="utf-8")
        script = textwrap.dedent(text.split("    script: |\n", 1)[1])
        self.assertEqual(script, (ROOT / "src" / "mendhold.py").read_text(encoding="utf-8"))

    def test_skips_without_a_base_commit(self):
        env = {k: v for k, v in os.environ.items() if k != "CHAINGUARD_BASE_REVISION"}
        source = (ROOT / "src" / "mendhold.py").read_text(encoding="utf-8")
        # Checks passes the whole script to python3 -c.
        p = subprocess.run([sys.executable, "-c", source], capture_output=True, text=True, env=env)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertIn("skipped", p.stdout)


if __name__ == "__main__":
    unittest.main()
