# CampusRelay

[Student workspace](https://campusrelay-alpha.vercel.app/) · [Opportunity Board](https://heetwave16.github.io/campusrelay/)

A lab can change after you plan your week. CampusRelay finds the next 45 minutes before the deadline, explains why the old time no longer fits and lets you approve the revision. The same browser can ask an independent site for public open-source issues without sending your timetable.

[Try Daily brief](https://campusrelay-alpha.vercel.app/#workspace/brief) · [Release evidence](LAUNCH.md) · [Feature audit](PRODUCT_AUDIT.md) · [2:30 walkthrough and 1:48 Devpost cut](DEMO_SCRIPT.md) · [Submission text](DEVPOST_SUBMISSION.md)

![A synthetic lab moves one study block while preserving the other](submission/Lab-change.png)

## Try it without an account or key

1. Start the local edition below in a fresh profile. In Daily brief choose **Load Demo Scenario**. For your own plan instead, paste “Physics project due tomorrow at 4 PM, 3 hours” into **Plan from a notice**. Review the date and four proposed sessions before saving.
2. Check the proposed week. **Edit hours** changes the planning window. Approve the suggested blocks in one action. The browser saves private sessions.
3. In the demo pick **Try a lab change**. Preview one revised session alongside the unchanged count. Choose **Approve & save privately**, then reload to verify. Pick **Can’t make it** for another replacement. To see automatic recovery, open the same link in a second tab. Save a lab that overlaps your first block using the exact date and times shown. Include it in the plan. The first tab proposes a new time without reloading.
4. Inspect the reason. Approve the change or leave the saved schedule untouched. **Export calendar** downloads an ICS file with the same event ID for a rescheduled session.
5. Open **Opportunities** and choose **Scout**. Decline once and try again. Allow the request, stage an issue and check the exact proposed time. Approving saves the link privately. No application, public post or calendar-service write occurs.

### Exporting deadlines

**Export calendar** includes dated active items saved in My plan. **Export with linked deadlines** also adds the title and timing of academic work linked to saved sessions. A deadline with an exact cutoff appears at that time without blocking a meeting slot. Date-only deadlines stay all-day. Times follow the calendar reader's local clock. CampusRelay preserves a meeting's separate deadline in an extension that other calendar apps may ignore. Review the file before sharing because it includes private events.

## How the plan adapts

The [local planner](dist/adaptive.js) looks seven days ahead by default and up to 60 days for estimated work. It starts with sessions of 15 to 45 minutes, prioritizes earlier cutoffs and looks for shorter gaps when the full sessions cannot fit. A session has a 15-minute minimum, so very small remainders can reserve extra time. Existing bookings retain their duration. Each custom booking counts its actual minutes. An unestimated item gets one session. The default window is 09:00–20:00 in the device time zone. A date without a due time uses the end of that window as a planning limit.

Saved timed commitments, including private ones, reserve their intervals. The planner keeps unaffected sessions in place. It tries the earliest safe replacement after a clash, changed deadline, hours change or elapsed unfinished block. A saved board sprint has a seven-day recovery window and retains its public URL. No gap means an explicit warning. Fixed classes and manually placed events stay where you put them.

Changes trigger a new calculation. The open week view also checks the clock every 15 seconds and on return to the tab. A closed browser does no background work. The draft is automatic. Saving requires approval and a second availability check. A completed session does not reappear. Planner updates stay local and are separate from signed-in account imports.

## Where agents help

The adaptive planner uses deterministic time arithmetic. Optional model chat uses the browser coordinator and four specialists for interpretation and delegation. The timetable agent’s read_plan action computes a separate draft exclusively from shared inputs. It cannot reveal a private conflict through a proposed time or reason. The on-device draft is authoritative for feasibility.

The Opportunity Board is a second browser network on another HTTPS origin. The keyless path invokes its search_board action after one-time approval. The browser restricts each approved lookup to one search using the reviewed language and label. Agent handoffs can include public interest and skill tags shown in the consent prompt. Only structured issue receipts can supply sprint links. The workspace checks up to three different times against private events, upcoming study drafts and personal hours. Developer tools expose the consent decision and a session hash chain.

Start with **Open workspace → Load Demo Scenario**. Seven synthetic records include a 30-minute overlap and a private appointment. Press **⌘K / Ctrl+K** to search notices or try “Find a 45m Python sprint tomorrow”. **⌘J / Ctrl+J** toggles Co-Pilot. Review the exact time and sharing label on the dashed card. Decline leaves the plan unchanged. Start or pause a timer on a study block. Timers run in the open tab.

**When time runs short.** Paste a new assignment with a date and workload. If only part fits, review the shortfall and choose whether to save the available sessions privately. This option applies to one new assignment. Batches, fixed commitments and deadline edits still require a complete plan. Paste a confirmed extension using the same title to schedule the remaining work. Completing a focus session records preparation only. Mark the assignment done separately after submission.

**Agent planning.** The shared plan separates completed work, reserved time, proposed time and time without a slot. It flags past deadlines with unconfirmed submission and identifies the next study session. This projection uses shared records and default hours. The private planner checks personal hours and private events again before booking.

**Changed classes.** Import a complete ICS calendar again through Sources or Quick capture. For daily and weekly series, CampusRelay matches a moved meeting to its original occurrence even if it moves to another day. Select each update to approve it. Approving an explicit cancellation releases the slot and keeps a private undated inbox record. A missing row alone never removes a booking.

The preview expands at most 32 occurrences by default, 64 with an explicit count, over at most 730 days. Review is limited to 200 changes per import. Include the master event with exceptions. Check skipped rows against the original, especially conflicting revisions, changes to all future dates and custom time zones.

**Quick capture** in Daily brief and Inbox extracts pasted notices, ICS calendars, EML and Slack JSON locally. Check the date, tags and clashes before saving. Deep triage sends the selected text to your model only after confirmation. **Opportunities → Scout** asks before querying a separate GitHub Pages site. It gets a public language and issue label. The browser pairs results with free time locally.

### Connect a model

For a trusted local machine, set `GEMINI_API_KEY` in the ignored `.env` file and restart `npm start`. The main loopback server loads it automatically and pins the Google endpoint. The default model is `gemini-3.1-flash-lite`. The key stays on the server. A saved browser provider takes precedence. Check the provider indicator before sending text. Chat sends the conversation and shared tool results. **Estimate with my model** asks separately before sending the selected notice. Agent-created study bookings are shared as labeled in the approval card. Daily brief sessions are private by default.

Select **Local Mode** on either site, paste your own key and review the detected destination. Discovery requests the provider's model list, prefers fast chat models with tool support, and accepts a manual ID. **Save and start** replaces the active client and clears conversation history without reloading. Stop cancels discovery or a running model request. The two sites store credentials separately in unencrypted browser storage. Scripts on the same origin can access them. Avoid shared devices.

Google AI Studio uses the native catalog and the OpenAI-compatible chat endpoint. Otari US uses https://api.otari.ai/api/v1 and regional keys select the EU gateway. For Otari, look for a tool-capable model such as `alibaba/qwen-3.5-35b-a3b`. After a 402, the switch appears only if the catalog identifies another free or attached model. Account limits and upstream charges still apply. OpenRouter, Groq, Anthropic, OpenAI and confirmed custom OpenAI-compatible URLs require browser CORS support. A listed model does not guarantee inference access.

## Local edition

Open **Start CampusRelay.command** on macOS with Node 22 or newer. The independent board is included under docs/. No package install is needed for the app. The launcher verifies both manifests before opening the workspace. Stop with Control-C in the launcher window. Alternatively run `node server.mjs` from campusrelay and open http://127.0.0.1:8787. The independent opportunity board runs on http://127.0.0.1:8788. These are defaults. When `CAMPUS_PORT` is set, use the two addresses printed at startup and update all OAuth callback ports accordingly.

The standalone HTML edition supports local planning and imports only. It uses its own browser storage. Use the server edition for connected accounts, agent tools and the opportunity board. Tabs on the same origin and profile receive saved updates. Avoid simultaneous edits to a record. Personal data is kept in unencrypted browser storage. Export before changing profiles or clearing site data. Source JSON exports include private content. The workspace starts empty and can migrate personal records from v2 on the same origin.

### Moving or recovering your workspace

In **Sources**, choose **Back up workspace**. Store the unencrypted JSON file privately. The 8 MiB limit applies to this backup format. It includes notices, deadlines, completion status, calendar links, study plans, course pins and preferences. It excludes browser provider profiles, account tokens and chat. Notice text and URLs can still contain sensitive information.

In an empty workspace, open **Sources** and choose **Restore backup**. Check the counts and approve. Restored records start private. Review personal hours and enable sharing individually if needed. Existing records prevent restoration. Use a fresh profile to verify the copy before clearing a device. The older **Download notices** action still exports a list for manual import without plan links.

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
