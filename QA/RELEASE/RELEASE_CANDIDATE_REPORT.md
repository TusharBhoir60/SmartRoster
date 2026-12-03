# SmartRoster — Release Candidate Verification Report

## Release Candidate Identity
- **Branch:** `feat/change-workflow-audit-hardening`
- **Audit Baseline Commit:** `11b2414`
- **Application & Documentation Release Candidate Commit:** `3e80038a42185dc4d241f7e851b58ae0dcff9de3` (`3e80038`)
- **Verified RC + Regression Evidence Commit:** `dc750777070aed2e0c37f3c5df1a198b79f21220` (`dc75077`) — byte-identical `src/`, `prisma/`, `package.json`, `package-lock.json`, `.nvmrc`, `tests/`, `README.md`, `APPROACH.md`, and `.env.example` relative to `3e80038`.
- **Verified Runtime:** Node **`v24.23.0`** (`.nvmrc` pinned `24.23.0`; `package.json` `"engines": { "node": "^24.0.0" }`), npm **`10.8.2`**, Next.js `16.5.0`, Prisma `7.10.1`, PostgreSQL `14`, Chrome via Playwright `1.65.2`.
- **Primary Database Status:** Local `smartroster` verified completely untouched (`{"primaryWorkspaces":6,"primaryRuns":11}`).

---

## Executive Release Verdict

> **Hosted Deployment Authorization Verdict: `GO` (Approved to Deploy to Neon PostgreSQL + Vercel)**
>
> **Final Assessment Submission Verdict: `HOLD / NO-GO` until public deployment, hosted smoke checks, walkthrough video, and LinkedIn/repo links are completed**

### Rationale
1. **Runtime Gap Resolved (`Node v24.23.0`):** Clean `npm ci --engine-strict` (`551` packages, `0` vulnerabilities), static checks, build, unit/oracle/witness/benchmark suites, PostgreSQL integration suites, Playwright E2E, `10×` repeated concurrency stress tests (`50 / 50` pairs passed; max read `813 ms < 1000 ms`), and unified continuous-workspace server restart checks all passed on **Node `v24.23.0`**.
2. **All Baseline Failures & Post-QA Findings Closed:** All `7` initial QA failures (`BUG-01`–`BUG-03`, `BUG-06`–`BUG-08`), warning volume legitimacy (`167`/`168`/`169`/`170` grouped cleanly), `INCOMPLETE_CONTEXT` UX (`2027-02`), and policy protections (`BUG-04` strict `remove` rejection, `BUG-05` `OFF_SWAP` guidance) are verified in automated checks on the candidate.
3. **Final Release Evidence Curated & Unique:** Replaced prior duplicate-viewport captures with a unique `127.0.0.1` loopback inspection screenshot ([fix_bug03_127_loopback_ok.png](../evidence/regression/fix_bug03_127_loopback_ok.png)) and three distinct post-restart screenshots from a single continuous lifecycle on the exact same workspace across `SIGTERM` restart (`PID 227441 -> 227608`, cookie prefix `42d4289f`):
   - [restart_01_published2_e01_leave.png](screenshots/restart_01_published2_e01_leave.png) — `Published 2` (`Version 2`), `Aarav Rao` (`E01`) = `L` on Dec 16, `0` missing slots, `100%` fulfilled (`sha256: 50d3e6240b7203cb`)
   - [restart_02_published1_e01_working.png](screenshots/restart_02_published1_e01_working.png) — `Published 1` (`Version 1`), `Aarav Rao` (`E01`) = `W` on Dec 16, `0` missing slots, byte-identical plan (`sha256: ed140c40aa3b9628`)
   - [restart_03_live_operations.png](screenshots/restart_03_live_operations.png) — `Live operations`, `Published 2`, `E01` = `L`, `0` missing slots, `"No mandatory conflicts"` (`sha256: da2d4076675e0fc9`)

---

## Git Release Hygiene Audit

- **Diff Since Baseline `11b2414` (`3e80038` / `dc75077`):**
  - Application source (`7` modified + `3` added): [route.ts](../../src/app/api/workspace/route.ts), [globals.css](../../src/app/globals.css), [origin.ts](../../src/lib/origin.ts), [contracts.ts](../../src/lib/contracts.ts), [configuration.ts](../../src/services/configuration.ts), [master-data.tsx](../../src/components/master-data.tsx), [roster-grid.tsx](../../src/components/roster-grid.tsx), [workspace-app.tsx](../../src/components/workspace-app.tsx), [icon.svg](../../src/app/icon.svg), [favicon.ico](../../src/app/favicon.ico).
  - Documentation: [README.md](../../README.md) (env vars `APP_ORIGIN`/`ALLOWED_ORIGINS` + architectural decisions & assumptions) and [.env.example](../../.env.example).
  - QA & Verification Suites: `QA/playwright.qa.config.ts`, `QA/tests/*`, `QA/*.md`, `QA/evidence/*`, `QA/REGRESSION/*`, `QA/RELEASE/*`.
- **Secrets / Ignored Files Check:**
  - `git ls-files .env* test-results .next coverage src/generated` confirmed **only** `.env.example` is tracked (no `.env` or build/generated artifacts).
  - Secret scan across `QA/RELEASE/logs/` returned `ZERO_SECRETS_IN_RELEASE_LOGS`.
  - Local temporary backup archives `QA.zip` and `QA/REGRESSION.zip` remain untracked and excluded from Git commits.

---

## Remaining Non-Blocking / External Items

1. **Public Hosted Provisioning & Smoke Execution (`QA-P12-01`):** External Neon database setup, Vercel Node `24.x` project setup, migrations, hosted smoke execution ([HOSTED_SMOKE_TEST_PLAN.md](HOSTED_SMOKE_TEST_PLAN.md)), and candidate submission deliverables (3–5 min video, LinkedIn, final email).
2. **Intentional Omissions (Not Defects):** Core entity unrestricted hard delete (`effectiveTo`/deactivation policy instead), unvalidated single-day `WORKING ↔ WEEKLY_OFF` toggle (`OFF_SWAP` instead), CSV/Excel export, unattended auto-regeneration, AI explanations, approval workflows, notifications.
3. **Production Custom Domain Note:** Beyond localhost/`127.0.0.1` and automatic `VERCEL_*` URLs, set `APP_ORIGIN` / `ALLOWED_ORIGINS` if serving behind a custom reverse proxy or custom domain not populated in `VERCEL_PROJECT_PRODUCTION_URL`.
