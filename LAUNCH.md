# CampusRelay release checkpoint

**Hold public launch.** Local Chrome and live Gemini checks support a supervised demo. The public URLs still serve earlier builds. Nothing was pushed, deployed or submitted.

## Open findings and unknowns

- High · R1 · Anonymous HTTPS comparison with node tools/check-published.mjs found 15 of 17 sampled files differed, including both networks and the adaptive planner. All 17 were reachable. A judge cannot verify these changes at the public links yet.
- High · R2 · The running loopback bridge reported all eight connectors unconfigured in a fresh Chrome profile. Signed-in Google, Microsoft, Slack and GitHub imports need authorized test accounts. Real consent, pagination, revocation and update behavior remain unverified.
- High · R3 · Submission needs a public browser demonstration narrated by the entrant. A script and screenshot are available.
- Medium · R4 · Storage is browser-local and unencrypted, including saved browser provider profiles. Shared devices and clearing site data risk exposure or loss. Use a dedicated profile, export before clearing it, and prefer server-side Gemini on a private machine.
- Medium · R5 · Native calendar imports remain unverified. The reader skips unsupported custom zones, durations outside whole-minute same-day intervals, multi-day events, standalone changes without a master and range overrides. Check skipped records against the original calendar.
- Medium · R6 · This review has no student retention, missed-deadline or academic outcome data. All schedule examples are synthetic. Model latency and cost vary.

## Supabase and local models

See [cloud setup](CLOUD.md). The local server uses the linked project through ignored local settings. The release expects its own public configuration. Chrome retrieved the live email sign-in option. All three approved migrations were applied. Chrome read the hosted sample (200) and anonymous workspace access failed (401, 42501). The hosted catalog confirmed RLS and Realtime membership. The temporary todos table remains until removal is approved. Local PostgreSQL checks verified anonymous and authenticated sample reads and denied writes, isolated backups and Realtime publication membership. Simulated Chrome tests covered a separate email callback tab and a Realtime change notification. Chrome exercised the actual Supabase client with simulated HTTP for Google login, consent, conflicts, private restore, auto-save and logout. PGlite ran the SQL migration with simulated auth roles and verified isolation and stale write rejection. Live provider registration, live cross-device operation and Microsoft and GitHub sign-ins remain unverified.

Synthetic 90-minute notice analysis passed on both Gemini and Groq using two real requests per successful case. Groq returned HTTP 404 for the initial Llama model. Its model catalog listed openai/gpt-oss-120b, which passed the retry and a separate Chrome test using the local server, consent and private reload. No demo keys are distributed.

## Candidate identity

Integration combines the private backup and OAuth work from 7aaebb9 with GitHub main at 9b27957. The SHA-256 digest for the 146 files under dist and docs is `76fabb3cb31926e35f0560d9a2537cd941a47770ac252b156e8d9d0a25e86cbb`. The verifier sorts relative paths, then hashes each path followed by a zero byte and the binary file digest. It separately verifies the offline page, matching archived assets, excluded paths and configured secret values. This identity excludes server code and developer tooling.

## Direct source connections

Vercel identified main as the production branch for campusrelay-alpha.vercel.app. No production variables appeared in the connector inventory. Before pushing main, complete [credential setup](README.md#connect-accounts-on-vercel) and check real provider consent and reads. The local Chrome HTTPS harness exercises the Node request handler and uses simulated consent, a real secure cookie, a simulated Calendar API and the real review screen. The hosted handler tests cover all eight sources with simulated exchanges and empty previews. These tests do not verify provider credentials, deployment routing, live consent or account access.

## Evidence by test type

**Deterministic.** The suite grew from 102 to 219 passing tests on Node 26.12.0. Node 22 passed the previous 190-test suite. Independent review matched the earlier calendar build digest. A previous build had 170 tests independently rerun on Node 22. Independent review of the first recovery build found a dangling link after a shared deadline was deleted. The regression now covers deletion and reclassification. An additional synthetic check rejected stale and repeated approvals while preserving two private sessions before their deadline. Connector fixtures ran in UTC, Asia/Kolkata and America/Los_Angeles. Independent ical.js parsing checked floating times, all-day dates and Unicode text. Both builds, static preflight, archive verification and whitespace checks passed.

**Browser.** Isolated Chrome used real loopback origins, bridge messages, permission dialogs, downloads and storage. Cases included mobile and desktop planning, two tabs, approval, decline, stale drafts, undo, reset, quota, startup retry, late model cancellation, offline reload and export. Provider catalogs and GitHub responses in this suite are fixtures. The [lab-change capture](submission/Lab-change.png) uses a synthetic clock. A 09:00 lab moved one 45-minute session to 09:45, preserved one and survived reload. An earlier automatic approval review hit a usage limit. Subsequent approved Chrome runs succeeded.

**Partial plans and follow-up.** The [mobile preview](submission/Partial-plan.png) shows a synthetic 90-minute essay with only two 30-minute gaps. Chrome verified decline, partial approval, undo, reapproval, reload and an explicit extension. The extension added only the remaining 30 minutes. The focus timer started at 30 minutes and counted down with the simulated clock. Separate tests fit 90 minutes across three short gaps without moving classes. A seeded check exercised 500 calendars with four assignments apiece and verified slot durations, cutoffs, approval and absence of overlaps. These tests establish scheduling behavior, not student outcomes.

**Agent reasoning.** The shared plan now provides completed, reserved, proposed and blocked minutes, the next session, and past deadlines whose submission has not been confirmed. Tests checked these fields against shared and private records. Updated coordinator and schedule instructions use these distinctions. Live inference evidence below predates this prompt revision. Credentials and publication were deferred for this pass.

**Tight deadlines.** In a [375-pixel Chrome capture](submission/Exact-gap.png), manual review previously lost 45 of 90 requested minutes. The repaired planner proposed 12:07–12:52 and 12:52–13:37 between a lab and the deadline. Both persisted after approval and reload. This synthetic case ends at the cutoff with no submission buffer. A separate unit test preserves a 90-minute private booking after a clash and refuses a replacement with only 89 minutes available. Independent verification caught a shifted start with 09:07 study hours. After correction, independent checks confirmed a 10:07–10:52 gap and a 73-minute repair, rejected one-minute shortfalls and repeated approvals, and matched that planner build’s site digest. The planner retries exact times when rounding would leave work blocked. It cannot guarantee an optimal timetable.

**Account recovery.** The Chrome test in tests/oauth.browser.mjs used a synthetic provider and local consent form. It exercised the real loopback callback, cookie, PKCE verification against the fixture, denied sign-in, approved sign-in, two-page read, private import, selective update, provider HTTP 401, reconnect and disconnect. It checked that the inbox survived reload. The fixture does not prove provider registration or cross-site cookie behavior. Server tests covered expiry and replacement during sync. Independent synthetic checks confirmed late HTTP 200, 401 and 500 responses neither exposed earlier records nor invalidated the replacement grant. A fresh bridge using the current code and local .env reported all eight sources unconfigured and passed live Gemini notice analysis with two HTTP 200 responses. Restart older local servers to load the updated authorization handler.

**Recurring classes.** The previous importer dropped an entire weekly series after one class moved. In [mobile Chrome](submission/Class-changes.png), the revised review kept the third class unchanged, moved the first to 10:00 and released the second only after approval. Dismissal left storage untouched. Re-import showed no changes. After reload a 90-minute essay fit at 09:00 and 11:00 around the new lab. These were synthetic records. The 42 calendar, connector and intake tests passed under UTC, Asia/Kolkata and America/Los_Angeles. A separate ical.js comparison agreed on all four remaining time ranges in a five-event weekly series with a moved studio and one exclusion. Independent review verified the expansion cap and conflicting master fixes. The agent routes changes to existing calendar records to Sources for review.

**Calendar.** The Chrome download contained three events. An independent ical.js reader confirmed the rescheduled 11:00 study block and one transparent 16:00 deadline on the next day. The standard export excluded the unpinned deadline. The optional export added its title and time without the original notice body. A timed academic meeting and separate submission cutoff survived CampusRelay reimport. Private classification is advisory and calendar files are unencrypted. macOS Quick Look produced no preview. Native calendar compatibility remains unverified.

**Recovery.** A Chrome download transferred the synthetic schedule to two fresh mobile-sized profiles, one on loopback and one using only the offline file. Both kept two linked sessions after reload. Cancel left storage untouched. An existing workspace refused replacement. The test suite also exercises quota errors, stale tabs, malformed files, completion history and preference restoration. Restored notices default to private. Backups are unencrypted, limited to 8 MiB and must be saved manually.

**Public repository import.** The opt-in Chrome test `npm run test:github` fetched issues and milestones from microsoft/vscode twice without authentication. All four requests returned HTTP 200. The first bounded review showed 58 new records. One selected milestone was private after reload. The second review showed 57 new and one unchanged. The browser test also blocked unrelated destinations and checked for authorization headers, cookies and referrers. Counts will change with the repository. This is separate from authenticated assigned-issue sync. A mobile browser fixture reproduced HTTP 503 for milestones and confirmed a retry imported only the missing milestone. All 26 connector and intake tests passed in three time zones.

**Live services and model variation.** The loopback server started with inherited GEMINI_API_KEY removed so its ignored .env supplied the credential. Tests used fresh Chrome profiles with synthetic notices. Each bullet describes a specific run during this iteration.

- Two model calls returned HTTP 200 for a three-hour physics project. Decline sent no request. Approval saved four private sessions that survived reload.
- Initial model smoke runs included three timeouts. With minimal reasoning on gemini-3.1-flash-lite, two four-case runs passed 4/4 each. Calls across the eight cases reported 4,699 tokens. Cases took 0.692–6.642 seconds each. This small sample cannot establish long-term reliability.
- One booking run read the plan without proposing a write. After clarifying the model's tool instructions and fixing a case-sensitive test label, three verified Gemini calls completed read_plan and lock_study_block. The on-screen preview required approval and disclosed sharing. Exactly one linked Biology session survived reload.
- One independent board handoff completed seven verified Gemini calls plus one anonymous GitHub query, all HTTP 200. The browser accepted three structured records, found a matching citation, and saved one private issue sprint after approval. Reload preserved the link. The harness blocked unauthorized destinations and checked for a synthetic private marker. The direct board path was separately exercised without model inference.
- These probes use the developer account and may incur costs. Neither model consistency nor a live authenticated account integration follows from a single passing run.

**Continuous.** Browser and local conformance jobs are configured for push and pull request. Hosted CI has not run for this worktree. The pinned [Cognizant checker](https://github.com/cognizant-ai-labs/agentic-web/tree/a5efcf59148eebb7f37a97874532f9f6d03637df/conformance) passed Stage 1 for both sites in local scripted mode on the preceding planner candidate. Loopback HTTP triggered the expected HTTPS warnings. The checker skipped its own real model probe. Public checks remain pending.

## Student impact and engineering changes

| Previously observed | Current behavior | Regression coverage |
| --- | --- | --- |
| A failed GitHub subrequest discarded valid results | The preview names missing resources, retains valid items for review and deduplicates on retry. | tests/github-recovery.browser.mjs and tests/intake.test.mjs |
| A notice export lost schedule links, completion state and preferences on import | A versioned workspace backup restores reviewed records privately and rejects overwrites. | tests/backup.test.mjs and tests/backup.browser.mjs |
| A rejected action could report success and run another write | Failed, cancelled and unknown outcomes stop subsequent writes in the batch. An expired preview cannot commit. | tests/receipts.test.mjs |
| A peer could change filters, repeat searches or invent links | Consent covers one exact language and label. Only structured records reach sprint matching. | tests/boundary.test.mjs |
| An agent booking could trigger another suggestion for the same work | Validated deadline links survive reload. Custom sessions count by minutes toward explicit effort. | tests/study-actions.test.mjs and tests/adaptive.test.mjs |
| An unrelated deadline could block or change another import | Approval applies only to the incoming work and affected sessions. Unchanged work remains visible. | tests/notice-scope.test.mjs |
| Opportunities reused the same gap | Up to three distinct 45-minute options respect private events, study hours, timed exams and draft sessions. | tests/receipts.test.mjs |
| Calendar and provider dates could drift | Time-zone conversion, recurring exclusions, cancellations and all-day handling have fixture coverage. | tests/calendar-roundtrip.test.mjs and tests/connectors.test.mjs |

One synthetic Node 26 workload with 30 tasks of 1,800 minutes each took 14,206.98 ms before day indexing and 7.78 ms after it. Both returned 1,200 rows including 346 blocked sessions. On the newer candidate, 11 Node 22 runs had a 3.03 ms median on this machine. For the exact-gap revision, the same Node 26 benchmark produced a median of 1.63 ms across 11 runs with the same row counts. The fragmented planner used all 61 daily half-hour gaps on this same saturated fixture. Unscheduled time dropped from 15,570 to 13,740 minutes. It produced 1,221 rows in a median 4.58 ms over 11 Node 26 runs. The extra search takes longer. This measures planner computation alone and assumes no breaks or travel time.

## Reproduce

Use Node 22 and a Chrome executable. Set CHROME to its path. Use a separate trusted checkout of the pinned checker for the last command.

```sh
npm install --no-save --ignore-scripts --package-lock=false playwright@1.64.1
npm test
npm run build
npm run build:vercel
node tools/preflight.mjs dist docs
python3 tools/verify-release.py
node tools/planner-bench.mjs
git diff --check
npm run test:browser
node tests/local-conformance.mjs /path/to/agentic-web/conformance/check_site.mjs
```

For optional live tests, run npm start in a separate terminal with authorized credentials in .env. Run `npm run test:gemini`, `npm run test:booking`, `npm run test:peer` or `node tools/model-eval.mjs --smoke`. Never paste keys into notices, logs, reports or chat. Browser tests use isolated profiles. Offline HTML supports planning and local files only.

## Challenge assessment

The [official judging criteria](https://cognizant-agenticweb.devpost.com/rules) weight four areas equally after Stage 1.

- Technical implementation has the strongest evidence. Two agent networks completed a consented live workflow with locally verified results.
- Design can be demonstrated through the approval and recovery journey. Usability with first-time students remains unmeasured.
- Potential impact needs a pilot. Measure time to repair a clash, sessions preserved and whether students can finish without assistance. Publish only consented aggregate results.
- The strongest idea is matching live opportunities to time left after protecting private academic commitments. Show the changed lab, then the verified public issue sprint.

## Access checkpoint

The two-site static release requires authorization to publish the local changes. Nothing has been pushed. The public comparison script returns 1 on a content difference and 2 on an unverified fetch. After publication, confirm the serving revision and run the hosted checks independently.

For test accounts use the optional local setup in README. Restart the loopback server after adding settings. With CHROME configured, run `CAMPUS_PORT=8797 node tests/accounts.browser.mjs` to inspect the current bridge configuration without reading provider data. Change the port to match the startup output. To explicitly read and preview a configured test source, append its name, for example `Gmail`. This optional live branch remains unverified. It uses a fresh profile, so interactive OAuth must be exercised separately in the signed-in profile. Never send credentials in chat.

## Release and rollback

1. Verify R2 and R5 with authorized test data. For each provider exercise deny, allow, one read, a changed record, re-import, disconnect and an expired session. Compare an exported event in a second calendar. No vendor account writes are required.
2. After approval, publish the same reviewed revision to both origins. Record both deployment IDs. Check public files and anonymous access, run the public conformance workflow and repeat the live handoff. Stop if the peer allowlist, key boundaries, approval behavior or saved links differ. Restore the previous Vercel deployment and corresponding Pages revision together if any gate regresses. Keep the loopback server private.
3. Follow the [submission requirements](https://cognizant-agenticweb.devpost.com/). Attach the screenshot and a public, under-two-minute YouTube browser walkthrough recorded and explained by the entrant. Use the [demo notes](DEMO_SCRIPT.md). Do not claim Otari usage or student outcomes without evidence.
