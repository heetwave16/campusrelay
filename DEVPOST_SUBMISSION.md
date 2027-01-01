# CampusRelay | A study week that adjusts when a class moves

**Draft for review.** Verify the [release checklist](GO_NO_GO.md) before publishing. The links below point to the existing public sites. Verify the startup and import fixes on the public build before filming.

## The problem

A three-hour project lands in the class chat. You find four gaps for it. Then the lab moves. As a first-year student, I wanted to fix that one collision without sharing my whole timetable with every website that offers something useful.

## What a student does

Paste a notice and check the deadline and estimated work. CampusRelay drafts study sessions around saved commitments. If the date is unclear, you can correct it before saving. When a new class interrupts a session, you see the old time, the proposed replacement, why it moved and how many sessions stayed put. Approve the changes together or discard them. Undo is available for the last change in the current session.

Have a spare 45 minutes? With permission, [Deadline Desk](https://deadline-desk-agent.pages.dev/) can return public hackathons. CampusRelay checks the listing age and your availability locally. A student can reserve a slot to check the organizer’s rules before the closing day. The student decides whether to enter.

Two HTTPS origins publish separate JSON networks, browser runtimes and action bridges. A campus coordinator routes questions to four specialists. The board has its own guide and search agent. The no-key search uses the board’s read-only action directly. A model-driven handoff produces the same structured receipt. One approval covers one search, and only returned issue records become candidates for a sprint. Chat uses a visitor-selected provider. Agent writes require confirmation. Developer mode shows consent, action receipts and which context fields stayed behind.

## How the sites cooperate

The first screen starts empty. One click adds seven labeled synthetic notices. The student can approve an entire week, try a lab change at an existing study time, inspect the proposed repair and export an iCalendar file. Declining a board request returns the student to the same workspace.

Deadline Desk is independently published. After consent, CampusRelay checks its manifest, verifies the read-only `find_calls` action and requests English-language hackathons. The peer sees only the two search filters and normal connection information. The workspace ignores paid, expired and unsupported links. It labels stale data and keeps the calendar local.

In our synthetic schedule, a 45-minute lab displaced one of two study sessions. The planner moved that session before its deadline, preserved the second and retained both across reload. This demonstrates the workflow. Measuring missed deadlines or time saved requires a student pilot. A campus club could publish its own board while students keep their schedules local. Other teams can reuse our [Node preflight CLI](https://github.com/heetwave16/campusrelay/blob/main/tools/preflight.mjs) to catch broken tool references, broad caller policies and common credential patterns before publishing.

The default notice planner uses local rules. The optional model path asks for approval before sending a previewed academic notice. It requests source quotes, effort, priorities and study steps. Code checks the evidence, dates, available time and final approval. The notice tools cannot save records or contact the board. The model does not receive the stored calendar through this path. Separate agent chat can receive messages and explicitly shared records. The browser stores local data without encryption.

## What changed and what others can reuse

During the challenge I expanded a one-block planner into a workload review, change matching, clash repair and undo flow. The [standalone preflight checker](https://github.com/heetwave16/campusrelay/blob/feature/notice-recovery/tools/preflight.mjs) lets other builders check action references, peer restrictions and common credential mistakes. The [synthetic notice suite](https://github.com/heetwave16/campusrelay/blob/feature/notice-recovery/tests/notices.mjs) includes ambiguous dates, junk and attempted instructions.

## Evidence and limits

- **FIXTURE** — One three-hour notice produced four 45-minute sessions. A lab displaced one. The other three kept their times and the student could undo the change.
- **FIXTURE** — The local browser flow and scripted model tests passed with synthetic notices. English phrasing and renamed assignments can still require manual correction.
- **LIVE** — A local Chromium session contacted Deadline Desk directly. Two public listings passed local filtering. Both showed freshness warnings. Availability can change.
- **LIVE** — Gemini passed 53 of 54 synthetic notice trials, including ten recovered by retry. In one trial the model timed out twice and the local planner produced a verified draft. These results measure notice handling only.
- **NOT RUN** — Live model evaluation of the full agent network, independent club deployment and measured student outcomes. No adoption or time-saving figures are claimed.

Use the [108-second submission cut](DEMO_SCRIPT.md) to show automatic recovery and cross-site discovery. The full 150-second walkthrough is for a longer product demo.

## 90-second recording guide

Use a fresh profile and record your own browser and voice. Keep the credentials panel closed. Rehearse the live search before recording.

| Time | Clicks | Say |
| --- | --- | --- |
| 0–12 s | Open workspace → Load Demo Scenario | “I’m Heet. My timetable, deadlines and club opportunities come from different places. Here are seven synthetic notices that show what happens when two of them disagree.” |
| 12–26 s | My plan → Review options → Move to next free slot | “Studio runs until eleven thirty, but the lab starts at eleven. CampusRelay finds the thirty-minute overlap. I choose which meeting to move, and the conflict clears.” |
| 26–41 s | Daily brief → Exam Crunch → Undo → Review block → Accept and export | “I can bring deadlines forward, undo that view, then check this forty-five-minute gap. I approve the block and download a calendar file. My private appointments still count as busy time.” |
| 41–54 s | Ask agents → Python → Find first issues → Decline | “Now I want a first open-source issue. The board is a separate website. I can see the request before it leaves. If I decline, nothing goes to that board.” |
| 54–70 s | Find first issues → Allow once → show issue links and suggested times | “This time I’ll allow one search. The board gets a language and label. My browser compares the results with my schedule. I can do this without a model key.” |
| 70–84 s | Developer → show the peer files and search_board receipt → Verify receipts | “Here’s the network the browser loaded, the action it ran, and the context it withheld. These receipts make the decision inspectable.” |
| 84–90 s | Show the preflight CLI in the repository | “We also shared our checks so another campus can publish its own board.” |

## Before submitting

- Verify both links after merge. Attach [Lab-change.png](submission/Lab-change.png), captured from the running synthetic scenario.
- Upload the human-narrated video publicly to YouTube, under two minutes. Use only material you have permission to show.
- If claiming Otari usage, test with your own account, include the matching email privately in Devpost and confirm the feedback matches your experience. Never record a key.
