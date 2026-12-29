// The same rules as is_fix() in src/mendhold.py. tests/test_site.py compares the two.
const FIX = /\b(fix|fixes|fixed|bugfix|hotfix|regression|vulnerability|crash(es|ed)?|deadlock|data loss|race condition|memory leak)\b|\bCVE-\d|\bGHSA-/i;
const FIX_BODY = /\b(fix(es|ed)?|close[sd]?|resolve[sd]?)\s+#\d+|\bCVE-\d{4}-\d+|\bGHSA-\w/i;
const NOT_FIX = /^Revert "|^fix (package\.json|tsconfig)|^(docs?|tests?|style|chore|build|ci|refactor|feat|perf|release|bump)\b(\([^)]*\))?!?:|\b(typos?|lint(er|ing)?|format(ting)?|spelling|grammar|whitespace|clippy|eslint|codespell|mypy|pyright|prettier|readme|changelog|docs?|docstrings?|comments?|flaky|flakes?|tests?|ci)\b/i;

export function isFix(message) {
  const at = message.indexOf("\n");
  const subject = at < 0 ? message : message.slice(0, at);
  const body = at < 0 ? "" : message.slice(at + 1);
  if (NOT_FIX.test(subject)) return false;
  return FIX.test(subject) || FIX_BODY.test(body);
}
