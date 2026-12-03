# SmartRoster — Post-QA Remediation Fix Summary

This document summarizes all code and regression-suite changes implemented after the initial QA audit on branch `feat/change-workflow-audit-hardening` (baseline commit `11b2414`).

## Architectural Guarantees Preserved
- **No unnecessary scheduler rewrite:** Core scheduling (`src/engine/planner.ts`, `repair.ts`, `offs.ts`, `validator.ts`) and constraint strictness remain intact. Mandatory leave, weekly-off entitlements, work streaks, capacity limits, exclusive shifts, incompatibility groups, and published snapshot immutability triggers (`smartroster_immutable_run`) were preserved without relaxation.
- **No out-of-scope optional features added:** Unattended auto-regeneration, AI explanations, approval workflows, notifications, and CSV export remain out of scope as intentional non-requirements / deferred enhancements.

---

## Summary of Implemented Remediations

### 1. BUG-01 — Master Data Date/Time Validation & Prisma `P2039` Handling
- **Files Modified:** [src/lib/contracts.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/lib/contracts.ts), [src/app/api/workspace/route.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/api/workspace/route.ts), [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx)
- **Changes Made:**
  1. Added `editableRecord` validation refinements in `src/lib/contracts.ts` rejecting invalid intervals **before** PostgreSQL writes:
     - Employee: `employmentFrom < employmentTo` (when `employmentTo` is set)
     - Brand, Responsibility (`brandProcesses`), Coverage Rule: `validFrom < validTo` (when `validTo` is set)
     - Allocation: `validFrom < validTo`, plus `(exclusiveStartMinute == null) === (exclusiveEndMinute == null)` and `exclusiveStartMinute < exclusiveEndMinute`
     - Availability: `startDate < endDateExclusive`
  2. Kept `src/engine/schemas.ts` untouched so engine-level `reasonCode: "exclusiveWindow"` checks remain intact.
  3. Updated `src/app/api/workspace/route.ts` line 62 to map Prisma `P2039` explicitly when `meta.driverAdapterError.cause.code === "23514"` (PostgreSQL `CHECK` constraint violation) to HTTP `422 VALIDATION_FAILED`, without masking unrelated `P2039` or database connectivity errors.
  4. Converted `RecordForm` in `src/components/master-data.tsx` from React 19 uncontrolled form `action` resets to controlled `onSubmit` handling so failed submissions (`400` / `409` / `422`) preserve all user-entered field values.

### 2. BUG-02 — Brand-Process Identity Protection
- **Files Modified:** [src/services/configuration.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/services/configuration.ts), [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx)
- **Changes Made:**
  1. In `saveRecord` (`case "responsibility"`), existing records are now fetched by `{ workspaceId, id: recordId }`. Missing IDs still return `404 NOT_FOUND`, whereas attempting to change `brandId` or `processId` on an existing responsibility now fails explicitly with `400 INVALID_INPUT` rather than silently misreporting `404`.
  2. In `master-data.tsx`, editing an existing `BrandProcess` renders `Brand` and `Process` dropdowns as `disabled` alongside hidden inputs and helper guidance instructing managers to end-date (`Ends before`) the existing responsibility and add a new one instead of mutating historical identity.

### 3. BUG-03 — Origin & CSRF Validation (`localhost` / `127.0.0.1` / `[::1]` + Production Proxy Config)
- **Files Created / Modified:** [src/lib/origin.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/lib/origin.ts), [src/app/api/workspace/route.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/api/workspace/route.ts)
- **Changes Made:**
  1. Extracted `isLoopbackHostname` and `isAllowedWorkspaceRequest` in `src/lib/origin.ts` to replace naive `origin === request.nextUrl.origin` comparison (Next.js `NextURL` normalizes `127.0.0.1` / `[::1]` to `localhost`).
  2. Allows exact same-origin matches, explicit allowlisted origins (`APP_ORIGIN`, `ALLOWED_ORIGINS`, `VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL`), and matching loopback aliases **only** when protocol, port, and `Host` align.
  3. Rejects `sec-fetch-site: cross-site`, missing/malformed `Origin`, mismatched ports, cross-origin requests, and requests with mismatched `x-forwarded-host` or `x-forwarded-proto` headers (HTTP `403 FORBIDDEN`).

### 4. BUG-04 — Strict API Field Rejection & Deactivation Semantics
- **Files Modified:** [src/lib/contracts.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/lib/contracts.ts), [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx)
- **Changes Made:**
  1. Added `.strict()` across all outer `masterSchema` variants (as well as `editableRecord`, `selectionSchema`, and `UNLOCK` in `changeSchema`), so unsupported `remove: true` on non-removable master entities throws `400 INVALID_INPUT` (`Unrecognized key`) instead of silently stripping `remove: true` and mutating the row.
  2. Preserved compatibility with callers spreading existing entities containing `id` into `record` by allowing optional `id` inside `editableRecord` while stripping `id` cleanly before `saveRecord` (and rejecting unknown keys such as `remove` inside `record`).
  3. Preserved historical immutability (no unrestricted hard deletion) and added entity-specific deactivation/end-dating guidance in `MasterData`, plus cleanly clearing selection on supported `remove` actions (`Holiday`, `CoverageOverride`).

### 5. BUG-05 — Weekly-Off Editing Policy & Guidance
- **Files Modified:** [src/components/roster-grid.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/roster-grid.tsx)
- **Changes Made:**
  - Retained the engine-validated `OFF_SWAP` mechanism and `weeklyOffCount` master configuration rather than introducing an unvalidated single-day status toggle.
  - Added clear inline guidance in `CellDetails` explaining that flexible weekly offs move within the same planning week (`OFF_SWAP`), keeping mandatory weekly-off entitlements preserved.

### 6. BUG-06 — Master Data Form State & Post-Submit Behavior
- **Files Modified:** [src/components/workspace-app.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/workspace-app.tsx), [src/components/master-data.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/master-data.tsx)
- **Changes Made:**
  1. `WorkspaceApp.saveMaster` now returns `saved.id`.
  2. Upon creation, `MasterData` invokes `onRecordSaved(nextKey, "Record added.")` to immediately select and switch the newly created record into Edit mode (preventing duplicate submissions from repeated clicks and immediately enabling follow-on actions such as setting a new Pod's lead), while resetting dependent `brandId` override state.

### 7. BUG-07 & BUG-08 — UI Polish & Favicon
- **Files Modified / Added:** [src/components/roster-grid.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/roster-grid.tsx), [src/app/icon.svg](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/icon.svg), [src/app/favicon.ico](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/favicon.ico)
- **Changes Made:**
  - Replaced `All ${perspective.toLowerCase()}s` with exact option labels including `"All processes"` (`BUG-07`).
  - Added `src/app/icon.svg` and a 1,150-byte 16x16 32-bit RGBA `src/app/favicon.ico` (`BUG-08`), eliminating the `404` console error across all routes.

### 8. Warning Volume Audit & Collapsible Grouping
- **Files Modified:** [src/components/workspace-app.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/workspace-app.tsx), [src/app/globals.css](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/globals.css)
- **Findings & Changes:** Audited exact December 2026 warnings (`32` `BOUNDARY_PROVISIONAL` + `135..138` `PRIMARY_ONLY_SHORTAGE`); confirmed zero duplicates and legitimate operational meaning; grouped conflicts and warnings by `code` in collapsible `<details>` (`.conflict-groups`) without suppressing any warning. See [WARNING_ANALYSIS.md](WARNING_ANALYSIS.md).

### 9. Incomplete-Context Handling UX (`INCOMPLETE_CONTEXT`)
- **Files Modified:** [src/components/workspace-app.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/workspace-app.tsx)
- **Changes Made:**
  - When `generate()` returns `outcome === "INCOMPLETE_CONTEXT"` (e.g., jumping straight to `2027-02` without prior published `2027-01`), the banner displays a clear warning notice (`"Draft generated with incomplete boundary context. Publish the prior month or add known boundary statuses in Settings before publishing."`) rather than green `"Draft generated and validated."`, accompanied by an actionable `.publish-hint` callout and disabled `Publish draft`.
  - Grouped `BOUNDARY_CONTEXT_MISSING` (`186` items) in collapsible summary groups while keeping individual details inspectable on expand.

### 10. Strengthened Independent QA Oracle & Automated Regression Suites
- **Files Modified / Added:** [QA/tests/qa-db-safety.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/QA/tests/qa-db-safety.ts), [QA/tests/qa-independent-oracle.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/QA/tests/qa-independent-oracle.ts), [QA/tests/qa-engine-audit.test.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/QA/tests/qa-engine-audit.test.ts), [QA/tests/qa-api-db.test.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/QA/tests/qa-api-db.test.ts), [QA/tests/qa-e2e.spec.ts](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/QA/tests/qa-e2e.spec.ts), [QA/tests/qa-server-restart.mjs](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/QA/tests/qa-server-restart.mjs)
- **Improvements:**
  - Hardened oracle to verify boundary streak extensions (`STREAK_EXCEEDED` into future boundary guards, `STREAK_BOUNDARY_MISSING`), authoritative guard integrity (`GUARD_AUTHORITATIVE_MISMATCH`, `GUARD_AUTHORITATIVE_MISSING`, `GUARD_UNVERIFIED_SOURCE`, `GUARD_FIXED_OFF_MISSED`), outer guard week overflow (`OUTER_GUARD_OFF_OVERFLOW`), and release validity/uniqueness (`INVALID_PRIMARY_RELEASE`, `DUPLICATE_PRIMARY_RELEASE`, `OBSOLETE_OR_INVALID_PRIMARY_RELEASE`).
  - Added deliberate plan corruption tests (`QA-ORACLE-CORRUPT`), warning breakdown assertions (`QA-WARN-01`), origin/CSRF proxy matrix (`QA-BUG-03`), local QA database URL guard (`assertSafeLocalDbUrl`), and full regression Playwright coverage (`QA-REG-01` + `QA-REG-E2E-14`).
