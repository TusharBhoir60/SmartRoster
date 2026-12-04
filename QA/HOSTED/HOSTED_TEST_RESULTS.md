# SmartRoster Hosted Production Test Results

- **Target Application URL:** `https://smart-roster-3f6wokp74-team-crazzy1.vercel.app/`
- **Execution Window (UTC):** `2026-12-03T20:09:07Z` – `2026-12-03T20:14:00Z` (`HOSTED_ACCEPTANCE_PASS`, exit code `0`)
- **Primary Evidence Log:** `QA/HOSTED/logs/02_hosted_acceptance.log` (re-verified after initial Vercel auth probe `QA/HOSTED/logs/01_hosted_probe.log`)
- **Screenshot Archive:** `QA/HOSTED/screenshots/` (`13` PNG captures total: `1` pre-unlock auth blocker + `12` fresh post-unlock verification captures)
- **Test Isolation:** Two fresh incognito Playwright Chromium contexts (**Profile A** & **Profile B**) plus one reopened incognito context (**ctxReopen**); zero DB resets/truncations, zero manual seeding, and zero load testing against production.

---

## Executive Summary

| Metric / Outcome Group | Result | Notes |
| --- | --- | --- |
| Vercel Deployment Auth Blocker (`PROD-01`) | **RESOLVED / PASS** | Verified `HTTP 200` and `vercelAuthRequired: false` in fresh incognito contexts after Deployment Protection was disabled. |
| Automated Hosted Acceptance Script | **PASS (`exit 0`)** | Full Playwright E2E across Phases 1–6 completed cleanly on the live Vercel + Neon deployment. |
| Phase 1 (Deployment Verification) | **8 PASS, 2 BLOCKED** | Public access, bootstrap, Neon persistence, favicon, console/API hygiene, and navigation all passed. Git commit SHA (`1.3`) and server Node runtime (`1.4`) marked `BLOCKED` (neither emitted in HTTP headers nor inspectable without Vercel CLI). |
| Phase 2 (Seed Data & Master Forms) | **PASS** | 32 employees, 25 brands (20 single-primary / 5 multi-primary), 4 pods, 41 brand-processes, 44 primary / 35 backup allocations, holidays, operating modes, and UI validation rules verified. |
| Phase 3 (Dec 2026 Scheduling & 5 Views) | **PASS** | 1,211/1,211 slots (`100%`), 1,179/1,179 process-days, `0` gaps, `No mandatory conflicts`, `167` warnings (`32 BOUNDARY_PROVISIONAL`, `135 PRIMARY_ONLY_SHORTAGE`), all 5 roster tabs verified. |
| Phase 4 (15-Step Workflow & Reloads) | **PASS** | Publish v1, E01 Leave preview (`0 → 3 missing slots`), backup repair to `Draft 2`, Publish v2, `Published 1` immutability, `Live operations`, and fresh-context reopen persistence all verified on Neon. |
| Phase 5 (Isolation, Security & Telemetry) | **6 PASS, 1 BLOCKED** | Workspace isolation, `403` cross-origin & missing-origin rejection, `404` forged token rejection, `409 STALE_REVISION` CAS, `HttpOnly`/`Secure`/`SameSite=Lax`, and `private, no-store` passed. Vercel runtime logs (`5.9`) marked `BLOCKED` (Vercel CLI not installed). |
| Phase 6 (Cross-Month Context Continuity) | **PASS** | Standalone Feb 2027 showed `186 · Missing boundary context` and disabled Publish; sequential Dec 2026 → Jan 2027 → Feb 2027 reached `100%` (`1,104/1,104`) and re-enabled Publish. |
| Phase 7 (Submission Prerequisites) | **PARTIAL / CONDITIONAL** | Public GitHub repo (`TusharBhoir60/SmartRoster`) and unlocked hosted URL verified; canonical non-hashed production alias (`PROD-02`), syncing PR #4 QA docs onto `main` (`PROD-03`), demo video, and LinkedIn remain open. |

---

## Detailed Itemized Verification Matrix

### Phase 1 — Deployment Verification

| ID | Check Item | Status | Observed Production Evidence |
| --- | --- | --- | --- |
| 1.1 | Public URL accessibility from fresh incognito browser | **PASS** | `GET https://smart-roster-3f6wokp74-team-crazzy1.vercel.app/` returned `HTTP 200`, `finalUrl` stayed on origin (`phase1_hosted_dashboard.png`). |
| 1.2 | No Vercel authentication requirement for evaluators | **PASS** | `vercelAuthRequired: false` in incognito Chromium after disabling Vercel Deployment Protection (resolving earlier `PROD-01` recorded in `phase1_vercel_auth_blocker.png`). |
| 1.3 | Correct deployed Git commit | **BLOCKED** | HTTP headers (`server: Vercel`, `x-vercel-id: bom1::2pthv-1796328547937-ca53f01c4148`, `x-vercel-cache: HIT`, `x-robots-tag: noindex`) do not expose Git commit SHA, and Vercel CLI is not installed (`which vercel` empty). Behaviour matches `origin/main` (`10f850e`). |
| 1.4 | Production Node runtime | **BLOCKED** | Production Node runtime version is not emitted in HTTP response headers and cannot be inspected directly without Vercel CLI/dashboard logs (`package.json` specifies Node `24.x`). |
| 1.5 | Successful application bootstrap | **PASS** | Auto-created fresh workspace (`bootstrapWaitMs: 11,945 ms`, `coldInitialReadyMs: 12,026 ms`), rendered `32 employees · 25 brands · 4 pods`, set `smartroster_workspace` (`httpOnly: true`, `secure: true`, `sameSite: "Lax"`, expiry set). |
| 1.6 | Neon database connectivity | **PASS** | Workspaces, pod edits, availability submissions, draft revisions, and published snapshots persisted across reloads and a separate reopened incognito browser context (`ctxReopen`). |
| 1.7 | No unexpected browser console errors | **PASS** | Profile A initial load + 4-tab nav: `consoleErrorsAfterNav: []`, `pageErrorsAfterNav: []`. Profile B: `profileBUnexpectedPageErrors: []`, and its sole console log (`"Failed to load resource: the server responded with a status of 400 ()"`) corresponded exclusively to the deliberate Phase 2 invalid-date submission test. |
| 1.8 | No unexpected HTTP 500, 503 or 403 responses | **PASS** | `http4xx5xxAfterNav: []` during normal bootstrap/navigation; `400`/`403`/`404`/`409` occurred only on deliberate negative security/validation tests. |
| 1.9 | Favicon loads correctly | **PASS** | `GET /favicon.ico` returned `HTTP 200`. |
| 1.10 | All main navigation sections work | **PASS** | Verified `Roster`, `Team` (`Employees`, `Pods`, `Availability`), `Clients` (`Brand processes`), and `Settings` tabs without UI errors. |

### Phase 2 — Sample Data & Configuration

| ID | Check Item | Status | Observed Production Evidence |
| --- | --- | --- | --- |
| 2.1 | 32 employees | **PASS** | `seed.employees: 32` |
| 2.2 | 25 brands (20 single-primary / 5 multi-primary) | **PASS** | `seed.brands: 25`, `singlePrimaryBrands: 20`, `multiPrimaryBrands: 5` |
| 2.3 | 4 pods & 41 brand-process responsibilities | **PASS** | `seed.pods: 4`, `seed.brandProcesses: 41` |
| 2.4 | Primary and authorised backup allocations | **PASS** | `primaryAllocations: 44`, `backupAllocations: 35` |
| 2.5 | Configurable operating calendars & holidays | **PASS** | `operatingModes: ["ALL_DAYS", "EXCEPT_HOLIDAYS", "EXCEPT_SUNDAYS_HOLIDAYS"]`; `holidays: ["2026-12-25", "2027-01-01"]` |
| 2.6 | Availability types (`LEAVE`, `COMP_OFF`, `EMPLOYEE_HOLIDAY`) | **PASS** | `availabilityTypes: ["COMP_OFF", "EMPLOYEE_HOLIDAY", "LEAVE"]` |
| 2.7 | Master data create/edit (`Pod`) & state transition | **PASS** | Created `Hosted Smoke Pod` and verified form transitioned cleanly to edit mode (`createdPodSwitchedToEdit: true`, workspace `revision` incremented to `1`). |
| 2.8 | Invalid date range validation & form preservation | **PASS** | Equal start/end date (`2026-12-16` to `2026-12-16`) returned `HTTP 400` (`INVALID_INPUT`, `"Availability end date must be after the start date."`), preserved `"Hosted invalid date check"` in `Note`, and did not increment workspace revision (`phase2_invalid_date_preserved.png`). |
| 2.9 | Brand-process identity read-only on edit | **PASS** | Editing `Juniper Parcel · Customer support` kept both `Brand` and `Process` dropdowns disabled (`brandProcessReadOnlyOnEdit: true`). |

### Phase 3 — Scheduling & Roster Views (December 2026)

| ID | Check Item | Status | Observed Production Evidence |
| --- | --- | --- | --- |
| 3.1 | Generate December 2026 roster (`100%` fulfillment, `0` gaps) | **PASS** | `days: 31`, `employees: 32`, `requiredHeadcount: 1211`, `fulfilledHeadcount: 1211`, `requiredProcessDays: 1179`, `fullyCoveredProcessDays: 1179`, `missingHeadcount: 0`, `noMandatoryConflicts: true` (`phase3_december_100pct.png`). |
| 3.2 | Non-blocking planning warnings & preferences | **PASS** | `167` UI warnings (`32 BOUNDARY_PROVISIONAL` + `135 PRIMARY_ONLY_SHORTAGE`). |
| 3.3 | `Company`, `Pod`, `Brand`, `Process`, and `Employee` views | **PASS** | `companyRows: 32`; Pod `North`: `podNorthRows: 9`; Brand `B21`: `brandB21Rows: 3` (`phase3_views_brand_b21.png`); Process `Accounting`: `processAccRows: 5` (`All processes` toggle verified); Employee `E25` Zoya Joshi shows `L` on Dec 9 and `H` on Dec 25. |

### Phase 4 — End-to-End Business Workflow (`Published 1` -> Preview -> Repair -> `Published 2` -> Reload)

| ID | Check Item | Status | Observed Production Evidence |
| --- | --- | --- | --- |
| 4.1 | Publish initial December draft (`Published 1`) | **PASS** | Published cleanly (`phase4_published1.png`). |
| 4.2 | Preview emergency leave (`E01` Aarav Rao, `2026-12-16`) | **PASS** | Impact preview reported `0 → 3 missing slots` across `3` duties (`Juniper Parcel · CS`, `Juniper Parcel · NDR`, `Cedar Loom · CS`) and suggested authorised backups `Kabir Das` and `Nisha Sethi` (`phase4_preview_e01_leave.png`). |
| 4.3 | Atomic commit of leave + backups & regenerate `Draft 2` | **PASS** | `Draft 2` reached `100%` fulfilled, `0` missing slots, `E01 = L`, `No mandatory conflicts` (`phase4_repaired_draft2.png`). |
| 4.4 | Publish `Draft 2` -> `Published 2` & snapshot immutability | **PASS** | `Published snapshot -> Version 1` still displays `E01 = W` unchanged (`phase4_published1_unchanged.png`). |
| 4.5 | `Live operations` reflects `Published 2` (`E01 = L`) | **PASS** | `liveE01Status: "L"`, `liveMissing: "0"`, `liveFulfilled: "100%"` (`phase4_live_operations.png`). |
| 4.6 | Hard reload & separate incognito reopen Neon persistence | **PASS** | Page reload on Profile A and fresh `ctxReopen` carrying only `smartroster_workspace` confirmed both `Published 2` (`E01 = L`, `phase4_reopened_published2.png`) and `Published 1` (`E01 = W`). |

### Phase 5 — Multi-Session Isolation, Security & Hosted Latency

| ID | Check Item | Status | Observed Production Evidence |
| --- | --- | --- | --- |
| 5.1 | Multi-session workspace isolation (Profile A vs Profile B) | **PASS** | Distinct `smartroster_workspace` cookies (`distinctWorkspaces: true`); Profile A did not see Profile B's `Hosted Smoke Pod` (`false`), and Profile B did not see Profile A's `E01` Dec 16 leave (`false`). |
| 5.2 | Cross-origin & missing-origin CSRF protection | **PASS** | `POST /api/workspace` with `Origin: https://evil.example` -> `HTTP 403`; headless `POST` omitting `Origin` -> `HTTP 403`. |
| 5.3 | Invalid/forged workspace session token rejection | **PASS** | `GET /api/workspace?resource=config` with forged 64-hex token -> `HTTP 404`. |
| 5.4 | Optimistic concurrency control (`CAS 409 STALE_REVISION`) | **PASS** | Same-origin `POST` supplying `revision: 0` against Profile B (`revision: 1`) -> `HTTP 409`, `code: "STALE_REVISION"`. |
| 5.5 | Response/cookie leakage & cache-control headers | **PASS** | Cookies `HttpOnly`, `Secure`, `SameSite=Lax`; API responses set `Cache-Control: private, no-store`; session tokens omitted from API JSON responses and sanitized in test logs. |
| 5.6 | Production Vercel runtime logs inspection | **BLOCKED** | Vercel CLI/API credentials are not configured in this local environment; server-side function stdout/stderr logs could not be inspected. |

#### Measured Hosted Latencies (Vercel `bom1` ↔ Neon `ap-southeast-1`, Lightweight Non-Load Checks)

| Hosted Operation | Observed Latency | Context / Note |
| --- | --- | --- |
| Cold initial page load + bootstrap | `12,026 ms` (`bootstrapWaitMs: 11,945 ms`) | Includes cold serverless invocation + new seeded Neon workspace write |
| `GET /api/workspace?resource=config` | `3,676 ms` | Single workspace config read over cross-region Serverless ↔ Neon connection |
| Generate Dec 2026 draft (`POST /api/workspace`) | `16,228 ms` | Full 31-day × 32-employee scheduling + persistence transaction |
| Warm Dec 2026 draft read (`GET`) | `5,604 ms` (Profile A); `5,493 / 5,486 / 5,433 ms` (Profile B) | Deterministic warm DB read + validation payload |
| Impact preview (`E01` Dec 16 Leave) | `5,948 ms` | Live roster diff + backup ranking |
| Commit backup replacements + leave + save (`POST`) | `18,193 ms` | Multi-entity atomic Neon transaction (succeeded cleanly under Prisma 25s tx timeout; see `PERF-01`) |

### Phase 6 — Cross-Month Continuity

| ID | Check Item | Status | Observed Production Evidence |
| --- | --- | --- | --- |
| 6.1 | Feb 2027 without prior month / boundary context | **PASS** | Rendered incomplete-context banner, `186 · Missing boundary context (prior month or known guard days)`, and disabled `Publish draft` (`phase6_feb2027_incomplete_context.png`). |
| 6.2 | Sequential Dec 2026 → Jan 2027 → Feb 2027 | **PASS** | Cleared missing-boundary conflicts; Feb 2027 `Draft 2` achieved `100%` (`1,104/1,104` slots, `1,076` process-days, `0` gaps, `No mandatory conflicts`) with `Publish draft` enabled (`phase6_sequential_feb2027_valid.png`). |

### Phase 7 — Repository & Submission Readiness Checks

| ID | Check Item | Status | Observed Evidence |
| --- | --- | --- | --- |
| 7.1 | GitHub repo public visibility & branch state | **PASS (with note)** | `https://github.com/TusharBhoir60/SmartRoster` (`private: false`, `HTTP 200`), `main` at `10f850e` (PR #1–#3 merged). PR #4 QA/release docs remain on `fix/qa-remediation-and-ui-hardening` (`PROD-03`). |
| 7.2 | Evaluator-ready public URL | **CONDITIONAL** | Deployed URL works in incognito without login, but uses deployment-specific hash hostname (`...-3f6wokp74-team-crazzy1.vercel.app`) with `x-robots-tag: noindex` (`PROD-02`). |
| 7.3 | Demo video, LinkedIn, final DataStraw email | **PENDING** | Intentionally left unexecuted / out of automated QA scope. |

---

## Stable Production URL & `sin1` Verification Addendum (`2026-12-04T05:48:57Z`)

- **Stable Target URL:** `https://smart-roster-bice.vercel.app/`
- **Execution Log & Evidence:** `QA/HOSTED/logs/03_stable_domain_smoke.log` (`STABLE_SMOKE_PASS`, exit code `0`) and screenshots `QA/HOSTED/screenshots/stable_*.png` (`5` captures)
- **Function Region Observed:** `x-vercel-id: bom1::sin1::...` on every `/api/workspace` call (`bootstrap`, `configGet`, `generate`, `draftGet`, `publish`, `preview`, `commit`), confirming Serverless Functions execute in **Singapore (`sin1`)**.
- **Focused Smoke Checks Passed:**
  - Unauthenticated incognito bootstrap (`HTTP/2 200`, `vercelAuthRequired: false`, `xRobotsTag: null`, `/favicon.ico` `200`, `32 employees · 25 brands · 4 pods`, zero console/page/API errors).
  - December 2026 roster generation: `1,211 / 1,211` slots fulfilled, `0` missing slots, `No mandatory conflicts for this roster.`
  - `Publish` v1 -> `Preview` `E01` Leave on Dec 16 (`0 → 3 missing slots`, `3` affected duties) -> save selected authorised backups -> `Publish` v2 (`Draft 2` / `Published 2` `E01 = L`, `100%`) -> reload + separate `ctxReopen` persistence -> historical `Published 1` verified unchanged (`E01 = W`, snapshot JSON immutable).

### Latency Comparison: Pre-Alignment URL vs Stable `sin1` Production URL

| Operation | Prior Run (`-3f6wokp74-`, `02_hosted_acceptance.log`) | Stable Domain (`smart-roster-bice.vercel.app`, `bom1::sin1`) | Improvement |
| --- | --- | --- | --- |
| Cold initial load + bootstrap | `12,026 ms` (`bootstrapWaitMs: 11,945 ms`) | **`2,105 ms`** (`bootstrapWaitMs: 1,890 ms`) | **5.7x faster** |
| `GET /api/workspace?resource=config` | `3,676 ms` | **`148 ms`** | **24.8x faster** |
| Generate Dec 2026 roster (`POST`) | `16,228 ms` | **`1,907 ms`** | **8.5x faster** |
| Warm Dec 2026 draft read (`GET`) | `5,604 ms` | **`730 ms`** | **7.7x faster** |
| Leave impact preview (`POST`) | `5,948 ms` | **`1,396 ms`** | **4.3x faster** |
| Atomic backup commit + save (`POST`) | `18,193 ms` | **`1,931 ms`** | **9.4x faster** |

### Retention, Quota, Sync & Secret Hygiene Verification

| Item | Status | Verified Evidence |
| --- | --- | --- |
| Demo workspace 14-day TTL | **PASS** | Live cookie `smartroster_workspace` measured `ttlSecondsApprox: 1209599` (`14.00` days), `HttpOnly`, `Secure`, `SameSite=Lax`; matches `workspaceLifetimeSeconds = 14 * 24 * 60 * 60` (`src/services/workspace.ts`) and `smartroster_cleanup_demo()` (`20261203000100_demo_retention/migration.sql`). |
| Quota & cleanup bounds | **PASS** | Source/migration verified: `60` provisions per 10-min rolling bucket (`pg_advisory_xact_lock(782341, 1)` + `DemoQuota`), `500` max workspaces, `256` max `RosterRun` versions per workspace, `12` generations/min per workspace, incremental cleanup (`1` expired workspace, `16` runs / `512` rows per batch). |
| PR #4 -> `main` doc sync | **PASS** | PR #5 merged commit `8e42ea2` (`85` QA/release files) into `origin/main` (`b68b52a` at `2026-12-04T05:13:50Z`). `README.md` + `QA/HOSTED/` updates ready locally pending owner approval to push. |
| Secrets & `.env` hygiene | **PASS** | `.gitignore` ignores `.env*`; `git grep` across tracked HEAD and `grep` across `QA/HOSTED/` found zero credentials or live tokens (`NO_SECRETS_IN_QA_HOSTED`). |
