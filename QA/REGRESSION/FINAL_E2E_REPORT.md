# SmartRoster — Final End-to-End Browser & Lifecycle Test Report

## Test Environment
- **Server:** Next.js `16.5.0` production build (`npm run build && npm run start -- --hostname 127.0.0.1 --port 3108` / `3109`)
- **Browser:** Google Chrome via Playwright `1.65.2` (`1360×900` viewport)
- **Database:** Isolated migrated local PostgreSQL `14` (`smartroster_browser_qa`; primary `smartroster` untouched at `6` workspaces / `11` runs)
- **Automated Suites Executed After Final Edit ([02_db_browser_restart.log](logs/02_db_browser_restart.log)):**
  1. `npm run test:e2e` (`tests/browser/`): **`16 / 16` PASS** (`49.0 s`)
  2. `QA/tests/qa-e2e.spec.ts` (`QA-REG-01` + `QA-REG-E2E-14`): **`2 / 2` PASS** (`15.9 s`)
  3. `node QA/tests/qa-server-restart.mjs`: **`SERVER_RESTART_PERSISTENCE_PASS`**

---

## Part A: Post-Fix Regression & Edge-Case Verification (`QA-REG-01` — `9.4 s`)

| Check | Verified Behavior in Chrome | Screenshot Evidence | Status |
|---|---|---|---|
| **Favicon & Zero Console Errors (`BUG-08`)** | `GET /favicon.ico` returned `200`; `0` console errors, `0` page errors, `0` `/api/workspace` errors across `Roster`, `Team`, `Clients`, and `Settings`. | — | **PASS** |
| **Loopback `127.0.0.1` Origin + Strict CSRF (`BUG-03`)** | Fresh browser context at `http://127.0.0.1:3108/` generated a `100%` Dec roster; mismatched port (`127.0.0.1:9999`) and cross-origin (`https://evil.example`) returned HTTP `403`. | [fix_bug03_127_loopback_ok.png](screenshots/fix_bug03_127_loopback_ok.png) | **PASS** |
| **Pre-DB Date Validation & Form Preservation (`BUG-01`)** | Submitting `E02` (`Diya Shah`) Leave `2026-12-16` to `2026-12-16` with note `"Preserved note after error"` returned HTTP `400 INVALID_INPUT` with alert `"Availability end date must be after the start date."` and preserved all form fields. | [fix_bug01_400_preserved_form.png](screenshots/fix_bug01_400_preserved_form.png) | **PASS** |
| **Read-Only Brand-Process Identity (`BUG-02`)** | Selecting `Juniper Parcel · Customer support` disables `Brand` and `Process` dropdowns and displays immutable-identity end-date guidance. | [fix_bug02_readonly_brand_process.png](screenshots/fix_bug02_readonly_brand_process.png) | **PASS** |
| **Post-Create Selection & Form State (`BUG-06` & `BUG-04`)** | Creating `"Quality Pod"` transitions immediately to `Edit pod` (`"Record added."`), keeps `1` sidebar entry (preventing duplicates), and shows deactivation guidance. | [fix_bug06_created_record_selected.png](screenshots/fix_bug06_created_record_selected.png) | **PASS** |
| **Warning Grouping & Typo Fix (`BUG-07` & Finding 8)** | Dec 2026 displays `167` warnings grouped cleanly into `32 · Provisional next-month guard reservations` and `135 · Backup coverage relied upon`; Process filter shows `"All processes"`. | [fix_warn_grouped_december.png](screenshots/fix_warn_grouped_december.png) | **PASS** |
| **Weekly-Off Swap Guidance (`BUG-05`)** | Selecting `swap` in `CellDetails` explains same-week flexible off swapping. | — | **PASS** |
| **Incomplete Context UX (`2027-02`) & Sequential Publication (`Dec -> Jan -> Feb`)** | Jumping to `2027-02` displays amber incomplete-context notice + `Publish draft` disabled + `186 · Missing boundary context` group; publishing `2026-12` then `2027-01` then regenerating `2027-02` produces `100%` (`1,104` slots) `Draft generated and validated.` with `Publish draft` enabled. | [fix_incomplete_context_feb2027.png](screenshots/fix_incomplete_context_feb2027.png) · [fix_sequential_feb2027_valid.png](screenshots/fix_sequential_feb2027_valid.png) | **PASS** |

---

## Part B: Continuous 14-Step December 2026 Roster Lifecycle (`QA-REG-E2E-14` + Restart)

| Step | Action Performed | Observed Result & Oracle / Screenshot Evidence | Status |
|---:|---|---|---|
| 1 | Generate December 2026 draft | `100%` fulfilled (`1,211` slots), `0` missing headcount ([lifecycle_01_generated.png](screenshots/lifecycle_01_generated.png)) | **PASS** |
| 2 | Verify coverage via independent oracle | `verifyPlanIndependently` -> `oracle1.violations === []`, `1211/1211` | **PASS** |
| 3 | Publish draft (`Published 1`) | `"Roster published. Its snapshot is now preserved."`, `Published 1` ([lifecycle_03_published1.png](screenshots/lifecycle_03_published1.png)) | **PASS** |
| 4 | Preview Aarav Rao (`E01`) leave on Dec 16 | Impact panel shows `0 → 3 missing slots` ([lifecycle_04_preview_e01_leave.png](screenshots/lifecycle_04_preview_e01_leave.png)) | **PASS** |
| 5 | Inspect all 3 affected duties | `Juniper Parcel · CS`, `Juniper Parcel · NDR`, `Cedar Loom · CS` listed (`3` rows) | **PASS** |
| 6 | Apply eligible backups (`Kabir Das` + `Nisha Sethi`) | `"Change and selected backups saved to a new draft."` ([lifecycle_06_repaired_draft2.png](screenshots/lifecycle_06_repaired_draft2.png)) | **PASS** |
| 7 | Confirm gaps resolved & no mandatory conflicts | `missingHeadcount = 0`, `"No mandatory conflicts for this roster."` | **PASS** |
| 8 | Confirm `E01` remains on leave | Cell `E01-2026-12-16` = `L`; API `assignments: []` | **PASS** |
| 9 | Independently verify repaired draft via oracle | `oracle2.violations === []` | **PASS** |
| 10 | Publish repaired draft as `Published 2` | `Published 2` saved ([lifecycle_10_published2.png](screenshots/lifecycle_10_published2.png)) | **PASS** |
| 11 | Inspect original `Published 1` snapshot | `Published 1` preserved (`E01` Dec 16 = `W`, byte-identical `plan`) ([lifecycle_11_published1_unchanged.png](screenshots/lifecycle_11_published1_unchanged.png)) | **PASS** |
| 12 | Inspect `Live operations` view | Shows `0` missing slots, `E01` = `L`, `100%` ([lifecycle_12_live_operations.png](screenshots/lifecycle_12_live_operations.png)) | **PASS** |
| 13 | Refresh browser (`page.reload()`) | Retains `100%`, `Published 2`, `E01` = `L`, `169` warnings ([lifecycle_13_after_refresh.png](screenshots/lifecycle_13_after_refresh.png)) | **PASS** |
| 14 | Terminate Next.js (`SIGTERM`), start fresh server, reload with saved session cookie (`qa-server-restart.mjs`) | `FAVICON_STATUS: 200`, `PRE_RESTART_CONSOLE_ERRORS: []`, `AFTER_RESTART_FULFILLED: 100%`, `AFTER_RESTART_PUBLISHED2: true`, `AFTER_RESTART_PUB2_E01: L`, `AFTER_RESTART_PUB1_E01: W` ([lifecycle_14_after_server_restart.png](screenshots/lifecycle_14_after_server_restart.png)) | **PASS** |
