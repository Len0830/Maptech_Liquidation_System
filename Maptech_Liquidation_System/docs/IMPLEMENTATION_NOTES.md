# Implementation notes

## Source repairs
1. `workflow.py` used aliases `L` and `E` but referenced `Liquidation` directly in its annotation and query. Imports are now consistent.
2. Workflow now handles authenticated accounts that do not yet have an Employee profile with a clear permission error instead of an unhandled related-object exception.
3. `views.py` depended on a missing `accounts/serializers.py`; account serializers and URL routing are included.
4. `AuthContext.jsx` depended on a missing API client; `src/api/client.js` now supplies bearer token handling and access-token refresh.
5. `Layout.jsx` requires a consistent `user` payload; backend `user_payload()` returns role, full name, designation and department.

## Data integrity
The breakdown is calculated from the expense rows on the server. Never trust client-sent totals. Expense edits should remain limited to draft and returned records. Verify business rules and approval roles with Maptech before using production data.

## Follow-up build priorities
1. Implement Cash Advance request/department-head approval/disbursement screens and employee management.
2. Add a complete supporting-document library and malware/content scanning for uploads.
3. Compare browser print output with the supplied form on supported browsers and printers.
4. Expand object-level permission coverage, concurrency-safe reference allocation, and audit-log UI.
5. Confirm the final approval matrix and any production import spreadsheet formats with Maptech.
