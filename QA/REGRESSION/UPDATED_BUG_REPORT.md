# SmartRoster — Updated Bug Report (Post-Remediation)

Baseline defects were identified on commit `11b2414` (`QA/BUG_REPORT.md`). All `8` defects (`BUG-01`–`BUG-08`) have been addressed and verified via automated Vitest, Playwright (Google Chrome), PostgreSQL persistence, and server-restart regression suites using isolated local databases (`smartroster_test_qa` and `smartroster_browser_qa`).

## Summary Matrix

| Bug ID | Severity | Title | Initial Status | Post-Fix Status | Verification Evidence |
|---|---|---|---|---|---|
| **BUG-01** | P1 (High) | Invalid master date/time ranges surfaced as HTTP 503 (`P2039`) | Open | **Closed — Fixed** | `QA-P2-01..08` (`qa-api-db.test.ts`), `QA-REG-01` (`fix_bug01_400_preserved_form.png`), `route.ts` `P2039` (`23514`) -> 422 |
| **BUG-02** | P2 (Medium) | Brand-Process Brand/Process edit returned HTTP 404 | Open | **Closed — Fixed** | `QA-P2-01..08` (`qa-api-db.test.ts`), `QA-REG-01` (`fix_bug02_readonly_brand_process.png`) |
| **BUG-03** | P2 (Medium) | `http://127.0.0.1:<port>` failed CSRF origin check (HTTP 403) | Open | **Closed — Fixed** | `QA-BUG-03` (`qa-engine-audit.test.ts`), `QA-REG-01` (`fix_bug03_127_loopback_ok.png`) |
| **BUG-04** | P2 (Medium) | Missing core hard delete & non-strict `masterSchema` ignoring `remove: true` | Open | **Closed — Hardened by Policy** | `QA-P2-01..08` (strict `remove: true` rejection -> 400), UI deactivation/end-date guidance (`fix_bug06_created_record_selected.png`) |
| **BUG-05** | P2 (Medium) | No standalone single-day `WORKING ↔ WEEKLY_OFF` toggle outside `OFF_SWAP` | Open | **Closed — Documented & Guided** | `QA-P3/P4/P8` (`SET_STATUS` rejected, fixed off swap rejected), `QA-REG-01` swap guidance check |
| **BUG-06** | P3 (Low) | `RecordForm` stayed in Add mode after submit & kept stale `brandId` | Open | **Closed — Fixed** | `QA-REG-01` (`fix_bug06_created_record_selected.png`: selects newly created record in Edit mode) |
| **BUG-07** | P3 (Low) | Typo `"All processs"` in Process filter dropdown | Open | **Closed — Fixed** | `QA-REG-01` (`All processes` count = 1, `All processs` count = 0) |
| **BUG-08** | P3 (Low) | Missing `/favicon.ico` triggered 404 console error | Open | **Closed — Fixed** | `QA-REG-01` (`FAVICON` status 200, 0 console errors), `qa-server-restart.mjs` (`FAVICON_STATUS: 200`, `PRE_RESTART_CONSOLE_ERRORS: []`) |

---

## Detailed Defect Resolution Records

### BUG-01 · P1 · Pre-DB Date/Time Validation & Prisma `P2039` Handling
- **Resolution:**
  - Added schema-level date/time ordering checks in [src/lib/contracts.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/lib/contracts.ts) (`editableRecord`) covering Employee (`employmentFrom < employmentTo`), Brand / Responsibility / Rule (`validFrom < validTo`), Allocation (`validFrom < validTo`, paired `exclusiveStartMinute`/`exclusiveEndMinute` with `start < end`), and Availability (`startDate < endDateExclusive`).
  - Updated [src/app/api/workspace/route.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/api/workspace/route.ts) to catch Prisma `P2039` when `meta.driverAdapterError.cause.code === "23514"` and return HTTP `422 VALIDATION_FAILED`, preserving failure propagation for unrelated DB errors.
  - Updated `RecordForm` in [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx) to submit via `onSubmit` so invalid submissions return HTTP `400` (`"Availability end date must be after the start date."`), leave workspace revision unchanged, and preserve user-entered inputs (`fix_bug01_400_preserved_form.png`).
- **Verification Status:** Verified in API/DB (`qa-api-db.test.ts` + `persistence.test.ts`) and Chrome (`QA-REG-01`).

### BUG-02 · P2 · Brand-Process Identity Integrity on Edit
- **Resolution:**
  - Updated `saveRecord` (`case "responsibility"`) in [src/services/configuration.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/services/configuration.ts) to query by `{ workspaceId, id: recordId }`, returning `400 INVALID_INPUT` if `brandId` or `processId` differs from the existing record (`404 NOT_FOUND` only if no row matches).
  - Updated [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx) so `Brand` and `Process` dropdowns are disabled (`readOnly`) on `Edit brand process`, with helper text guiding managers to set an end date and create a new responsibility (`fix_bug02_readonly_brand_process.png`).
- **Verification Status:** Verified in API/DB (`qa-api-db.test.ts`) and Chrome (`QA-REG-01`).

### BUG-03 · P2 · Loopback Origin Validation & Proxy Safety
- **Resolution:**
  - Implemented `isAllowedWorkspaceRequest` and `isLoopbackHostname` in [src/lib/origin.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/lib/origin.ts), wired into [src/app/api/workspace/route.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/api/workspace/route.ts).
  - Loopback hosts (`localhost`, `127.0.0.1`, `[::1]`) succeed on matching scheme, port, and `Host` without accepting unvalidated forwarded headers, mismatched ports, or `sec-fetch-site: cross-site`. Production allowlisting explicitly checks `APP_ORIGIN`, `ALLOWED_ORIGINS`, and Vercel deployment env variables.
- **Verification Status:** Verified in `QA-BUG-03` (`qa-engine-audit.test.ts`) and Chrome (`fix_bug03_127_loopback_ok.png`, plus `403` on mismatched port `127.0.0.1:9999` and `https://evil.example`).

### BUG-04 · P2 · Strict `remove` Rejection & Historical Immutability Semantics
- **Resolution & Policy Decision:**
  - Unrestricted hard deletion for Employees, Pods, Brands, Processes, Brand Processes, Rules, Allocations, Availability, and Guards remains **intentionally unimplemented** so historical allocations and published roster snapshots never develop orphaned or rewritten references; managers deactivate entities (`active: false`) or end-date them (`validTo`/`employmentTo`), which excludes future dates cleanly while keeping past records auditable.
  - Added `.strict()` across `masterSchema` variants in [src/lib/contracts.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/lib/contracts.ts), so sending `remove: true` on non-removable entities throws `400 INVALID_INPUT` (`Unrecognized key`) rather than silently updating rows. Added contextual deactivation/end-dating guidance in `MasterData`, while keeping `Holiday` and `CoverageOverride` removal functional and clearing selection cleanly afterward.
- **Verification Status:** Verified in `qa-api-db.test.ts` (strict rejection + `validTo` stopping future backup scheduling) and `persistence.test.ts` (`19/19`).

### BUG-05 · P2 · Validated `OFF_SWAP` Weekly-Off Editing & Policy Documentation
- **Resolution & Design Decision:**
  - Direct single-day `WORKING ↔ WEEKLY_OFF` toggling (`SET_STATUS`) remains **intentionally not implemented** because unconstrained ad-hoc single-day toggles would silently violate mandatory per-week `weeklyOffCount` entitlements unless paired with a compensatory status change or employee configuration update.
  - Preserved the atomic, validated same-week `OFF_SWAP` workflow in [src/components/roster-grid.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/roster-grid.tsx) (`CellDetails`) and added clear helper text explaining same-week flexible off swaps and `weeklyOffCount` policy.
- **Verification Status:** Verified in `QA-P3/P4/P8` (`qa-api-db.test.ts`), `QA-REG-01` (guidance text visible), and `tests/browser/roster.spec.ts` (`T20/T29`).

### BUG-06 · P3 · Master Data Form Post-Create Selection & State Reset
- **Resolution:** Updated `saveMaster` in [src/components/workspace-app.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/workspace-app.tsx) and `MasterData` in [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx) so creating a record selects its returned `id` in Edit mode (`onRecordSaved(nextKey, "Record added.")`) and resets dependent `brandId` state, preventing duplicate creation on double/repeated submit.
- **Verification Status:** Verified in Chrome (`QA-REG-01`, `fix_bug06_created_record_selected.png`).

### BUG-07 · P3 · Process Filter Dropdown Label Typo
- **Resolution:** Fixed `"All processs"` to `"All processes"` in [src/components/roster-grid.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/roster-grid.tsx).
- **Verification Status:** Verified in Chrome (`QA-REG-01`).

### BUG-08 · P3 · Missing Favicon Asset (`404` Console Error)
- **Resolution:** Added [src/app/icon.svg](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/icon.svg) and [src/app/favicon.ico](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/favicon.ico) (1,150-byte 16×16 32-bit RGBA `.ico`).
- **Verification Status:** Verified `200 OK` on `/favicon.ico` and `0` console errors across `Roster`, `Team`, `Clients`, and `Settings` in `QA-REG-01` and `qa-server-restart.mjs`.
