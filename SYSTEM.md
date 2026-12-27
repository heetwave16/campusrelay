# CampusRelay engineering handoff · 27 December 2026

## 1. Product and student loop

A student can consolidate timetable changes, opportunities, deadlines and resources without handing an agent their whole inbox. Start empty, paste a notice or review an import in Sources, check the extracted date and room, save a local record, and add dated commitments to My plan. Daily brief ranks active records and highlights collisions. Resolve a collision locally, review an available study window, save and export the plan. Mark completed work done. Explicitly enable sharing per record for model questions. In Ask agents, use local checks or request a public issue and approve the origin. The board returns public links. The browser suggests local sprint windows. Neither provider calendars nor the university timetable are changed.

## 2. Stack and deployment

dist/index.html loads app.js and startup.js, which imports site.js. Plain JavaScript, CSS, SVG, DOM event delegation and browser animation frames. Integer page indices 0–7 select Daily brief, Inbox, My plan, Opportunities, Resources, Ask agents, Sources and Courses. No SPA framework, TypeScript compilation, ORM, queue or database server. board.js owns localStorage and CampusStore in core.js. server.mjs is an optional Node HTTP server. The Vercel project runs npm run build:vercel and serves dist/. GitHub Pages serves docs/ at /campusrelay/. The generated links.json resolves the opportunity_board slot. Source generation lives in create-network.mjs and tools/scripts/build_network.mjs. Keep both runtime trees intact.

Browser nsDeploy executes the declarative networks. Default router https://api.otari.ai/api/v1, model alibaba/qwen-3.5-35b-a3b. runtime/llm.js uses streaming chat completions. The widget supports Otari, Google AI Studio, OpenRouter, OpenAI, Anthropic, Groq and Ollama profiles. A selectable profile does not establish account access or endpoint compatibility. Visitor text and model-readable tool results go to the selected provider. CRUSE proposals are validated by the action registry before execution. No hosted shared AI credential is needed for the deterministic workbench.

## 3. Ingestion

All syncs are user initiated. No webhooks, cron, automatic reconciliation or background retry queue.

| Input | Runtime mechanics and limits |
|---|---|
| Paste / syllabus text | extractNotice, prepareImport and validateEntry in core.js. Regex extracts a single candidate with course, room, date, category and range. Review ambiguous single times. No multi-event PDF parser. |
| Calendar | File or anonymous URL GET with CORS. Parse supported VEVENTs. Recurring, cancelled, unsupported timezone or multi-day entries can be skipped. Export creates a new .ics file. |
| Slack / email files | Slack JSON messages use text and timestamp. parseEml handles supported email text. No forwarding mailbox. UI review differs from confirmed agent import, which processes at most 25 candidates. |
| Public GitHub | Browser GET of repository issues or anonymous board search of unassigned open issues with a fixed language and label. Rate limits and network failures require a manual retry. |
| MCP | Consent and listTools for a user-specified CORS-enabled server. Discovery alone does not provide arbitrary data ingestion. |
| Google | Optional local Google OAuth or GOOGLE_ACCESS_TOKEN. Gmail, Calendar, Classroom coursework and Drive metadata previews. |
| Microsoft | Optional local Microsoft OAuth or MICROSOFT_ACCESS_TOKEN. Outlook messages and calendar previews via Graph. |
| Slack / authenticated GitHub | Local SLACK_TOKEN and SLACK_CHANNEL for history. GITHUB_TOKEN or local GitHub OAuth for assigned issues. |
| Missing | Canvas, Moodle, WhatsApp, Discord, Telegram, OCR, generic web crawling and hosted Gmail/Slack OAuth are future work. |

Provider IDs deduplicate connector previews. Changes require review and reset sharing. UI file review compares title/date/start/source. Action import uses the same fields joined as strings. No automatic remote delete propagation. Source text is untrusted. Provider access is optional and requires a live account test for each provider.

## 4. Scheduling

For scheduled active intervals on the same local date, overlap exists when A.start < B.end and B.start < A.end. Duration is min(end) minus max(start) in minutes. 10:00–11:30 against 11:00–12:00 yields 30 minutes. Adjacent intervals are legal. Async removes times, shift validates a future unoccupied range, and next-free preserves duration. Changes affect the plan only.

slots scans sorted busy intervals between 09:00 and 20:00 and takes the first fit per gap. findStudySlots caps results at eight. Study actions default to 45 minutes, support 15–240 minutes, and search today through day +7 bounded by deadline. Explicit slots must pass occupancy and deadline checks. Single-time imported cutoffs depend on the preserved review note. Private items constrain final placement. read_plan returns only shared availability and can overestimate free time. Daily brief suggests today or tomorrow. No learned duration model or optimal multi-task allocator. personalBrief adds 60 for today, 40 for past dates or 32 for other dates through day +3, 15 for academics, 30 for a conflict and 6 per matching interest. This ranking is independent of chronological deadline selection.

## 5. Agents and authorization

campus_coordinator delegates to academic_agent, schedule_agent, opportunity_agent and resource_agent. opportunity_guide delegates to directory_search on the board. The direct no-key button executes search_board through the bridge without running an LLM. Model delegation is a separate path. No always-on workers, autonomous registration, outbound messaging or automatic nudges.

Read tools are website_search_campus and website_read_plan. Reversible writes are website_manage_course_tracker and website_adapt_workspace_ui. website_save_to_plan, website_parse_and_add_notice, website_import_external_feed, website_detect_and_resolve_conflicts and website_schedule_study_block require review. The mixed import and parse tools use the stricter irreversible label for the entire operation. See dist/site-actions.js for schemas. Only the board exposes a cross-origin search action. boundary.js restricts requests to enumerated languages and labels, requires one-time consent, checks fetch destinations, and excludes private context from the peer envelope. Monitoring covers observed caller fetches and registered action inputs, not a comprehensive network audit. Use Sources for private data. Chat text itself is model input.

## 6. Data model

No relational tables. campusrelay-v3 stores {entries,plan,prefs,revision}. CampusStore.version is a separate in-memory mutation counter. Entries have id, category, title, date, start, end, source, detail, tags, url, optional providerId, room, courseCode, done, shared and added. Dates use YYYY-MM-DD, times HH:mm or empty strings. Categories are Academic, Schedule, Opportunity and Resource. plan is an array of entry IDs. prefs contains courses and interests string arrays.

User is the browser profile. Connector status and OAuth sessions are transient. Courses are inferred codes and pinned strings. Tasks and deadlines are generally dated Academic entries. Calendar events are planned entries. Study blocks are Schedule entries. Derived Conflict contains first, second, date, firstTitle, secondTitle, overlapStart and overlapEnd. Agent history is runtime memory. Action receipts have action, requestId, status and result or error, optionally slyData. No persistent thread, grade, task dependency or historical audit tables.

For multi-user operation introduce user-scoped Source, Course, Notice, Task, CalendarEvent, StudyBlock, AgentThread and Action records with stable UUIDs, owner IDs, versions and timestamps. Make (sourceId,externalId) unique. Link extracted tasks to notices, blocks to tasks and accepted events, and receipts to thread plus idempotency key. Keep conflict derivation reproducible from event versions.

## 7. Reactive state

persist writes the revision and dispatches campuschange. UI rerenders and site.js refreshes slyData. Storage failure displays a warning. Cross-tab changes warn before stale overwrite. Window focus refreshes the day. Workspace mode and one-step Undo are session state. Consent, remote_fetch, action_receipt, sly_data_filter and spec_selftest feed the inspector. Optional local connectors use HTTP requests, model generation streams, and the bridge uses postMessage and MessageChannel. No application WebSocket or server push. Proposed connector.connecting, sync.progress, notice.extracted, conflict.detected, study_block.recalculated and offline replay events would require a new event contract. Do not render simulated progress.

## 8. Audit

Public browser smoke tests covered empty start, nine registered actions, anonymous cross-origin issue search, private window pairing, four inspector self-tests and console checks. Node tests use isolated fixtures for providers and action scenarios. Load Demo Scenario explicitly generates seven dated or undated examples. The private grades note is descriptive placeholder text. Production readiness gaps include real credential tests, recurrence, PDF extraction, background syncing, account recovery, conflict-free cross-device editing and durable multi-user storage. Consult GitHub Actions for commit-specific conformance results.

## 9. Operations

Node 22+, npm start, ports 127.0.0.1:8787 and :8788. No mandatory secrets. Use node --env-file=.env server.mjs for local optional tokens. OAuth uses GOOGLE, MICROSOFT or GITHUB with _CLIENT_ID and _CLIENT_SECRET. Routes are GET /sync/status, GET /sync/{provider}, POST /sync/disconnect/{provider}, /auth/{provider} and /auth/callback/{provider}. These routes are local-only. Keep .env out of Git. The Vercel build sets PEER_URL to https://heetwave16.github.io/campusrelay/opportunity_board. Run sh rebuild.sh to restore the local pair, npm test for regression checks and npm run build to refresh offline downloads. Preserve bridge framing, wildcard public metadata CORS and the closed origin policy. Never publish a personal inference key in static assets.

### Public evidence

[Hosted Chrome conformance run](https://github.com/heetwave16/campusrelay/actions/runs/52100670221) passed Stage 1 files and page checks for both sites on release 6a1dbd6. The official checker skipped real model inference because no checker key was set. This does not establish provider acceptance or full contest eligibility.
