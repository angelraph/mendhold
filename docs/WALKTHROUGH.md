# How the code works

Everything Mendhold does is in `src/mendhold.py`, about 500 lines of Python with no dependencies except git. `tools/build.py` copies it into `.chainguard/ci/mendhold.yaml`, the one file people install.

## The idea in one example

In March, someone fixes a bug by adding a line:

```diff
+  if (session.expiresAt < Date.now()) return null;
```

In December, a pull request called "tidy session lookup" deletes that line. The tests still pass. Mendhold sees that the March fix could be applied to the December code again. That is only possible if the pull request took the fix out, so it fails.

## The steps

Read `analyze()` first. It runs these steps in order.

1. **See what changed.** `Repo.diff()` asks git for the difference between the base commit and the pull request. `parse_diff()` turns the text into hunks: the old lines, the new lines and where they start.
2. **Find the commits behind those lines.** `Repo.blame()` asks git who last wrote each changed line. `Repo.recent()` adds up to 300 recent commits to the same files, because a fix that only deleted code leaves no line to blame.
3. **Keep the bug fixes.** `is_fix()` reads each commit message. It looks for words like "fix", "crash" and "CVE-", and skips typo, formatting, docs and test commits.
4. **Compare the fix with the pull request.** `judge()` takes one hunk of the old fix and one hunk of the pull request, and answers one of three things:
   - `undone`: every line the fix added is gone, and every line it replaced is back
   - `touched`: only part of it changed, or something different took its place
   - nothing: the fix is still there, or it moved, or the code around it was deleted too
5. **Tell a rewrite from a removal.** `replaced()` looks at the five lines around the fix. New code there that uses the same names is somebody's rewrite, so `undone` becomes `touched`.
6. **Listen to the author.** `allowances()` reads the pull request's own commit messages for reverts and `Mendhold-Allow:` lines.
7. **Report.** `restore_patch()` writes a patch that puts the fix back. `report()` prints it, adds an annotation at the file and line, and exits with 1 if anything was undone. `touched` findings go in the log and never fail the check.

## Choices you may be asked about

**Why not use an AI model to decide?**
The same change should always get the same answer, and the proof should be something you can check yourself. A model would also need network access and a key.

**Why no network access?**
The history is already in the machine that runs the check. Without network access the check can't send your code anywhere, even if there were a bug in it.

**Why are spaces and punctuation ignored?**
`squash()` removes them before comparing, so reformatted code counts as the same code.

**Why does it read commit messages as untrusted text?**
Anyone can write a commit message, and Checks reads special lines starting with `::` from the output. `quote()` shortens the message and removes anything that could be read as a command.

**What stops someone from adding an allow line to get past it?**
Nothing, on purpose. The reason they give is shown in the summary, where a reviewer sees it. Mendhold catches accidents. It is not a defence against a person who wants to remove a fix.

**What if git fails?**
It exits with 2 and says that nothing was checked. It never passes by accident.

## The tests

`tests/test_mendhold.py` builds a small git repository for each case and checks the answer. `Undone` holds changes that must fail, `Innocent` holds changes that must pass, `Declared` covers reverts and allow lines, and `Report` covers the output, including a hostile commit message.

## The measurements

- `bench/replay.py` runs Mendhold on a project's real merged changes. It shows how often a normal change is blocked.
- `bench/planted.py` removes real fixes one at a time. It shows how many removals are caught.
- `bench/repair.py` gives a coding agent the failure output and checks whether it puts the fix back.
