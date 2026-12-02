# UI specification — lean operational control plane

Use reusable responsive roster matrix (sticky row labels and date header, horizontal scroll, keyboard-accessible cells) rather than five unrelated calendars. CSS grid/table, not drag-and-drop. Clear status labels and symbols in addition to color; full date and details on click. Simple, accessible loading/error/empty states. Avoid decorative metrics that imply valid coverage.

| Screen | Required behavior |
|---|---|
| Dashboard | Month selector, generate/open roster, current draft/published/live status, coverage metrics defined in 06, actionable conflicts and demo reset |
| Roster | Company/pod/brand/process/employee views, month, filters, legend, publish, edit, conflict panel, preview change |
| Employees & pods | Create/edit/deactivate staff/pods/leads; capacity, dates, fixed/preferred offs, employee holiday policy, availability events; lead filter |
| Brands & processes | Create/edit/deactivate brand/process/brand-process, calendars/minimums, weekday/date override, primary/backup assignments including cost and optional shift info |
| Settings | Editable holiday calendar, incompatibility groups if used, demo reset; simple role-view selector optional |

Company rows employee, pod view filters/groups employees under lead, employee view individual full planned/effective statuses and duties. Brand view groups brand-process rows with daily valid/required staffing and who assigned. Process view groups process across brands with daily coverage by brand (no aggregate hiding gaps). Cells: W, WO, L, CO, H, NW, idle W; display overlapping events and planned off (e.g. WO + L). Coverage cells show actual/min and gap size, closed N/A, zero-min operating distinct. Clicking reveals assignments, capacity, windows, authorization, conflicts and edit controls. Do not show unauthorized work as valid.

## Manual edit / impact drawer
Select employee/date and action (leave, off move, assignment, availability/requirement change); show before/after, newly affected brand/process/date, persistent and resolved conflicts, counts, top safe backups with reasons and blocked-candidate explanations. Buttons Preview, Record change, Apply change + selected backups, Cancel, Publish revision when eligible. Disable commit on stale preview; refresh. Allow recording leave with gaps and explicit warning. Existing errors visible, not removed from display by diff. No hardcoded outcomes. For P0 fallback use server-rendered preview/details with same validation rather than polished client drawer.

## Demo narrative
Generate healthy sample → show all calendars and coverage → publish if valid → choose a cross-brand availability change → preview impact → apply authorized combined plan → compare unchanged published baseline and current revision → switch to insufficient scenario and show proof/partial draft. Include multi-resource absence example. See deployment script; user-facing documentation should use only actual verified data. Avoid UI-only role selector implying auth. Public demo workspace reset restores only that visitor's data.
