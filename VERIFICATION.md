# CampusRelay verification · 28 December 2026

Base commit 17f31c3. Work recovered in feature/notice-recovery after the original Mac workspace disconnected. The two working directories are independent. Use this branch for review.

## Deployed URLs

The existing read-only GitHub Actions workflow ran the official Cognizant checker pinned at a5efcf59148eebb7f37a97874532f9f6d03637df. Both jobs checked the published files and opened the deployed page in Chrome.

| Production site | Official result | Evidence |
| --- | --- | --- |
| https://campusrelay-alpha.vercel.app/ | PASS, real model skipped | [Workspace job](https://github.com/heetwave16/campusrelay/actions/runs/52100670221/job/161773855401) |
| https://heetwave16.github.io/campusrelay/ | PASS, real model skipped | [Board job](https://github.com/heetwave16/campusrelay/actions/runs/52100670221/job/161775206825) |

Both reports explicitly say the checker lacked a key. Repeat the official check after deploying any changes. Earlier local runs failed at DNS lookup and network-interface enumeration.

## Branch

- Baseline 77 tests. Updated suite 102 passing, including 18 notice cases. Build, standalone syntax and project preflight passed.
- Chromium at 375 × 850 and 1440 × 850. Fresh profile, editable estimate, no premature write, private conflict, repair, undo, separate board consent, saved sprint and sprint undo. Browser tests use a controlled clock and fixture issue. These are viewport tests, not physical-device tests.
- The existing suite also covered cross-tab changes, elapsed sessions, export, connector fixtures, privacy and registration. The new provider browser test used scripted replies to exercise denial, consent, two tools and private-data exclusion.
- Separate live search reached the board through the real local bridge and returned GitHub HTTP 200. The test forwarded the public GitHub request through Node with the environment proxy because Chromium did not trust the proxy certificate. The shipped browser code has no new proxy or server requirement. No issue was posted or claimed.

## Real-model evaluation remains blocked

On the original machine the runner attempted the [18 synthetic notices](tests/notices.mjs) against Gemini 3.1 Flash-Lite. All 18 stopped at ENOTFOUND before receiving a model response. No successful or failed judgments were measurable. No tool calls ran. The first DNS failure took 25 ms, the others 0–2 ms. No token usage or invoice data was returned. No model key was available in the recovered workspace. Local and fixture passes do not count as real-model passes.

Run from the repository with GEMINI_API_KEY set locally, or use a private ignored .env file and Node 22+.

```sh
node --env-file=.env tools/model-eval.mjs
```

Only synthetic notices leave this script. Each JSON line gives case number, status, tool names, responses, elapsed milliseconds and estimated USD. Expect identify_work and outline_work for actionable work, or ignore_noise for junk. Check dates, explicit durations, changed-task identity and feasibility. The script stops on authentication, billing or rate-limit errors. Limits are three requests and 45 seconds per case. At most 54 requests for the whole run. The [standard list price](https://ai.google.dev/gemini-api/docs/pricing) calculation uses $0.25 per million input tokens and $1.50 per million output tokens. Actual billing can differ. Missing usage gives null.

## Reproduce local checks

```sh
npm test
npm run build
node tools/preflight.mjs dist docs
npm install --no-save --package-lock=false playwright@1.56.1
npm start
```

In another terminal with CHROME set to your Chrome executable, run `node tests/browser.mjs`. This includes the mobile, desktop and model-boundary tests.
