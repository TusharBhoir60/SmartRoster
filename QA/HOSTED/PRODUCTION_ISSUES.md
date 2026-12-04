# SmartRoster Hosted Production Issues Log

- **Primary Production URL:** `https://smart-roster-bice.vercel.app/` (Vercel Functions `sin1` Singapore + Neon PostgreSQL)
- **Prior Deployment URL Tested:** `https://smart-roster-3f6wokp74-team-crazzy1.vercel.app/`
- **Last Verified:** `2026-12-04T05:49:17Z` (`QA/HOSTED/logs/03_stable_domain_smoke.log`)

---

## Resolved Issues

### `PROD-01` — Vercel Authentication / Deployment Protection Wall — **RESOLVED (Verified Fixed)**
- **Initial Observation (`01_hosted_probe.log`):** Public incognito requests returned `HTTP 302` redirecting to Vercel SSO authentication (`phase1_vercel_auth_blocker.png`).
- **Resolution:** Project owner disabled Vercel Deployment Protection.
- **Re-verification (`02_hosted_acceptance.log`, `03_stable_domain_smoke.log`):** Fresh incognito Chromium sessions loaded both the prior URL and `https://smart-roster-bice.vercel.app/` with `HTTP 200` and `vercelAuthRequired: false`.

### `PROD-02` — Deployment-Scoped Preview-Style URL (`-3f6wokp74-`) & `noindex` Header — **RESOLVED (Verified Fixed)**
- **Initial Observation (`02_hosted_acceptance.log`):** Early testing used per-deployment hostname `-3f6wokp74-team-crazzy1.vercel.app`, which emitted `x-robots-tag: noindex`.
- **Resolution:** Verified the stable production alias `https://smart-roster-bice.vercel.app/` (`HTTP/2 200`, `xRobotsTag: null`, `/favicon.ico` `HTTP 200`, `README.md` updated to link it).
- **Re-verification (`03_stable_domain_smoke.log`):** Focused incognito smoke test passed cleanly (`STABLE_SMOKE_PASS`, `0` console/page/API errors).

### `PROD-03` — PR #4 Release/QA Documentation Sync to `main` — **RESOLVED (Synced to `main`; Hosted Docs Staged)**
- **Initial Observation:** PR #4 had merged `test/qa-audit-and-release-verification` (`8e42ea2`) onto `fix/qa-remediation-and-ui-hardening` (`eb182db`), not yet `main`.
- **Resolution:** PR #5 (`Test/qa audit and release verification`, merged `2026-12-04T05:13:50Z`) synced all 85 files from commit `8e42ea2` cleanly into `origin/main` (`b68b52a`).
- **Remaining Sync:** Local `README.md` (stable URL addition) and `QA/HOSTED/` final evidence remain staged for owner approval before committing/pushing to `main`.

### `PERF-01` — Cross-Region Serverless-to-Neon Write & Cold-Start Latency (`3.7s – 18.2s`) — **RESOLVED (`sin1` Colocation Verified)**
- **Initial Observation (`02_hosted_acceptance.log`):** Hosted API calls on the pre-realignment deployment took `3,676 ms`–`18,193 ms` per operation.
- **Resolution & Re-verification (`03_stable_domain_smoke.log`):** API response trace headers on `https://smart-roster-bice.vercel.app/api/workspace` now report `x-vercel-id: bom1::sin1::...` (Edge Mumbai `bom1`, Serverless Function **`sin1` Singapore**). End-to-end latencies dropped **4.3x–24.8x**:
  - Cold bootstrap: `12,026 ms` -> **`2,105 ms`** (`bootstrapWaitMs`: `11,945 ms` -> **`1,890 ms`**)
  - `GET /api/workspace?resource=config`: `3,676 ms` -> **`148 ms`**
  - Dec 2026 generation (`POST`): `16,228 ms` -> **`1,907 ms`**
  - Warm Dec draft read (`GET`): `5,604 ms` -> **`730 ms`**
  - `E01` leave preview (`POST`): `5,948 ms` -> **`1,396 ms`**
  - Atomic backup commit + leave save (`POST`): `18,193 ms` -> **`1,931 ms`**

---

## Remaining Limitations / Externally Blocked Verifications

### `PROD-04` — Platform-Level Build SHA, Node Runtime, and Server Logs (`BLOCKED` Locally, Low)
- **Observation:** `vercel` CLI/token and Neon dashboard API are not configured in this local workstation (`which vercel` empty), GitHub Deployments API returned `[]`, and HTTP response headers do not disclose the deployed Git commit SHA or server Node version.
- **Impact:** Functional behaviour confirms all PR #3 fixes and PR #5/`main` schema behavior are live on `https://smart-roster-bice.vercel.app/`, but server-side Vercel Deployment metadata and function logs were not inspectable programmatically here.
- **Owner Verification Step:** Confirm in Vercel Dashboard -> Project -> Deployments (Production) that the active deployment built commit `b68b52a` (or later docs sync), runs on Node `24.x`, and has zero runtime log errors, and confirm Neon Project region is Singapore (`ap-southeast-1`).
