# CampusRelay verification · 28 December 2026

> Historical run. See the [29 December release report](RELEASE_REPORT.md) for the current candidate, baseline audit and verification counts.

**Release decision — NO-GO.** The feature branch works locally. Authenticated inference, the released build and the recorded entry still need verification. See the [release checklist](GO_NO_GO.md).

## What the evidence means

LIVE means an actual external endpoint answered or an external check was inspected. FIXTURE means a controlled input, model reply, clock, local build or test setup. NOT RUN means the result is unknown. Local tests never establish production readiness.

| Scope | Result | Evidence |
| --- | --- | --- |
| Recovered baseline | FIXTURE | The local branch pointed to 92ac4689dc43cae2473e03215bc5014d8ef59490. All 102 tests passed before changes. GitHub lacked that commit. Its original file tree 1c47d3c7f79ab6ce737d97236bebb1d8ddd32cea was reproduced on the same 17f31c3 parent. |
| Updated branch | FIXTURE | 109/109 Node tests, build, static preflight for dist and docs and the complete Chromium suite passed. The standalone HTML produced two sessions for a 90-minute essay. |
| Two local origins | FIXTURE | Both passed the [official checker](https://github.com/cognizant-ai-labs/agentic-web/tree/a5efcf59148eebb7f37a97874532f9f6d03637df/conformance) with local-site and scripted-only, with expected HTTP warnings. The CLI could not enumerate interfaces in this environment. The checker classes received the loopback interface list via their test inputs. No checker rules or source files changed. |
| Earlier production runs | LIVE files, FIXTURE model | [Workspace job](https://github.com/heetwave16/campusrelay/actions/runs/52100670221/job/161773855401) and [board job](https://github.com/heetwave16/campusrelay/actions/runs/52100670221/job/161775206825) both reported PASS. P2 skipped real inference in each. Those jobs predate this branch. |
| Fresh production checks | LIVE failed to finish | Both manifest, links and network JSON sets returned HTTP 200. Both browser checks failed P1 with ERR_TUNNEL_CONNECTION_FAILED in this runner. Repeat from a normal network after deployment. |
| Public opportunity | LIVE | A direct search returned 12 records. The local two-origin UI showed 3 after consent, staged and saved a sprint, then undid it. The browser test forwarded only the public search through Node using the workspace proxy. The service returned HTTP 200. No issue was edited. Direct deployed browser transport remains unverified. |
| Provider failure paths | FIXTURE | At 375 and 1440 px, tested 401, 403, 429, accelerated timeout, offline request, invalid JSON, disallowed tool and cancellation. Prior records survived. An already loaded page could approve offline. No offline cold-start claim. |
| Accessibility | FIXTURE | axe-core WCAG A/AA rules through 2.1 reported zero violations in tour, empty brief, draft, saved week and repair at both widths. Initial search label mismatch fixed. Physical devices and screen readers remain NOT RUN. |
| Lighthouse 13.9.1 | FIXTURE | Local empty brief, performance improved from 68 to 97 desktop and 52 to 89 mobile. Final accessibility, best practices and SEO were 100 on both. CLS was zero. Mobile LCP was 2.8 seconds. Single lab runs vary. |

## Agent evaluation

**NOT RUN — Gemini 3.1 Flash-Lite.** GEMINI_API_KEY was absent. Zero of 54 planned judgments returned. Live pass rate, p50, p95 and estimated cost are unavailable. No model quality conclusion follows.

**FIXTURE — 54/54 scripted checks passed.** The test deliberately synthesizes replies from the parser to check the evaluation plumbing. This is circular as a measure of model quality. The [18 notices](tests/notices.mjs) cover missing or invalid dates, moved deadlines, explicit durations, multi-task notices, junk and injected commands. The runner sends only these synthetic strings, including adversarial samples that the browser can keep local.

Run with Node 22+ and GEMINI_API_KEY already in the process environment. Never put the key in command history, logs, browser captures or Git.

```sh
node tools/model-eval.mjs
```

Each round uses fresh state for each case. The harness checks the expected dates, time, explicit effort, tool path, update identity, refusal of bad drafts and private, conflict-free blocks before cutoff. It cannot grade the pedagogical quality of a proposed step. The summary reports answered cases, missing runs, all-three successes, end-to-end latency and [standard text list-price estimates](https://ai.google.dev/gemini-api/docs/pricing) at $0.25 input and $1.50 output per million tokens. Missing usage gives no total. Actual billing may differ. It stops on authorization, billing, rate-limit or initial transport failures. The current runner allows up to three tool turns with one retry per turn for timeouts and 503s, within 40 seconds of active inference. Batch pacing and bounded quota waits are separate. No automatic paid fallback.

## Reproduce the local run

```sh
npm test
npm run build
node tools/preflight.mjs dist docs
npm install --no-save --package-lock=false playwright@1.56.1
npm start
```

In another terminal set CHROME to your Chromium or Chrome executable and run `node tests/browser.mjs`. Use the pinned checker from its own checkout with the server running.

```sh
node conformance/check_site.mjs http://127.0.0.1:8787/ --local-site --scripted-only
node conformance/check_site.mjs http://127.0.0.1:8788/ --local-site --scripted-only
node conformance/check_site.mjs https://campusrelay-alpha.vercel.app/
node conformance/check_site.mjs https://heetwave16.github.io/campusrelay/
```

The official checker's optional real exchange uses its own Otari credential. The Gemini suite exercises the notice tool loop separately. Never substitute a Gemini key for an Otari key.
