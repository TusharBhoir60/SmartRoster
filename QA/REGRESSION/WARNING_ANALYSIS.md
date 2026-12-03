# SmartRoster — Warning Volume & Grouping Investigation (`167` / `168` / `169` / `170`)

## Background
During initial QA testing on December 2026, a healthy 100%-covered draft showed **`167` warnings and preferences** (`168` after adding a `B21-CS` Dec 17 `minimum = 2` override, `169` when repairing `E01` Dec 16 leave directly on the baseline seed, and `170` when repairing `E01` Dec 16 leave on top of the Dec 17 override). This investigation audited exact warning codes, counts, root causes, duplication checks, and UI presentation.

---

## Exact Warning Breakdown by Code (`QA-WARN-01` & Lifecycle Audit)

| Scenario State (December 2026) | Mandatory Errors | `BOUNDARY_PROVISIONAL` (`WARNING`) | `PRIMARY_ONLY_SHORTAGE` (`WARNING`) | Total Warnings | Total Missing Slots |
|---|---:|---:|---:|---:|---:|
| **Healthy Seed Baseline (`createDemoInput()`)** | `0` | **`32`** | **`135`** | **`167`** | `0` |
| **+ `B21-CS` `2026-12-17` `minimum = 2` override** | `0` | **`32`** | **`136`** (`+1`) | **`168`** | `0` |
| **+ `E01` Dec 16 Leave repaired on Baseline (14-step E2E)** | `0` | **`32`** | **`137`** (`+2`) | **`169`** | `0` |
| **+ `E01` Dec 16 Leave repaired on Baseline + Dec 17 Override (`QA-WARN-01`)** | `0` | **`32`** | **`138`** (`+3`) | **`170`** | `0` |

### Why Each Delta Occurs
1. **`BOUNDARY_PROVISIONAL` (`32` warnings):**
   - Emitted **exactly once per active employee (`E01`–`E32`)** because planning December 2026 checks a 6-day forward streak horizon reaching into `2027-01-01..06`, and January 2027 has not been generated/published yet (`PROVISIONAL` boundary guards).
   - Zero duplication (`1` per employee). Once `2027-01` and `2027-02` are sequentially generated and published, these transitional boundary notices do not emit for already-published contiguous boundary dates (as reflected in `fix_sequential_feb2027_valid.png` where warnings drop to `156`).
2. **`PRIMARY_ONLY_SHORTAGE` (`135` base / `+1` override / `+2` E01 leave):**
   - Emitted once per `(brandProcessId, date)` where the assigned **PRIMARY** owners alone are fewer than `required` on an open day (e.g., primary employee is on weekly off, leave, holiday, or `required = 2` with 1 primary owner), signaling that **BACKUP** coverage is relied upon to satisfy `100%` coverage.
   - **Baseline (`135`):** Across 25 brands (41 responsibilities) in December 2026, primary employees take ~4–5 scheduled weekly offs across the month plus planned leaves/holidays; on those ~135 responsibility-days, backups legitimately fill in.
   - **`B21-CS` `2026-12-17` `minimum = 2` (`+1` -> `136`):** Raising demand to `2` on a responsibility with `1` primary resource requires backup staffing on that date -> `+1` legitimate `PRIMARY_ONLY_SHORTAGE`.
   - **`E01` Leave on `2026-12-16` (`+2` -> `169` base / `170` w/ override):** `E01` is primary owner for `B01-CS`, `B01-NDR`, and `B02-CS` (3 duties). On Dec 16 (Wednesday), `B02-CS` co-primary `E02` (`Diya Shah`) ALREADY has fixed Wednesday off, so `B02-CS` on Dec 16 already emitted a `PRIMARY_ONLY_SHORTAGE` baseline warning; making `E01` take leave adds the remaining `+2` notices for `B01-CS` and `B01-NDR`!

---

## Verdict on Legitimacy & Scheduler Impact
- **Legitimate, non-duplicated operational telemetry:** Zero duplicate `(code, employeeId/brandProcessId, date)` warnings were found.
- **No scheduler change needed:** Suppressing `BOUNDARY_PROVISIONAL` or `PRIMARY_ONLY_SHORTAGE` would hide real operational dependencies (which next-month days used provisional streak assumptions, and which duties depend on backups when primary owners are off).
- **Root UX issue was ungrouped list rendering:** Displaying `167+` flat rows at the bottom of the workspace visually overwhelmed managers and obscured whether any real error existed.

---

## Implemented UI Presentation Improvement
- Updated `ConflictItems` in [src/components/workspace-app.tsx](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/components/workspace-app.tsx) and added `.conflict-groups` styling in [src/app/globals.css](file:///home/tushar/Coding%20of%20all%20sorts%20in%20Linux/SmartRoster/src/app/globals.css):
  - Warnings and conflicts are grouped by `code` using collapsible `<details>` sections showing exact count and category label (e.g., `32 · Provisional next-month guard reservations`, `135 · Backup coverage relied upon (primary owner off or on leave)`, `186 · Missing boundary context (prior month or known guard days)`).
  - Non-boundary small error groups remain open by default so real conflicts stay immediately actionable, while bulk notices collapse neatly with full expand-on-click drilldown (`fix_warn_grouped_december.png`, `fix_incomplete_context_feb2027.png`).
