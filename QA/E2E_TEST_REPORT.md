# SmartRoster — End-to-End Browser Test Report

## Test Environment
- **Server:** Next.js `16.5.0` production build (`npm run build && npm run start -- --hostname 127.0.0.1 --port 3108` / `3109`)
- **Browser:** Google Chrome `154.0.8037.57` via Playwright `1.65.2` (`1360×900` viewport)
- **Database:** Isolated PostgreSQL `14` (`smartroster_browser_qa`, migrated cleanly, primary `smartroster` untouched)
- **Automated Suites Executed:**
  1. `QA/tests/qa-e2e.spec.ts` (`2/2` passed, `13.7s`)
  2. `QA/tests/qa-server-restart.mjs` (`SERVER_RESTART_PERSISTENCE_PASS`)
  3. Existing repo browser suite `npm run test:e2e` (`16/16` passed, `47.5s`)

---

## 20-Step Operations Manager Workflow (`QA-P10-01`)

| Step | Action Performed in Browser | Expected Outcome | Observed Result & Evidence | Status |
|---:|---|---|---|---|
| 1 | Open `/` dashboard | App boots, creates isolated workspace, shows counts | Loaded `32 employees · 25 brands · 4 pods` (`e2e_step01_dashboard.png`) | **PASS** |
| 2 | Open `Team` → Employees & Pods; `Clients` → Brands & Processes | Master entities visible | Verified Employees, `North · Lead: Aarav Rao`, Brands, Processes | **PASS** |
| 3 | Inspect single-resource (`Juniper Parcel`) & multi-resource (`Cloudberry Goods`) brands | Both brand patterns visible | Verified in `Clients` and `Brand` view | **PASS** |
| 4 | Inspect/configure operating rules | Operating modes & overrides configurable | Verified recurring modes and rules | **PASS** |
| 5 | Configure minimum staffing override (`B21-CS`, `2026-12-17`, min `2`) | Override persists in DB | `"Record added."` shown (`e2e_step05_min_override.png`) | **PASS** |
| 6 | Inspect holidays (`Dec 25`), availability (`LEAVE`, `COMP_OFF`, `EMPLOYEE_HOLIDAY`), and offs | Availability & holidays distinct | Confirmed `Anil Nair · Comp off` and `December demo holiday` | **PASS** |
| 7 | Click `Generate roster` for December 2026 | Full 32-employee draft generated | `100%` fulfilled (`1,212 of 1,212 req  uired slots` including Dec 17 min=2 override), `1,179` process-days, `0` gaps (`e2e_step07_december_generated.png`) | **PASS** |
| 8 | Independently verify generated roster via `verifyPlanIndependently` | 0 independent oracle violations | `oracle.violations === []`, `B21-CS` `2026-12-17` = `2/2` | **PASS** |
| 9 | Review Conflicts and warnings panel | 0 mandatory conflicts | `"No mandatory conflicts for this roster."`, `Validated` badge shown | **PASS** |
| 10 | Resolve feasible conflicts (verified via override + subsequent leave resolution) | Conflicts resolve cleanly | Verified `0` missing slots after generation and after backup resolution | **PASS** |
| 11 | Review all 5 roster views (`Company`, `Pod`, `Brand`, `Process`, `Employee`) | Accurate filtering & consistent statuses | All 5 views verified (`e2e_step11_view_*.png`); minor P3 typo `"All processs"` noted (`BUG-07`) | **PASS** |
| 12 | Click `Publish draft` | Draft transitions to `Published 1` | `"Roster published. Its snapshot is now preserved."` (`e2e_step12_published.png`) | **PASS** |
| 13 | Open `Preview a change`, select `Aarav Rao` (`E01`), `Leave` starting `2026-12-16` | Change preview evaluates cross-brand leave | Preview loaded impact table (`e2e_step14_leave_preview_gaps.png`) | **PASS** |
| 14 | Verify all affected coverage gaps | 3 affected duties across 2 brands | `0 → 3 missing slots`: `Juniper Parcel · CS`, `Juniper Parcel · NDR`, `Cedar Loom · CS` | **PASS** |
| 15 | Assign suggested eligible backups (`Kabir Das` + `Nisha Sethi`) and save | Combined backups accepted & saved to Draft 2 | `"Change and selected backups saved to a new draft."` (`e2e_step18_backup_resolved.png`) | **PASS** |
| 16 | Revalidate the revised draft | `0` missing slots, `Publish draft` enabled | `100%` fulfilled, `0` mandatory conflicts, `Publish draft` enabled | **PASS** |
| 17 | Confirm original employee (`E01`) remains on leave | `E01` on `2026-12-16` displays `L` with 0 assignments | Cell `employee-E01-2026-12-16` = `L`, API `assignments: []` | **PASS** |
| 18 | Independently verify coverage restored without new conflicts | 0 oracle violations on repaired plan | `resolvedOracle.violations === []` | **PASS** |
| 19 | Attempt to export roster | Export if supported | No export/CSV UI button or endpoint exists (`NOT IMPLEMENTED`) | **NOT IMPLEMENTED** |
| 20 | Refresh browser (`page.reload()`) & restart server (`qa-server-restart.mjs`) | Draft, Published snapshot, and leave state persist | Reload showed `100%`, `E01` = `L`, `Live operations` (`e2e_step20_after_refresh.png`); full server restart preserved `100%` and `Published snapshot` (`phase1_after_server_restart.png`) | **PASS** |

---

## Additional Browser Probes Executed (`QA/tests/qa-e2e.spec.ts`)
- **Console / Network Error Audit:** `0` JS `pageerror`s and `0` unexpected `/api/workspace` errors during normal workflows; `GET /favicon.ico` returns `404` (`BUG-08`).
- **Loopback Origin Probe (`127.0.0.1` vs `localhost`):** Verified `http://127.0.0.1:3108` fails CSRF origin check (`403`) while `http://localhost:3108` succeeds (`BUG-03`).
- **UI Bug Reproductions:**
  - `Team -> Availability` invalid date range (`2026-12-16` to `2026-12-16`) returned HTTP `503 UNAVAILABLE` (`BUG-01`, `bug01_p2039_http503_availability.png`).
  - `Clients -> Brand processes` changing Brand on existing responsibility returned HTTP `404 NOT_FOUND` (`BUG-02`, `bug02_brandprocess_edit_404.png`).
- **Month Switching & Empty States:** Verified `2026-12` (31 columns), `2026-11` (30 columns), `2027-02` (28 columns, `INCOMPLETE_CONTEXT` without Jan published), `2028-02` (29 leap-year columns), and empty pod filter state (`Empty Pod`, `phase7_empty_pod_filter.png`).
- **Manual Roster Cell Controls:** Verified `ASSIGN_BACKUP` (locked), `UNLOCK`, `REMOVE_ASSIGNMENT`, `Closed` cell inspection, and absence of standalone single-day `WORKING ↔ WEEKLY_OFF` toggle (`BUG-05`).
