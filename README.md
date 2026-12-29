![Mendhold: keep old bug fixes fixed](site/src/logo/banner.png)

# Mendhold

**Keep old bug fixes fixed.** If an old fix can be applied to your code again, your pull request just removed it.

Code often holds odd-looking lines that are there because something once broke. A coding agent, a refactor or a stale branch removes them, the tests stay green, and the old bug comes back. Mendhold is a [Chainguard Check](https://www.chainguard.dev/docs/chainguard/checks) that reads your repository's own git history and fails the pull request when that happens. It shows up as `presubmit / mendhold / fixes`.

> Status: prototype for the [Checkmate hackathon](https://www.wemakedevs.org/hackathons/checkmate), Track 02. It runs on Chainguard Checks: [see it block a planted change, then pass once the fix is back](https://github.com/angelraph/mendhold/pull/2).

## Add it to your repository

Copy one file. There is nothing to configure.

**You have no Checks yet, or you use the `.chainguard/ci/` folder:**

```bash
mkdir -p /path/to/your/repo/.chainguard/ci
cp .chainguard/ci/mendhold.yaml /path/to/your/repo/.chainguard/ci/
```

**You have a single `.chainguard/ci.yaml`:** copy it next to that file instead.

```bash
cp .chainguard/ci/mendhold.yaml /path/to/your/repo/.chainguard/mendhold.yaml
```

- **Network access:** none.
- **Packages:** `git` and `python-3.13`.
- **To warn without blocking merges:** add `advisory: true` under the `fixes` check.

## What a failure tells you

- The file and line where the fix used to be.
- The original commit, its date and its description.
- A patch in the log that puts the fix back. Save it to a file and run `git apply --ignore-whitespace <file>`.

That is enough for a coding agent to repair its own change.

## Removing a fix on purpose

A normal `git revert` is accepted. Otherwise, add this line to a commit message in the pull request:

```
Mendhold-Allow: 8f7282fa34 carts can no longer be empty
```

The check then passes and shows your reason in its summary, so a reviewer sees it.

## How it decides

1. It takes the lines your pull request changes and finds the commits that wrote them.
2. It keeps commits described as bug fixes, and skips ones about typos, formatting, docs or tests.
3. It fails only if the whole change made by the fix is gone, and the code is back to how it was before.
4. It stays quiet when the fix was moved or reformatted, or when the code around it was deleted too. A fix that was partly rewritten is noted in the log only.

Tests, docs, lockfiles, generated files and dotfiles are not checked.

## What it can't see

- A fix whose commit message doesn't say it is one.
- A fix made in the repository's very first commit, or missing from a partial clone.
- A fix rewritten into something different that no longer works.
- A stale branch that undoes a *feature* instead of a fix. This is planned.

It can also be wrong: if a "fix" commit included an unrelated edit, undoing that edit is reported too. Use the allow line for that.

## Tested on real history

`bench/replay.py` replays a project's merged changes as if each were a pull request:

```bash
python bench/replay.py /path/to/clone --last 100
```

In [phux](https://github.com/no-phux/phux), PR #3338 silently undid the fix from #3332. Mendhold blocks it, and all 41 findings point to #3332. It does not catch #3334, which undid a feature.

Across the latest 100 changes of five projects (flask, gin, fd, sinatra and phux), it blocked 3 of 500. We judge 1 of those right and 2 wrong. The website's results page lists each one.

## Develop

```bash
python -m unittest discover -s tests
python tools/build.py
```

Edit `src/mendhold.py`, then run `tools/build.py` to update the Check file.

The website is in `site/`: run `npm install` and `npm run dev` there. Its examples and results are saved from the engine by `tools/site_data.py`.

## Credits

- The file layout, annotations and summary follow [checks-examples](https://github.com/erikaheidi/checks-examples) by Erika Heidi.
- Earlier work on the same problem: [KeepFix](https://github.com/gifts1912/code-refactoring-regression-guardrail-git-bug-fix-keepfix), an editor and agent plugin, and the guards built for [phux](https://github.com/no-phux/phux/pull/3449), [ifc-lite](https://github.com/LTplus-AG/ifc-lite/pull/8399) and [agent-bridge](https://github.com/danswett/agent-bridge/pull/4479).

MIT licence.
