# CampusRelay | A private timetable meets a public opportunity board

[Open the workspace](https://campusrelay-alpha.vercel.app/) · [Visit the independent board](https://heetwave16.github.io/campusrelay/) · [Source](https://github.com/heetwave16/campusrelay)

## Devpost description

A design critique ends at 11:30. A lab checkoff starts at 11. A first-time contributor wants to work on a public issue this week, but their calendar also contains a private advising appointment. Which parts of that schedule does a public directory need to see? None.

CampusRelay turns dated notices into a week of private study sessions. When a lab takes the time reserved for a report, the browser proposes another gap before the deadline. The student sees the old time, the replacement and the reason. The rest of the week stays put. With permission, an independent site finds public issues. The browser matches those issues to free time and helps recover missed sprints.

During the challenge we extended the open browser runtime with student-specific actions, a separate public board, local scheduling and recovery, live tab updates and a reusable release verifier.

### Technological Implementation

Two HTTPS origins publish separate JSON networks, browser runtimes and action bridges. A campus coordinator routes questions to four specialists. The board has its own guide and search agent. The no-key search uses the board’s read-only action directly. A model-driven handoff produces the same structured receipt. One approval covers one search, and only returned issue records become candidates for a sprint. Chat uses a visitor-selected provider. Agent writes require confirmation. Developer mode shows consent, action receipts and which context fields stayed behind.

### Design

The first screen starts empty. One click adds seven labeled synthetic notices. The student can approve an entire week, try a lab change at an existing study time, inspect the proposed repair and export an iCalendar file. Declining a board request returns the student to the same workspace.

### Potential Impact

In our synthetic schedule, a 45-minute lab displaced one of two study sessions. The planner moved that session before its deadline, preserved the second and retained both across reload. This demonstrates the workflow. Measuring missed deadlines or time saved requires a student pilot. A campus club could publish its own board while students keep their schedules local. Other teams can reuse our [Node preflight CLI](https://github.com/heetwave16/campusrelay/blob/main/tools/preflight.mjs) to catch broken tool references, broad caller policies and common credential patterns before publishing.

### Quality of the Idea

The private appointment still matters. It takes time off the table even though its title never needs to leave the browser. Separating public discovery from private scheduling lets an independent site help without receiving the student's calendar.

## Mozilla Otari feedback

During integration, a provider URL ending in `/v1` looked valid, but Otari’s hosted US gateway needed `/api/v1`, so we added automatic correction before model discovery. A copyable regional base URL alongside a tool-calling badge in the model picker would make setup easier to verify.

## Recording options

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
