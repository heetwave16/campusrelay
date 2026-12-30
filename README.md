# CampusRelay

[Student workspace](https://campusrelay-alpha.vercel.app/) · [Opportunity Board](https://heetwave16.github.io/campusrelay/)

Paste a notice, review a realistic workload, and reserve private study time. When a lab moves, see the replacement before approving. Use a remaining gap to review a hackathon or start a public GitHub issue.

[Daily brief](https://campusrelay-alpha.vercel.app/#workspace/brief) · [Feature audit](PRODUCT_AUDIT.md) · [Demo rehearsal](DEMO_SCRIPT.md) · [Verification](VERIFICATION.md)

**[Release review · 30 December 2026](RELEASE_REPORT.md)** — FIXTURE local tests passed. LIVE independent search worked with Deadline Desk in Chromium. LIVE Gemini notice evaluation passed 53/54 with one verified local fallback. NOT RUN authenticated multi-agent chat and Groq. [Release decision](GO_NO_GO.md) · [Submission draft](DEVPOST_SUBMISSION.md)

## What changed during the hackathon

This branch extends the existing open-agentic workspace, local planner, consent bridge and Opportunity Board. The previous planner proposed one 45-minute block per dated academic item. The new notice path estimates work, drafts multiple sessions, matches updated deadlines, repairs clashes and offers a free gap. It adds editable estimates, optional local memory, a bounded model tool loop and one-step Undo. Secondary panels sit under **Schedule, inbox & tools**. Ambiguous dates, times and matching tasks now require review. The activity trail describes the notice destination and what stayed local. Direct workspace links skip loading the tour art. The public URLs continue to serve their deployed versions until a release.

## Try it locally without a key

1. Run `npm start` with Node 22+ and open [Daily brief](http://127.0.0.1:8787/#workspace/brief) in a fresh profile.
2. Paste **Physics project due tomorrow at 4 pm, 3 hours**. Change Work to 135 for three sessions. Restore 180 for four. Check **Remember** to reuse that estimate for future projects. Use the corresponding Forget button to delete it. Explicit durations override memory.
3. Choose **Approve & save privately**. Paste **Private lab today 09:00–09:45**, substituting the actual date and times of your first session. Review the old time, new time and cause. Approve once for the lab and repairs. Undo restores the previous state until another change or reload.
4. Try **Physics project moved to Friday at noon**. Check the matched item. A unique normalized title links an update. If the title is missing or ambiguous, choose the original task. Changes without an active target cannot create a duplicate.
5. Choose **Find a good first issue** and review the public filters. Declining sends no search. Allow once, stage a 45-minute start, approve and undo. GitHub availability varies. Public titles and interests guide ranking. Only the local scheduler sees private gaps. The app makes no external writes.

6. Choose **Find a hackathon**. Decline once to check that nothing leaves for the peer. Allow a fresh request to [Deadline Desk](https://deadline-desk-agent.pages.dev/). Check the listing date and organizer rules. Preview a 45-minute review, then approve and undo. This never registers you for an event.

## What runs where

**Local planner (non-AI).** Pasting starts a draft. Enter missing dates or times inline. Dates use device time. Use ISO dates or day/month/year. One notice supports up to twelve items, 6,000 characters and 1–1,800 minutes per task within 60 days. Separate deadlines with newlines or semicolons. Each session lasts 45 minutes, rounded up for partial blocks. A missing due time defaults to the end of study hours, initially 09:00–20:00. Manual review and legacy imports without effort retain the original seven-day, one-block behavior.

Deadlines come first. Priority breaks ties. The scheduler protects fixed commitments, keeps valid sessions and tries one reallocation if an urgent deadline cannot fit. Missed unfinished blocks, saved changes and same-origin tab updates trigger review. The open brief and plan check every 15 seconds and on return. Closed tabs do no work. Saving rechecks the proposal. Blocked drafts show the shortage. Edit hours saves your local study window. Forget hours resets it.

**Optional AI.** Configure a model locally, paste academic text, then choose **Estimate with my model**. Check the exact academic text and destination before approving. Unrecognized fragments, detected mixed content and calendar files stay local. Remove personal information first. Review your text because automatic screening can miss private phrases. The model chooses **identify_work** or **ignore_noise**. The reader checks source quotes. Validated work goes to **outline_work** for estimates, priorities, steps and trade-offs. Code computes dates, availability and writes. The model receives no saved schedule, private conflicts or board results through this path. Pasted text and public issue titles are untrusted data. No model tool can write or share. Up to three tool turns within 40 seconds of active inference. Each turn can retry once on HTTP 503 or timeout. Cancel at any time. If the model stops, the labelled local planner keeps verified tasks for review. With approval, the tab keeps the original notice for refresh recovery until you edit the text, save or discard. Refresh never sends it again. Chat and explicit record sharing remain separate.

**Independent hackathon search.** The closed peer list includes Deadline Desk and our GitHub Pages origin. After permission, the workspace verifies Deadline Desk’s manifest and read-only action catalog. It calls `find_calls` with category hackathon and language English. This site sees those filters and ordinary connection metadata. The workspace filters for free listings on Devpost and checks your gap before the closing day. Stale listings show their last check date. Availability can change.

**CampusRelay’s own board.** The existing browser bridge resolves the second origin and invokes search_board only after consent. Inspect the receipt in Developer. The workspace also retains file imports, calendar export, timers, focus modes and provider settings.

### Connect a model

Select **Local Mode** on either site, paste your own key and review the detected destination. Discovery requests the provider's model list, prefers fast chat models with tool support, and accepts a manual ID. **Save and start** replaces the active client and clears conversation history without reloading. Stop cancels discovery or a running model request. The two sites store credentials separately in unencrypted browser storage. Scripts on the same origin can access them. Avoid shared devices.

Google AI Studio uses the native catalog and the OpenAI-compatible chat endpoint. Otari US uses https://api.otari.ai/api/v1 and regional keys select the EU gateway. For Otari, look for a tool-capable model such as `alibaba/qwen-3.5-35b-a3b`. After a 402, the switch appears only if the catalog identifies another free or attached model. Account limits and upstream charges still apply. OpenRouter, Groq, Anthropic, OpenAI and confirmed custom OpenAI-compatible URLs require browser CORS support. A listed model does not guarantee inference access.

### Run the complete verification from your own computer

In the repository with Node 22 or newer, use the ignored root `.env` or terminal environment. Prefer `GEMINI_API_KEY`. If only `GROQ_API_KEY` exists the report identifies Groq separately. Using a provider consumes its quota.

```sh
npm run verify:live -- --sources --notices
```

Five questions exercise seven chat roles. The runner checks the shipped instructions, real provider trace for both agents, expected read tool and specific evidence in the final answer. It uses synthetic records in memory and public GitHub issue metadata. It cannot approve writes. The board is tested as a separate network. Cross-site consent is tested in the browser.

`--notices` starts a fresh 54-case run with a separate checkpoint under ignored `release/`. `--sources` authorizes read-only checks of configured providers after model calls finish. Account records never enter the model checks. No records are imported. Google needs `GOOGLE_ACCESS_TOKEN` with suitable scopes, Microsoft needs `MICROSOFT_ACCESS_TOKEN`, Slack needs `SLACK_TOKEN` and `SLACK_CHANNEL`, and GitHub needs `GITHUB_TOKEN`. A successful empty response confirms access only. A missing permission, missing key or failed gate prevents a complete pass. Only share the printed status lines. For an offline compile check use `npm run verify:live -- --check`.

### Resume the notice evaluation alone

With Node 22+, set `GEMINI_API_KEY` or `GROQ_API_KEY` in the current terminal or the ignored project-root `.env`. Run `npm run eval:live` from this checkout. It prefers Gemini when both are present. Only synthetic notices are sent. The runner never switches providers mid-run. The browser app does not inherit these keys. See the [release report](RELEASE_REPORT.md) for counts, resume behavior and the file to share.

## Local edition

Open **Start CampusRelay.command** on macOS with Node 22 or newer. Our separately hosted board is included under docs/. No package install is needed for the app. The launcher verifies both manifests before opening the workspace. Stop with Control-C in the launcher window. Alternatively run `node server.mjs` from campusrelay and open http://127.0.0.1:8787. Our own opportunity board runs on http://127.0.0.1:8788.

The standalone HTML edition supports local planning and imports only. It uses its own browser storage. Use the server edition for connected accounts, agent tools and the opportunity board. Tabs on the same origin and profile receive saved updates. Avoid simultaneous edits to a record. Personal data is kept in unencrypted browser storage. Export before changing profiles or clearing site data. Source JSON exports include private content. The workspace starts empty and can migrate personal records from v2 on the same origin.

## Optional local account setup

Use a private machine. In campusrelay, copy .env.example to .env and enter only the settings you need. Never put secrets in chat, dist, a notice or a recording. Run `node --env-file=.env server.mjs` or reopen the launcher. An environment token is usable by anyone with access to this machine and its loopback server. Leave these unset on shared machines. Use read-only access and remove the token when done.

| Source | Local credentials | Requested access |
| --- | --- | --- |
| Slack | SLACK_TOKEN and SLACK_CHANNEL or channel ID in Sources | History of an authorized channel, such as channels:history for public channels. A bot needs channel membership. |
| Gmail | GOOGLE_ACCESS_TOKEN or Google OAuth | gmail.readonly |
| Google Calendar | Same Google choices | calendar.events.readonly |
| Google Classroom | Same Google choices | classroom.courses.readonly and classroom.coursework.me.readonly |
| Drive | Same Google choices | drive.metadata.readonly |
| Outlook | MICROSOFT_ACCESS_TOKEN or Microsoft OAuth | Mail.Read |
| Outlook Calendar | Same Microsoft choices | Calendars.Read |
| GitHub | GITHUB_TOKEN or GitHub OAuth | Assigned issues with public access by default. Use a fine-grained read token for authorized repositories. |

For OAuth, enable the relevant APIs, register a web application with the provider and set the matching CLIENT_ID and CLIENT_SECRET pair in .env. Register each needed callback exactly. GitHub uses its own callback. Microsoft may require the loopback IP redirect in the app manifest.

```
http://127.0.0.1:8787/auth/callback/Gmail
http://127.0.0.1:8787/auth/callback/Calendar
http://127.0.0.1:8787/auth/callback/Classroom
http://127.0.0.1:8787/auth/callback/Drive
http://127.0.0.1:8787/auth/callback/Outlook
http://127.0.0.1:8787/auth/callback/OutlookCalendar
http://127.0.0.1:8787/auth/callback/GitHub
```

Open Sources. Connect signs in through the provider. Configured means credentials exist. Fetch confirms actual access. Review before importing. Changes to existing records require selection and reset AI sharing. Imports are manual, bounded and do not propagate remote deletions. OAuth tokens are held in process memory for up to an hour of validity. Reconnect after expiration. Disconnect removes the local session credential for that service. Revoke the app at the provider for permanent removal. Slack uses a local token. No automatic background sync or token refresh is enabled.

## Agent workspace and privacy

Quick answers run on this device. The browser agent network requires a compatible model setup in Ask agents. Provider usage may cost money. The model receives chat and any explicitly shared records it reads. Keep sensitive notices private. The separate opportunity board queries GitHub for public issues. Public searches can be rate limited. The board never receives the personal workspace through its bridge. Local model settings are kept by the runtime in browser storage. This local edition disables cross-port model cookie mirroring in runtime/byok.js on both sites.

## Checks before a public release

Run `npm test` and `sh rebuild.sh`. The dashboard starts empty. Load Demo Scenario explicitly adds labeled synthetic records. Check the UI at phone and desktop sizes, keyboard navigation, both OAuth permission outcomes, one authorized real fetch per provider, re-import of a changed record, an agent save approval and rejection, and a genuine peer request. Confirm exported calendar times on a second calendar. The local server is single-user. Never expose it to the internet. Hosting would need a separate multi-user architecture, HTTPS callbacks, managed secrets and a release review.

The project-level .codex/config.toml declares the shadcn MCP server. Loading it requires a trusted project and npm access. It is development tooling. The shipped interface uses custom CSS and JavaScript.

Apache-2.0. Cognizant AI Lab reference runtime, templates and builder licenses are included under dist/runtime and tools.

## Deployment

The main branch serves two independent origins. GitHub Pages publishes docs/ at https://heetwave16.github.io/campusrelay/. Vercel runs npm run build:vercel at the repo root and serves dist/ at https://campusrelay-alpha.vercel.app/. Both builds write production URLs. The development server substitutes loopback URLs in memory. The local pair listens at 127.0.0.1 on ports 8787 and 8788. There is no npm install step.

No hosted tokens are needed. Ask agents → AI model settings offers Otari and visitor-owned keys including Google AI Studio. Keep personal keys out of Git, public build variables, chat, and URLs. The local optional inference proxy is for a trusted device. Do not turn it into a public relay without authentication, per-user limits and cost controls.

Smoke test in an empty browser profile. Open Ask agents, decline a board request, then allow a new one. Verify the peer manifest, network and search_board receipt in Developer. Exercise the four guardrails. Test loading the demo, resolving its 30-minute collision, undoing focus mode and exporting an accepted study session. Use the official conformance checker on both URLs with a test credential before judging.

## Reusable Open Agentic Web Tooling

Copy [preflight.mjs](tools/preflight.mjs) into any repository with JSON networks and run from its root with Node 22+. No dependencies, credentials or network required.

```sh
node tools/preflight.mjs dist docs
# For a single site
node tools/preflight.mjs public
```

Each output directory needs an agent-manifest.json. The CLI checks front agents, tool references, injection guidance, closed HTTPS peers and literal bridge caller lists. It scans output and tracked files for common credential patterns, prints paths without matching values and exits 1 on findings or 2 on missing arguments. It does not inspect Git history, unpack archives, evaluate computed policies or replace the [official conformance checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance).

For the browser tests, start `npm start` in one terminal. In another, install `npm install --no-save --package-lock=false playwright@1.56.1`, set `CHROME` to the Chrome executable path and run `node tests/browser.mjs`. GitHub responses and model catalogs are fixtures. The two origins, registry, action dialogs, storage, calendar download and bridge messages are real.
