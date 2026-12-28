# CampusRelay product audit

## Decision on December 28, 2026

The public site at the start of this review (ac88dc4) was technically demonstrable. The full entry still needs the entrant’s public video and Devpost form. A passing checker cannot predict placement. The biggest gap was the work left to the student after their schedule changed.

I ran the published workspace, opened two tabs, loaded the labeled scenario and accepted a block. One tab had the block. The other showed a reload warning. The old suggestion selected the first gap today or tomorrow. It had no link back to a deadline and no missed-session recovery. The prior test suite passed 71 tests despite those gaps.

The language breakdown overstates the amount of UI. Of 4,183,677 tracked JavaScript bytes at that revision, 3,147,942 were two copies of the generated browser runner. The smaller application modules hold scheduling, parsing, privacy boundaries, storage and connector logic. Serving both origins independently requires a runtime on each.

## Feature evidence

“Working” means exercised in the stated environment. “Partial” identifies a missing capability or an unverified dependency. “Synthetic” identifies a fixture. An API adapter passing a fixture does not prove the account can connect.

| Feature | At audit | Current evidence and limits |
| --- | --- | --- |
| Landing, deep links, mobile navigation | Partial | Workspace refresh isolated the landing page. Fixed the summary links that could return to the tour. Phone viewport tested in Chromium. |
| Empty profile and demo | Working / synthetic | No user records on first load. Seven labeled records use relative dates. Demo events and student details are invented. |
| Quick capture and Inbox | Working locally | Paste, ICS, EML and JSON parsing, review, private save and search. Extraction is heuristic. Verify dates, time zones and recurring events. |
| Courses, interests, resources | Working locally | Tag grouping, selectable courses, preference edits, stored links and local ranking. No institutional catalog lookup. |
| Clash detection, suggested block, ICS | Working locally | Exact 30-minute overlap in demo. Changes affect the local copy. Downloading an ICS file does not update a calendar account. |
| Weekly planning and recovery | Missing | New local planner drafts a seven-day schedule, reacts to moved deadlines, clashes and elapsed unfinished blocks. An approval saves changes. No action while the browser is closed. |
| Focus modes and timers | Working locally | Focus mode, undo, countdown, pause and completion run in the tab. Timer progress is transient. Accepted blocks persist. |
| Saved state | Partial | New same-origin storage events refresh other tabs. Stale or unsaved changes are guarded. No cloud account, encryption at rest or multi-device sync. |
| Coordinator, four specialists and 15 actions | Partial | Registration, schemas, execution, consent and rejection tested. The timetable action now derives a shared-only week. Real model planning quality still needs an authenticated test. |
| Model settings and deep triage | Partial | Browser fixtures exercise discovery, Gemini ID correction, switching, Stop, access denial and Otari 402 recovery. No successful authenticated inference during this audit. |
| Opportunity Board | Working live | Two distinct sites, read consent, manifest and network resolution, live unassigned GitHub issues, local matching, saved link and receipt. Results and rate limits vary. Browser CI uses fixture issues for repeatability. |
| Gmail, Calendar, Classroom, Drive, Slack, Outlook, Outlook Calendar | Partial | File import and connector tests use sample records or simulated APIs. Live pulls depend on account scopes, tokens and provider CORS. Loopback OAuth is optional. No continuous account sync. |
| Custom MCP | Partial | Client and consent UI exist. No independent authenticated MCP deployment was verified. |
| Privacy and developer tools | Working within scope | The board receives public search filters. Agent writes need approval. SHA-256 chaining detects alterations in the session log. It does not prove identity or provide an external audit service. |
| Static deployment and reusable verifier | Working | Static dist and docs builds, closed peer lists, public metadata, two browser origins and a standalone Node preflight. Pattern scanning cannot certify the absence of every possible secret. |

## Challenge fit

[Overview](https://cognizant-agenticweb.devpost.com/) · [Rules](https://cognizant-agenticweb.devpost.com/rules) · [Resources](https://cognizant-agenticweb.devpost.com/resources)

The published competition has a common open-agentic-website requirement. Website, discovery/trust tooling and reusable components are idea directions. There is no separate student or provider prize track listed. The main cash prizes are $5,000, $3,000 and $2,000, with $1,500, $750 and $500 of Otari credits respectively. The employee-only award includes $250 of Otari credit. Sponsors also list merchandise and promotion.

Stage 1 is a conformance gate. Stage 2 weights these four criteria equally.

| Criterion | What to demonstrate | Remaining weakness |
| --- | --- | --- |
| Technological Implementation | Open a second tab. Add a conflicting lab. Show the automatic repair, the peer consent decision and the action receipt. | Scripted model responses cannot establish inference quality. |
| Design | Start empty. Paste one deadline. Approve the proposed schedule and inspect the revised time. | There are still many secondary tools. Keep the recording on the primary flow. |
| Potential Impact | Students keep private meetings off public boards. Share the verifier and its tests. | No measured student adoption or time savings yet. Do not claim either. |
| Quality of the Idea | The independent site finds a contribution. The private timetable determines when it fits and repairs it later. | A generic list of tasks would hide the distinctive cross-site interaction. |

Submit before January 11, 2027 at 16:00 UTC (21:30 IST). Confirm eligibility, rights to materials and registration. Keep the public site free to test through judging. Disclose any substantial changes made during the event if the project existed earlier. Supply the public URL, English description, screenshot and a public YouTube browser demo narrated by the entrant. Use the short cut in the recording guide. For Otari usage, provide the matching account email privately on Devpost and verified feedback. Neither a key nor an email belongs in this repository.
