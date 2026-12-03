# SmartRoster — QA Test Results (72 Test Cases)

Every test result below was directly executed against the repository at commit `11b2414` (`feat/change-workflow-audit-hardening`) on Node `v20.20.2` (built with Next.js `16.5.0`), PostgreSQL `14`, and Google Chrome `154.0.8037.57` using isolated local databases (`smartroster_test_qa` and `smartroster_browser_qa`).

---

## Phase 1: Environment & Database Testing

### QA-P1-01
- **Feature:** Local server startup (`npm run build && npm run start`)
- **Preconditions:** PostgreSQL 14 running; isolated `smartroster_browser_qa` migrated; production build compiled (`npm run build` exit 0).
- **Steps to reproduce:** Start `next start --hostname 127.0.0.1 --port 3108` and open `http://localhost:3108/`.
- **Expected result:** Server responds HTTP 200 and loads the workspace shell with sample data counts.
- **Actual result:** Server started cleanly, returned HTTP 200, provisioned an isolated cookie-scoped workspace, and displayed `32 employees · 25 brands · 4 pods`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `QA/evidence/e2e_step01_dashboard.png`
- **Recommended fix:** —

### QA-P1-02
- **Feature:** Local server access via `http://127.0.0.1:<port>` origin check
- **Preconditions:** Next.js server started with `--hostname 127.0.0.1 --port 3108` (or `3109`).
- **Steps to reproduce:** Open `http://127.0.0.1:3108/` in Chrome or `POST http://127.0.0.1:3109/api/workspace` with `Origin: http://127.0.0.1:3109`.
- **Expected result:** Local loopback address `127.0.0.1` works identically to `localhost` for same-origin workspace actions.
- **Actual result:** `POST /api/workspace` returned HTTP `403 FORBIDDEN` (`"Workspace actions must originate from this SmartRoster site."`) because `request.nextUrl.origin` resolved to `localhost:<port>`, leaving the UI disabled with an alert banner.
- **Status:** FAIL
- **Severity if failed:** P2
- **Supporting evidence:** `test-results/.../error-context.md` and direct probe (`127_STATUS: 403` vs `LOCALHOST_STATUS: 200`).
- **Recommended fix:** See `BUG-03` in [BUG_REPORT.md](BUG_REPORT.md).

### QA-P1-03
- **Feature:** Database connectivity and Prisma migrations
- **Preconditions:** PostgreSQL 14 active on `127.0.0.1:5432`.
- **Steps to reproduce:** Run `prisma migrate deploy` and `prisma migrate status` on fresh `smartroster_test_qa` and `smartroster_browser_qa`.
- **Expected result:** Both migrations apply without error and schema reports up to date.
- **Actual result:** Migrations `20261203000000_initial` and `20261203000100_demo_retention` applied cleanly; read/write queries succeeded.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `prisma migrate deploy` output; `QA/tests/qa-api-db.test.ts`
- **Recommended fix:** —

### QA-P1-04
- **Feature:** Application navigation, browser console errors, and API errors
- **Preconditions:** App running at `http://localhost:3108/`.
- **Steps to reproduce:** Navigate across `Roster`, `Team`, `Clients`, and `Settings` tabs while recording `console.error`, `pageerror`, and HTTP `>=400` responses.
- **Expected result:** Zero page errors, zero console errors, zero API errors.
- **Actual result:** Zero JS page errors and zero `/api/workspace` errors (`BROWSER_4XX_RESPONSES: []`), but Chrome logged 1 console error `"Failed to load resource: the server responded with a status of 404 (Not Found)"` caused by `GET /favicon.ico` returning HTTP `404` (`FAVICON_STATUS: 404`).
- **Status:** FAIL
- **Severity if failed:** P3
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts` (`QA_OBSERVED_CONSOLE_404`), `QA/tests/qa-server-restart.mjs` (`FAVICON_STATUS: 404`).
- **Recommended fix:** See `BUG-08` in [BUG_REPORT.md](BUG_REPORT.md).

### QA-P1-05
- **Feature:** Data persistence after browser refresh and full server restart
- **Preconditions:** Isolated workspace on `smartroster_browser_qa`.
- **Steps to reproduce:** Start server on port 3109, generate December 2026 roster, publish draft, capture session cookie, terminate server (`SIGTERM`), start a new server process, reload in fresh browser context with saved cookie.
- **Expected result:** Published snapshot and 100% metrics remain persisted after browser reload and server restart.
- **Actual result:** `BEFORE_RESTART_FULFILLED: 100%`, `AFTER_RESTART_FULFILLED: 100%`, `AFTER_RESTART_PUBLISHED_VISIBLE: true`, `SERVER_RESTART_PERSISTENCE_PASS`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-server-restart.mjs`, `QA/evidence/phase1_after_server_restart.png`
- **Recommended fix:** —

### QA-P1-06
- **Feature:** Seed dataset structural compliance
- **Preconditions:** Seed workspace created via `createDemoInput()` / `createWorkspace`.
- **Steps to reproduce:** Inspect counts of employees, pods, pod leads, brands, primary-resource distribution, processes, brand-processes, and cross-brand allocations.
- **Expected result:** >=30 employees, ~80% single-resource / 20% multi-resource brands, multiple pods & leads, shared processes & cross-brand allocations.
- **Actual result:** 32 employees, 4 pods (`North`, `East`, `South`, `West`), 4 pod leads (`E01`, `E09`, `E17`, `E25`), 25 brands (20 single-primary = 80%, 5 multi-primary = 20%: three 2-primary + two 3-primary), 4 processes, 41 responsibilities, 24+ employees holding cross-brand primary/backup authorizations.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P1-05`), `tests/integration/persistence.test.ts` (`T01`)
- **Recommended fix:** —

---

## Phase 2: Master Data Management

### QA-P2-01
- **Feature:** Employees Create, Read, Update, and employment end-dating
- **Preconditions:** Active workspace on Team → Employees.
- **Steps to reproduce:** Create employee, update capacity/pod/end date (`employmentTo`), verify persistence in PostgreSQL and roster scope.
- **Expected result:** Created and updated employee records persist; out-of-employment dates excluded from roster.
- **Actual result:** Create, Read, Update persisted accurately in PostgreSQL (`Employee` table) and reflected in generated rosters.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-api-db.test.ts` (`QA-P2-01..07`), `tests/browser/roster.spec.ts` (`T20/T29`)
- **Recommended fix:** —

### QA-P2-02
- **Feature:** Pods & Pod Leads CRUD and relationship validation
- **Preconditions:** Active workspace.
- **Steps to reproduce:** Create pod, assign member as lead, attempt assigning lead from wrong pod, attempt moving active lead to another pod, attempt deactivating pod with active employees, attempt duplicate pod name.
- **Expected result:** Valid pod/lead writes succeed; cross-pod lead, pod-mismatch move, pod deactivation with active members, and duplicate pod name are rejected.
- **Actual result:** All relationship invariants enforced cleanly (`VALIDATION_FAILED` / `INVALID_INPUT`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-api-db.test.ts` (`QA-P2-01..07`), `tests/browser/audit-regressions.spec.ts` (`EA-05`)
- **Recommended fix:** —

### QA-P2-03
- **Feature:** Brands & Processes Create, Read, Update, and Process deactivation
- **Preconditions:** Active workspace.
- **Steps to reproduce:** Create brands and processes, update modes/minimums, deactivate `RETENTION` (`active: false`), verify live view flags closed assignments and regeneration succeeds without deleted demand.
- **Expected result:** Brands and processes persist; deactivated process removes future demand and flags stale assignments.
- **Actual result:** Passed all assertions; deactivating `RETENTION` emitted `CLOSED_PROCESS_ASSIGNMENT` on live check and regenerated cleanly.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-api-db.test.ts` (`QA-P2/P5`)
- **Recommended fix:** —

### QA-P2-04
- **Feature:** Updating Brand or Process on an existing Brand-Process record
- **Preconditions:** Existing `BrandProcess` (`B01-CS`) on Clients → Brand processes.
- **Steps to reproduce:** Select `Juniper Parcel · Customer support`, change Brand dropdown to `Harbor Grain` (`B03`), click `Save changes`.
- **Expected result:** Either updates the responsibility cleanly or explains that Brand/Process cannot be changed on an existing responsibility.
- **Actual result:** Request failed with HTTP `404 NOT_FOUND` (`"The requested workspace or record was not found."`) because `configuration.ts` includes the new `brandId` and `processId` in the `updateMany` `WHERE` filter.
- **Status:** FAIL
- **Severity if failed:** P2
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `QA/tests/qa-api-db.test.ts`, `QA/evidence/bug02_brandprocess_edit_404.png`
- **Recommended fix:** See `BUG-02` in [BUG_REPORT.md](BUG_REPORT.md).

### QA-P2-05
- **Feature:** Delete operations for Holidays and Date Overrides
- **Preconditions:** Existing Holiday and Date Override records.
- **Steps to reproduce:** Delete a Holiday via `remove: true` / `Remove holiday` button and verify absence in DB/config.
- **Expected result:** Record is removed cleanly without altering past published snapshots.
- **Actual result:** Holiday and Date Override deletion succeeded cleanly in DB and UI.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-api-db.test.ts` (`QA-P2-01..07`)
- **Recommended fix:** —

### QA-P2-06
- **Feature:** Hard Delete operations for Employees, Pods, Brands, Processes, Brand Processes, Rules, Allocations, Availability, and Boundary Guards
- **Preconditions:** Active workspace master data screens and `/api/workspace` `op: "master"`.
- **Steps to reproduce:** Inspect UI forms and `masterSchema` / `configuration.ts` for Delete actions; send `remove: true` on an `employee` mutation.
- **Expected result:** Either safe hard deletion (blocking dependent records) or explicit rejection of unsupported `remove` requests.
- **Actual result:** Hard delete is **not implemented** for these entities (only end-dating via `validTo`/`employmentTo` or `active: false` deactivation exists). Additionally, because `masterSchema` objects are not `.strict()`, sending `remove: true` on `employee` silently ignores `remove` and updates the row.
- **Status:** NOT IMPLEMENTED
- **Severity if failed:** —
- **Supporting evidence:** `src/lib/contracts.ts` lines 14–27, `src/components/master-data.tsx` lines 321–322, `QA/tests/qa-api-db.test.ts`, `QA/tests/qa-e2e.spec.ts`.
- **Recommended fix:** Add `.strict()` to `masterSchema` variants; implement guarded delete for unreferenced records or document intentional immutable deactivation policy.

### QA-P2-07
- **Feature:** Resource Allocations CRUD, multi-process/multi-employee/cross-brand links, and duplicate overlap check
- **Preconditions:** Active workspace.
- **Steps to reproduce:** Assign multiple processes to one employee, multiple employees to one process, cross-brand allocations, non-overlapping sequential allocations, and overlapping duplicate `(employeeId, brandProcessId)` allocations.
- **Expected result:** Valid relationships persist; overlapping duplicate allocation rejected (`VALIDATION_FAILED`); non-overlapping sequential allocations allowed.
- **Actual result:** All valid allocations persisted; overlapping duplicate allocation rejected with `VALIDATION_FAILED`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-api-db.test.ts`, `QA/tests/qa-engine-audit.test.ts`, `tests/browser/changes.spec.ts` (`T32`)
- **Recommended fix:** —

### QA-P2-08
- **Feature:** Invalid and empty master-data inputs handling
- **Preconditions:** Team/Clients/Settings master forms and `updateConfiguration` API.
- **Steps to reproduce:** Submit empty names, `cost: 0`, and reversed/equal date ranges (`employmentFrom: "2026-12-01"`, `employmentTo: "2026-12-01"`).
- **Expected result:** All invalid inputs return HTTP 400/422 with clear validation errors and leave revision unchanged.
- **Actual result:** Empty names and `cost: 0` were rejected with `INVALID_INPUT` (400), **but** equal/reversed date ranges hit PostgreSQL `CHECK` constraint `23514` (`P2039`) before `assertConfiguration`, causing `/api/workspace` to return HTTP `503 UNAVAILABLE` (`"SmartRoster could not complete the request..."`).
- **Status:** FAIL
- **Severity if failed:** P1
- **Supporting evidence:** `QA/tests/qa-api-db.test.ts`, `tsx` P2039 trace, `src/app/api/workspace/route.ts` line 62.
- **Recommended fix:** See `BUG-01` in [BUG_REPORT.md](BUG_REPORT.md).

### QA-P2-09
- **Feature:** Master Data form post-Add UX state (`RecordForm`)
- **Preconditions:** Team → Pods or Clients → Date overrides.
- **Steps to reproduce:** Fill `Add pod` (`Empty Pod`) and click `Add pod`; fill `Add date override` and click `Add date override`.
- **Expected result:** Form switches to the newly created record or resets cleanly including dependent state (`brandId`), avoiding accidental duplicate submissions.
- **Actual result:** Displays `"Record added."` while staying in `"Add ..."` mode (`selected` remains `undefined`); in `Add date override`, visual inputs reset while `brandId` React state stays populated.
- **Status:** FAIL
- **Severity if failed:** P3
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `QA/evidence/e2e_step05_min_override.png`
- **Recommended fix:** See `BUG-06` in [BUG_REPORT.md](BUG_REPORT.md).

---

## Phase 3: Client-Specific Working Rules (Dec 2026, only Dec 25 holiday)

### QA-P3-01
- **Feature:** 365-day operations (`ALL_DAYS`)
- **Preconditions:** Controlled Dec 2026 fixture with only `2026-12-25` holiday.
- **Steps to reproduce:** Configure `B1-CS` with `ALL_DAYS`, generate Dec 2026 roster, count open operating days via independent oracle.
- **Expected result:** 31 operating days.
- **Actual result:** Independent oracle counted 31 open operating days.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P3-01..04`)
- **Recommended fix:** —

### QA-P3-02
- **Feature:** Daily operations excluding public holidays (`EXCEPT_HOLIDAYS`)
- **Preconditions:** Controlled Dec 2026 fixture with only `2026-12-25` holiday.
- **Steps to reproduce:** Configure `B1-ACC` with `EXCEPT_HOLIDAYS`, generate Dec 2026 roster, count open days.
- **Expected result:** 30 operating days (Dec 25 closed).
- **Actual result:** Independent oracle counted 30 open operating days; Dec 25 closed (`isOpen: false, required: 0`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P3-01..04`)
- **Recommended fix:** —

### QA-P3-03
- **Feature:** Sundays and public holidays off (`EXCEPT_SUNDAYS_HOLIDAYS`)
- **Preconditions:** Controlled Dec 2026 fixture with only `2026-12-25` holiday.
- **Steps to reproduce:** Configure `B1-NDR` with `EXCEPT_SUNDAYS_HOLIDAYS`, generate Dec 2026 roster, count open days.
- **Expected result:** 26 operating days (Dec 6, 13, 20, 27 + Dec 25 closed).
- **Actual result:** Independent oracle counted 26 open operating days.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P3-01..04`)
- **Recommended fix:** —

### QA-P3-04
- **Feature:** Process-specific operating rules within the same brand
- **Preconditions:** Brand `B1` containing `CS`, `ACC`, and `NDR` with distinct process `CoverageRule` modes.
- **Steps to reproduce:** Generate Dec 2026 and verify each process resolves its own operating days independently.
- **Expected result:** `B1-CS` = 31 days, `B1-ACC` = 30 days, `B1-NDR` = 26 days.
- **Actual result:** Exact match (31, 30, 26) verified by independent oracle.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P3-01..04`)
- **Recommended fix:** —

### QA-P3-05
- **Feature:** Minimum staffing and day-specific minimum staffing
- **Preconditions:** Brand `weekdayMinimums: {"2": 2}` (Tuesdays) + date override `2026-12-10` min=2.
- **Steps to reproduce:** Generate Dec 2026 and inspect required and actual headcounts on Dec 8 (Tue) and Dec 10.
- **Expected result:** Both Dec 8 and Dec 10 enforce required=2 and satisfy 2/2.
- **Actual result:** Both dates enforced `required: 2, actual: 2, deficit: 0`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P3-05 & 07`)
- **Recommended fix:** —

### QA-P3-06
- **Feature:** Operating rule changes after roster generation
- **Preconditions:** Published Dec 2026 roster.
- **Steps to reproduce:** Add `B21-CS` Dec 16 minimum=2 override after publication; inspect Live operations vs Published snapshot.
- **Expected result:** Live view immediately shows 1 missing slot; Published snapshot remains immutable at 0 missing slots.
- **Actual result:** `liveAfterRule.report.metrics.missingHeadcount === 1`, while published snapshot stayed unchanged (`0`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-api-db.test.ts` (`QA-P3/P4/P8`), `tests/browser/changes.spec.ts` (`T33`)
- **Recommended fix:** —

### QA-P3-07
- **Feature:** Separation between employee availability and client operating calendars
- **Preconditions:** Test A: client closed Dec 25, `E1.holidaysOff = false`. Test B: client `ALL_DAYS`, `E1.holidaysOff = true`.
- **Steps to reproduce:** Generate Dec 2026 for both configurations and inspect Dec 25 entry and coverage.
- **Expected result:** Client closed leaves working employee idle `WORKING` (not `WEEKLY_OFF`/`LEAVE`); `holidaysOff=true` excludes employee on Dec 25 and flags gap rather than overriding employee holiday.
- **Actual result:** Confirmed both behaviors accurately.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P3-05 & 07`)
- **Recommended fix:** —

---

## Phase 4: Employee Availability

### QA-P4-01
- **Feature:** Fixed weekly offs and preferred weekly-off days
- **Preconditions:** Employees with `fixedOffWeekdays` and `preferredOffWeekdays`.
- **Steps to reproduce:** Generate Dec 2026 and verify fixed offs and preferences against independent oracle.
- **Expected result:** Fixed offs always placed on configured weekdays; flexible offs honor preferences when coverage allows.
- **Actual result:** Verified in seed and controlled fixtures (`0` violations).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts`, `tests/engine/rules.test.ts` (`T08`, `T09`)
- **Recommended fix:** —

### QA-P4-02
- **Feature:** Planned leaves, multi-day leaves, approved comp-offs, and employee public holidays
- **Preconditions:** Multi-day `LEAVE`, `COMP_OFF`, and `EMPLOYEE_HOLIDAY` events on `E1`/`E25`/`E26`.
- **Steps to reproduce:** Generate Dec 2026 and verify no assignments occur on `[startDate, endDateExclusive)`.
- **Expected result:** Zero assignments on all excluded dates; UI tokens `L`, `CO`, `H` displayed accurately.
- **Actual result:** All excluded days had empty assignments; Browser verified `L` (`E25` Dec 9), `H` (`E25` Dec 25), and `CO` (`E26` Dec 25).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P4-02..05`), `tests/browser/roster.spec.ts` (`T28`)
- **Recommended fix:** —

### QA-P4-03
- **Feature:** Leave cancellation (`active: false`)
- **Preconditions:** Active leave event on `E01` (API) and `E25` (Browser).
- **Steps to reproduce:** Set `active: false` via `Team -> Availability -> Edit` and regenerate draft.
- **Expected result:** Employee returns to working eligibility and covers assignments on that date.
- **Actual result:** `E25` Dec 9 transitioned from `L` to `W` (`QA/tests/qa-e2e.spec.ts`); `E01` Dec 16 gap resolved (`0` missing slots) in `qa-api-db.test.ts`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-api-db.test.ts`, `QA/tests/qa-e2e.spec.ts`
- **Recommended fix:** —

### QA-P4-04
- **Feature:** Invalid leave date ranges via UI and API (`startDate >= endDateExclusive`)
- **Preconditions:** Team → Availability form in Chrome UI.
- **Steps to reproduce:** Select `E02`, enter `Starts: 2026-12-16` and `Ends before: 2026-12-16`, submit form.
- **Expected result:** Clear field validation error (HTTP 400/422) stating end date must be after start date.
- **Actual result:** Engine `prepareInput` rejects invalid ranges when called directly, **but** through the UI/API `updateConfiguration`, PostgreSQL `CHECK` constraint `23514` throws `P2039`, causing `/api/workspace` to return HTTP `503 UNAVAILABLE` and show `"SmartRoster could not complete the request. Try reloading data in a moment."`.
- **Status:** FAIL
- **Severity if failed:** P1
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `QA/evidence/bug01_p2039_http503_availability.png`, `QA/tests/qa-api-db.test.ts`
- **Recommended fix:** See `BUG-01` in [BUG_REPORT.md](BUG_REPORT.md).

### QA-P4-05
- **Feature:** Overlapping leave requests & exact duplicate active requests
- **Preconditions:** Employee `E1` with existing active `LEAVE` `2026-12-14..2026-12-17`.
- **Steps to reproduce:** Add exact duplicate (`2026-12-14..2026-12-17`) and partial overlapping leave (`2026-12-16..2026-12-18`).
- **Expected result:** Exact active duplicate is rejected (`INVALID_INPUT` / `VALIDATION_FAILED`); partial/distinct-type events coexist non-destructively and exclude union of dates.
- **Actual result:** Exact duplicate rejected (`INVALID_INPUT`); partial overlapping ranges coexisted and excluded `Dec 14–17`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P4-02..05`)
- **Recommended fix:** —

### QA-P4-06
- **Feature:** Conflicts between preferences and mandatory coverage
- **Preconditions:** 3 employees (`min=2`), all with `preferredOffWeekdays: [7]`.
- **Steps to reproduce:** Generate roster and inspect offs and conflict severities.
- **Expected result:** Mandatory coverage takes priority; offs placed on other days; `PREFERENCE_VIOLATION` emitted as `WARNING`, not blocking feasibility.
- **Actual result:** Roster `FEASIBLE`, 2 `PREFERENCE_VIOLATION` warnings emitted, 0 errors.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/engine/rules.test.ts` (`T09`), `QA/tests/qa-engine-audit.test.ts` (`Scenario I`)
- **Recommended fix:** —

### QA-P4-07
- **Feature:** Approved leave conflicting with required coverage (no silent override)
- **Preconditions:** Sole-resource employee with approved `LEAVE` on an open day.
- **Steps to reproduce:** Generate roster and inspect entries and validation report.
- **Expected result:** Leave is respected (0 assignments on leave day); coverage gap reported and publication blocked.
- **Actual result:** Leave preserved cleanly; `COVERAGE_GAP` emitted and `publishable === false`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario A`, `Scenario K`)
- **Recommended fix:** —

---

## Phase 5: Monthly Roster Generation

### QA-P5-01
- **Feature:** Month lengths (`2026-12`: 31, `2026-11`: 30, `2027-02`: 28, `2028-02`: 29)
- **Preconditions:** Controlled complete-context fixtures for all 4 months + default seed workspace month switching.
- **Steps to reproduce:** Generate rosters for `2026-12`, `2026-11`, `2027-02`, and `2028-02` in engine oracle tests and Chrome UI.
- **Expected result:** Exact day counts (31, 30, 28, 29); valid boundary context produces `FEASIBLE` and passes independent oracle; unseeded prior months (`2027-02` without `2027-01` published) report `INCOMPLETE_CONTEXT` honestly.
- **Actual result:** All 4 month lengths matched exactly (`31`, `30`, `28`, `29`); complete fixtures passed independent oracle; sequential `Dec -> Jan -> Feb 2027` generation passed `publishable: true` in `qa-api-db.test.ts`; direct `2027-02` jump in Chrome showed `INCOMPLETE_CONTEXT` (`186` missing boundary errors).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P5-01`, `QA-P5-01b`), `QA/tests/qa-api-db.test.ts`, `QA/evidence/phase5_feb2027_incomplete_context.png`, `QA/evidence/phase5_feb2028_leap_29days.png`
- **Recommended fix:** —

### QA-P5-02
- **Feature:** Generation for all 32 employees and independent coverage/constraint verification
- **Preconditions:** Seeded 32-employee, 25-brand, 41-responsibility December 2026 input.
- **Steps to reproduce:** Run `generateRoster` and feed the output plan to standalone `verifyPlanIndependently` (does not use `src/engine/validator.ts`).
- **Expected result:** 0 independent violations; `1,179` required process-days and `1,211` required slots fulfilled with `0` gaps.
- **Actual result:** `oracle.violations === []`, `requiredHeadcount: 1211`, `fulfilledHeadcount: 1211`, `missingHeadcount: 0`, `requiredProcessDays: 1179`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P5-02`), `QA/tests/qa-independent-oracle.ts`
- **Recommended fix:** —

### QA-P5-03
- **Feature:** Repeated generation of same month & switching between months
- **Preconditions:** Active workspace.
- **Steps to reproduce:** Generate `2026-12` repeatedly (and with permuted inputs), switch to `2026-11`, `2027-01`, `2027-02`, `2028-02`, switch back to `2026-12`.
- **Expected result:** Deterministic identical results on identical input; per-month runs persist independently.
- **Actual result:** Repeated generation deterministic; switching months preserved prior monthly runs cleanly.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/engine/seed.test.ts` (`T22`), `QA/tests/qa-e2e.spec.ts`, `QA/tests/qa-api-db.test.ts`
- **Recommended fix:** —

### QA-P5-04
- **Feature:** Employee statuses, weekly-off distribution, and availability constraints in generated plans
- **Preconditions:** Generated rosters across seed and flexible variants.
- **Steps to reproduce:** Inspect entries via independent oracle for status integrity (`WORKING`, `WEEKLY_OFF`), weekly targets, max 6-day streaks, and availability exclusions.
- **Expected result:** Zero streak, weekly-off, or availability violations.
- **Actual result:** 0 violations across all tested plans.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts`
- **Recommended fix:** —

### QA-P5-05
- **Feature:** Minimum staffing and insufficient-resource handling
- **Preconditions:** Structural shortage fixture (`B01` without backups) and `B01-CS min=4` client override.
- **Steps to reproduce:** Generate roster and verify outcome, proofs, partial draft, and publish gate.
- **Expected result:** Outcome `PROVEN_INFEASIBLE`, partial draft generated with exact gaps, publication blocked (`422` / disabled button).
- **Actual result:** Verified in engine, DB/API, and Chrome (`B01` structural shortage = 8 gaps; `B01-CS min=4` -> `PROVEN_INFEASIBLE`, 2 missing slots, publish disabled).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/engine/seed.test.ts` (`T12`), `QA/tests/qa-api-db.test.ts`, `tests/browser/changes.spec.ts` (`T12/T33`)
- **Recommended fix:** —

### QA-P5-06
- **Feature:** Persistence of generated rosters in PostgreSQL
- **Preconditions:** Generated draft and published runs in `smartroster_test_qa` and `smartroster_browser_qa`.
- **Steps to reproduce:** Verify `RosterMonth` and `RosterRun` JSON snapshots round-trip identically and resist snapshot tampering via DB trigger (`RosterRun_immutable`).
- **Expected result:** Exact JSON plan/config round-trip; direct `UPDATE` on `RosterRun.planSnapshot` rejected by PostgreSQL trigger.
- **Actual result:** Confirmed round-trip equality and SQL immutability trigger rejection.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/integration/persistence.test.ts` (`T01`, `T17/T24`), `QA/tests/qa-api-db.test.ts`
- **Recommended fix:** —

### QA-P5-07
- **Feature:** Generation and preview performance
- **Preconditions:** `npm run benchmark` and Playwright dense preview checks.
- **Steps to reproduce:** Run `npm run benchmark` (32/25 and 64/50 fixtures) and 5 dense E01 month-long comp-off previews with concurrent reads in Chrome.
- **Expected result:** Practical sub-second generation and bounded previews that do not block independent reads.
- **Actual result:** 32/25 generation p50 `57.22 ms` (p95 `63.93 ms`); 64/50 generation p50 `117.94 ms` (p95 `124.81 ms`); 5 dense month-long Chrome previews `1,535–1,615 ms` while concurrent reads finished in `837–888 ms`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `npm run benchmark` output, `tests/browser/release-hardening.spec.ts` output
- **Recommended fix:** —

---

## Phase 6: Controlled Conflict Detection Scenarios (A–L)

### QA-P6-A
- **Feature:** Scenario A — Sole employee handles CS & ACC for 365-day brand; unavailable on working day
- **Preconditions:** Controlled single-employee fixture (`E1` primary on `B1-CS` and `B1-ACC`), `E1` on leave Dec 16.
- **Steps to reproduce:** Generate roster and inspect conflicts on Dec 16.
- **Expected result:** Both `B1-CS` and `B1-ACC` emit `COVERAGE_GAP`.
- **Actual result:** Exact `COVERAGE_GAP` conflicts emitted for `["B1-ACC", "B1-CS"]`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario A`)
- **Recommended fix:** —

### QA-P6-B
- **Feature:** Scenario B — Two employees share process `min=1`; one takes leave, other works
- **Preconditions:** `E1` (Sun off) + `E2` (Wed off) on `B1-CS` (`min=1`); `E1` on leave Tue Dec 15.
- **Steps to reproduce:** Generate roster and verify Dec 15 coverage via engine and independent oracle.
- **Expected result:** Coverage satisfied (`1/1` by `E2`), `FEASIBLE`.
- **Actual result:** `FEASIBLE`, `Dec 15` covered `1/1` by `["E2"]`, 0 oracle violations.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario B`)
- **Recommended fix:** —

### QA-P6-C
- **Feature:** Scenario C — Two employees share process `min=2`; one takes leave
- **Preconditions:** `E1` + `E2` primary on `B1-CS` (`min=2`); `E1` on leave Tue Dec 15.
- **Steps to reproduce:** Generate roster and inspect Dec 15 coverage.
- **Expected result:** `actual: 1`, `required: 2`, `deficit: 1`.
- **Actual result:** Exact match (`required: 2, actual: 1, deficit: 1`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario C`)
- **Recommended fix:** —

### QA-P6-D
- **Feature:** Scenario D — One employee handles two brands; unavailable on working day
- **Preconditions:** `E1` primary on `B1-CS` and `B2-CS`; simulate leave on Dec 16.
- **Steps to reproduce:** Run `simulateChange` for `E1` leave on Dec 16.
- **Expected result:** Both `B1` and `B2` are revalidated and flagged in affected responsibilities and new `COVERAGE_GAP` conflicts.
- **Actual result:** Both `B1` and `B2` returned in `affectedResponsibilities` and `newConflicts`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario D`) + `T17` cross-brand seed test
- **Recommended fix:** —

### QA-P6-E
- **Feature:** Scenario E — Brand closed on Sunday and employee unavailable on Sunday
- **Preconditions:** `EXCEPT_SUNDAYS_HOLIDAYS` brand, `E1` has leave on Sunday `2026-12-06`.
- **Steps to reproduce:** Generate roster and check errors and oracle.
- **Expected result:** Zero false coverage conflicts; `FEASIBLE`.
- **Actual result:** 0 mandatory conflicts, `FEASIBLE`, 0 oracle violations.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario E`)
- **Recommended fix:** —

### QA-P6-F
- **Feature:** Scenario F — Required process has zero allocated employees
- **Preconditions:** `B1-CS` (`min=1`) with `allocations = []`.
- **Steps to reproduce:** Generate roster and inspect outcome, proofs, and conflicts.
- **Expected result:** Coverage gap and structural infeasibility detected.
- **Actual result:** `outcome === "PROVEN_INFEASIBLE"`, `COVERAGE_GAP` + `STRUCTURAL_INFEASIBILITY` (`DAILY_AUTHORIZED_BOUND`) reported. (Note: `generateRoster` exposes `STRUCTURAL_INFEASIBILITY` in `result.conflicts`/`result.proofs` while `result.validation.conflicts` contains `COVERAGE_GAP`; `getRoster` merges both for the UI.)
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario F`)
- **Recommended fix:** —

### QA-P6-G
- **Feature:** Scenario G — Single-resource 365-day brand vs mandatory weekly offs
- **Preconditions:** Sole employee `E1` (`weeklyOffCount: 1`), `ALL_DAYS` brand (`min=1`), no backup.
- **Steps to reproduce:** Generate roster and check proofs/conflicts.
- **Expected result:** Infeasible constraint (`WEEKLY_OFF_BOUND` / `DAILY_AUTHORIZED_BOUND`) clearly reported; publish blocked.
- **Actual result:** `PROVEN_INFEASIBLE`, `STRUCTURAL_INFEASIBILITY` reported, `publishable: false`.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario G`), `tests/engine/seed.test.ts` (`T12`)
- **Recommended fix:** —

### QA-P6-H
- **Feature:** Scenario H — Overlapping/incompatible responsibilities vs compatible multi-process assignments
- **Preconditions:** `E1` assigned `B1-CS` and `B1-ACC` with touching exclusive windows (`09:00–13:00` and `13:00–17:00`), then overlapping (`09:00–13:00` and `12:00–16:00`), then incompatible group pair `["G1", "G2"]`.
- **Steps to reproduce:** Generate and validate across all three configurations.
- **Expected result:** Touching windows pass (`FEASIBLE`); overlapping windows and incompatible groups flag `PRIMARY_ASSIGNMENT_BLOCKED` / `SHIFT_OVERLAP` and exclude invalid day from coverage.
- **Actual result:** Exact match on all 3 variants (`actual: 0` on overlap).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario H`)
- **Recommended fix:** —

### QA-P6-I
- **Feature:** Scenario I — Preferred weekly-off conflicts with mandatory coverage
- **Preconditions:** 3 flexible employees (`min=2`), all prefer Sunday off.
- **Steps to reproduce:** Generate roster and inspect off placement and warnings.
- **Expected result:** Alternative off days assigned (`FEASIBLE`), `PREFERENCE_VIOLATION` warnings reported separately.
- **Actual result:** `FEASIBLE`, alternative offs assigned, `PREFERENCE_VIOLATION` (`WARNING`) emitted.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario I`)
- **Recommended fix:** —

### QA-P6-J
- **Feature:** Scenario J — Duplicate allocation / duplicate assignment not double-counted
- **Preconditions:** (1) Duplicate overlapping allocation in config; (2) duplicate assignment entry injected in `plan` for `min=2`.
- **Steps to reproduce:** Run `generateRoster` on config duplicate and `validateRoster` + oracle on duplicated plan assignment.
- **Expected result:** Config duplicate rejected (`INVALID_INPUT`); plan duplicate flagged `DUPLICATE_ASSIGNMENT` and employee counted at most once (`actual: 1`).
- **Actual result:** Config duplicate returned `INVALID_INPUT`; plan duplicate emitted `DUPLICATE_ASSIGNMENT` and computed `actual: 1` (not `2`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario J`)
- **Recommended fix:** —

### QA-P6-K
- **Feature:** Scenario K — All assigned employees unavailable
- **Preconditions:** Both `E1` and `E2` on `LEAVE` on `2026-12-15`.
- **Steps to reproduce:** Generate roster and inspect Dec 15 coverage.
- **Expected result:** `actual: 0, deficit: 1`, `publishable: false`.
- **Actual result:** Exact match (`actual: 0, deficit: 1`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario K`)
- **Recommended fix:** —

### QA-P6-L
- **Feature:** Scenario L — Resolve previously detected conflict without creating new conflicts
- **Preconditions:** `E1` leave on `2026-12-15` exposing `B1-CS` gap; `E2` eligible backup.
- **Steps to reproduce:** Run `simulateChange` and check `proposedResolution` via validator and independent oracle.
- **Expected result:** Resolution selects `E2`, clears all `ERROR` conflicts, `publishable: true`, 0 oracle violations.
- **Actual result:** Resolved cleanly (`0` errors, `0` oracle violations).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`Scenario L`)
- **Recommended fix:** —

---

## Phase 7: Roster Views

### QA-P7-01
- **Feature:** Company, Pod, Brand, Process, and Employee views & filtering
- **Preconditions:** Generated Dec 2026 roster in Chrome.
- **Steps to reproduce:** Switch across all 5 perspective buttons and filter by Pod (`P1`), Brand (`B21`), Process (`ACC`), and Employee (`E25`).
- **Expected result:** All 5 views render accurate groupings, pod leads, coverage cells, and statuses.
- **Actual result:** Verified all 5 views and filters in Chrome (`QA/evidence/e2e_step11_view_*.png`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `tests/browser/roster.spec.ts` (`T28`), `QA/evidence/e2e_step11_view_*.png`
- **Recommended fix:** —

### QA-P7-02
- **Feature:** Process perspective filter dropdown label
- **Preconditions:** Generated Dec 2026 roster in Chrome, Process view selected.
- **Steps to reproduce:** Click `Process` perspective button and inspect the filter dropdown default option.
- **Expected result:** Option reads `"All processes"`.
- **Actual result:** Option reads `"All processs"` (triple `s`).
- **Status:** FAIL
- **Severity if failed:** P3
- **Supporting evidence:** `QA/evidence/e2e_step11_view_process.png`, `src/components/roster-grid.tsx` line 107
- **Recommended fix:** See `BUG-07` in [BUG_REPORT.md](BUG_REPORT.md).

### QA-P7-03
- **Feature:** Cross-view status & coverage consistency and zero duplicate employee records
- **Preconditions:** Generated Dec 2026 roster.
- **Steps to reproduce:** Compare row counts (`32` in Company, `8` in Pod P1, `4` in Process ACC) and status badges (`L`, `H`, `WO`, `W`, `1/1`, `2/2`, `Closed`).
- **Expected result:** Consistent counts and statuses; no duplicate employee rows.
- **Actual result:** Exact consistency confirmed across Company, Pod, Brand, Process, and Employee views.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/browser/roster.spec.ts`, `QA/tests/qa-e2e.spec.ts`
- **Recommended fix:** —

### QA-P7-04
- **Feature:** Month selection, empty states, and updates after manual changes
- **Preconditions:** Empty Pod (`Empty Pod`), ungenerated month (`2027-01`), and edited draft (`E01` leave).
- **Steps to reproduce:** Select `Empty Pod` in Pod filter; switch to ungenerated `2027-01`; apply backup resolution and reload views.
- **Expected result:** Clean empty states displayed; views update immediately after manual edits.
- **Actual result:** `Empty Pod` displayed `"There are no roster rows for this selection."`; `2027-01` displayed `"No roster for this month"`; edits updated immediately.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `QA/evidence/phase7_empty_pod_filter.png`
- **Recommended fix:** —

---

## Phase 8: Manual Editing & Revalidation

### QA-P8-01
- **Feature:** Standalone single-day `WORKING → WEEKLY_OFF` or `WEEKLY_OFF → WORKING` edit without same-week swap
- **Preconditions:** Draft roster cell details open in Chrome or `commitChange` API.
- **Steps to reproduce:** Inspect `Edit roster day` dropdown options and send `{ type: "SET_STATUS", ... }` to `commitChange`.
- **Expected result:** Direct single-day status toggle or documented design constraint.
- **Actual result:** Standalone single-day `WORKING ↔ WEEKLY_OFF` toggle is **not implemented**; UI offers only `Add authorized backup`, `Remove assignment`, `Move flexible weekly off` (`OFF_SWAP`), and `Unlock future draft item` (API rejects `SET_STATUS` with `INVALID_INPUT`).
- **Status:** NOT IMPLEMENTED
- **Severity if failed:** —
- **Supporting evidence:** `src/components/roster-grid.tsx` lines 255–258, `QA/tests/qa-e2e.spec.ts`, `QA/tests/qa-api-db.test.ts`
- **Recommended fix:** Document same-week swap + master `weeklyOffCount` design explicitly, or add a validated single-day status override if single-day ad-hoc off toggles are desired.

### QA-P8-02
- **Feature:** Moving a flexible weekly off to another date (`OFF_SWAP`)
- **Preconditions:** Employee with flexible weekly off (`Mina Demo`, Dec 14–20).
- **Steps to reproduce:** Swap Dec 14 `WEEKLY_OFF` with Dec 15 `WORKING` via cell details; also attempt swapping `E01`'s fixed Sunday off.
- **Expected result:** Flexible swap succeeds and locks both dates; fixed off swap rejected.
- **Actual result:** Flexible swap persisted (`Dec 15` became `WO`); fixed off swap rejected (`VALIDATION_FAILED`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/browser/roster.spec.ts` (`T20/T29`), `QA/tests/qa-api-db.test.ts`
- **Recommended fix:** —

### QA-P8-03
- **Feature:** Working to Leave via Change Preview
- **Preconditions:** Draft or published roster with active employee on working day.
- **Steps to reproduce:** Preview and commit `LEAVE` for `E01` on Dec 16 (`Record change only` and `Save change and selected backups`).
- **Expected result:** Working assignments removed, `L` badge shown, affected gaps displayed.
- **Actual result:** Verified in DB and Chrome (`E01` Dec 16 shows `L`, 3 gaps detected or resolved with backups).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/browser/changes.spec.ts`, `QA/tests/qa-e2e.spec.ts`
- **Recommended fix:** —

### QA-P8-04
- **Feature:** Adding backup resources (`ASSIGN_BACKUP`) and unlocking (`UNLOCK`)
- **Preconditions:** Working day for authorized backup employee (`E05` on Dec 18 for `B01-CS`).
- **Steps to reproduce:** Add `B01-CS` backup via cell details, confirm `Locked`, unlock via `Unlock future draft item`, then remove.
- **Expected result:** Manual backup locks assignment; removal blocked while locked; removal succeeds after unlock.
- **Actual result:** Verified across UI (`QA/tests/qa-e2e.spec.ts`) and PostgreSQL (`T20/T23`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `tests/integration/persistence.test.ts` (`T20/T23`)
- **Recommended fix:** —

### QA-P8-05
- **Feature:** Removing assignments (`REMOVE_ASSIGNMENT`) and ending allocations
- **Preconditions:** Draft assignment on future date (`E21` `B21-CS` on Dec 16; `E05` `B01-CS` on Dec 18).
- **Steps to reproduce:** Attempt primary removal without reason, then with reason; remove unlocked backup assignment; end-date allocation via master data.
- **Expected result:** Primary release without reason rejected (`INVALID_PRIMARY_RELEASE`); with reason succeeds and surfaces gap; backup removal succeeds.
- **Actual result:** Enforced release reason on primary duty and persisted gap/release cleanly.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/browser/changes.spec.ts` (`T20`), `QA/tests/qa-e2e.spec.ts`
- **Recommended fix:** —

### QA-P8-06
- **Feature:** Increasing minimum staffing and changing operating calendars post-generation
- **Preconditions:** Generated/published Dec 2026 roster.
- **Steps to reproduce:** Increase `B21-CS` minimum to 2 on Dec 16 via Coverage Override and move Dec 25 holiday to Dec 24.
- **Expected result:** Preview calculates both affected dates and deficits accurately; committed config updates live/draft validation without rewriting published snapshot.
- **Actual result:** Verified in Chrome (`T33`, `EA-01`) and PostgreSQL.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/browser/changes.spec.ts` (`T33`), `tests/browser/audit-regressions.spec.ts` (`EA-01`)
- **Recommended fix:** —

### QA-P8-07
- **Feature:** Saving/refreshing edited rosters, preserving unrelated entries, and constraint parity
- **Preconditions:** Edited draft roster.
- **Steps to reproduce:** Compare edited draft vs prior baseline for unrelated entries; attempt unsafe combined backup commit; reload page.
- **Expected result:** Unrelated entries preserved byte-for-byte; unsafe edits rejected (`422`); valid edits persist across refresh.
- **Actual result:** Confirmed via `T33` diff check, `EA-03` unsafe selection check, and reload persistence.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/browser/changes.spec.ts`, `tests/browser/audit-regressions.spec.ts`, `QA/tests/qa-e2e.spec.ts`
- **Recommended fix:** —

---

## Phase 9: Optional & Advanced Features

### QA-P9-01
- **Feature:** Fair weekly-off distribution
- **Preconditions:** 3 flexible-off employees (`fixedOffWeekdays: []`, `preferredOffWeekdays: []`) sharing `min=2` across Dec 2026.
- **Steps to reproduce:** Generate Dec 2026 and inspect weekday distribution of `E1`'s flexible offs across weeks.
- **Expected result:** Deterministic `priorOffCount` tie-breaker distributes flexible off weekdays rather than repeating one day every week.
- **Actual result:** `E1`'s weekly offs rotated across >1 weekday (`new Set(e1OffWeekdays).size > 1`) with 0 oracle violations.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-engine-audit.test.ts` (`QA-P9-01 & 04`), `src/engine/offs.ts` line 38
- **Recommended fix:** —

### QA-P9-02
- **Feature:** Preference-based scheduling
- **Preconditions:** Flexible variant seed (`createDemoInput(true)`) and Scenario I.
- **Steps to reproduce:** Generate flexible seed and Scenario I; verify `preferredOffWeekdays` respected when feasible and warned (`PREFERENCE_VIOLATION`) when infeasible.
- **Expected result:** Preferences satisfied when coverage allows, overridden with warning when mandatory coverage conflicts.
- **Actual result:** Confirmed in both tests.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `tests/engine/seed.test.ts` (`T09`), `QA/tests/qa-engine-audit.test.ts`
- **Recommended fix:** —

### QA-P9-03
- **Feature:** Automatic unattended regeneration after approved configuration changes
- **Preconditions:** Published or drafted roster followed by master-data/rule edit.
- **Steps to reproduce:** Change process/override configuration and inspect whether a new draft is auto-generated without user action.
- **Expected result:** Automatic background regeneration if implemented.
- **Actual result:** **Not implemented** by design: live view revalidates existing assignments immediately against updated rules, while regeneration requires clicking `Generate revision` or committing a `Preview a change` flow.
- **Status:** NOT IMPLEMENTED
- **Severity if failed:** —
- **Supporting evidence:** `src/services/configuration.ts`, `SmartRoster_Knowledge_Pack/docs/15_ASSESSMENT_COMPLIANCE.md` line 36
- **Recommended fix:** Optional per assessment; keep documented manager-controlled revision or add opt-in auto-revision if needed.

### QA-P9-04
- **Feature:** Backup employee recommendations, eligibility, and availability
- **Preconditions:** Previewing leave for `E01` (Dec 16) and `E28` (Dec 15) and `EA-03` capacity overload fixture.
- **Steps to reproduce:** Inspect recommended candidates, blocked counts/reasons, and combined selection validation.
- **Expected result:** Only active authorized, effectively working, capacity- and shift-compatible backups recommended; blocked reasons summarized; combined selection checked before save.
- **Actual result:** `E05` and `E06` recommended for `E01` with remaining capacity & blocked count (`1 not available to work` for `E02`); combined capacity overload blocked before save.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/evidence/e2e_step14_leave_preview_gaps.png`, `tests/browser/audit-regressions.spec.ts` (`EA-03`)
- **Recommended fix:** —

### QA-P9-05
- **Feature:** Cross-brand impact of backup allocations
- **Preconditions:** `E05` (primary `B05`) backing `B01-CS` + `B01-NDR`; `E06` (primary `B06`) backing `B02-CS`.
- **Steps to reproduce:** Preview and commit backups for `E01` leave on Dec 16; verify remaining capacity (`E05`: 20/100 left; `E06`: 0/100 left) and cross-brand primary coverage intact.
- **Expected result:** Cross-brand primary and backup duties fit within daily capacity without disturbing `B05` or `B06`.
- **Actual result:** Verified via independent oracle (`violations: []`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts` (`QA-P10-01`), `tests/engine/seed.test.ts` (`T17`)
- **Recommended fix:** —

### QA-P9-06
- **Feature:** CSV / spreadsheet export
- **Preconditions:** Roster page and API routes.
- **Steps to reproduce:** Inspect UI toolbar/views and grep `src/` for CSV/download/export endpoints.
- **Expected result:** CSV export download if implemented.
- **Actual result:** **Not implemented** in UI or API.
- **Status:** NOT IMPLEMENTED
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts` (`export|csv` button count 0), `grep` scan of `src/`.
- **Recommended fix:** Optional enhancement; add client-side or API CSV download of the active perspective matrix if desired.

### QA-P9-07
- **Feature:** AI-generated conflict explanations & offline fallback
- **Preconditions:** Offline sandbox / no external LLM API keys configured.
- **Steps to reproduce:** Grep `src/` for LLM/AI integrations and run full conflict detection & scheduling offline.
- **Expected result:** Deterministic conflict explanations and core scheduling operate with zero AI dependency.
- **Actual result:** AI/LLM conflict explanations are **not implemented**; deterministic structured conflict explanations work 100% offline.
- **Status:** NOT IMPLEMENTED
- **Severity if failed:** —
- **Supporting evidence:** `grep` scan of `src/`, `src/engine/conflicts.ts`, `src/engine/validator.ts`
- **Recommended fix:** Optional per assessment; deterministic explanations satisfy mandatory conflict explanation requirements.

---

## Phase 10: Complete End-to-End Browser Workflow

### QA-P10-01
- **Feature:** Complete 20-step Operations Manager workflow in Chrome
- **Preconditions:** Clean workspace on `smartroster_browser_qa` (`http://localhost:3108`).
- **Steps to reproduce:** Execute Steps 1–20 in `QA/tests/qa-e2e.spec.ts` (and server restart persistence in `QA/tests/qa-server-restart.mjs`), checking all 5 views, independent oracle verification before and after leave+backup repair, publication, and reload persistence.
- **Expected result:** All mandatory workflow steps pass with independent oracle confirming 0 violations; Step 19 (export) verified `NOT IMPLEMENTED`.
- **Actual result:** Passed in 5.9s (`0` JS page errors, `0` `/api/workspace` errors, `0` independent oracle violations before and after repair, persisted across reload).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `QA/evidence/e2e_step01_dashboard.png` .. `e2e_step20_after_refresh.png`
- **Recommended fix:** —

---

## Phase 11: Automated Testing & Security Checks

### QA-P11-01
- **Feature:** Existing unit tests, witness script, typecheck, lint, and benchmark
- **Preconditions:** Repo at `11b2414`.
- **Steps to reproduce:** Run `npm run typecheck`, `npm run lint -- --max-warnings 0`, `npm test`, `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py`, and `npm run benchmark`.
- **Expected result:** Zero errors/warnings across all checks.
- **Actual result:** Typecheck passed; lint passed (0 warnings); `npm test` passed 36/36 across 7 files; Python witness passed; benchmark passed (32/25 p50 57.22 ms; 64/50 p50 117.94 ms).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `task-203` execution log
- **Recommended fix:** —

### QA-P11-02
- **Feature:** Existing PostgreSQL integration and Playwright E2E suites
- **Preconditions:** Isolated migrated `smartroster_test_qa` and `smartroster_browser_qa` databases.
- **Steps to reproduce:** Run `npm run test:integration` and `npm run test:e2e`.
- **Expected result:** All integration and browser tests pass.
- **Actual result:** `test:integration` passed 19/19; `test:e2e` passed 16/16 in Chrome (`47.5s`).
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `task-208` execution log
- **Recommended fix:** —

### QA-P11-03
- **Feature:** Dedicated QA independent oracle, API/DB, browser E2E, and server-restart tests
- **Preconditions:** `QA/tests/` suite against isolated QA DBs.
- **Steps to reproduce:** Run `qa-engine-audit.test.ts`, `qa-api-db.test.ts`, `qa-e2e.spec.ts`, and `qa-server-restart.mjs`.
- **Expected result:** All new automated QA tests pass.
- **Actual result:** `qa-engine-audit.test.ts` passed 23/23; `qa-api-db.test.ts` passed 4/4; `qa-e2e.spec.ts` passed 2/2; `qa-server-restart.mjs` passed.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** Vitest & Playwright run logs in `QA/`
- **Recommended fix:** —

### QA-P11-04
- **Feature:** Workspace isolation, origin/CSRF enforcement, malformed payload handling, and CAS concurrency
- **Preconditions:** Isolated QA servers and multi-session workspaces.
- **Steps to reproduce:** Send cross-origin `POST` (`Origin: https://evil.example`), invalid JSON payload, concurrent commits on same revision, and foreign workspace ID probes.
- **Expected result:** Cross-origin rejected (`403`), malformed JSON rejected (`400`), concurrent commit has exactly 1 winner and 1 `409 STALE_REVISION`, foreign access rejected (`404`/`P2003`).
- **Actual result:** Verified all security and concurrency invariants across API, DB, and Playwright tests.
- **Status:** PASS
- **Severity if failed:** —
- **Supporting evidence:** `QA/tests/qa-e2e.spec.ts`, `tests/integration/persistence.test.ts` (`T25`, `T26`), `tests/browser/changes.spec.ts`
- **Recommended fix:** —

---

## External / Release Gate

### QA-P12-01
- **Feature:** Public hosted URL deployment, production smoke verification, and submission video/LinkedIn
- **Preconditions:** Owner-provisioned Vercel/Neon deployment and candidate links.
- **Steps to reproduce:** Check repository deployment configuration and hosted endpoints.
- **Expected result:** Verified public working URL and submission links.
- **Actual result:** Blocked locally — no Neon/Vercel deployment credentials or public URL are provisioned in the local test environment (tracked as pending in `docs/20_RELEASE_REPORT.md`).
- **Status:** BLOCKED
- **Severity if failed:** —
- **Supporting evidence:** `docs/20_RELEASE_REPORT.md`, `SmartRoster_Knowledge_Pack/progress/CURRENT_STATE.md`
- **Recommended fix:** Deploy to Vercel + Neon, run the production smoke checklist in `docs/20_RELEASE_REPORT.md`, and attach final video/LinkedIn links.
