# CampusRelay

[Student workspace](https://campusrelay-alpha.vercel.app/) · [Opportunity Board](https://heetwave16.github.io/campusrelay/)

Paste a notice, review a realistic workload, and reserve private study time. When a lab moves, see the replacement before approving. Use a remaining gap to review a hackathon or start a public GitHub issue.

[Try Daily brief](https://campusrelay-alpha.vercel.app/#workspace/brief) · [Release evidence](LAUNCH.md) · [Feature audit](PRODUCT_AUDIT.md) · [2:30 walkthrough and 1:48 Devpost cut](DEMO_SCRIPT.md) · [Submission text](DEVPOST_SUBMISSION.md)

![A synthetic lab moves one study block while preserving the other](submission/Lab-change.png)

## What changed during the hackathon

1. Start the local edition below in a fresh profile. In Daily brief choose **Load Demo Scenario**. For your own plan instead, paste “Physics project due tomorrow at 4 PM, 3 hours” into **Plan from a notice**. Review the date and four proposed sessions before saving.
2. Check the proposed week. **Edit hours** changes the planning window. Approve the suggested blocks in one action. The browser saves private sessions.
3. In the demo pick **Try a lab change**. Preview one revised session alongside the unchanged count. Choose **Approve & save privately**, then reload to verify. Pick **Can’t make it** for another replacement. To see automatic recovery, open the same link in a second tab. Save a lab that overlaps your first block using the exact date and times shown. Include it in the plan. The first tab proposes a new time without reloading.
4. Inspect the reason. Approve the change or leave the saved schedule untouched. **Export calendar** downloads an ICS file with the same event ID for a rescheduled session.
5. Open **Opportunities** and choose **Scout**. Decline once and try again. Allow the request, stage an issue and check the exact proposed time. Approving saves the link privately. No application, public post or calendar-service write occurs.

### Exporting deadlines

**Export calendar** includes dated active items saved in My plan. **Export with linked deadlines** also adds the title and timing of academic work linked to saved sessions. A deadline with an exact cutoff appears at that time without blocking a meeting slot. Date-only deadlines stay all-day. Times follow the calendar reader's local clock. CampusRelay preserves a meeting's separate deadline in an extension that other calendar apps may ignore. Review the file before sharing because it includes private events.

## How the plan adapts

The [local planner](dist/adaptive.js) looks seven days ahead by default and up to 60 days for estimated work. It starts with sessions of 15 to 45 minutes, prioritizes earlier cutoffs and looks for shorter gaps when the full sessions cannot fit. A session has a 15-minute minimum, so very small remainders can reserve extra time. Existing bookings retain their duration. Each custom booking counts its actual minutes. An unestimated item gets one session. The default window is 09:00–20:00 in the device time zone. A date without a due time uses the end of that window as a planning limit.

6. Choose **Find a hackathon**. Decline once to check that nothing leaves for the peer. Allow a fresh request to [Deadline Desk](https://deadline-desk-agent.pages.dev/). Check the listing date and organizer rules. Preview a 45-minute review, then approve and undo. This never registers you for an event.

## What runs where

**Local planner (non-AI).** Pasting starts a draft. Enter missing dates or times inline. Dates use device time. Use ISO dates or day/month/year. One notice supports up to twelve items, 6,000 characters and 1–1,800 minutes per task within 60 days. Separate deadlines with newlines or semicolons. Each session lasts 45 minutes, rounded up for partial blocks. A missing due time defaults to the end of study hours, initially 09:00–20:00. Manual review and legacy imports without effort retain the original seven-day, one-block behavior.

Deadlines come first. Priority breaks ties. The scheduler protects fixed commitments, keeps valid sessions and tries one reallocation if an urgent deadline cannot fit. Missed unfinished blocks, saved changes and same-origin tab updates trigger review. The open brief and plan check every 15 seconds and on return. Closed tabs do no work. Saving rechecks the proposal. Blocked drafts show the shortage. Edit hours saves your local study window. Forget hours resets it.

The Opportunity Board is a second browser network on another HTTPS origin. The keyless path invokes its search_board action after one-time approval. The browser restricts each approved lookup to one search using the reviewed language and label. Agent handoffs can include public interest and skill tags shown in the consent prompt. Only structured issue receipts can supply sprint links. The workspace checks up to three different times against private events, upcoming study drafts and personal hours. Developer tools expose the consent decision and a session hash chain.

**Independent hackathon search.** The closed peer list includes Deadline Desk and our GitHub Pages origin. After permission, the workspace verifies Deadline Desk’s manifest and read-only action catalog. It calls `find_calls` with category hackathon and language English. This site sees those filters and ordinary connection metadata. The workspace filters for free listings on Devpost and checks your gap before the closing day. Stale listings show their last check date. Availability can change.

**When time runs short.** Paste a new assignment with a date and workload. If only part fits, review the shortfall and choose whether to save the available sessions privately. This option applies to one new assignment. Batches, fixed commitments and deadline edits still require a complete plan. Paste a confirmed extension using the same title to schedule the remaining work. Completing a focus session records preparation only. Mark the assignment done separately after submission.

**Agent planning.** The shared plan separates completed work, reserved time, proposed time and time without a slot. It flags past deadlines with unconfirmed submission and identifies the next study session. This projection uses shared records and default hours. The private planner checks personal hours and private events again before booking.

**Changed classes.** Import a complete ICS calendar again through Sources or Quick capture. For daily and weekly series, CampusRelay matches a moved meeting to its original occurrence even if it moves to another day. Select each update to approve it. Approving an explicit cancellation releases the slot and keeps a private undated inbox record. A missing row alone never removes a booking.

The preview expands at most 32 occurrences by default, 64 with an explicit count, over at most 730 days. Review is limited to 200 changes per import. Include the master event with exceptions. Check skipped rows against the original, especially conflicting revisions, changes to all future dates and custom time zones.

**Quick capture** in Daily brief and Inbox extracts pasted notices, ICS calendars, EML and Slack JSON locally. Check the date, tags and clashes before saving. Deep triage sends the selected text to your model only after confirmation. **Opportunities → Scout** asks before querying a separate GitHub Pages site. It gets a public language and issue label. The browser pairs results with free time locally.

### Connect a model

For a trusted local machine, set `GEMINI_API_KEY` in the ignored `.env` file and restart `npm start`. The main loopback server loads it automatically and pins the Google endpoint. The default model is `gemini-3.1-flash-lite`. The key stays on the server. A saved browser provider takes precedence. Check the provider indicator before sending text. Chat sends the conversation and shared tool results. **Estimate with my model** asks separately before sending the selected notice. Agent-created study bookings are shared as labeled in the approval card. Daily brief sessions are private by default.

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

Open **Start CampusRelay.command** on macOS with Node 22 or newer. The independent board is included under docs/. No package install is needed for the app. The launcher verifies both manifests before opening the workspace. Stop with Control-C in the launcher window. Alternatively run `node server.mjs` from campusrelay and open http://127.0.0.1:8787. The independent opportunity board runs on http://127.0.0.1:8788. These are defaults. When `CAMPUS_PORT` is set, use the two addresses printed at startup and update all OAuth callback ports accordingly.

The standalone HTML edition supports local planning and imports only. It uses its own browser storage. Use the server edition for connected accounts, agent tools and the opportunity board. Tabs on the same origin and profile receive saved updates. Avoid simultaneous edits to a record. Personal data is kept in unencrypted browser storage. Export before changing profiles or clearing site data. Source JSON exports include private content. The workspace starts empty and can migrate personal records from v2 on the same origin.

### Moving or recovering your workspace

In **Sources**, choose **Back up workspace**. Store the unencrypted JSON file privately. The 8 MiB limit applies to this backup format. It includes notices, deadlines, completion status, calendar links, study plans, course pins and preferences. It excludes browser provider profiles, account tokens and chat. Notice text and URLs can still contain sensitive information.

In an empty workspace, open **Sources** and choose **Restore backup**. Check the counts and approve. Restored records start private. Review personal hours and enable sharing individually if needed. Existing records prevent restoration. Use a fresh profile to verify the copy before clearing a device. The older **Download notices** action still exports a list for manual import without plan links.

## Connect accounts on Vercel

Each Connect button opens the provider's consent page. Fetch previews records. Students select records before import. Sign-in for backup uses Supabase separately. Each source grant expires within an hour. Disconnect clears its cookie on this device. Revoke access at the provider to invalidate existing tokens.

1. In [Google Auth Platform](https://console.cloud.google.com/auth/overview), configure an External app in Testing and add the tester under Audience. Enable Calendar, Gmail, Drive and Classroom in the API library. Add the Google scopes in the table below under Data Access. Create a Web application client. Register the four local Google callbacks below and `https://campusrelay-alpha.vercel.app/api/source`. Use GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Google may require verification and a security assessment before public release.
2. For Outlook, register a Web app in [Microsoft Entra](https://entra.microsoft.com/). Select organizational and personal accounts. Add the same HTTPS callback and both local Outlook callbacks. Add delegated Mail.Read and Calendars.Read. Use MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET (the secret value).
3. For [GitHub](https://github.com/settings/applications/new), create separate OAuth apps for local and production. Each uses its own callback. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET. The OAuth login requests the `repo` scope to read assigned issues (classic GitHub OAuth has no read-only private-repo scope).
4. For [Slack](https://api.slack.com/apps), create a standard confidential app. Under OAuth & Permissions register the HTTPS callback and add channels:history as a user scope. Set SLACK_CLIENT_ID and SLACK_CLIENT_SECRET. Slack requires HTTPS. Test using an HTTPS environment. Enter a public channel ID before Fetch.
5. Store local pairs only in ignored .env.local. For production use Vercel project Settings → Environment Variables. Add the matching pairs as sensitive server variables. Set SOURCE_ORIGIN to `https://campusrelay-alpha.vercel.app` without a trailing slash. For SOURCE_COOKIE_KEY use a fresh 64-character hexadecimal secret generated locally with `openssl rand -hex 32`. Never send the result in chat. Configure SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY for backups. Redeploy only after testing. Rotating SOURCE_COOKIE_KEY invalidates source sessions.
6. Test one account per source. Deny consent first, retry, fetch, review, disconnect and refresh. Never put student content in test evidence.

To test Slack before deployment, add `https://127.0.0.1:8843/api/source` as a second redirect URL in Slack. Keep the production URL registered. Run `node tools/source-https.mjs` and open the address it prints. This loopback server uses a temporary self-signed certificate and the same OAuth handler as Vercel. Confirm the browser warning refers to `127.0.0.1:8843` before proceeding. Connect Slack, enter the ID of a public test channel with a recent message, and preview it with Fetch. Restarting the test server clears its connection cookies.

## Optional local account setup

Use a private machine. In campusrelay, create .env from .env.example only if missing. Enter only the settings you need. Never put secrets in chat, dist, a notice or a recording. Run `node --env-file=.env server.mjs` or reopen the launcher. An environment token is usable by anyone with access to this machine and its loopback server. Leave these unset on shared machines. Use read-only access and remove the token when done.

| Source | Local credentials | Requested access |
| --- | --- | --- |
| Slack | SLACK_TOKEN and SLACK_CHANNEL or channel ID in Sources | History of an authorized channel, such as channels:history for public channels. A bot needs channel membership. |
| Gmail | GOOGLE_ACCESS_TOKEN or Google OAuth | gmail.readonly |
| Google Calendar | Same Google choices | calendar.events.readonly |
| Google Classroom | Same Google choices | classroom.courses.readonly and classroom.coursework.me.readonly |
| Drive | Same Google choices | drive.metadata.readonly |
| Outlook | MICROSOFT_ACCESS_TOKEN or Microsoft OAuth | Mail.Read |
| Outlook Calendar | Same Microsoft choices | Calendars.Read |
| GitHub | GITHUB_TOKEN or GitHub OAuth | Assigned issues via OAuth `repo` scope (classic OAuth grants repo read/write). Use a fine-grained read token for strictly read-only access. |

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

Open Sources. Connect signs in through the provider. Configured means credentials exist. Fetch confirms actual access. Review before importing. Changes to existing records require selection and reset AI sharing. Imports are manual, bounded and do not propagate remote deletions. OAuth tokens are held in process memory for up to an hour of validity. If the provider rejects a session with HTTP 401, open Connect again. A disconnect stops outstanding reads and removes the local session credential for that service. Replacing an account also discards late replies from the previous account. Revoke the app at the provider for permanent removal. Slack uses a local token. No automatic background sync or token refresh is enabled.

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

For isolated browser tests, install `npm install --no-save --ignore-scripts --package-lock=false playwright@1.64.1`, set `CHROME` to the Chrome executable path and run `npm run build` then `npm run test:browser`. Temporary servers start automatically. GitHub responses and model catalogs are fixtures. The two origins, registry, action dialogs, storage, calendar download and bridge messages are real.

### Public GitHub source check

Open Sources, select GitHub and enter a public repository such as `microsoft/vscode`. Leave the token blank. Fetch and review the bounded preview. If either issues or milestones fails, the review names the missing resource. Import selected records and retry later. Matching IDs are skipped or offered for review when their content changes. Checked updates replace local details and reset sharing to private.

With Chrome and Playwright configured, `npm run test:github` runs an opt-in anonymous browser test against the public repository. It needs an open milestone and available API quota. The offline test suite uses fixtures for partial failures and retries.

See [cloud setup](CLOUD.md) for Supabase login, private backups and local AI provider selection.
