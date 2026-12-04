# SmartRoster Hosted Production End-to-End Test Report

- **Application URL:** `https://smart-roster-3f6wokp74-team-crazzy1.vercel.app/`
- **Execution Run:** `QA/HOSTED/logs/02_hosted_acceptance.log` (`2026-12-03T20:09:07Z` – `2026-12-03T20:14:00Z`, `HOSTED_ACCEPTANCE_PASS`)
- **Browser Automation:** Playwright Chromium across 3 isolated incognito contexts (`ctxA`, `ctxB`, `ctxReopen`)
- **Edge & Database Footprint Observed:** Vercel edge ID `bom1::2pthv-1796328547937-ca53f01c4148` (`server: Vercel`, `x-vercel-cache: HIT`, `x-robots-tag: noindex`), Neon PostgreSQL (`neondb`)

---

## 1. Profile A — Cold Bootstrap, Seed, Generation, and Full 15-Step Lifecycle

1. **Cold Incognito Bootstrap (`12,026 ms` ready / `11,945 ms` bootstrap):**
   - Navigated to `/` in a fresh incognito browser context (`HTTP 200`, `favicon.ico` `HTTP 200`, `vercelAuthRequired: false`).
   - Workspace provisioned automatically on Neon with seeded summary banner `32 employees · 25 brands · 4 pods`.
   - `smartroster_workspace` cookie issued with `httpOnly: true`, `secure: true`, `sameSite: "Lax"`, expiry set. `GET /api/workspace` carried `Cache-Control: private, no-store`.
   - Zero console errors, zero uncaught page errors, and zero `4xx`/`5xx` API responses occurred while clicking through `Team`, `Clients`, `Settings`, and `Roster` (`QA/HOSTED/screenshots/phase1_hosted_dashboard.png`).

2. **Seeded Sample Data Verification (`GET /api/workspace?resource=config`, `3,676 ms`):**
   - Verified `32` employees, `25` brands (`20` single-primary + `5` multi-primary), `4` pods, `41` brand-process responsibilities, `44` primary allocations, `35` authorised backup allocations, all `3` operating modes (`ALL_DAYS`, `EXCEPT_HOLIDAYS`, `EXCEPT_SUNDAYS_HOLIDAYS`), holidays (`2026-12-25`, `2027-01-01`), and availability types (`COMP_OFF`, `EMPLOYEE_HOLIDAY`, `LEAVE`).

3. **December 2026 Schedule Generation & Views (`16,228 ms` generate / `5,604 ms` warm read):**
   - Generated December 2026 draft (`31` days, `32` employees): `1,211 / 1,211` slots (`100%`), `1,179 / 1,179` required process-days, `0` open staffing gaps, `No mandatory conflicts`, and `167` informational warnings (`32 BOUNDARY_PROVISIONAL` + `135 PRIMARY_ONLY_SHORTAGE`) (`QA/HOSTED/screenshots/phase3_december_100pct.png`).
   - Verified all 5 workspace roster views: `Company` (`32` rows), `Pod -> North` (`9` rows including header), `Brand -> B21` (`3` rows, `QA/HOSTED/screenshots/phase3_views_brand_b21.png`), `Process -> Accounting` (`5` rows, `"All processes"` label verified), and `Employee -> E25 (Zoya Joshi)` displaying `L` on `2026-12-09` and `H` on `2026-12-25`.

4. **Publish -> Emergency Leave Preview -> Atomic Backup Repair -> Immutable History:**
   - Published December 2026 as **Published 1** (`QA/HOSTED/screenshots/phase4_published1.png`).
   - Opened `Preview a change` for `Aarav Rao (E01)` requesting `Leave` on `2026-12-16` (`5,948 ms`): modal accurately computed `0 → 3 missing slots` across `3` affected rows (`Juniper Parcel · CS`, `Juniper Parcel · NDR`, `Cedar Loom · CS`) and surfaced eligible backups including `Kabir Das` and `Nisha Sethi` (`QA/HOSTED/screenshots/phase4_preview_e01_leave.png`).
   - Committed leave + backup selections in one atomic transaction (`18,193 ms`) and regenerated **Draft 2**: restored `100%` staffing (`0` missing slots, `E01 = L`, `No mandatory conflicts`) (`QA/HOSTED/screenshots/phase4_repaired_draft2.png`).
   - Published **Published 2**, then switched to `Published snapshot -> Version 1`: verified **Published 1** remained completely immutable (`E01 = W`) (`QA/HOSTED/screenshots/phase4_published1_unchanged.png`).
   - Switched to `Live operations`: confirmed `Published 2` active (`100%`, `0` gaps, `E01 = L`) (`QA/HOSTED/screenshots/phase4_live_operations.png`).

5. **Reload & Separate Incognito Reopen Persistence (`ctxReopen`):**
   - Hard-reloaded Profile A (`E01 = L`, `100%` preserved), then launched a brand-new incognito `ctxReopen` seeded solely with Profile A's session cookie (no local storage): `Published 2` (`E01 = L`, `100%`, `QA/HOSTED/screenshots/phase4_reopened_published2.png`) and `Published 1` (`E01 = W`) both loaded directly from Neon PostgreSQL.

---

## 2. Profile B — Master Forms, Cross-Tenant Isolation, Security & Cross-Month Continuity

1. **Master Data Forms & Regression Protections:**
   - Created `Hosted Smoke Pod` (`Team -> Pods`), verifying clean transition to edit mode (`revision: 1`).
   - Submitted an invalid equal-date availability range (`2026-12-16` to `2026-12-16`) with note `"Hosted invalid date check"`: server returned `HTTP 400 INVALID_INPUT` (`"Availability end date must be after the start date."`), preserved user note text in the DOM, and left workspace `revision` unchanged (`QA/HOSTED/screenshots/phase2_invalid_date_preserved.png`).
   - Inspected `Clients -> Brand processes -> Juniper Parcel · Customer support`: both `Brand` and `Process` inputs were disabled (read-only) on edit.

2. **Isolation, CSRF/Origin, Token & CAS Enforcement:**
   - Profile A did not see Profile B's `Hosted Smoke Pod`; Profile B did not see Profile A's `E01` leave event.
   - `POST /api/workspace` with `Origin: https://evil.example` -> `HTTP 403`.
   - Headless `POST /api/workspace` without `Origin` -> `HTTP 403`.
   - `GET /api/workspace?resource=config` with forged 64-hex `smartroster_workspace` token -> `HTTP 404`.
   - Same-origin `POST /api/workspace` sending stale `revision: 0` against Profile B (`revision: 1`) -> `HTTP 409 STALE_REVISION`.

3. **February 2027 Cross-Month Boundary Continuity:**
   - Generating `2027-02` with no prior month displayed the red incomplete boundary context warning, `186 · Missing boundary context (prior month or known guard days)`, and kept `Publish draft` disabled (`QA/HOSTED/screenshots/phase6_feb2027_incomplete_context.png`).
   - Sequentially generating and publishing `2026-12` -> `2027-01` -> regenerating `2027-02` (`Draft 2`) eliminated all boundary conflicts, achieved `100%` (`1,104/1,104` slots, `1,076` process-days, `0` gaps), and enabled `Publish draft` (`QA/HOSTED/screenshots/phase6_sequential_feb2027_valid.png`).
