"""Each test builds a small git repository and checks Mendhold's verdict on a change."""
import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
import mendhold as m  # noqa: E402

BUGGY = """def total(cart):
    amount = 0
    for item in cart.items:
        amount += item.price * item.count
    return amount


def label(cart):
    return "Total: " + str(total(cart))
"""
FIXED = BUGGY.replace("    amount = 0\n", "    if cart is None:\n        return 0\n    amount = 0\n")
# A fix that replaces a line instead of adding one.
SWAPPED = BUGGY.replace("item.price * item.count", "round(item.price * item.count, 2)")


class Case(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(self.dir.cleanup)
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.name", "t")
        self.git("config", "user.email", "t@example.com")
        self.git("config", "core.autocrlf", "false")
        self.git("config", "commit.gpgsign", "false")

    def git(self, *args, stdin=None):
        # Bytes, because text mode on Windows would change the patch's line endings.
        p = subprocess.run(["git", "-C", self.dir.name, *args], capture_output=True,
                           input=None if stdin is None else stdin.encode())
        if p.returncode:
            raise AssertionError(p.stderr.decode())
        return p.stdout.decode().strip()

    def commit(self, message, **files):
        for name, text in files.items():
            path = os.path.join(self.dir.name, name.replace("__", "."))
            if text is None:
                os.remove(path)
            else:
                with open(path, "w", encoding="utf-8", newline="") as f:
                    f.write(text)
        self.git("add", "-A")
        self.git("commit", "-q", "--allow-empty", "-m", message)
        return self.git("rev-parse", "HEAD")

    def history(self, fixed=FIXED, message="fix: empty cart crashes checkout", start=BUGGY):
        self.commit("feat: cart", cart__py=start)
        self.fix = self.commit(message, cart__py=fixed)
        self.base = self.commit("feat: shop", shop__py="import cart\n")

    def verdicts(self, base=None):
        self.kept, self.excused = m.analyze(m.Repo(self.dir.name), base or self.base, "HEAD")
        return [f.rule for f in self.kept]


class Undone(Case):
    def test_removed_guard(self):
        self.history()
        self.commit("refactor: simplify", cart__py=BUGGY)
        self.assertEqual(self.verdicts(), ["fix-undone"])
        f = self.kept[0]
        self.assertEqual((f.path, f.commit.sha), ("cart.py", self.fix))
        self.assertIn(f.line, (1, 2))

    def test_replaced_line_put_back(self):
        self.history(fixed=SWAPPED)
        self.commit("refactor: simplify", cart__py=BUGGY)
        self.assertEqual(self.verdicts(), ["fix-undone"])

    def test_fix_that_only_deleted_code(self):
        self.history(fixed=BUGGY, start=BUGGY.replace("    return amount\n", "    cart.clear()\n    return amount\n"))
        self.commit("feat: tidy", cart__py=BUGGY.replace("    return amount\n", "    cart.clear()\n    return amount\n"))
        self.assertEqual(self.verdicts(), ["fix-undone"])

    def test_code_around_the_fix_changed_since(self):
        self.history()
        grown = "import math\n\n\n" + FIXED.replace('"Total: "', '"Sum: "')
        self.base = self.commit("feat: more", cart__py=grown)
        self.commit("cleanup", cart__py=grown.replace("    if cart is None:\n        return 0\n", ""))
        self.assertEqual(self.verdicts(), ["fix-undone"])

    def test_unrelated_edit_beside_the_fix(self):
        self.history()
        self.commit("refactor: decimals", cart__py=BUGGY.replace("amount = 0\n", "amount = 0.0\n"))
        self.assertEqual(self.verdicts(), ["fix-undone"])
        self.git("apply", "-", stdin=self.kept[0].patch)
        self.assertEqual(self.git("diff", self.base, "--", "cart.py").count("\n-    "), 1)
        with open(os.path.join(self.dir.name, "cart.py")) as f:
            self.assertEqual(f.read(), FIXED.replace("amount = 0\n", "amount = 0.0\n"))

    def test_fix_in_two_neighbouring_parts(self):
        fixed = SWAPPED.replace("    return amount\n", "    return max(amount, 0)\n").replace(
            "    amount = 0\n", "    if cart is None:\n        return 0\n    amount = 0\n")
        self.history(fixed=fixed)
        self.commit("cleanup", cart__py=BUGGY)
        self.assertEqual(self.verdicts(), ["fix-undone"] * 2)

    def test_same_line_exists_elsewhere(self):
        guard = "    if cart is None:\n        return 0\n"
        other = "\n\ndef count(cart):\n" + guard + "    return len(cart.items)\n"
        self.history(start=BUGGY + other, fixed=FIXED + other)
        self.commit("cleanup", cart__py=BUGGY + other)
        self.assertEqual(self.verdicts(), ["fix-undone"])

    def test_line_endings_changed_too(self):
        self.history()
        self.commit("cleanup", cart__py=BUGGY.replace("\n", "\r\n"))
        self.assertEqual(self.verdicts(), ["fix-undone"])
        self.git("apply", "--ignore-whitespace", "-", stdin=self.kept[0].patch)
        self.git("commit", "-qam", "restore")
        self.assertEqual(self.verdicts(), [])

    def test_file_renamed_since(self):
        self.history()
        self.base = self.commit("move", cart__py=None, basket__py=FIXED)
        self.commit("cleanup", basket__py=BUGGY)
        self.assertEqual(self.verdicts(), ["fix-undone"])

    def test_merge_commit_as_head(self):
        self.history()
        self.git("checkout", "-q", "-b", "pr")
        self.commit("cleanup", cart__py=BUGGY)
        self.git("checkout", "-q", "main")
        self.base = self.commit("feat: other", other__py="x = 1\n")
        self.git("merge", "-q", "--no-ff", "-m", "merge", "pr")
        self.assertEqual(self.verdicts(self.git("rev-parse", "HEAD^1")), ["fix-undone"])

    def test_patch_restores_the_fix(self):
        for fixed in (FIXED, SWAPPED):
            with self.subTest(fixed=fixed[:40]):
                self.setUp()
                self.history(fixed=fixed)
                self.commit("cleanup", cart__py=BUGGY)
                self.verdicts()
                self.git("apply", "-", stdin=self.kept[0].patch)
                self.git("commit", "-qam", "restore")
                self.assertEqual(self.git("show", "HEAD:cart.py"), fixed.strip())
                self.assertEqual(self.verdicts(), [])


class Innocent(Case):
    def check(self, *expected, **files):
        self.history()
        self.commit("change", **files)
        self.assertEqual(self.verdicts(), list(expected))

    def test_unrelated_change(self):
        self.check(cart__py=FIXED.replace("Total", "Sum"))

    def test_empty_pull_request(self):
        self.check()

    def test_moved_within_file(self):
        guard = "    if cart is None:\n        return 0\n"
        self.check(cart__py=BUGGY.replace("    amount = 0\n", "    amount = 0\n" + guard))

    def test_moved_to_another_file(self):
        self.check(cart__py=BUGGY, guard__py="def safe(cart):\n    if cart is None:\n        return 0\n")

    def test_reformatted(self):
        self.check(cart__py=FIXED.replace("if cart is None:\n        return 0", "if (cart is None): return 0"))

    def test_file_deleted(self):
        self.check(cart__py=None)

    def test_whole_function_deleted(self):
        self.check(cart__py='def label(cart):\n    return "Total"\n')

    def test_rewritten_is_a_notice(self):
        self.check("fix-touched", cart__py=FIXED.replace(
            "    if cart is None:\n        return 0\n", "    if not cart:\n        return EMPTY\n"))

    def test_guard_moved_to_a_new_helper_and_edited(self):
        self.check("fix-touched", cart__py=BUGGY.replace("    amount = 0\n", "    cart = safe(cart)\n    amount = 0\n"))

    def test_replaced_line_put_back_with_new_code(self):
        self.history(fixed=SWAPPED)
        self.commit("fix: cents", cart__py=BUGGY.replace(
            "item.count\n", "item.count\n        amount = to_cents(amount, item.price)\n"))
        self.assertEqual(self.verdicts(), ["fix-touched"])

    def test_call_swapped_for_another(self):
        called = BUGGY.replace("    amount = 0\n", "    refresh()\n    amount = 0\n")
        self.history(fixed=called)
        self.commit("perf: refresh less", cart__py=called.replace("refresh()", "retire()"))
        self.assertEqual(self.verdicts(), ["fix-touched"])

    def test_only_a_trailing_comment_removed(self):
        ended = BUGGY.replace("    return amount\n", "    return amount\n    pass  # total\n")
        self.history(fixed=ended)
        self.commit("style", cart__py=BUGGY)
        self.assertEqual(self.verdicts(), [])

    def test_two_copies_become_one_helper(self):
        guard = "    if cart is None:\n        return 0\n"
        other = "\n\ndef count(cart):\n" + guard + "    return len(cart.items)\n"
        self.history(start=BUGGY + other, fixed=FIXED + other)
        self.commit("refactor: one guard", cart__py=(FIXED + other).replace(guard, "    cart = safe(cart)\n")
                    + "\n\ndef safe(cart):\n" + guard)
        self.assertNotIn("fix-undone", self.verdicts())

    def test_reverted_work_lands_again(self):
        self.check()
        self.git("revert", "--no-edit", self.fix)
        self.base = self.git("rev-parse", "HEAD")
        self.commit("feat: guard again", cart__py=FIXED)
        self.assertEqual(self.verdicts(), [])

    def test_import_list_entry(self):
        old, new = "use {\n    bstr::{ByteSlice, ByteVec},\n};\n", "use {\n    bstr::ByteVec,\n};\n"
        self.commit("start", lib__rs=old)
        self.base = self.commit("fix: links crash", lib__rs=new)
        self.commit("feat: more", lib__rs=old)
        self.assertEqual(self.verdicts(), [])

    def test_licence_text(self):
        self.commit("start", LICENSE="Copyright one two three\n")
        self.base = self.commit("Fixes #12", LICENSE="Copyright one two three four\n")
        self.commit("again", LICENSE="Copyright one two three\n")
        self.assertEqual(self.verdicts(), [])

    def test_bare_declaration(self):
        self.commit("start", a__js="run(1);\nrun(2);\n")
        self.base = self.commit("fix: crash", a__js="run(1);\nlet parsed;\nrun(2);\n")
        self.commit("tidy", a__js="run(1);\nrun(2);\n")
        self.assertEqual(self.verdicts(), [])

    def test_dependency_dropped(self):
        self.commit("start", Gemfile="gem 'rack'\n")
        self.base = self.commit("fix: crash with new pool", Gemfile="gem 'rack'\ngem 'pool', '~> 0.16.0'\n")
        self.commit("feat: no pool", Gemfile="gem 'rack'\n")
        self.assertEqual(self.verdicts(), [])

    def test_commit_was_not_a_fix(self):
        for message in ("feat: guard", "fix typo in cart", "style: fix lint", "docs: fix example", "fix tsconfig.build.json"):
            with self.subTest(message):
                self.setUp()
                self.history(message=message)
                self.commit("change", cart__py=BUGGY)
                self.assertEqual(self.verdicts(), [])

    def test_no_earlier_history(self):
        self.base = self.commit("fix: everything", cart__py=FIXED)
        self.commit("change", cart__py=BUGGY)
        self.assertEqual(self.verdicts(), [])


class Declared(Case):
    def test_git_revert(self):
        self.history()
        self.git("revert", "--no-edit", self.fix)
        self.assertEqual(self.verdicts(), [])
        self.assertEqual(self.excused[0][1], "declared revert")

    def test_revert_that_quotes_the_title(self):
        self.history(message="fix: empty cart crashes checkout (#12)")
        self.commit('revert: "fix: empty cart crashes checkout" (#13)', cart__py=BUGGY)
        self.assertEqual(self.verdicts(), [])
        self.assertEqual(self.excused[0][1], "declared revert")

    def test_revert_that_quotes_another_title(self):
        self.history()
        self.commit('revert: "feat: gift cards"', cart__py=BUGGY)
        self.assertEqual(self.verdicts(), ["fix-undone"])

    def test_allow_line_needs_a_reason(self):
        self.history()
        self.commit("change\n\nMendhold-Allow: " + self.fix[:10], cart__py=BUGGY)
        self.assertEqual(self.verdicts(), ["fix-undone"])
        self.commit("why\n\nMendhold-Allow: " + self.fix[:10] + " carts are never None now")
        self.assertEqual(self.verdicts(), [])
        self.assertEqual(self.excused[0][1], "carts are never None now")


class Report(Case):
    def output(self):
        self.verdicts()
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = m.report(self.kept, self.excused)
        return code, out.getvalue()

    def test_failure_names_file_line_and_commit(self):
        self.history()
        self.commit("cleanup", cart__py=BUGGY)
        code, text = self.output()
        self.assertEqual(code, 1)
        self.assertRegex(text, r"(?m)^::error file=cart\.py,line=[12],title=fix-undone::")
        self.assertIn(self.fix[:10], text)

    def test_hostile_commit_message_stays_quoted(self):
        self.history(message="fix: x\u2028::error file=a::pwned %0A::notice::hi `rm` <b>")
        self.commit("cleanup", cart__py=BUGGY)
        _, text = self.output()
        commands = [x for x in text.splitlines() if x.startswith("::")]
        self.assertEqual(sum(x.startswith("::error") for x in commands), 1)
        self.assertNotIn("::error file=a", text)
        self.assertNotIn("%0A", text)

    def test_clean_run_passes(self):
        self.history()
        self.commit("feat", shop__py="import cart\nimport os\n")
        code, text = self.output()
        self.assertEqual(code, 0)
        self.assertIn("no old bug fixes removed", text)


if __name__ == "__main__":
    unittest.main()
