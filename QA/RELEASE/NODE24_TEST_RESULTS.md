# SmartRoster — Node 24.23.0 Clean Verification & Latency Variability Report

All runs below executed on release candidate commits `3e80038` / `dc75077` against isolated local PostgreSQL `14` QA databases (`smartroster_test_qa` and `smartroster_browser_qa`) using **Node `v24.23.0`** and **npm `10.8.2`**.

---

## 1. Runtime, Engine & Lockfile Compatibility ([01_node24_env_ci.log](logs/01_node24_env_ci.log))

| Check | Measured Value | Compatibility Verdict |
|---|---|---|
| `node --version` | **`v24.23.0`** | Exact match with [.nvmrc](../../.nvmrc) (`24.23.0`) |
| `npm --version` | **`10.8.2`** | Exact match with [package.json](../../package.json) `packageManager: "npm@10.8.2"` |
| `package.json` `engines.node` | `^24.0.0` | **PASS** under `--engine-strict` |
| Lockfile (`package-lock.json`) | `lockfileVersion: 3` | Clean `npm ci --engine-strict` (`551` packages in `8 s`, `prisma generate` in `119 ms`, **`0` vulnerabilities**) |

---

## 2. Complete Node `v24.23.0` Suite Execution Summary

| Suite / Check | Command | Node `v24.23.0` Result | Baseline Note (Node `v20.20.2`) | Raw Log |
|---|---|---|---|---|
| TypeScript | `npm run typecheck` | **PASS** (`0` errors) | PASS | [02_node24_static_engine_bench.log](logs/02_node24_static_engine_bench.log) |
| ESLint | `npm run lint -- --max-warnings 0` | **PASS** (`0` warnings) | PASS | [02_node24_static_engine_bench.log](logs/02_node24_static_engine_bench.log) |
| Production Build | `npm run build` | **PASS** (`598 ms` compile, `1,628 ms` TS) | PASS | [02_node24_static_engine_bench.log](logs/02_node24_static_engine_bench.log) |
| Engine Unit Tests | `npm test` | **PASS** (`7` files, **`36 / 36`**, `1.93 s`) | `2.38 s` | [02_node24_static_engine_bench.log](logs/02_node24_static_engine_bench.log) |
| QA Engine & Independent Oracle | `npx --no-install vitest run QA/tests/qa-engine-audit.test.ts` | **PASS** (**`26 / 26`**, `1.47 s`) | `1.74 s` | [02_node24_static_engine_bench.log](logs/02_node24_static_engine_bench.log) |
| Python Seed Witness | `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py` | **PASS** (`1,211` slots / `1,179` days, `0` gaps) | PASS | [02_node24_static_engine_bench.log](logs/02_node24_static_engine_bench.log) |
| Benchmarks | `npm run benchmark` | **PASS** (`32/25`: p50 **`51.80 ms`**, p95 `67.21 ms`; `64/50`: p50 **`100.14 ms`**, p95 `108.11 ms`) | `58.01 ms` / `118.74 ms` | [02_node24_static_engine_bench.log](logs/02_node24_static_engine_bench.log) |
| PostgreSQL Integration | `npm run test:integration` | **PASS** (**`19 / 19`**, `13.41 s`) | `16.74 s` | [03_node24_db_browser.log](logs/03_node24_db_browser.log) |
| QA API & DB Validation | `npx --no-install vitest run QA/tests/qa-api-db.test.ts` | **PASS** (**`3 / 3`**, `3.58 s`) | `4.37 s` | [03_node24_db_browser.log](logs/03_node24_db_browser.log) |
| Existing Playwright E2E | `npm run test:e2e` | **PASS** (**`16 / 16`**, `37.5 s`) | `49.0 s` | [03_node24_db_browser.log](logs/03_node24_db_browser.log) |
| QA Regression Playwright E2E | `npx --no-install playwright test --config=QA/playwright.qa.config.ts` | **PASS** (**`2 / 2`**, `13.7 s`) | `15.9 s` | [03_node24_db_browser.log](logs/03_node24_db_browser.log) |
| Unified Lifecycle + Server Restart | `node QA/tests/qa-server-restart.mjs` | **PASS** (`SERVER1 227441 -> SERVER2 227608`, `FAVICON_STATUS: 200`, `0` console/page errors) | PASS | [04_node24_unified_restart.log](logs/04_node24_unified_restart.log) |
| Primary DB Check | Workspace / Run count | **PASS** (`{"primaryWorkspaces":6,"primaryRuns":11}`) | Untouched | [05_node24_latency_variability.log](logs/05_node24_latency_variability.log) |

**Total Automated Tests on Node `v24.23.0`: `102 / 102` PASS** (`36` engine + `26` QA engine/oracle + `19` PG integration + `3` QA API/DB + `16` repo Playwright + `2` QA Playwright), plus standalone Python witness, microbenchmarks, and unified continuous-workspace server restart verification.

---

## 3. Continuous Workspace Server-Restart Evidence ([04_node24_unified_restart.log](logs/04_node24_unified_restart.log))

Executed on a **single continuous workspace** (`smartroster_workspace` cookie prefix `42d4289f`) across real Next.js server termination (`PID 227441`, `SIGTERM`) and restart (`PID 227608`, Node `v24.23.0`) on port `3109`:
1. **Pre-restart:** Generated Dec (`100%`), published Version 1, previewed `E01` Dec 16 leave (`3` cross-brand gaps), saved suggested backups (`Kabir Das` + `Nisha Sethi`), published Version 2, reloaded browser (`100%`, `missing: 0`, `E01_DEC16: L`, `FAVICON_STATUS: 200`, `0` console/page errors).
2. **Post-restart (fresh browser context with saved cookie on `SERVER2`):**
   - [restart_01_published2_e01_leave.png](screenshots/restart_01_published2_e01_leave.png) (`sha256: 50d3e6240b7203cb`): `Published snapshot` → `Latest published` (`Published 2`), `E01` Dec 16 = **`L`**, `100%` fulfilled, `0` missing slots.
   - [restart_02_published1_e01_working.png](screenshots/restart_02_published1_e01_working.png) (`sha256: ed140c40aa3b9628`): `Published snapshot` → `Version 1` (`Published 1`), `E01` Dec 16 = **`W`**, `100%` fulfilled, `0` missing slots, byte-identical plan verified against pre-restart API JSON.
   - [restart_03_live_operations.png](screenshots/restart_03_live_operations.png) (`sha256: da2d4076675e0fc9`): `Live operations`, `Published 2`, `E01` Dec 16 = **`L`**, `100%` fulfilled, `0` missing slots, `"No mandatory conflicts for this roster."`.
3. **Byte-uniqueness confirmed:** Also updated `fix_bug03_127_loopback_ok.png` (`235142a228f1e121`, `Pod` view + open cell details) so no duplicate captures remain against `lifecycle_01_generated.png` (`35e6ef34529663ed`).

---

## 4. Repeated Concurrent Read Stress Test & Latency Variability Analysis ([05_node24_latency_variability.log](logs/05_node24_latency_variability.log))

Executed `tests/browser/release-hardening.spec.ts` (`"a ranked monthly preview yields to an independent workspace read"`) **`10` consecutive runs** (`50` paired concurrent dense monthly previews + independent workspace reads) on Node `v24.23.0`:

| Metric (`50` samples across `10` runs) | Min | p50 | p95 | Max | Mean | StdDev | Threshold Breaches |
|---|---:|---:|---:|---:|---:|---:|---|
| **Dense Preview (`previewMs`)** | `1,046 ms` | **`1,122 ms`** | `1,202 ms` | `1,241 ms` | `1,130.0 ms` | `42.7 ms` | **`0 / 50`** (`< 2,000 ms`) |
| **Concurrent Read (`readMs`)** | `570 ms` | **`645 ms`** | `782 ms` | `813 ms` | `664.2 ms` | `68.8 ms` | **`0 / 50`** (`< 1,000 ms`) |

- **Pass rate:** **`10 / 10` runs (`50 / 50` concurrent pairs) passed.**

### Root-Cause Analysis of Observed Latency Variance (`v20.20.2` vs `v24.23.0`)
Runtime upgrade from Node `v20.20.2` to `v24.23.0` reduced `readMs` by ~`250 ms` (`850–1,147 ms` -> `570–813 ms`) and `previewMs` by ~`480 ms` (`1,563–1,753 ms` -> `1,046–1,241 ms`), eliminating all `>= 1,000 ms` breaches across 50 trials. However, Node version alone does not explain all spread (`readMs` stddev `68.8 ms`, range `570–813 ms`):
1. **Single-Process Cooperative Yield Granularity:** Under local `next start`, both the chunked `previewChange` ranking loop ([simulator.ts](../../src/engine/simulator.ts) / [changes.ts](../../src/services/changes.ts)) and the concurrent `GET /api/workspace` read transaction share one Node.js event-loop thread. Wherever an independent read arrives relative to a CPU chunk between yields adds `~50–150 ms` jitter.
2. **Database Pool & Query Work During Concurrent Reads:** Each workspace read acquires a Prisma transaction (`connectDatabase` with `pg` `max: 5` connections) and revalidates the stored roster synchronously inside the handler, so PostgreSQL connection checkout, buffer cache warmth across fresh Playwright servers (`165+` accumulated workspaces in `smartroster_browser_qa`), and JS object deserialization directly affect `readMs`.
3. **V8 GC & OS Scheduling Jitter:** Multi-MB fixture cloning/validation triggers transient minor GC pauses, which accounted for iteration-3 spikes under Node `v20.20.2` and explains the `570..813 ms` tail even under Node `v24.23.0`.
4. **Hosted Deployment Implication:** On Vercel serverless functions, concurrent users typically run in separate function invocations (removing cross-user single-process event-loop contention), while cold starts and Neon pooled TLS round-trips introduce network variance — making post-deploy hosted measurements mandatory ([HOSTED_SMOKE_TEST_PLAN.md](HOSTED_SMOKE_TEST_PLAN.md)).
