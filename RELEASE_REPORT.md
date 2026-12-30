# CampusRelay release review · 30 December 2026

**NO-GO for the competition release.** The local planner is ready to rehearse. Keep the release on `feature/notice-recovery`. Gemini passed 53 of 54. The strict model gate remains blocked. Main includes Deadline Desk. The new startup, chat and import fixes remain on the feature branch. Public release checks and manual accessibility review remain open. The independent search works from the local build. Freeze features by 6 January 2027. Submission is due 11 January at 9:30 PM IST.

## 30 December verification

- **LIVE** — The local build reached Deadline Desk and the project’s GitHub board in Chromium. The actions sent category and language, or language and label. Both shared-data objects were empty. Declining sent no board request. A separate public GitHub repository lookup returned 58 review items at both widths.
- **FIXTURE** — At 375 and 1440 px, one three-hour task became four sessions. A conflict moved one and preserved three. A deadline change updated the existing task. The next free slot was visible after saving. No student time savings have been measured.
- **FIXTURE** — All eight sample imports stayed private and skipped duplicates at both widths. Both calendar samples occupied the plan after approval. Bridge tests covered a failed storage write followed by a successful retry. The source grid and calendar drawer had no automated axe A/AA findings at either width.
- **FIXTURE** — A slow manifest exposed the board chat launcher before key setup was ready. The corrected board passed the local scripted checker with a four-second delay. The five read routes for seven agent roles executed with scripted model replies. The runtime now distinguishes a configured provider from a verified reply.
- **NOT RUN** — Fresh authenticated inference, the 54-case rerun and personal account reads need the local credentials described in the [README](README.md). The earlier notice results below cover a separate flow. The public board must be checked again after release.

### Student trial before submission

Give five first-year students the same synthetic notice and one clash, without coaching. Record how many finish unaided, how long the first plan takes, whether they notice the unchanged sessions and whether they can explain which data left the browser. Ask them to decline a search and undo one edit. Publish only observed aggregate results with permission.

## What a student can verify

| Given | When | Then | Result |
| --- | --- | --- | --- |
| A pasted assignment, chat timestamp or several deadlines | The student pastes a notice | Show editable estimates and 45-minute sessions before each cutoff. Wait for approval before saving. | FIXTURE local planner. LIVE Gemini results below |
| An existing project | Its deadline moves | Update the original ID and leave valid sessions alone. A day-only move keeps the cutoff, priority and steps. If the task is unclear, ask which one. Never create a new task from an unmatched move. | FIXTURE pass |
| A reserved session | A private lab overlaps it or it ends unfinished | Show the old slot, reason and proposed replacement. Wait for approval and keep unaffected sessions. | FIXTURE pass |
| Too little time | The full workload cannot fit | Show the missing minutes in whole blocks. Offer changes to hours, deadline or estimate. Block incomplete saves. | FIXTURE pass |
| A vague or conflicting date | The notice says “next Friday”, mentions conflicting days, midnight or a time zone | Ask one question at a time. Require an explicit device-local answer before approval. | FIXTURE pass |
| An available 45-minute gap | The student permits one public lookup | An independent agentic site returns matching opportunities. Check availability locally, preview the sprint, then allow approval and undo. Declining sends nothing. | LIVE Deadline Desk read. FIXTURE private test schedule, save and undo at both widths. |

## Evidence

| Check | Result | What was verified |
| --- | --- | --- |
| Build and tests | FIXTURE pass | `npm run build`, preflight for dist and docs, 126/126 Node tests. A separate scripted test of all 54 scoring paths is included in the count as one test. |
| Chromium | FIXTURE pass | Full browser suite. Notice, repair, board, storage and provider recovery at 375 and 1440 CSS pixels. Missed-session test uses a controlled clock. Synthetic private commitments were absent from inspected notice and peer payloads. |
| Failed requests | FIXTURE pass | 401, 403, 429, 503, offline, timeout, cancellation, invalid JSON, bad tools and partial outlines. A failed outline kept identified work and the edited estimate. Local results are visibly labelled. |
| Persistence | FIXTURE pass | Double click and simultaneous approvals in two tabs produced one revision. Pending writes display a saving state and request a browser warning before leaving. Full storage restored the previous plan and kept the text and edited minutes. Corrupted records were left untouched. Later edits invalidated old undo. Refresh during inference restored the consented tab draft without resending it. |
| Input | FIXTURE pass | Empty, oversized, junk, limited Hinglish, multiple deadlines, past or ambiguous dates, injection and HTML payloads. “Last Friday” and conflicting relative dates require clarification. A trailing “call mom at 10 am” no longer becomes the due time or qualifies the mixed notice for model use. This checks specific examples, not arbitrary language understanding. |
| Independent search | LIVE pass | Chromium at 375 and 1440 px contacted [Deadline Desk](https://deadline-desk-agent.pages.dev/) from the loopback workspace over the environment’s HTTPS proxy, using its trusted CA. No request interception or mock responses. The [publisher directory](https://github.com/cognizant-ai-labs/agentic-web/blob/c1083748806d7c1d84fea06e85142630c39f73cb/docs/agentic_websites.md) lists this separate site. |
| Consent and privacy | LIVE peer, FIXTURE schedule | Decline made zero peer requests. The approved read used only category hackathon, language English and an empty shared-data object. No schedule, interests or profile. Chromium displayed two eligible links under the free Devpost filter, both marked potentially outdated. Approving reserved 09:00–09:45 IST on 30 December. Undo restored both prior records. No registration or external write. |
| Board failures | FIXTURE pass | Invalid manifest, unreachable peer, rate limit, unexpected write action and malformed records produced no saved changes. Only the exact Deadline Desk and GitHub Pages origins are allowed in the production workspace. The GitHub board belongs to CampusRelay. |
| Official Stage 1 | FIXTURE pass | Both local origins passed the [official checker](https://github.com/cognizant-ai-labs/agentic-web/tree/a5efcf59148eebb7f37a97874532f9f6d03637df/conformance). Used local-site and scripted-only with actual Chromium. Interface enumeration was restricted, so the checker received loopback addresses explicitly. Both warned about local HTTP. |
| Prior accessibility run | FIXTURE pass on scanned views | axe-core WCAG 2.1 A/AA rules found zero violations on empty, unclear, shortfall, draft, saved, independent search and approval views at both widths. All 14 scans fit the viewport. The visible weekday now matches the start of its accessible name. |
| Prior Lighthouse 13.9.1 run | FIXTURE | One local empty-brief run per profile. Performance 97 desktop and 80 mobile. LCP 1.0 s and 3.1 s. Accessibility, best practices and SEO each scored 100. Mobile load time needs attention. |
| Public release and manual accessibility | NOT RUN | Production promotion, public candidate checks, authenticated checker exchange, physical phone and screen-reader sign-off remain open. Automated scores alone cannot establish WCAG conformance. |

## Walkthrough from a clean browser profile

- **LIVE** — Both public URLs opened signed out. **FIXTURE** — With synthetic deadlines, the public workspace and local candidate previewed three tasks and seven blocks before saving. After approval and reload, moving the essay to Sunday kept three task records and all seven existing session IDs. **LIVE** — The public workspace offered the project’s GitHub board. This earlier comparison predates the promotion of 7f611b6 to main. Both GitHub board searches reached GitHub. On the standalone public board, switching to Python also returned 12 issues.
- **FIXTURE** — The chat drawer’s agent list intercepted clicks on Send. A targeted browser check failed before the CSS fix and passed afterward at 375 and 1440 px. The drawer now keeps the composer above the agent list.
- **FIXTURE** — Scripted model turns exercised all seven agent roles. The campus coordinator called academic, schedule, opportunity and resource specialists through chat. The board guide called directory search. Their read tools ran and replies returned to chat. The private test appointment was absent from inspected model payloads. Touch and keyboard submission also worked in the workspace. **LIVE** — The directory tool retrieved actual GitHub data.
- **FIXTURE** — All eight workspace views fit a 375 px viewport. Local sample imports for Gmail, Slack, Classroom, Drive, Outlook, Google Calendar, Outlook Calendar and GitHub each created one private record on approval. Repeating each import skipped it.
- **NOT RUN** — Authenticated model reasoning across all seven chat roles, live personal account synchronization and a physical phone test. Gemini’s notice tools are a separate flow. The uploaded results do not establish the quality of chat reasoning or study advice.

## Gemini and baseline

| Run | First try | After retry or correction | Local fallback | Other failure | Unrun |
| --- | ---: | ---: | ---: | ---: | ---: |
| LIVE · Gemini 3.1 Flash-Lite | 43 | 10 | 1 | 0 | 0 |
| NOT RUN · Groq optional comparison | — | — | — | — | 54 |
| FIXTURE · scoring harness | 54 | 0 | 0 | 0 | 0 |

**LIVE · Mac run supplied by Heet.** Recomputed the suite identifier `2911f5e80baa8001` from the branch and verified 54 distinct round and case pairs. The 18 synthetic notices ran three times each. Gemini passed 53/54 (98.15%). Seventeen notices passed all three rounds. There were 100 parsed model replies. Ten recovered passes used a retry. No corrections or rate-limit waits were recorded. The summary lacks individual attempt errors for those ten, so their exact triggers are unknown. The fixture harness uses parser-derived answers and is excluded from AI results.

Successful runs took 2.960 s at the median and 17.722 s at p95, excluding batch pacing. Among first-try passes, p95 was 9.064 s. Among recovered passes, median latency was 16.605 s. Cost is unknown. The summary contains no complete cost estimate.

**LIVE · Case 18, round 3** — The three deadlines for an essay, a coding assignment and a quiz timed out with one retry. After 30.307 s there were zero parsed responses and no AI-identified tasks. Local extraction and scheduling passed verification. This counts as one fallback. The strict 54-AI-pass gate remains blocked. The 15 s attempt limit came from the older run’s p95. A fresh browser tab starts at 12 s.

**FIXTURE · Case 18 browser replay** — With the same text and reference date, the provider was deliberately stalled twice. The labelled local draft appeared in 24.542 s at 375 px and 24.848 s at 1440 px. The text was unchanged and no records were saved before approval. Both drafts held three tasks and seven sessions. Double-clicking approval created one revision. Reloading preserved every record without another request. Automated accessibility scans of the connected drawer at both widths returned no violations.

### What happened to the original 14

**LIVE · Baseline audit from the uploaded summary.** The earlier run passed 40/54. Twelve cases timed out, including all five with zero parsed replies. Two returned HTTP 503. The other nine had one response each, with identification recorded before the run stopped. There is no recorded wrong or invalid completed answer. The old runner recorded tool names before checking arguments, so the summary cannot establish that all partial arguments were valid.

| Round | Case | Baseline cause | Baseline evidence | New run |
| ---: | ---: | --- | --- | --- |
| 1 | 3 | timeout | One reply, identify_work recorded | AI first try |
| 1 | 6 | timeout | One reply, identify_work recorded | AI first try |
| 1 | 11 | HTTP 503 | One reply, identify_work recorded | AI first try |
| 1 | 14 | timeout | No parsed reply | AI first try |
| 2 | 2 | timeout | One reply, identify_work recorded | AI after retry |
| 2 | 8 | timeout | No parsed reply | AI first try |
| 2 | 17 | timeout | No parsed reply | AI first try |
| 3 | 4 | HTTP 503 | One reply, identify_work recorded | AI after retry |
| 3 | 12 | timeout | One reply, identify_work recorded | AI first try |
| 3 | 14 | timeout | No parsed reply | AI first try |
| 3 | 15 | timeout | No parsed reply | AI first try |
| 3 | 16 | timeout | One reply, identify_work recorded | AI after retry |
| 3 | 17 | timeout | One reply, identify_work recorded | AI first try |
| 3 | 18 | timeout | One reply, identify_work recorded | Verified local fallback |

**FIXTURE** — The initial 12-second limit is provisional. With five or more successful clean timings, the limit uses 1.5 times p95 rounded up to seconds, bounded to 5–15 seconds. Active inference has a 40-second budget. Each step retries once on 503 or timeout with jittered exponential backoff. Two exhausted transient failures pause that provider and model for 30 seconds in the tab. Cancellation stops further attempts.

### Run on the Mac

Use Node 22+ in the original checkout. Keep credentials in the terminal environment or ignored project-root `.env`. Never put the value in a command, screenshot, archive or message.

```sh
git switch feature/notice-recovery
git pull --ff-only origin feature/notice-recovery
npm run eval:live
```

This command prefers Gemini. With only a Groq key, the runner uses Groq and labels those results separately. To require a specific provider, use `node tools/model-eval.mjs --gemini` or `node tools/model-eval.mjs --groq`. The browser receives neither key from the CLI. The 18 synthetic notices run three times each. Batch pacing and quota waits are excluded from inference times. Authorization or quota blocks leave the pending case available for resumption. Review the actual failures before considering release.

The original `release/model-eval-state.json` is read-only. Set `EVAL_BASELINE_FILE` for a separate original JSON or JSONL file. Run `node tools/model-eval.mjs --audit` for the baseline alone. A Gemini run includes the available audit in `release/model-eval-gemini-summary.json`. This summary, or `release/model-eval-groq-summary.json` for Groq, omits raw prompts, responses and credentials. Share only the summary. Groq runs do not count toward the Gemini gate.

Checkpoints use a provider and suite-specific name under `release/`. Rerun the same command to resume. Choose a new `EVAL_RECOVERY_FILE` to repeat a completed run. Keep the original and recovery files out of Git. The runner reports first try, recovered pass, local fallback and failure separately. Corrections and quota waits count as retries. No fallback is credited as an AI pass.

## Limits and rollback

- Browser storage is local and unencrypted. Recovery covers the original text of a consented model request in the current tab. It cannot guarantee recovery if storage is blocked, the tab is closed, or private browsing clears data. Unsent local drafts stay in memory. Check the preview for personal details before allowing any model request.
- Cross-tab approval uses Web Locks where available and checks revisions before writing. Browsers without Web Locks lack the same simultaneous-write guarantee. Offline operation requires an already loaded page. The planner uses a bounded search and fixed 45-minute blocks, so a shortfall means no complete fit was found under these rules.
- Keep the independent club kit out of the demo unless a real publisher and the live model gate are verified. Drop it on 4 January if still unproven. The independent search uses an existing publisher. A new college club deployment remains unverified.
- Before release, rerun the [public checks](VERIFICATION.md), test with a keyboard and screen reader, review the real model output, and complete the [submission checklist](GO_NO_GO.md).

**Rollback** — The starting main and feature commit is `7f611b6d901e3972ffc3a2ee0ca6097947b1dde3`. Before promotion, revert the new feature commit with `git revert <feature-commit>` on a clean feature checkout and rerun tests. If promoted later, restore the deployment built from that starting commit and revert the corresponding release through review. Verify both sites and a saved plan. Avoid clearing student storage or rewriting branch history.
