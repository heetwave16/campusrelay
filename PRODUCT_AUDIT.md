# CampusRelay feature audit · 30 December 2026

The strongest demo is one three-hour project interrupted by a lab. The student can see the one session that moves, the three that stay, the private information boundary and a reversible decision. The central risk is whether the model adds useful judgment. See [current evidence](RELEASE_REPORT.md).

| Feature | Verdict | Evidence and limits |
| --- | --- | --- |
| First action, paste, review | Working | FIXTURE · Empty browser profile, desktop and phone widths. A draft precedes storage. |
| Messy input and uncertainty | Partial | FIXTURE · Initially picked Friday from two possible dates and silently defaulted an invalid clock. Both cases now require answers. English parsing remains heuristic. |
| Existing tasks | Partial | FIXTURE · Explicit changes with one matching normalized title update in place. Same-title date changes without a clear instruction require a choice. Renamed tasks can escape matching. |
| Effort and memory | Working | FIXTURE · Explicit duration, editable heuristic and opt-in category estimate. Sessions round up to 45 minutes. |
| Gemini judgment | Partial | FIXTURE · Consent, two tool calls, evidence checks and failure handling run. LIVE · 53/54 Gemini notice trials passed, one verified fallback. Qualitative judgment and total cost remain unverified. |
| Private planning and repair | Working | FIXTURE · A private clash or urgent worksheet moved one of four sessions in regression tests. The planner tries a wider rearrangement when a narrow one fails. It cannot guarantee a globally minimal solution. |
| Approval and undo | Working | FIXTURE · One approval per proposed change set. Decline does nothing. The last undo expires after a new edit or reload. A separate board search requires separate consent. |
| Data boundary | Partial | FIXTURE · Saved calendar details absent in inspected model and peer requests. A mixed appointment paste previously passed through. The notice UI now blocks detected mixed content and previews outbound text. Review personal details in free text. The filter cannot recognize every private phrase. |
| Two-origin public lookup | Working | LIVE · The team's board retrieved public issues with a Node transport adapter in the local browser test. No independent club is involved. |
| Independent search | Working | LIVE · Deadline Desk returned two matching public listings in Chromium after consent. Both carried freshness warnings. FIXTURE · Local calendar, save and undo. |
| Club publication | Partial | NOT RUN · No starter kit or independent college club deployment. Keep out of the demo. |
| Demo data | Fake | FIXTURE · The optional scenario contains seven invented records. Scripted model replies and sample issues are test data. |
| Inbox, imports and export | Working | FIXTURE · Review and local save, calendar downloads, re-import checks. Calendar export does not synchronize a remote account. |
| Account and MCP integrations | Partial | LIVE · Anonymous GitHub review returned 58 records. FIXTURE · All eight export formats imported privately and skipped repeat imports at both widths. NOT RUN · Authenticated account pulls and independent MCP deployment. |
| Agent network and receipts | Partial | FIXTURE · Scripted checker and registered tools work. NOT RUN · Authenticated general chat. Session receipts are local, without independent attestation. |
| Focus, timer and study controls | Partial | FIXTURE · Focus switching, undo, completion and export exercised. NOT RUN · Long timer reliability with suspended tabs. |
| Persistence and availability | Partial | FIXTURE · Two-tab refresh and blocked-storage warnings work. Data is browser-local and unencrypted. No cold-start offline or background execution claim. |
| Public release | Partial | LIVE · Public planning, a deadline move and GitHub search worked. The current main branch includes independent search. NOT RUN · Public promotion of the new startup and source fixes. |
