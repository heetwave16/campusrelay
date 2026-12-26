# CampusRelay · Local edition

Open **Start CampusRelay.command** on macOS with Node 22 or newer. Keep the campusrelay and campusrelay-peer folders together. No package install is needed for the app. The launcher verifies the workspace manifest before opening the workspace. Stop with Control-C in the launcher window. Alternatively run `node server.mjs` from campusrelay and open http://127.0.0.1:8787. The independent opportunity board runs on http://127.0.0.1:8788. No public site is configured.

The standalone HTML edition supports local planning and imports only. It uses its own browser storage. Use the server edition for connected accounts, agent tools and the opportunity board. Stick to one browser profile and one tab. Personal data is kept in unencrypted browser storage. Export before changing profiles or clearing site data. Source JSON exports include private content. The workspace starts empty and can migrate personal records from v2 on the same origin.

## Account setup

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

Run `npm test` and `sh rebuild.sh`. The test suite includes synthetic inputs exclusively in tests. Check the UI at phone and desktop sizes, keyboard navigation, both OAuth permission outcomes, one authorized real fetch per provider, re-import of a changed record, an agent save approval and rejection, and a genuine peer request. Confirm exported calendar times on a second calendar. The local server is single-user. Never expose it to the internet. Hosting would need a separate multi-user architecture, HTTPS callbacks, managed secrets and a release review.

The project-level .codex/config.toml declares the shadcn MCP server. Loading it requires a trusted project and npm access. It is development tooling. The shipped interface uses custom CSS and JavaScript.

Apache-2.0. Cognizant AI Lab reference runtime, templates and builder licenses are included under dist/runtime and tools.

## Live workspace: architecture and operation

Use Sources → Direct connections for one-time credentials or an HTTPS calendar URL. POST `/sync/preview` accepts only same-origin requests to the private server. Direct feeds must resolve to public IPv4 on HTTPS port 443, without redirects. Re-fetch the same link to review updates by UID. Use an expanded calendar file for recurring events. Missing UIDs cannot identify moved events reliably. Import supported dates into the plan with the review checkbox. No webhook is required.

For optional assisted extraction set `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-2.5-flash` in `.env`, restart, then choose **Send to Gemini for extraction** on pasted text. Deterministic file and text import needs no credentials. For chat choose a provider in Ask agents → AI model settings and supply a key there (separate from the extraction key), or run `ollama pull qwen3:8b`, start Ollama and choose **Use local Ollama**. Select Save and start. Use an installed tool-capable model. Review each write; Undo last agent change is available until another edit or reload. Only records explicitly shared can be read or moved. New agent records are private. Reset workspace data in Preferences does not revoke provider access or clear model profiles.

| System | Entry points and data path |
| --- | --- |
| Notice extraction | `dist/app.js` → `extract` / file handler → `dist/core.js` `extractNotice`, `parseCalendar` → editor or `review` / `accept` → `prepareImport`, `validateEntry`, `cleanEntry`, `CampusStore.add`. Pasted text and ordinary file imports remain review-first. |
| Priorities and courses | `dist/board.js` `store`, `prefs`, `day`, `visible()` → `personalBrief(...).ranked`, `courseList` in `dist/core.js`. Preferences and entries use the existing `campusrelay-v3` browser key. |
| Planner | `CampusStore.save` / `remove` → `personalBrief` → `timeline` and `conflicts` → `planner`, `conflictsHTML`. `calendarText` exports the active plan. No server-side copy of personal schedules. |
| Study suggestions | `suggestedSlot` in `dist/app.js` calls `slots` on the active timeline today from the next quarter hour (09:00 earliest), then tomorrow; `focus` opens the block editor. |
| Reactive boundary | `persist()` publishes `campuschange`; `refreshWorkspace` recomputes priorities, overlaps and the suggestion together. `dist/live.js` publishes bounded activity metadata; `dist/telemetry.js` subscribes. Storage revision checks and the stale-tab warning remain intact. No polling or push server. |
| Workspace network | `127.0.0.1:8787/agent-manifest.json` → `campus_relay.network.json`: `campus_coordinator`, `academic_agent`, `schedule_agent`, `opportunity_agent`, `resource_agent`. `dist/site-actions.js`: `search_campus`, `read_plan`, `create_commitment`, `move_commitment`, `save_to_plan` → `shared`, `readPlan`, versioned `savePlan`. Only explicit shared records; save requires approval. |
| Opportunity network | `127.0.0.1:8788/agent-manifest.json` → `opportunity_board.network.json`: `opportunity_guide`, `directory_search`. Peer `site-actions.js` → `peer-data.js` `search_board` / `searchBoard` → `GET https://api.github.com/search/issues`. The partner link `/opportunity_board` is a network reference. No automatic import of chat results. |
| Agent telemetry | `dist/site.js` subscribes to `boot()` → `TraceBus` `event` → `agent` and `remote_call` start/end spans. The strip tracks calls initiated in this workspace, not unrelated sessions on the independent board. Prompts, tool payloads and provider responses are not copied into the feed. |
| Connectors | `server.mjs#createHandler` → `auth.mjs#createAPI`: `GET /sync/status`, `GET /sync/Gmail`, `GET /sync/Slack`, `GET /sync/Calendar`, `POST /sync/disconnect/:id`. `GET /auth/:id` and `GET /auth/callback/:id` for OAuth-enabled providers. `connectors.mjs#sync` reads Gmail `/gmail/v1/users/me/messages` and message metadata, Slack `/api/conversations.history`, Google Calendar `/calendar/v3/calendars/primary/events`. Slack takes a token and channel, not a built-in OAuth callback. |

**Configured** indicates credentials, **Live** a successful fetch this session, not continuous account sync. Provider records still require review and acceptance. The activity log is in memory and resets on reload.
