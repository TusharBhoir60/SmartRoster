# SmartRoster — Deployment Readiness & Handoff Assessment

## Overall Readiness Verdict

> **Local / Repository Merge Readiness: GO (100% of executed static, engine, integration, browser E2E, and restart checks PASS; all 7 baseline failures resolved)**
>
> **Public Hosted Submission Readiness: CONDITIONAL GO (requires external Neon + Vercel provisioning, Node 24 runtime confirmation on Vercel, hosted smoke verification, and external video/LinkedIn links)**

---

## 1. Verification Evidence & Safety Checks

| Gate / Check | Status | Key Measured Evidence | Source Log / Report |
|---|---|---|---|
| TypeScript (`npm run typecheck`) | **PASS** | `0` errors | [01_static_engine_bench.log](logs/01_static_engine_bench.log) |
| ESLint (`npm run lint -- --max-warnings 0`) | **PASS** | `0` errors, `0` warnings | [01_static_engine_bench.log](logs/01_static_engine_bench.log) |
| Production Build (`npm run build`) | **PASS** | Next.js `16.5.0` Turbopack (`/` & `/icon.svg` static, `ƒ /api/workspace` dynamic) | [01_static_engine_bench.log](logs/01_static_engine_bench.log) |
| Engine Unit Tests (`npm test`) | **PASS** | `7` files, `36 / 36` passed (`2.45 s`) | [01_static_engine_bench.log](logs/01_static_engine_bench.log) |
| QA Engine, Oracle, Warning & Origin Suite | **PASS** | `26 / 26` passed (`1.74 s`, includes `QA-WARN-01`, `QA-BUG-03`, `QA-ORACLE-CORRUPT`) | [01_static_engine_bench.log](logs/01_static_engine_bench.log) |
| Python Independent Witness | **PASS** | Healthy, cross-brand leave, multi-resource absence, structural variant | [01_static_engine_bench.log](logs/01_static_engine_bench.log) |
| Performance Benchmarks (`npm run benchmark`) | **PASS** | `32/25`: p50 `58.01 ms`, p95 `65.42 ms`; `64/50`: p50 `118.74 ms`, p95 `128.60 ms` | [01_static_engine_bench.log](logs/01_static_engine_bench.log) |
| PostgreSQL Integration (`npm run test:integration`) | **PASS** | `19 / 19` passed (`16.74 s`, isolated `smartroster_test_qa`) | [02_db_browser_restart.log](logs/02_db_browser_restart.log) |
| QA API & DB Validation (`qa-api-db.test.ts`) | **PASS** | `3 / 3` passed (`4.37 s`, isolated `smartroster_test_qa`) | [02_db_browser_restart.log](logs/02_db_browser_restart.log) |
| Repo Playwright E2E (`npm run test:e2e`) | **PASS*** | `16 / 16` passed (`49.0 s`, `readMs`: `728–888 ms` on final run; *see Node runtime note below) | [02_db_browser_restart.log](logs/02_db_browser_restart.log) |
| QA Regression Browser E2E (`qa-e2e.spec.ts`) | **PASS** | `2 / 2` passed (`15.9 s`, `0` unexpected console/API errors) | [02_db_browser_restart.log](logs/02_db_browser_restart.log) |
| Server Restart Persistence (`qa-server-restart.mjs`) | **PASS** | `FAVICON_STATUS: 200`, `PRE_RESTART_CONSOLE_ERRORS: []`, `SERVER_RESTART_PERSISTENCE_PASS` | [02_db_browser_restart.log](logs/02_db_browser_restart.log) |
| Primary Database Isolation Check | **PASS** | `smartroster` untouched (`{"primaryWorkspaces":6,"primaryRuns":11}`) | [02_db_browser_restart.log](logs/02_db_browser_restart.log) |
| Secret / Credential Hygiene Check | **PASS** | Zero connection strings (`NO_DB_URL_LEAKS`) or credentials in `QA/REGRESSION/logs/` | Verified via log grep |

---

## 2. Deployment Configuration & Runtime Notes

### A. Node Runtime Version Discrepancy (`v20.20.2` local PATH vs `24.23.0` `.nvmrc`)
- [package.json](../../package.json) declares `"engines": { "node": "^24.0.0" }` and `.nvmrc` pins `24.23.0`, whereas the local shell `/usr/bin/node` ran **`v20.20.2`**.
- **Impact Observed Locally:** All Next.js builds, Prisma 7 adapter queries, unit/integration suites, and `task-558` E2E tests passed on `v20.20.2`. However, under Node `v20.20.2`, concurrent workspace reads during the dense stress test in `tests/browser/release-hardening.spec.ts` averaged `728–928 ms` (near the `1000 ms` test bound) and exceeded `1000 ms` on iteration 3 in two earlier runs (`1147 ms` in `task-467`, `1072 ms` in `task-542`), compared to `573–677 ms` recorded under Node `24.23.0` in [README.md](../../README.md).
- **Recommendation:** Configure **Node 24.x** in the Vercel Project Settings (matching `package.json` `engines.node`) and re-verify cold start / concurrent read latency after deploy.

### B. Required Environment Variables & Origin Configuration (Post-`BUG-03`)
From [.env.example](../../.env.example), [README.md](../../README.md), and [src/lib/origin.ts](../../src/lib/origin.ts):
1. `DATABASE_URL`: Pooled TLS PostgreSQL connection string for runtime queries.
2. `DIRECT_DATABASE_URL`: Direct non-pooled PostgreSQL URL for `prisma migrate deploy`.
3. **Origin Allowlist for Production Proxies / Custom Domains:**
   - Automatic Vercel deployments (`VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL`) are automatically allowed by `isAllowedWorkspaceRequest` (`https://<host>`).
   - If deploying behind a custom reverse proxy, custom non-Vercel host, or Docker reverse proxy, set **`APP_ORIGIN`** (e.g. `https://roster.example.com`) and/or comma-separated **`ALLOWED_ORIGINS`**, and ensure the proxy forwards accurate `Host` (matching or not contradicting `x-forwarded-host` / `x-forwarded-proto`), since spoofed/mismatched forwarded headers and cross-origin requests are strictly rejected with HTTP `403`.

---

## 3. Production Go-Live Checklist (`docs/20_RELEASE_REPORT.md` Alignment)
1. Provision target PostgreSQL / Neon database and run `npm ci && npm run db:migrate`.
2. Confirm `npx --no-install prisma migrate status` reports schema up to date (`20261203000000_initial` and `20261203000100_demo_retention`).
3. Ensure Vercel / host runtime uses **Node 24.x**, set `DATABASE_URL`, `DIRECT_DATABASE_URL`, and `APP_ORIGIN` (if non-Vercel domain), and deploy build (`npm run build`).
4. Run hosted smoke verification: open `/`, verify `GET /favicon.ico` = `200`, generate December 2026 (`100%`), publish Version 1, preview `E01` Dec 16 leave (`3` gaps across `2` brands), apply backups -> Draft 2 -> Published 2 -> verify `Published 1` unchanged.
5. Schedule or periodically run `npm run db:cleanup` for expired >14-day demo workspaces (`smartroster_cleanup_demo`).
6. Record the 3–5 minute demonstration video and attach public URL + repo link + LinkedIn before final assessment submission.
