# CampusRelay demo rehearsal · 105 seconds

Record in English in your own voice. Use a fresh browser profile, hide browser chrome and notifications, and keep the recording silent apart from your narration. Use the released build after the public checks pass. The current dry run uses local planning and no model credential.

| Time | Browser action | Heet’s narration |
| --- | --- | --- |
| 0–12 s | Show the empty daily brief. Paste “Physics project due in 4 days at 4 pm, 3 hours”. | “I’m Heet. I’ve got a physics project, a lab that keeps moving, and one question. Can another website help fill my week without seeing my calendar?” |
| 12–30 s | Show Local planner, the editable 180 minutes and four sessions. Approve. | “I pasted one notice. CampusRelay found the deadline and split three hours into four study sessions. I can change the estimate. This first pass runs in my browser. Nothing gets saved until I approve.” |
| 30–53 s | Paste a synthetic lab overlapping exactly the first block. Show the changed time and three unchanged sessions. Approve. | “Now my lab takes the first slot. Watch this row. It tells me why the old time stopped working and where the session can go. Three other sessions stay put. One click saves the lab and the repair together.” |
| 53–65 s | Choose Undo last save. Show the restored time. | “If that message was wrong, I can undo the whole change. My original study time is back.” |
| 65–86 s | Choose Find a hackathon. Show the consent prompt and accept once. Frame only the filters and local availability. | “I have a gap. A different publisher runs this hackathon board. CampusRelay asks me first. It sends the category and language. My lab and my free time stay on my device.” |
| 86–105 s | Show the last check date and the proposed 45-minute slot. Review, approve and undo. Hide external titles and logos. | “The listing has a last-checked date. I still need to check the rules, so I’ll save forty-five minutes before the deadline. That saves a private study block. It doesn’t sign me up. And I can undo it.” |

Start the verified candidate in a fresh browser profile and open Daily brief. Use the public URL only after verifying its release. Keep Local Mode on and use synthetic examples. Check the board connection before recording. Live results vary. The demo automatically prepares the lab notice using the first saved block.

## Full narration

| Time | Screen and clicks | Say in your own voice | Judging criterion |
| --- | --- | --- | --- |
| 0:00–0:14 | Show an empty Daily brief. Click Load Demo Scenario. | “I’m Heet. A lab changes time and suddenly the study plan I made this morning is wrong. These seven synthetic notices show what that looks like in CampusRelay.” | Quality of the Idea |
| 0:14–0:31 | Point at the proposed lab report and math sessions. Click Approve 2 blocks. | “I haven’t dragged anything onto a calendar. My browser read the deadlines, checked private commitments and spaced out two study sessions. I can change my study hours, or approve the week in one click.” | Design |
| 0:31–0:52 | Click Try a lab change. Point to the conflicting time and the proposed replacement. | “Now the department announces a lab during my first study block. The new notice stays private. Before I approve it, I can see exactly which session would move.” | Technological Implementation |
| 0:52–1:09 | Show the crossed-out time, replacement, reason and unchanged exam. Click Approve & save privately and reload. | “The old time is crossed out. CampusRelay explains the clash and offers another gap before the deadline. The exam session hasn’t moved. I approve the lab and replacement together. My real class stays put.” | Design |
| 1:09–1:24 | Click Can’t make it on the revised block. Show the alternative. Choose Keep original time. | “If I know I’ll miss this slot, I can ask for the next one. If it ends unfinished, the open planner also checks automatically. Nothing gets written behind my back.” | Design |
| 1:24–1:40 | Click Export calendar. Show the download and open My plan. | “The revision keeps the same calendar event ID. I get a portable file. This is a local plan, so there’s no login and no outside service writing to my calendar.” | Technological Implementation |
| 1:40–2:00 | Opportunities, Scout Live GitHub Issues for My Free Gaps, Decline. Repeat and Allow once. Show available matches. | “I’d also like to contribute to open source. This opportunity board runs on a different website. I can say no. When I agree, the board gets public search filters. The time matching happens here on my device.” | Quality of the Idea |
| 2:00–2:15 | Stage 45m Sprint. Show the preview and decline. In Ask agents open Developer and locate search_board. | “Here’s a live issue that fits. I can stage it without signing up for anything. This receipt shows which action ran, and the board never needed my timetable.” | Technological Implementation |
| 2:15–2:30 | Show the public preflight CLI and return to the plan. | “A campus club could run its own opportunity board. We published the same checks we use for manifests, peer permissions and accidental credentials, so another builder can test theirs too.” | Potential Impact |

## Public submission edit

Keep the first 69 seconds. Cut the alternate-slot and export sections. Use 18 seconds for decline and approval, 12 for the issue and receipt, and 9 for the close. The last line can be “Other clubs can publish their own boards and reuse our open-source checker. The student’s calendar stays on their device.”

If the board returns no live issues, identify that result and retry later. Never present a test fixture as a live match. Avoid recording account setup. The local scheduler and the direct peer action work without an AI key. Describe model chat only if you test it separately.
