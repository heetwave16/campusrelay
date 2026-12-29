# CampusRelay release review · 29 December 2026

**NO-GO for the competition release.** The local planner is ready to rehearse. Keep the release on `feature/notice-recovery`. The missing live Gemini run, independent publisher and public candidate checks prevent a production sign-off. Freeze features by 6 January 2027. Submission is due 11 January at 9:30 PM IST.

## What a student can verify

| Given | When | Then | Result |
| --- | --- | --- | --- |
| A pasted assignment, chat timestamp or several deadlines | The student pastes a notice | Show editable estimates and 45-minute sessions before each cutoff. Wait for approval before saving. | FIXTURE pass, local planner and scripted tools |
| An existing project | Its deadline moves | Update the original ID and leave valid sessions alone. If the task is unclear, ask which one. Never create a new task from an unmatched move. | FIXTURE pass |
| A reserved session | A private lab overlaps it or it ends unfinished | Show the old slot, reason and proposed replacement. Wait for approval and keep unaffected sessions. | FIXTURE pass |
| Too little time | The full workload cannot fit | Show the missing minutes in whole blocks. Offer changes to hours, deadline or estimate. Block incomplete saves. | FIXTURE pass |
| A vague or conflicting date | The notice says “next Friday”, mentions conflicting days, midnight or a time zone | Ask one question at a time. Require an explicit device-local answer before approval. | FIXTURE pass |
| An available 45-minute gap | The student permits one public lookup | An independent agentic site returns matching opportunities. Check availability locally, preview the sprint, then allow approval and undo. Declining sends nothing. | NOT RUN for an independent site. FIXTURE pass on our two origins with a LIVE GitHub search. |

## Evidence

| Check | Result | What was verified |
| --- | --- | --- |
| Build and tests | FIXTURE pass | `npm run build`, preflight for dist and docs, 118/118 Node tests. Standalone HTML proposed and saved two sessions for a 90-minute essay. |
| Chromium | FIXTURE pass | Full browser suite. Notice, repair, board, storage and provider recovery at 375 and 1440 CSS pixels. Missed-session test uses a controlled clock. Synthetic private commitments were absent from inspected notice and peer payloads. |
| Failed requests | FIXTURE pass | 401, 403, 429, 503, offline, timeout, cancellation, invalid JSON, bad tools and partial outlines. A failed outline kept identified work and the edited estimate. Local results are visibly labelled. |
| Persistence | FIXTURE pass | Double click and simultaneous approvals in two tabs produced one revision. Pending writes display a saving state and request a browser warning before leaving. Full storage restored the previous plan and kept the text and edited minutes. Corrupted records were left untouched. Later edits invalidated old undo. Refresh during inference restored the consented tab draft without resending it. |
| Input | FIXTURE pass | Empty, oversized, junk, limited Hinglish, multiple deadlines, past or ambiguous dates, injection and HTML payloads. This checks specific examples, not arbitrary language understanding. |
| Board | LIVE public data, FIXTURE local bridge | GitHub returned HTTP 200 and 12 valid issues. A separate browser run forwarded only the anonymous public search through Node. Three options appeared after consent. Saving then undoing restored one original session. No independent club was involved. |
| Board failures | FIXTURE pass | Decline made zero peer requests. Invalid manifest, unreachable peer and public search throttling produced no staged items or changes. Malformed records failed validation. |
| Official Stage 1 | FIXTURE pass | Both local origins passed the [official checker](https://github.com/cognizant-ai-labs/agentic-web/tree/a5efcf59148eebb7f37a97874532f9f6d03637df/conformance). Used local-site and scripted-only with actual Chromium. Interface enumeration was restricted, so the checker received loopback addresses explicitly. Both warned about local HTTP. |
| Accessibility | FIXTURE pass on scanned views | axe-core WCAG 2.1 A/AA rules found zero violations on empty, unclear, shortfall, draft, saved and repair views at both widths. No horizontal overflow in those views. |
| Lighthouse 13.9.1 | FIXTURE | One local empty-brief run per profile. Performance 92 desktop and 78 mobile. LCP 1.2 s and 3.3 s. Accessibility, best practices and SEO each scored 100. Mobile load time needs attention. |
| Public release and manual accessibility | NOT RUN | No public candidate deployment, authenticated checker exchange, physical phone or screen-reader sign-off. Automated scores alone cannot establish WCAG conformance. |

## Gemini and baseline

| Run | First try | After retry or correction | Local fallback | Other failure | Unrun |
| --- | ---: | ---: | ---: | ---: | ---: |
| NOT RUN · Gemini 3.1 Flash-Lite | — | — | — | — | 54 |
| FIXTURE · scoring harness | 54 | 0 | 0 | 0 | 0 |

**NOT RUN** — The environment lacked GEMINI_API_KEY. No authenticated requests were attempted. Pass rate, latency percentiles and token costs are unknown. The fixture harness derives scripted answers from the parser and checks the scoring pipeline only. Separate fault tests exercise retries and fallbacks.

**NOT RUN** — The original 54-row state was absent from this checkout. The reported 14 unfinished cases, including five with no response, remain unverified. A zero response count in the old runner means no parsed reply. The runner reported a tool name before validating its arguments. Neither field alone proves a timeout, a wrong answer or a valid one.

**FIXTURE** — A stalled request using the actual timers took 12,002 ms, waited 299 ms and timed out again after 12,006 ms. Local review showed four sessions after 24,355 ms. The initial 12-second limit is provisional. With five or more successful clean timings, the limit uses 1.5 times p95 rounded up to seconds, bounded to 5–15 seconds. Active inference has a 40-second budget. Each step retries once on 503 or timeout with jittered exponential backoff. Two exhausted transient failures pause that provider and model for 30 seconds in the tab. Cancellation stops further attempts.

To audit and rerun, use the original checkout with GEMINI_API_KEY supplied through its environment. Never put the value in a command, report or screenshot.

```sh
node tools/model-eval.mjs --audit
node tools/model-eval.mjs
```

The first command reads `release/model-eval-state.json`. Set EVAL_BASELINE_FILE for a separate original JSON or JSONL file. The second command sends only the 18 synthetic cases three times and resumes from `release/model-eval-recovery.json`. Keep these files outside Git. Use a fresh EVAL_RECOVERY_FILE when comparing another revision. The evaluator records stage, duration, status and retry counts. Batch pacing and quota waits are excluded from inference times. A blocked authorization or quota stops the batch with the pending case available for resumption. Inspect every failure and review plan quality manually before release.

## Limits and rollback

- Browser storage is local and unencrypted. Recovery covers the original text of a consented model request in the current tab. It cannot guarantee recovery if storage is blocked, the tab is closed, or private browsing clears data. Unsent local drafts stay in memory. Check the preview for personal details before allowing any model request.
- Cross-tab approval uses Web Locks where available and checks revisions before writing. Browsers without Web Locks lack the same simultaneous-write guarantee. Offline operation requires an already loaded page. The planner uses a bounded search and fixed 45-minute blocks, so a shortfall means no complete fit was found under these rules.
- Keep the independent club kit out of the demo unless a real publisher and the live model gate are verified. Drop it on 4 January if still unproven. The public sites share an owner.
- Before release, rerun the [public checks](VERIFICATION.md), test with a keyboard and screen reader, review the real model output, and complete the [submission checklist](GO_NO_GO.md).

**Rollback** — The pre-change feature head was `6cea5da104a8c0fc137db4d7e6ebc5baed2915a3`. Identify the release commits following that head in the feature history. On a clean, up-to-date `feature/notice-recovery`, use `git revert <release-commit>` for each release commit, newest first, rerun the build, tests and both local checks, then push the revert only to that feature branch. Preserve later commits. The saved workspace remains on the v3 schema. Do not clear student storage or change main.
