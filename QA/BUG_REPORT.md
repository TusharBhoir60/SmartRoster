# SmartRoster — QA Bug Report

All defects below were reproduced directly against the running system on commit `11b2414` without modifying application business logic.

| Bug ID | Severity | Title | Location | Status |
|---|---|---|---|---|
| BUG-01 | P1 (High) | PostgreSQL `CHECK` violations (`P2039`) return HTTP 503 `UNAVAILABLE` instead of HTTP 422 validation feedback | `src/app/api/workspace/route.ts`, `src/services/configuration.ts` | Open |
| BUG-02 | P2 (Medium) | Editing Brand or Process on an existing Brand-Process record fails with HTTP 404 `NOT_FOUND` | `src/services/configuration.ts`, `src/components/master-data.tsx` | Open |
| BUG-03 | P2 (Medium) | Accessing the local app via `http://127.0.0.1:<port>` fails CSRF origin validation with HTTP 403 `FORBIDDEN` | `src/app/api/workspace/route.ts` | Open |
| BUG-04 | P2 (Medium) | Hard deletion missing for core master entities & `remove: true` silently ignored by non-strict `masterSchema` | `src/lib/contracts.ts`, `src/services/configuration.ts`, `src/components/master-data.tsx` | Open |
| BUG-05 | P2 (Medium) | No standalone single-day `WORKING ↔ WEEKLY_OFF` edit control outside same-week `OFF_SWAP` | `src/components/roster-grid.tsx`, `src/engine/schemas.ts` | Open |
| BUG-06 | P3 (Low) | Master data `RecordForm` stays in "Add" mode after creating a record and retains stale React `brandId` state | `src/components/master-data.tsx` | Open |
| BUG-07 | P3 (Low) | Typo `"All processs"` in Process perspective filter dropdown | `src/components/roster-grid.tsx` | Open |
| BUG-08 | P3 (Low) | Missing `/favicon.ico` asset triggers HTTP 404 console error on page load | `src/app/` | Open |

---

## Detailed Bug Entries

### BUG-01 · P1 (High) · PostgreSQL `CHECK` constraint failures (`P2039`) return HTTP 503 `UNAVAILABLE`
- **Affected Phases / Test IDs:** `QA-P2-08`, `QA-P4-04`
- **Code Locations:**
  - [src/services/configuration.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/services/configuration.ts#L43-L139)
  - [src/app/api/workspace/route.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/api/workspace/route.ts#L59-L69)
- **Steps to Reproduce:**
  1. Open `Team -> Availability -> New availability event`.
  2. Select employee `Diya Shah`, set `Starts` = `2026-12-16` and `Ends before` = `2026-12-16` (or `2026-12-15`).
  3. Click `Add availability event`.
  4. *(Alternatively, update an Employee with `employmentFrom >= employmentTo`, or Allocation with `exclusiveStartMinute >= exclusiveEndMinute` via `op: "master"`).*
- **Expected Result:** HTTP `400` or `422` (`VALIDATION_FAILED` / `INVALID_INPUT`) with a clear field-level message explaining that the end date/time must be after the start date/time.
- **Actual Result:** `saveRecord` writes to PostgreSQL *before* `assertConfiguration` runs. Under Prisma 7's `@prisma/adapter-pg`, PostgreSQL `SQLSTATE 23514` (`CHECK` constraint violation) surfaces as `PrismaClientKnownRequestError` code **`P2039`**, not `P2004`. `route.ts` line 62 checks only `["P2000", "P2004", "P2010", "P2020"]`, so `P2039` falls through to HTTP **`503 UNAVAILABLE`** (`"SmartRoster could not complete the request. Try reloading data in a moment."`), misleading the user into thinking PostgreSQL/server failed.
- **Supporting Evidence:**
  - Screenshot: `QA/evidence/bug01_p2039_http503_availability.png`
  - Automated tests: `QA/tests/qa-api-db.test.ts`, `QA/tests/qa-e2e.spec.ts`
- **Recommended Fix:**
  1. Validate date/time range ordering (`start < end`) in `masterSchema` / `configurationSchema` refinements *before* DB writes in `saveRecord`.
  2. Add `"P2039"` alongside `"P2004"` in `src/app/api/workspace/route.ts` line 62 so any DB `CHECK` constraint returns HTTP `422 VALIDATION_FAILED`.

---

### BUG-02 · P2 (Medium) · Editing Brand or Process on an existing Brand-Process fails with HTTP 404 `NOT_FOUND`
- **Affected Phases / Test IDs:** `QA-P2-04`
- **Code Locations:**
  - [src/services/configuration.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/services/configuration.ts#L74-L76)
  - [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx#L88)
- **Steps to Reproduce:**
  1. Navigate to `Clients -> Brand processes`.
  2. Select an existing entry (e.g., `Juniper Parcel · Customer support`).
  3. Change the `Brand` dropdown to `Harbor Grain` (or change `Process`) and click `Save changes`.
- **Expected Result:** Either updates the record cleanly (when unreferenced/valid) or disables changing the Brand/Process pair during edit with clear UI guidance.
- **Actual Result:** `saveRecord` runs `tx.brandProcess.updateMany({ where: { ...where, brandId: data.brandId, processId: data.processId }, data: { validFrom: data.validFrom, validTo: data.validTo } })`. Because the `WHERE` filter uses the *new* `brandId`/`processId`, 0 rows match and `checkUpdated(0)` throws `404 NOT_FOUND` (`"The requested workspace or record was not found."`).
- **Supporting Evidence:**
  - Screenshot: `QA/evidence/bug02_brandprocess_edit_404.png`
  - Automated tests: `QA/tests/qa-api-db.test.ts`, `QA/tests/qa-e2e.spec.ts`
- **Recommended Fix:** Make `Brand` and `Process` read-only on `Edit brand process` (matching the pattern of ending `validTo` and creating a new responsibility), or explicitly reject identity changes with HTTP `400`/`422` rather than `404`.

---

### BUG-03 · P2 (Medium) · Local server access at `http://127.0.0.1:<port>` fails CSRF check with HTTP 403 `FORBIDDEN`
- **Affected Phases / Test IDs:** `QA-P1-02`
- **Code Location:**
  - [src/app/api/workspace/route.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/api/workspace/route.ts#L116)
- **Steps to Reproduce:**
  1. Start Next.js with `--hostname 127.0.0.1 --port 3109` (same command shape as `playwright.config.ts`).
  2. Open `http://127.0.0.1:3109/` in Chrome (or `POST http://127.0.0.1:3109/api/workspace` with `Origin: http://127.0.0.1:3109`).
- **Expected Result:** Same-origin loopback requests to `127.0.0.1` succeed.
- **Actual Result:** `request.nextUrl.origin` evaluates to `http://localhost:3109`, mismatching `Origin: http://127.0.0.1:3109` and returning HTTP `403 FORBIDDEN` (`"Workspace actions must originate from this SmartRoster site."`).
- **Supporting Evidence:**
  - `test-results/.../error-context.md`, direct `fetch` comparison (`127_STATUS: 403` vs `LOCALHOST_STATUS: 200`).
- **Recommended Fix:** Derive expected origin from `request.headers.get("host")` (with explicit scheme check) or allow matching loopback aliases (`localhost` / `127.0.0.1` on identical port) in development/local mode.

---

### BUG-04 · P2 (Medium) · Hard deletion missing for core master data & non-strict `masterSchema` silently ignores `remove: true`
- **Affected Phases / Test IDs:** `QA-P2-06`
- **Code Locations:**
  - [src/lib/contracts.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/lib/contracts.ts#L14-L27)
  - [src/services/configuration.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/services/configuration.ts#L43-L128)
  - [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx#L321-L322)
- **Steps to Reproduce:**
  1. Open any Employee, Pod, Brand, Process, Allocation, or Availability record in the UI — no Delete/Remove button exists (only `Holiday` and `CoverageOverride` have `Remove ...`).
  2. Call `updateConfiguration` with `{ kind: "employee", id: "...", remove: true, record: ... }`.
- **Expected Result:** Either guarded hard-delete (for unreferenced records, blocking deletion when dependent records/rosters exist) or strict API rejection of unsupported `remove: true`.
- **Actual Result:** Hard deletion is `NOT IMPLEMENTED` for 9 of 11 editable master data types (users can only deactivate or set `employmentTo`/`validTo`), and the API silently strips `remove: true` and updates the record instead of returning an error.
- **Supporting Evidence:** `QA/tests/qa-api-db.test.ts`, `QA/tests/qa-e2e.spec.ts`
- **Recommended Fix:** Make `masterSchema` objects `.strict()` so unsupported `remove` flags return `400 INVALID_INPUT`; optionally add guarded deletion for unreferenced test/setup records.

---

### BUG-05 · P2 (Medium) · No standalone single-day `WORKING ↔ WEEKLY_OFF` manual roster edit
- **Affected Phases / Test IDs:** `QA-P8-01`
- **Code Locations:**
  - [src/components/roster-grid.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/roster-grid.tsx#L254-L266)
  - [src/engine/schemas.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/engine/schemas.ts#L83-L91)
- **Steps to Reproduce:** Click any working or weekly-off roster cell in Draft view and open the `Edit roster day` dropdown.
- **Expected Result:** Manager can either toggle a day's status (with validation surfacing any resulting `WEEKLY_OFF_VIOLATION` or `COVERAGE_GAP`) or swap weekly offs.
- **Actual Result:** Only `Add authorized backup`, `Remove assignment`, `Move flexible weekly off` (`OFF_SWAP`), and `Unlock future draft item` are available. Direct `SET_STATUS` (`WORKING ↔ WEEKLY_OFF`) does not exist in UI or `changeSchema`.
- **Supporting Evidence:** `QA/tests/qa-e2e.spec.ts`, `QA/tests/qa-api-db.test.ts`
- **Recommended Fix:** Either clarify in UI help text that weekly offs must be moved within the week via `OFF_SWAP` (or adjusted via `weeklyOffCount` on the employee), or add a validated single-day status toggle.

---

### BUG-06 · P3 (Low) · `RecordForm` stays in "Add" mode after submission and retains stale `brandId` state
- **Affected Phases / Test IDs:** `QA-P2-09`
- **Code Location:**
  - [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx#L253,L285-L287)
- **Steps to Reproduce:** In `Team -> Pods`, add `"Empty Pod"` and observe heading/selection after `"Record added."`. In `Clients -> Date overrides`, add an override for `B21` / `B21-CS` and observe state after `"Record added."`.
- **Expected Result:** Either select the newly created record (switching to Edit mode) or cleanly reset all React form states including `brandId`.
- **Actual Result:** The form displays `"Record added."` while keeping `Add pod` / `Add date override` active (making repeated clicks duplicate records); in `Date overrides`, `brandId` React state remains set to `B21` even after the visual `<select>` resets to `Select...`.
- **Supporting Evidence:** `QA/evidence/e2e_step05_min_override.png`, `QA/tests/qa-e2e.spec.ts`
- **Recommended Fix:** Select the returned `id` after create (or reset `brandId` and bump `editor` key on successful add).

---

### BUG-07 · P3 (Low) · Typo `"All processs"` in Process perspective filter dropdown
- **Affected Phases / Test IDs:** `QA-P7-02`
- **Code Location:**
  - [src/components/roster-grid.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/roster-grid.tsx#L107)
- **Steps to Reproduce:** Generate a roster, click `Process` perspective, and inspect the `Process` filter `<select>`.
- **Expected Result:** Default option reads `"All processes"`.
- **Actual Result:** Renders `"All processs"` (`"process" + "s"`).
- **Supporting Evidence:** `QA/evidence/e2e_step11_view_process.png`
- **Recommended Fix:** Replace ``All ${perspective.toLowerCase()}s`` with a lookup (`Pod -> All pods`, `Brand -> All brands`, `Process -> All processes`).

---

### BUG-08 · P3 (Low) · Missing `/favicon.ico` triggers HTTP 404 console error
- **Affected Phases / Test IDs:** `QA-P1-04`
- **Code Location:** `src/app/` (no `favicon.ico` or icon file present)
- **Steps to Reproduce:** Open `http://localhost:3108/` in Chrome with DevTools console open.
- **Expected Result:** Zero console errors on page load.
- **Actual Result:** Browser logs `"Failed to load resource: the server responded with a status of 404 (Not Found)"` for `/favicon.ico` (`FAVICON_STATUS: 404`).
- **Supporting Evidence:** `QA/tests/qa-e2e.spec.ts`, `QA/tests/qa-server-restart.mjs`
- **Recommended Fix:** Add `src/app/icon.svg` or `src/app/favicon.ico`.
