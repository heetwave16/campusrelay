# CampusRelay | A study week that adjusts when a class moves

**Draft for review.** Verify the [release checklist](GO_NO_GO.md) before publishing. The links below point to the existing public sites. Verify the startup and import fixes on the public build before filming.

## The problem

A three-hour project lands in the class chat. You find four gaps for it. Then the lab moves. As a first-year student, I wanted to fix that one collision without sharing my whole timetable with every website that offers something useful.

## What a student does

Paste a notice and check the deadline and estimated work. CampusRelay drafts study sessions around saved commitments. If the date is unclear, you can correct it before saving. When a new class interrupts a session, you see the old time, the proposed replacement, why it moved and how many sessions stayed put. Approve the changes together or discard them. Undo is available for the last change in the current session.

Have a spare 45 minutes? With permission, [Deadline Desk](https://deadline-desk-agent.pages.dev/) can return public hackathons. CampusRelay checks the listing age and your availability locally. A student can reserve a slot to check the organizer’s rules before the closing day. The student decides whether to enter.

For open source, allow a single search on our [Opportunity Board](https://heetwave16.github.io/campusrelay/). It can suggest an open public issue to investigate. The [workspace](https://campusrelay-alpha.vercel.app/) finds the time locally. Starting a session makes no claim on the issue.

## How the sites cooperate

The workspace and my Opportunity Board publish a manifest, a network description and a browser runtime following the [Open Agentic Web MVP profile](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md). The workspace resolves the board through a declared link and a closed list of allowed origins. After approval it calls the board’s read-only search_board action across origins. The direct search sends a language and issue label. The board queries the public issue index. The workspace ranks results and checks the calendar locally. I maintain both sites.

Deadline Desk is independently published. After consent, CampusRelay checks its manifest, verifies the read-only `find_calls` action and requests English-language hackathons. The peer sees only the two search filters and normal connection information. The workspace ignores paid, expired and unsupported links. It labels stale data and keeps the calendar local.

## Judgment and privacy

The default notice planner uses local rules. The optional model path asks for approval before sending a previewed academic notice. It requests source quotes, effort, priorities and study steps. Code checks the evidence, dates, available time and final approval. The notice tools cannot save records or contact the board. The model does not receive the stored calendar through this path. Separate agent chat can receive messages and explicitly shared records. The browser stores local data without encryption.

## What changed and what others can reuse

During the challenge I expanded a one-block planner into a workload review, change matching, clash repair and undo flow. The [standalone preflight checker](https://github.com/heetwave16/campusrelay/blob/feature/notice-recovery/tools/preflight.mjs) lets other builders check action references, peer restrictions and common credential mistakes. The [synthetic notice suite](https://github.com/heetwave16/campusrelay/blob/feature/notice-recovery/tests/notices.mjs) includes ambiguous dates, junk and attempted instructions.

## Evidence and limits

- **FIXTURE** — One three-hour notice produced four 45-minute sessions. A lab displaced one. The other three kept their times and the student could undo the change.
- **FIXTURE** — The local browser flow and scripted model tests passed with synthetic notices. English phrasing and renamed assignments can still require manual correction.
- **LIVE** — A local Chromium session contacted Deadline Desk directly. Two public listings passed local filtering. Both showed freshness warnings. Availability can change.
- **LIVE** — Gemini passed 53 of 54 synthetic notice trials, including ten recovered by retry. In one trial the model timed out twice and the local planner produced a verified draft. These results measure notice handling only.
- **NOT RUN** — Live model evaluation of the full agent network, independent club deployment and measured student outcomes. No adoption or time-saving figures are claimed.

[Notice review](submission/Notice-review.png) · [Clash repair](submission/Clash-repair.png)
