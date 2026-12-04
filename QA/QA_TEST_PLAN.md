# SmartRoster — Comprehensive QA Test Plan

## 1. Objective & Scope
Independently audit and test the SmartRoster Management System running locally against the DataStraw internship assessment requirements (traceability `R01`–`R12` and acceptance checklist `A01`–`A18` in `SmartRoster_Knowledge_Pack/docs/01_REQUIREMENTS.md` and `15_ASSESSMENT_COMPLIANCE.md`, plus the explicit operational requirements across Phases 1–11).

**Core Testing Principles:**
- **No Trust by Inspection:** Never assume a feature works because code or UI controls exist; verify actual runtime behavior in PostgreSQL, API, pure engine, and Google Chrome.
- **No Business Logic Changes:** Application code (`src/`, `prisma/`), existing tests, and primary sample databases (`smartroster`) remain unmodified during the initial QA phase.
- **Database Isolation & Secret Hygiene:** All QA tests execute against dedicated, newly migrated local loopback databases (`smartroster_test_qa` and `smartroster_browser_qa`) and isolated Next.js server ports (`3108` / `3109`), leaving the existing `smartroster` database untouched. No credentials, `.env` contents, or secrets are logged or exposed.
- **Independent Verification Oracle:** Scheduling outputs are verified using a standalone QA oracle (`QA/tests/qa-independent-oracle.ts`) that calculates operating calendars, effective working days, weekly-off targets, max consecutive work streaks, daily workload totals, exclusive shift overlaps, incompatible groups, and distinct valid headcount per brand–process–date independently of `src/engine/validator.ts`.
- **Factual Classification:** Unimplemented features are marked `NOT IMPLEMENTED`; unexecuted checks are marked `BLOCKED`; failures are classified `P0`–`P3`.

## 2. Reference Sources & Limitations
- **Available in Repository:** `README.md`, `APPROACH.md`, `prisma/schema.prisma`, `src/**`, `tests/**`, `docs/16_*`–`docs/20_*`, and `SmartRoster_Knowledge_Pack/docs/*` (`00`–`15`).
- **Not Present in Repository:** The raw PDF binaries (`AI_Internship Assessment.pdf` and `Smart Roster Management System Understanding & Open Questions.pdf`) are omitted from the repository (documented in `SmartRoster_Knowledge_Pack/docs/15_ASSESSMENT_COMPLIANCE.md`). Requirement mapping in `01_REQUIREMENTS.md` and `15_ASSESSMENT_COMPLIANCE.md` is used alongside the explicit Phases 1–11 criteria in the QA prompt.

## 3. Isolated Test Environment
- **Runtime:** Node `24.23.0`, npm `10.8.2`, Next.js `16.5.0` production build (`npm run build` + `npm run start`), PostgreSQL `14`, Google Chrome (`BROWSER_CHANNEL=chrome`), Vitest `4.1.12`, Playwright `1.65.2`.
- **Isolated DBs:**
  - `smartroster_test_qa`: Unit, engine-oracle, API, and PostgreSQL integration tests.
  - `smartroster_browser_qa`: Playwright Chrome E2E, server startup/restart persistence, and full 20-step Operations Manager workflow.
- **Reference/Existing Gates to Replay:** `npm run typecheck`, `npm run lint -- --max-warnings 0`, `npm test`, `npm run test:integration`, `npm run test:e2e`, `npm run benchmark`, `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py`.

---

## 4. Test Matrix by Phase

### Phase 1: Environment, Persistence & Seed Data (`QA-P1-*`)
| ID | Scenario | Verification Method |
|---|---|---|
| QA-P1-01 | Clean production build & local server startup on isolated port/DB | Build + start `next start` on `127.0.0.1:3108`, verify HTTP 200 & bootstrap cookie |
| QA-P1-02 | Database connectivity & migration status on isolated DBs | `prisma migrate status`, live read/write health check |
| QA-P1-03 | Application navigation across Roster, Team, Clients, Settings | Chrome browser navigation + zero console/page/HTTP errors |
| QA-P1-04 | Data persistence across browser refresh AND full server restart | Create records + generate roster -> reload -> kill & restart server -> reload & verify DB state |
| QA-P1-05 | Existing seed data structural compliance | Verify >=30 employees (32), ~80/20 brand mix (20 single / 5 multi), 4 pods & leads, 4 processes, 41 responsibilities, shared processes, cross-brand allocations |

### Phase 2: Master Data Management (`QA-P2-*`)
| ID | Entity / Rule | Test Cases |
|---|---|---|
| QA-P2-01 | Employees CRUD | Create, Read, Update via UI & API; test DELETE availability (`NOT IMPLEMENTED` vs `employmentTo` end-dating) |
| QA-P2-02 | Pods & Pod Leads CRUD | Create pod, assign/change lead, reject cross-pod lead, reject deactivating pod with active employees, check DELETE availability |
| QA-P2-03 | Brands CRUD | Create, Read, Update (`ALL_DAYS`, `EXCEPT_HOLIDAYS`, `EXCEPT_SUNDAYS_HOLIDAYS`, `openWeekdays`, `weekdayMinimums`), check DELETE availability |
| QA-P2-04 | Processes & Brand-Processes CRUD | Create, Read, Update, deactivate process, edit brand-process brand/process field bug probe, check DELETE availability |
| QA-P2-05 | Resource Allocations CRUD & Relationships | Multi-process per employee, multi-employee per process, cross-brand primary/backup, end-dating (`validTo`), check DELETE availability |
| QA-P2-06 | Duplicate Allocations & Invalid/Empty Inputs | Overlapping duplicate allocation rejection, non-overlapping allowed, empty/missing required fields, invalid ranges/costs/capacities/weekdays/times |
| QA-P2-07 | Deleting Entities with Dependent Records & Relationship Consistency | Attempt removal of Holidays & Date Overrides (supported) vs Employees/Pods/Brands/Processes/Allocations (`NOT IMPLEMENTED`), test orphan prevention (`P2003` / service checks) |

### Phase 3: Client-Specific Working Rules (`QA-P3-*`)
Controlled December 2026 dataset with **only** `2026-12-25` as configured public holiday:
| ID | Scenario | Expected Result |
|---|---|---|
| QA-P3-01 | `ALL_DAYS` (365-day operations) in Dec 2026 | **31** operating days |
| QA-P3-02 | `EXCEPT_HOLIDAYS` in Dec 2026 (Dec 25 holiday) | **30** operating days (Dec 25 closed) |
| QA-P3-03 | `EXCEPT_SUNDAYS_HOLIDAYS` in Dec 2026 (4 Sundays + Dec 25) | **26** operating days |
| QA-P3-04 | Process-specific operating rules within the same brand | Brand CS vs ACC vs NDR resolve independent modes/openWeekdays/minimums |
| QA-P3-05 | Minimum staffing & day-specific minimum staffing | Recurring `minimum`, `weekdayMinimums`, and `CoverageOverride` precedence |
| QA-P3-06 | Post-generation operating rule changes | Live view & change preview reflect new demand immediately; published snapshot remains immutable |
| QA-P3-07 | Separation of employee availability and client calendars | Client closed day ≠ employee leave/off (`W` idle); employee holiday/leave ≠ client closed |

### Phase 4: Employee Availability (`QA-P4-*`)
| ID | Scenario | Expected Result |
|---|---|---|
| QA-P4-01 | Fixed & flexible weekly offs & preferred off weekdays | Fixed offs immutable; preferred offs respected unless coverage demands otherwise |
| QA-P4-02 | Planned leave, multi-day leave, comp-off, employee holiday | Excluded from work across entire `[startDate, endDateExclusive)` range |
| QA-P4-03 | Leave cancellation (`active: false` / deactivation) | Deactivating leave restores availability in live/regenerated roster |
| QA-P4-04 | Invalid leave date ranges & duplicate/overlapping requests | `start >= end` rejected; exact duplicate rejected; overlapping partial/different-type events audited |
| QA-P4-05 | Preferences vs mandatory coverage & approved leave vs coverage | Mandatory coverage overrides preferred off (warning emitted); approved leave NEVER silently overridden (gap emitted instead) |

### Phase 5: Monthly Roster Generation (`QA-P5-*`)
| ID | Scenario | Expected Result |
|---|---|---|
| QA-P5-01 | Month lengths: `2026-12` (31), `2026-11` (30), `2027-02` (28), `2028-02` (29) | Exact day counts & dates in generated rosters (both seed behavior and full-context fixtures) |
| QA-P5-02 | Whole-team (32+ employees) generation & independent verification | Standalone QA oracle verifies 100% of entries, statuses, streaks, offs, capacity, and coverage |
| QA-P5-03 | Repeated generation & switching between months | Deterministic idempotent results, separate monthly runs persisted |
| QA-P5-04 | Insufficient-resource scenarios & persistence | Honest partial draft, `publishable=false`, explicit shortages, persisted across reloads |
| QA-P5-05 | Generation performance | Measure real generation & preview timings (`npm run benchmark` + live API timing) |

### Phase 6: Controlled Conflict Detection Scenarios A–L (`QA-P6-A`..`L`)
| ID | Scenario | Expected Outcome |
|---|---|---|
| QA-P6-A | Sole employee handles CS & ACC (365-day brand), unavailable on working day | Both CS and ACC show coverage gaps |
| QA-P6-B | Two employees share process min=1; one takes leave, other works | Coverage satisfied (1/1) |
| QA-P6-C | Two employees share process min=2; one takes leave | Actual 1/2, deficit 1 |
| QA-P6-D | One employee handles two brands; unavailable on working day | Both affected brands revalidated & flagged |
| QA-P6-E | Brand closed on Sunday and employee unavailable on Sunday | Zero false coverage conflicts |
| QA-P6-F | Required process has 0 allocated employees | `COVERAGE_GAP` + `STRUCTURAL_INFEASIBILITY` (`DAILY_AUTHORIZED_BOUND`) |
| QA-P6-G | Sole-resource 365-day brand vs mandatory weekly offs | `STRUCTURAL_INFEASIBILITY` (`WEEKLY_OFF_BOUND`), partial draft, publish blocked |
| QA-P6-H | Incompatible / overlapping exclusive shifts vs compatible touching/non-overlapping duties | Overlap/group conflict flagged (`SHIFT_OVERLAP` / `PRIMARY_ASSIGNMENT_BLOCKED`); compatible multi-process NOT flagged |
| QA-P6-I | Preferred weekly-off conflicts with mandatory coverage | Alternative off picked, `PREFERENCE_VIOLATION` warning emitted |
| QA-P6-J | Duplicate allocation / duplicate assignment | Config overlap rejected; duplicate assignment in plan flagged & NOT double-counted |
| QA-P6-K | All employees assigned to required process unavailable | Coverage gap 0/required detected |
| QA-P6-L | Resolve previously detected conflict | Conflict disappears after validation without creating new conflicts |

### Phase 7: Roster Views (`QA-P7-*`)
| ID | Test Case | Expected Result |
|---|---|---|
| QA-P7-01 | Company-wide, Pod-wise, Brand-wise, Process-wise, Employee-wise views & filters | Accurate filtering, pod leads, no duplicate employee rows |
| QA-P7-02 | Consistency across all 5 views & coverage indicators | Same underlying counts (`1/1`, `0/1`, `Closed`, `0 min`), statuses (`W`, `WO`, `L`, `CO`, `H`, `WO+L`) |
| QA-P7-03 | Month selection, empty states, and immediate updates after manual edits | Empty month/filter states clean; edits reflect across all views |

### Phase 8: Manual Editing & Revalidation (`QA-P8-*`)
| ID | Test Case | Expected Result |
|---|---|---|
| QA-P8-01 | Working ↔ Weekly off edits (standalone vs `OFF_SWAP`) | Verify `OFF_SWAP` works & check whether standalone single-day status toggle exists |
| QA-P8-02 | Working → Leave (`AVAILABILITY` change preview & commit) | Leave recorded, assignments removed, gaps surfaced |
| QA-P8-03 | Adding backup resources (`ASSIGN_BACKUP`) & removing assignments (`REMOVE_ASSIGNMENT`) | Enforces authorization/capacity/release reason; revalidates via shared engine |
| QA-P8-04 | Increasing min staffing & changing operating calendars post-generation | Immediate revalidation, unaffected entries preserved |
| QA-P8-05 | Saving, refreshing, and mandatory constraints parity | Same mandatory rules apply during generation and manual edits |

### Phase 9: Optional & Advanced Features (`QA-P9-*`)
| ID | Feature | Expected Classification / Test |
|---|---|---|
| QA-P9-01 | Fair weekly-off distribution | Verify deterministic `priorOffCount` tie-breaker behavior |
| QA-P9-02 | Preference-based scheduling | Verify `preferredOffWeekdays` satisfaction & warning behavior |
| QA-P9-03 | Automatic regeneration after config change | Verify whether automatic or manual (`NOT IMPLEMENTED` as unattended auto-regen) |
| QA-P9-04 | Backup recommendations, eligibility & cross-brand impact | Verify ranking, blocked candidate reasons, and cross-brand capacity impact |
| QA-P9-05 | CSV export | Verify presence/absence (`NOT IMPLEMENTED`) |
| QA-P9-06 | AI-generated conflict explanations & offline fallback | Verify presence/absence (`NOT IMPLEMENTED`); confirm deterministic scheduling works offline without AI |

### Phase 10: Complete End-to-End Browser Workflow (`QA-P10-01`)
Execute all 20 Operations Manager steps in a real Chrome browser against `next start` + `smartroster_browser_qa`, capturing screenshots at key milestones and verifying persistence across browser reload **and** server restart.

### Phase 11: Automated Testing & Evidence (`QA-P11-*`)
- Replay all existing suites (`typecheck`, `lint`, `npm test`, `test:integration`, `test:e2e`, `benchmark`, `verify_seed_witness.py`).
- Author and execute dedicated QA suites in `QA/tests/`:
  1. `QA/tests/qa-independent-oracle.ts`: Standalone constraint & coverage verifier.
  2. `QA/tests/qa-engine-audit.test.ts`: Comprehensive Phase 3, 4, 5, 6 (Scenarios A–L), and 9 unit/oracle tests.
  3. `QA/tests/qa-api-db.test.ts`: Phase 1, 2, 3, 4, 5, 8 HTTP API + PostgreSQL persistence/edge-case tests (including CSRF, invalid payloads, DB row checks, CRUD boundaries).
  4. `QA/tests/qa-e2e.spec.ts` + `QA/playwright.qa.config.ts`: Full Phase 1–10 Chrome browser tests, console/network error monitoring, server-restart persistence check, and screenshot capture into `QA/evidence/`.
