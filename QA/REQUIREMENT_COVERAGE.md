# SmartRoster — Assessment Requirement Coverage Matrix

## Reference Baseline
Evaluated against the mapped DataStraw Tech Internship Assessment requirements in `SmartRoster_Knowledge_Pack/docs/01_REQUIREMENTS.md` (`R01`–`R12`) and `SmartRoster_Knowledge_Pack/docs/15_ASSESSMENT_COMPLIANCE.md` (`A01`–`A18`), plus Phases 1–11 of this QA assignment.
*(Note: The raw PDF binaries `AI_Internship Assessment.pdf` and `Smart Roster Management System Understanding & Open Questions.pdf` are not stored in the repository; the mapped requirements and compliance checklist in `SmartRoster_Knowledge_Pack/` serve as the documented baseline.)*

---

## Mandatory Assessment Requirements (`R01`–`R12` / `A01`–`A18`)

| Req ID | Compliance ID | Requirement Description | QA Test IDs | Local QA Status | Qualification / Gaps |
|---|---|---|---|---|---|
| **R01** | **A01, A02, A06, A18** | Central editable DB-backed employees (>=30), pods, pod leads, brands, processes, allocations | `QA-P1-01..06`, `QA-P2-01..09` | **PARTIAL PASS** | 32 employees, 4 pods/leads, CRUD works for Create/Read/Update & Holiday/Override delete; **gaps:** `BUG-01` (invalid date ranges return HTTP 503 `P2039`), `BUG-02` (Brand-Process Brand/Process edit returns 404), `QA-P2-06` (hard delete `NOT IMPLEMENTED` for core entities) |
| **R02** | **A03, A04, A05** | ~80/20 single/multi resource brands, shared processes, >1 staff demand, cross-brand assignments | `QA-P1-06`, `QA-P5-02`, `QA-P6-B..D`, `T01`, `T32` | **PASS** | Seed verified 20 single-primary (80%) & 5 multi-primary (20%), multi-process employees, `2/2` B21 Dec 15 override, and cross-brand primary/backup scheduling |
| **R03** | **A07, A08** | 365-day (`ALL_DAYS`), `EXCEPT_HOLIDAYS`, `EXCEPT_SUNDAYS_HOLIDAYS`, process rules, weekday/date overrides | `QA-P3-01..07` | **PASS** | Controlled Dec 2026 (only Dec 25 holiday) independently verified **31**, **30**, and **26** operating days + process-specific rules & overrides |
| **R04** | **A09** | Employee availability (weekly offs, preferred offs, leave, comp-off, employee holidays) distinct from client calendars | `QA-P4-01..07`, `QA-P3-07` | **PARTIAL PASS** | Engine & DB enforce all availability rules & cancellation cleanly; **gap:** `BUG-01` causes invalid availability ranges (`start >= end`) submitted via UI/API to return HTTP 503 instead of 422 |
| **R05** | **A10, A13** | Monthly generation for whole team across months (31/30/28/29 days), partial drafts & explicit impossible bounds | `QA-P5-01..07`, `QA-P6-G` | **PASS** | Independently verified 32-employee Dec 2026 (1,211 slots / 1,179 process-days), Nov 2026 (30d), Feb 2027 (28d), Feb 2028 (29d), and `PROVEN_INFEASIBLE` proofs |
| **R06** | **A11, A12** | Conflict detection: missing coverage, shortages, overlaps/incompatible shifts, off/leave clashes, cross-brand ripple | `QA-P6-A..L` | **PASS** | All 12 controlled scenarios (`A`–`L`) passed engine, validator, and independent QA oracle checks |
| **R07** | **A12, A13** | Mandatory constraints vs preferences; explain unresolved conflicts; never silently override leave/offs | `QA-P4-06..07`, `QA-P6-F..I` | **PASS** | Preferences emit `WARNING`; leaves, fixed offs, and weekly targets remain hard and never silently overridden |
| **R08** | **A14** | Five roster views: Company, Pod (under lead), Brand, Process, Employee | `QA-P7-01..04` | **PASS (minor P3 UI typo)** | All 5 views consistent, accurate filtering and empty states; minor P3 typo `"All processs"` (`BUG-07`) |
| **R09** | **A15** | Manual roster and assignment edits validated via shared engine and persisted | `QA-P8-01..07` | **PARTIAL PASS** | `OFF_SWAP`, `ASSIGN_BACKUP`, `REMOVE_ASSIGNMENT` (with primary release reason), `UNLOCK`, and `AVAILABILITY` pass; standalone single-day `WORKING ↔ WEEKLY_OFF` toggle is `NOT IMPLEMENTED` (`QA-P8-01`) |
| **R10** | **A16, A17** | Post-generation leave/rule change impact preview, sole & multi-resource revalidation, safe backup resolution | `QA-P10-01`, `QA-P6-D/L`, `T13`, `T17`, `T33`, `EA-03` | **PASS** | Previews show before/after deficits, cross-brand gaps, combined backup checks, immutable published baseline vs live view |
| **R11** | **A18** | Realistic configurable sample data, documented assumptions, extensible without code edits | `QA-P1-06`, `QA-P2-01..07` | **PASS** | Verified realistic 32/25/4 seed, dynamic additions in UI/DB, documented limitations in `README.md` and `APPROACH.md` |
| **R12** | **T30** | Public deployed URL, accessible GitHub repo, setup/env, README 8 answers, approach note, 3–5 min video, LinkedIn, email | `QA-P12-01` | **BLOCKED (Hosted/External)** | Local `README.md` (8 answers), `.env.example`, `APPROACH.md`, and repo branches are ready; public Neon/Vercel URL, production smoke, video, and candidate links are **not** executed/verified here |

---

## Optional Enhancements (Assessment §6)

| Optional Feature | QA Test ID | Status | Actual Implementation Detail |
|---|---|---|---|
| Fair weekly-off distribution | `QA-P9-01` | **PASS (Basic)** | Deterministic `priorOffCount` tie-breaker rotates flexible off weekdays across weeks (`src/engine/offs.ts`) |
| Preference-based scheduling | `QA-P9-02` | **PASS** | `preferredOffWeekdays` honored when feasible; `PREFERENCE_VIOLATION` warning when overridden by mandatory coverage |
| Automatic unattended regeneration | `QA-P9-03` | **NOT IMPLEMENTED** | Live view revalidates automatically; new draft creation requires explicit manager action (`Generate revision` or `Preview a change`) |
| Backup employee recommendations & eligibility | `QA-P9-04` | **PASS** | Ranks authorized, working, capacity/shift-compatible backups with reasons & blocked candidate summary; validates combined selection |
| Cross-brand impact of backup allocations | `QA-P9-05` | **PASS** | Combined daily workload and cross-brand primary preservation verified in engine, DB, and browser |
| CSV / Excel / Google Sheets export | `QA-P9-06` | **NOT IMPLEMENTED** | No export button or CSV/file endpoint exists in UI or API |
| AI-generated conflict explanations | `QA-P9-07` | **NOT IMPLEMENTED** | Zero LLM/AI dependencies; deterministic conflict explanations operate reliably offline |
| Dynamic new brands / pods / processes | `QA-P2-01..03` | **PASS** | Implemented and tested via Team & Clients master data UI |
