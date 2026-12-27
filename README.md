# CampusRelay · Local edition

Open **Start CampusRelay.command** on macOS with Node 22 or newer. The independent board is included under docs/. No package install is needed for the app. The launcher verifies both manifests before opening the workspace. Stop with Control-C in the launcher window. Alternatively run `node server.mjs` from campusrelay and open http://127.0.0.1:8787. The independent opportunity board runs on http://127.0.0.1:8788. No public site is configured.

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

Run `npm test` and `sh rebuild.sh`. The dashboard starts empty. Load Demo Scenario explicitly adds labeled synthetic records. Check the UI at phone and desktop sizes, keyboard navigation, both OAuth permission outcomes, one authorized real fetch per provider, re-import of a changed record, an agent save approval and rejection, and a genuine peer request. Confirm exported calendar times on a second calendar. The local server is single-user. Never expose it to the internet. Hosting would need a separate multi-user architecture, HTTPS callbacks, managed secrets and a release review.

The project-level .codex/config.toml declares the shadcn MCP server. Loading it requires a trusted project and npm access. It is development tooling. The shipped interface uses custom CSS and JavaScript.

Apache-2.0. Cognizant AI Lab reference runtime, templates and builder licenses are included under dist/runtime and tools.

## Deployment

The main branch serves two independent origins. GitHub Pages publishes docs/ at https://heetwave16.github.io/campusrelay/. Vercel runs npm run build:vercel at the repo root and serves dist/ at https://campusrelay-alpha.vercel.app/. Rebuild locally with sh rebuild.sh before running npm start if you previously built for production. The local pair listens at 127.0.0.1 on ports 8787 and 8788. There is no npm install step.

No hosted tokens are needed. Ask agents → AI model settings offers Otari and visitor-owned keys including Google AI Studio. Keep personal keys out of Git, public build variables, chat, and URLs. The local optional inference proxy is for a trusted device. Do not turn it into a public relay without authentication, per-user limits and cost controls.

Smoke test in an empty browser profile. Open Ask agents, decline a board request, then allow a new one. Verify the peer manifest, network and search_board receipt in Developer. Exercise the four guardrails. Test loading the demo, resolving its 30-minute collision, undoing focus mode and exporting an accepted study session. Use the official conformance checker on both URLs with a test credential before judging.
