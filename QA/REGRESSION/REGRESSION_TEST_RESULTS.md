# SmartRoster — Post-Fix Regression Test Results

All tests below were executed **after** the final source-code remediation edit on branch `feat/change-workflow-audit-hardening` using isolated local databases (`smartroster_test_qa` and `smartroster_browser_qa`) on Node `v20.20.2`, Next.js `16.5.0`, PostgreSQL `14`, and Google Chrome via Playwright `1.65.2`.

> [!NOTE]
> Primary database `smartroster` was verified completely untouched before and after regression runs (`{"primaryWorkspaces":6,"primaryRuns":11}`).

---

## 1. Overall Scorecard (`72` Baseline Test Cases + `4` New Regression Suites)

| Metric | Initial Baseline (`11b2414`) | Post-Fix Regression | Delta |
|---|---:|---:|---|
| **Baseline Test Cases Evaluated** | `72` | `72` | — |
| **Passed (`PASS`)** | `59` | **`66`** | **`+7` (all 7 baseline FAILs resolved)** |
| **Failed (`FAIL`)** | `7` | **`0`** | **`-7`** |
| **Not Implemented (`NOT IMPLEMENTED`)** | `5` | **`5`** | Same (intentional policies / deferred §6 optionals) |
| **Blocked (`BLOCKED`)** | `1` (`QA-P12-01`) | **`1`** | Same (hosted Vercel/Neon & submission links external) |
| **Executed Baseline Pass Rate** | `89.4%` (`59 / 66`) | **`100.0%` (`66 / 66`)** | **`+10.6 pp`** |
| **New Post-Fix Regression Suites** | — | **`4 / 4 PASS`** (`QA-WARN-01`, `QA-BUG-03`, `QA-ORACLE-CORRUPT`, `QA-REG-01`) | New regression coverage |

---

## 2. Automated Suite Execution Summary

Observed verbatim from [01_static_engine_bench.log](logs/01_static_engine_bench.log) and [02_db_browser_restart.log](logs/02_db_browser_restart.log):

| Suite / Check | Command | Scope & Key Measurements | Verdict |
|---|---|---|---|
| TypeScript check | `npm run typecheck` | `next typegen && tsc --noEmit` (`0` errors) | **PASS** |
| ESLint check | `npm run lint -- --max-warnings 0` | `eslint . --max-warnings 0` (`0` errors, `0` warnings) | **PASS** |
| Production build | `npm run build` | Next.js `16.5.0` Turbopack (`488 ms` compile, `3.3 s` TS) | **PASS** |
| Engine unit tests | `npm test` (`vitest run tests/engine`) | `7` files, **`36 / 36` PASS** (`2.45 s`) | **PASS** |
| QA engine, oracle, warning & origin suite | `npx --no-install vitest run QA/tests/qa-engine-audit.test.ts` | **`26 / 26` PASS** (`1.74 s`, includes `QA-WARN-01`, `QA-BUG-03`, `QA-ORACLE-CORRUPT`) | **PASS** |
| Python seed witness | `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py` | Healthy, cross-brand leave, multi-resource absence, structural variant | **PASS** |
| Generation benchmarks | `npm run benchmark` | `32/25`: p50 `58.01 ms`, p95 `65.42 ms`; `64/50`: p50 `118.74 ms`, p95 `128.60 ms` | **PASS** |
| Existing PostgreSQL integration | `npm run test:integration` (`smartroster_test_qa`) | `1` file, **`19 / 19` PASS** (`16.74 s`) | **PASS** |
| QA API & DB tests | `npx --no-install vitest run QA/tests/qa-api-db.test.ts` (`smartroster_test_qa`) | `1` file, **`3 / 3` PASS** (`4.37 s`) | **PASS** |
| Existing Playwright E2E | `npm run test:e2e` (`smartroster_browser_qa`, Chrome) | **`16 / 16` PASS** (`49.0 s`; concurrent read `readMs`: `880, 728, 853, 888, 754 ms < 1000 ms`) | **PASS*** |
| QA Regression E2E + 14-Step Lifecycle | `npx --no-install playwright test --config=QA/playwright.qa.config.ts` | **`2 / 2` PASS** (`15.9 s`: `QA-REG-01` `9.4 s`, `QA-REG-E2E-14` `5.4 s`) | **PASS** |
| Server-restart persistence | `node QA/tests/qa-server-restart.mjs` (`smartroster_browser_qa`) | `FAVICON_STATUS: 200`, `PRE_RESTART_CONSOLE_ERRORS: []`, `SERVER_RESTART_PERSISTENCE_PASS` | **PASS** |

*\*Note on `tests/browser/release-hardening.spec.ts` concurrent read latency SLA (`< 1000 ms`): On Node `v20.20.2`, the latest full run (`task-558`) passed all `5` iterations cleanly (`728–888 ms`), while two earlier runs (`task-467`, `task-542`) observed an intermittent spike on iteration 3 (`1147 ms`, `1072 ms`) right above the `1000 ms` local-machine threshold (contrast `README.md` Node `24.23.0` benchmark `573–677 ms`). Documented in [DEPLOYMENT_READINESS.md](DEPLOYMENT_READINESS.md).*

---

## 3. Baseline Failure Re-Verification (`FAIL -> PASS`) & Policy Clarifications

| Case ID | Baseline Verdict | Regression Verdict | What Was Verified Post-Fix |
|---|---|---|---|
| `QA-P1-02` | `FAIL` (`BUG-03`) | **PASS** | `http://127.0.0.1:3108/` boots, generates `100%` Dec roster; mismatched port (`127.0.0.1:9999`), wrong scheme, missing Origin, `sec-fetch-site: cross-site`, and spoofed forwarded headers rejected with `403`. |
| `QA-P1-04` | `FAIL` (`BUG-08`) | **PASS** | `/favicon.ico` returns HTTP `200`; `0` console errors, `0` page errors, `0` `/api/workspace` errors across `Roster`, `Team`, `Clients`, `Settings`. |
| `QA-P2-04` | `FAIL` (`BUG-02`) | **PASS** | `Brand` & `Process` read-only on `Edit brand process`; API rejects identity mutations cleanly with `400 INVALID_INPUT` instead of `404`; end-dating works (`validTo: 2026-12-15`). |
| `QA-P2-08` | `FAIL` (`BUG-01`) | **PASS** | Equal/reversed date & shift ranges rejected **before** PostgreSQL writes with `400 INVALID_INPUT` across Employee, Brand, Responsibility, Rule, Allocation, Availability; revision unchanged; UI preserves entered form values. |
| `QA-P2-09` | `FAIL` (`BUG-06`) | **PASS** | Creating `"Quality Pod"` opens newly created record in Edit mode (`1` button, `"Record added."`); dependent state resets cleanly. |
| `QA-P4-04` | `FAIL` (`BUG-01`) | **PASS** | Invalid availability range in Chrome (`Diya Shah`, `2026-12-16` to `2026-12-16`, note `"Preserved note after error"`) returns `400`, renders exact validation alert, and preserves all entered fields. |
| `QA-P7-02` | `FAIL` (`BUG-07`) | **PASS** | Process perspective filter option displays `"All processes"` (`0` occurrences of `"All processs"`). |
| `QA-P2-06` | `NOT IMPLEMENTED` (`BUG-04` partial) | **NOT IMPLEMENTED (Core Delete)** / **PASS (Strict Reject)** | API strictly rejects `remove: true` on non-removable master kinds (`400`, `"Unrecognized key"`); UI provides deactivation/end-date guidance; core hard deletion stays intentionally omitted to protect history. |
| `QA-P8-01` | `NOT IMPLEMENTED` (`BUG-05` partial) | **NOT IMPLEMENTED (Ad-Hoc Toggle)** / **PASS (Swap & Docs)** | UI explains `OFF_SWAP` same-week rules preserving mandatory off entitlements; unvalidated `SET_STATUS` remains rejected. |
| `QA-P9-03`, `06`, `07` | `NOT IMPLEMENTED` | **NOT IMPLEMENTED** | Unattended auto-regeneration, CSV export, and AI explanations remain excluded per scope boundaries. |
| `QA-P12-01` | `BLOCKED` | **BLOCKED** | External Vercel + Neon deployment and submission video/LinkedIn remain outside local scope. |

*(All `59` baseline `PASS` test cases — spanning seed checks, calendar rules `31`/`30`/`26`, availability, scenarios `A`–`L`, 5 views, swaps/backups/releases, and PostgreSQL persistence — re-passed across `tests/engine`, `QA/tests/qa-engine-audit.test.ts`, `tests/integration/persistence.test.ts`, `QA/tests/qa-api-db.test.ts`, `tests/browser`, `QA/tests/qa-e2e.spec.ts`, and `qa-server-restart.mjs`.)*

---

## 4. Strengthened Independent QA Oracle Results (`QA-ORACLE-CORRUPT`)
Upgraded [qa-independent-oracle.ts](../tests/qa-independent-oracle.ts) and verified via `QA-ORACLE-CORRUPT`:
1. **Boundary work-streak overflow (`2026-12-27..2027-01-02`):** Both validator (`CONSECUTIVE_WORK_LIMIT`) and independent oracle (`STREAK_EXCEEDED:E1:2026-12-27..2027-01-02`) caught a 7-day cross-month working streak.
2. **Authoritative prior guard tampering:** Caught `LOCK_VIOLATION` / `GUARD_AUTHORITATIVE_MISMATCH`.
3. **Invalid primary release (non-primary employee):** Caught `INVALID_PRIMARY_RELEASE` / `OBSOLETE_OR_INVALID_PRIMARY_RELEASE`.
4. **Leave assignment clash & missing primary assignment:** Caught `AVAILABILITY_CLASH` / `UNAVAILABLE_OR_OFF_ASSIGNMENT` and `PRIMARY_ASSIGNMENT_MISSING` / `PRIMARY_MISSING`.
5. **Fabricated assignment cost & duplicate plan assignment:** Caught `UNAUTHORIZED_ASSIGNMENT` / `UNAUTHORIZED_OR_MISMATCHED` and `DUPLICATE_ASSIGNMENT`.
