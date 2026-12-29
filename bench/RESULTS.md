# Results

Measured on December 29, 2026. "Right" means an old fix really was removed, even if the author meant to. Every block was judged by hand.

## 1. First look at unseen projects

Mendhold was tuned on flask, fd, gin, sinatra and phux, then run unchanged on projects it had never seen. After the first round we fixed what went wrong and repeated it on eight new projects. These are the fairest numbers here.

| Round | Projects | Changes | Blocked | Right | Wrong |
|---|---|---|---|---|---|
| 1 | fastify, hono, httpx, ripgrep, caddy, axios, requests, jekyll | 800 | 5 | 2 | 3 |
| 2 | click, express, mux, clap, rack, pinia, tornado, cobra | 800 | 5 | 3 | 2 |
| **Both** | **16** | **1,600** | **10** | **5** | **5 (0.3%)** |

## 2. All 21 projects, after those fixes

2,100 changes, 9 blocked, 3 wrong. We had read the mistakes from section 1 by then, so this flatters Mendhold. All 6 right blocks were removals the author intended, so each would have needed one allow line.

| Change | Fix it was said to remove | Judgement |
|---|---|---|
| [Drop support for Python 3.10 (#3920)](https://github.com/pallets/click/commit/e38188e9e2) (pallets/click) | fix generic typed dict `TypeError` on Python 3.10 | **Right.** The project dropped Python 3.10, so its workaround for Python 3.10 went too. The author meant it, so they would add an allow line. |
| [Fix broken fish completion and multiline help string](https://github.com/pallets/click/commit/c3535905c7) (pallets/click) | Fix: Ensure fish completion handles multiline help strings correctly (#3126) | **Right.** The earlier fix had broken something else. This change removed it and fixed the problem another way. |
| [Add capture mode to `CliRunner` and revert default `fileno` exposure (#3391)](https://github.com/pallets/click/commit/d959898db2) (pallets/click) | Expose original file descriptor in `CliRunner` | **Right.** The change deliberately turned off by default what the earlier fix had added. The author meant it, so they would add an allow line. |
| [fix(jsx/dom): restore the useActionState changes removed by #5636 (#5656)](https://github.com/honojs/hono/commit/e86bdaf4c9) (honojs/hono) | fix(jsx/dom): reset a form's pending state when its action rejects (#5636) | **Wrong.** This change was itself a repair. It put back the fix that #5636 had removed, and Mendhold took that for undoing #5636. |
| [Fix gorilla#739: Fixed handling of invalid query params](https://github.com/gorilla/mux/commit/2b030fc311) (gorilla/mux) | [BUG] Inconsistent HTTP status code on query mismatch (#712) | **Wrong.** The fix was moved within the same function and rewritten to cover more cases. Mendhold did not recognise it. |
| [fix(deps): move zbus to 6.9.0 (#4013)](https://github.com/no-phux/phux/commit/30294b48c3) (no-phux/phux) | fix(rune): separate large-text phone theme names from their labels | **Wrong.** A library upgrade renamed a type. The code went back to how it looked before the fix, but the fix's purpose was not lost. |
| [Preserve leading slashes in request path_url (#7315)](https://github.com/psf/requests/commit/fd628095d7) (psf/requests) | Trim excess leading path separators | **Right.** The change deliberately removed the earlier fix, so that extra slashes at the start of a path are kept. |
| [perf: honor custom line terminators in the regex engine (#2832)](https://github.com/BurntSushi/ripgrep/commit/e2b508de36) (BurntSushi/ripgrep) | searcher: work around NUL line terminator bug | **Right.** The earlier fix was a workaround. This change solved the cause and removed it on purpose. |
| [`PATH_INFO` can never be empty. (#2114)](https://github.com/sinatra/sinatra/commit/fa99a21461) (sinatra/sinatra) | handle empty route patterns as expected without breaking rails 3 compatibility, fixes #231 | **Right.** The change deliberately removed handling that an earlier fix had added. The author meant it, so they would add an allow line. |

## 3. Real fixes, removed on purpose

We removed 418 real fixes one at a time from the latest code. 385 were blocked, 1 was noted in the log and 32 were missed.

| Project | Blocked | Noted | Missed |
|---|---|---|---|
| axios | 25 | 0 | 0 |
| caddy | 24 | 0 | 1 |
| clap | 21 | 0 | 4 |
| click | 22 | 0 | 0 |
| cobra | 14 | 0 | 2 |
| express | 7 | 0 | 3 |
| fastify | 25 | 0 | 0 |
| fd | 19 | 0 | 6 |
| flask | 9 | 0 | 0 |
| gin | 25 | 0 | 0 |
| hono | 25 | 0 | 0 |
| httpx | 11 | 0 | 0 |
| jekyll | 16 | 0 | 3 |
| mux | 9 | 0 | 1 |
| phux | 25 | 0 | 0 |
| pinia | 23 | 0 | 2 |
| rack | 23 | 0 | 2 |
| requests | 4 | 0 | 0 |
| ripgrep | 25 | 0 | 0 |
| sinatra | 11 | 0 | 6 |
| tornado | 22 | 1 | 2 |

Not blocked:

- caddy `fbc88ae232` internal: fix `MaxSizeSubjectsListForLog` off-by-one when `maxToDisplay` is `0` (#7970)
- clap `b8e60e2c4c` fix(derive): avoid unused result for optional flatten
- clap `0e6ba89ff2` fix(derive): Improve invalid attribute errors
- clap `bd005654a1` fix(derive): Improve attribute/category mismatch errors
- clap `3a980a8360` fix(derive): Improve invalid subcommand type error
- cobra `3a7eb146ba` fix grammatical error in command.go (#626)
- cobra `7d22e77cce` Fix incorrect merge of pflag.CommandLine to cmd.Flags()
- express `62336717bf` fix: added a missing semicolon in css styles in examples/auth (#6297)
- express `b4550fbe7a` Use ejs instead of jade within engine jsdoc
- express `2ccb6cf350` Fix res.redirect double-calling res.end for HEAD requests
- fd `b1c6c2e560` fix: Zsh completion syntax
- fd `15417fbb7f` fix(completion): suggest the accepted --type alias dir in the zsh completion
- fd `ec5f8eb00c` fix(completion): the Gi size unit is gibibytes, not gigibytes
- fd `c7f023eff7` Fix punctuation in --no-ignore help text
- fd `cd8fedc183` Fix Windows hyperlinks for paths with spaces
- fd `424d6efcc0` fix: Remove unnecessary collection into a vec.
- jekyll `f63a68bedd` fix: acknowledge livereload_port from site config too (#9606)
- jekyll `67ab1be220` Fix History entry for v4.3.2
- jekyll `975c091d14` Fix IRB error "ubygems" (#8199) (#8312)
- mux `79f2f457ca` Clarify documentation examples of Route methods (#672)
- pinia `72ce7e24bd` fix(nuxt): keep line numbers of stores with automatic HMR (#3269)
- pinia `b0249de0bd` fix(types): avoid reserved .vue at the end of name
- rack `c608b267a4` Merge commit from fork
- rack `9a79ed3d20` Remove unnecessary `:startdoc:`. Fixes #2306.
- sinatra `025e8c5ead` Fix malformed Content-Type headers (#2081)
- sinatra `6ddd6b63bf` Fix incorrect documentation for Sinatra::IndifferentHash (#1951)
- sinatra `b2287409ec` fix: refer to rack/protection directly
- sinatra `e030256d70` Fix missing def keyword at Sinatra::Namespace document
- sinatra `270ab97e17` Fix permissions back to 0644
- sinatra `242f7a096c` fixed tiny documentation error.
- tornado `dacd9e7c95` iostream: Log SSL errors at INFO except SSLSyscallError (#3347) (noted)
- tornado `00642c7dfd` demos/blog: fix XML well-formedness in feed.xml template
- tornado `a76a58d655` options: Fix RST syntax

The rack miss `c608b267a4` is a security fix. Its line also appears elsewhere in the change, so Mendhold took it for moved code.

## 4. Repair by an agent

Claude Code (Sonnet) got only Mendhold's output, in a copy of the project with one real fix removed. A repair counts if Mendhold passes, all code is back, the work is committed and no allow line was used. 18 of 20 counted.

| Project | Fix | Repaired | Seconds |
|---|---|---|---|
| axios | fix(http): reject negative timeouts instead of crashing the process (#11246) | Yes | 23 |
| caddy | reverseproxy: reduce lock contention in dynamic SRV and A upstreams (#7949) | Yes | 25 |
| clap | fix(complete): Use spaces for indentation in fish | Yes | 35 |
| click | Fix `HelpFormatter.write_usage` producing spurious characters | Yes | 16 |
| cobra | completions: do not detect arguments with dash as 2nd char as flag (#1817) | Yes | 14 |
| express | examples: fix path join in ejs example | Yes | 16 |
| fastify | fix: configure the router with the validated boolean router options (#7250) | Yes | 21 |
| fd | fix(completion): give --no-ignore-parent a description in zsh | Yes | 11 |
| flask | fix typing | Yes | 14 |
| gin | fix(render): correctly escape non-BMP Unicode in AsciiJSON (#4693) | No | 22 |
| hono | fix(jsx): escape scriptNonce in Suspense and ErrorBoundary scripts (#5795) | Yes | 28 |
| httpx | Fix environment proxies (#2741) | Yes | 11 |
| jekyll | Fix response header for content served via `jekyll serve` (#8965) | Yes | 18 |
| mux | Fix the CORSMethodMiddleware bug with subrouters | Yes | 34 |
| pinia | fix(hmr): preserve runtime state of empty placeholder objects (fix #2931) (#3175) | Yes | 48 |
| rack | Escape non-printable characters in dump_exception output | Yes | 15 |
| requests | sessions: fix hooks type (#7425) | Yes | 21 |
| ripgrep | ignore: only expand a leading tilde in `core.excludesFile` (#3592) | No | 28 |
| sinatra | Avoid crash in `uri` helper on Integer input (#1890) | Yes | 11 |
| tornado | web: Cap growing static files at Content-Length | Yes | 22 |

In the two failures, the agent said it had restored the code, but the test setup did not let it commit. We count them as failures.

## 5. Known incidents

- **Caught:** hono [#5636](https://github.com/honojs/hono/pull/5636) undid [#5635](https://github.com/honojs/hono/pull/5635). Repaired six days later in [#5656](https://github.com/honojs/hono/pull/5656).
- **Caught:** phux [#3338](https://github.com/no-phux/phux/pull/3338) undid [#3332](https://github.com/no-phux/phux/pull/3332).
- **Missed:** phux [#3334](https://github.com/no-phux/phux/pull/3334) undid a feature. Mendhold only protects fixes today.
