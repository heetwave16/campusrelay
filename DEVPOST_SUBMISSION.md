# CampusRelay | A private timetable meets a public opportunity board

[Open the workspace](https://campusrelay-alpha.vercel.app/) · [Visit the independent board](https://heetwave16.github.io/campusrelay/) · [Source](https://github.com/heetwave16/campusrelay)

## Devpost description

A design critique ends at 11:30. A lab checkoff starts at 11. A first-time contributor wants to work on a public issue this week, but their calendar also contains a private advising appointment. Which parts of that schedule does a public directory need to see? None.

CampusRelay brings student notices into a browser workspace. It finds the clash, lets the student choose a new time and proposes a 45-minute study block. With permission, an independent board finds public GitHub issues. CampusRelay matches the results to free time on the student's device.

### Technological Implementation

Two HTTPS origins publish separate JSON networks, browser runtimes and action bridges. A campus coordinator routes questions to four specialists. The board has its own guide and search agent. The no-key search uses the board’s read-only action directly. Chat uses a visitor-selected provider. Agent writes require confirmation. Developer mode shows consent, action receipts and which context fields stayed behind.

### Design

The first screen starts empty. One click adds seven labeled synthetic notices. The student can inspect the exact overlap, review a suggested block, undo a change in focus and export an iCalendar file. Declining a board request returns the student to the same workspace.

### Potential Impact

Students can try a real planning decision without giving a campus account to an external directory. A campus club could publish its own board while students keep their schedules local. Other teams can reuse our [Node preflight CLI](https://github.com/heetwave16/campusrelay/blob/main/tools/preflight.mjs) to catch broken tool references, broad caller policies and common credential patterns before publishing.

### Quality of the Idea

The private appointment still matters. It takes time off the table even though its title never needs to leave the browser. Separating public discovery from private scheduling lets an independent site help without receiving the student's calendar.

## Mozilla Otari feedback

During integration, a provider URL ending in `/v1` looked valid, but Otari’s hosted US gateway needed `/api/v1`, so we added automatic correction before model discovery. A copyable regional base URL alongside a tool-calling badge in the model picker would make setup easier to verify.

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

- Verify both links after merge. Attach [CampusRelay-Planner.jpg](submission/CampusRelay-Planner.jpg), captured from the running synthetic scenario.
- Upload the human-narrated video publicly to YouTube, under two minutes. Use only material you have permission to show.
- If claiming Otari usage, test with your own account, include the matching email privately in Devpost and confirm the feedback matches your experience. Never record a key.
