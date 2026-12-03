# SmartRoster — Neon PostgreSQL & Vercel Deployment Guide

Derived directly from verified repository configuration ([package.json](../../package.json), [.nvmrc](../../.nvmrc), [.env.example](../../.env.example), [prisma.config.ts](../../prisma.config.ts), [src/lib/db.ts](../../src/lib/db.ts), [src/lib/origin.ts](../../src/lib/origin.ts), [src/app/api/workspace/route.ts](../../src/app/api/workspace/route.ts), [src/services/workspace.ts](../../src/services/workspace.ts), and [docs/20_RELEASE_REPORT.md](../../docs/20_RELEASE_REPORT.md)).

---

## 1. Runtime & Build Requirements

| Setting | Required Value | Source Verified |
|---|---|---|
| **Node.js Runtime** | **Node `24.x`** (tested on **`v24.23.0`**) | `.nvmrc` (`24.23.0`), `package.json` `"engines": { "node": "^24.0.0" }` |
| **Package Manager** | `npm` (`10.8.2` verified) | `package.json` `packageManager`, `package-lock.json` (`lockfileVersion: 3`) |
| **Install Command** | `npm ci` (runs `postinstall`: `prisma generate`) | `package.json` scripts |
| **Build Command** | `npm run build` (`next build`) | `package.json` scripts |
| **Start Command (Self-Hosted)** | `npm run start` (`next start`) | `package.json` scripts |
| **Next.js API Execution** | Node runtime (`export const runtime = "nodejs"; export const dynamic = "force-dynamic"`) | `src/app/api/workspace/route.ts` |

---

## 2. Environment Variables

| Variable | Required? | Purpose & Exact Format / Constraints |
|---|---|---|
| `DATABASE_URL` | **Required** | **Pooled TLS** Neon PostgreSQL connection string (`postgresql://...`) used by `src/lib/db.ts` at runtime (`PrismaPg` pool `max: 5`, `connectionTimeoutMillis: 5000`, `sslmode=require`). |
| `DIRECT_DATABASE_URL` | **Required for Migrations** | **Direct (non-pooled) TLS** Neon PostgreSQL connection string used by `prisma.config.ts` (`process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL`) during `npm run db:migrate`. Required because PgBouncer/pooled Neon endpoints do not support transactional DDL/locks identically across all Prisma migrations. |
| `APP_ORIGIN` | Conditional | Set to exact HTTPS origin (e.g. `https://smartroster.example.com`) when deployed on a custom domain not covered by Vercel's built-in env variables or behind a custom reverse proxy. |
| `ALLOWED_ORIGINS` | Optional | Comma-separated list of additional trusted origins (e.g. `https://staging.example.com,https://app.example.com`). |

### Vercel Automatic Origin Handling ([src/lib/origin.ts](../../src/lib/origin.ts))
- `isAllowedWorkspaceRequest` automatically trusts `https://<host>` for Vercel's platform environment variables: `VERCEL_URL`, `VERCEL_BRANCH_URL`, and `VERCEL_PROJECT_PRODUCTION_URL`.
- When proxy headers (`x-forwarded-host`, `x-forwarded-proto`) are present, they **must match** the request `Origin` host and scheme (`sec-fetch-site: cross-site` and header mismatches are strictly rejected with HTTP `403 FORBIDDEN`).
- In production (`NODE_ENV === "production"`), cookies (`smartroster_workspace`) are automatically issued with `httpOnly: true`, `sameSite: "lax"`, `secure: true`, `path: "/"`, `maxAge: workspaceLifetimeSeconds` (`14` days). HTTPS is required on Vercel/production for the `secure` cookie to persist across page loads.

---

## 3. Connection Pooling, Serverless Behavior & Capacity Limits

- **Serverless Connection Pool (`src/lib/db.ts`):** `database()` caches one `PrismaClient` per Node instance (`globalThis.smartRosterDatabase`) configured with `max: 5` connections and `connectionTimeoutMillis: 5000`. Under Vercel serverless concurrency, multiple concurrent lambdas each open up to `5` pooled connections against Neon's PgBouncer endpoint — always bind runtime `DATABASE_URL` to the **Neon pooled host** (`-pooler`).
- **API Payload & Transaction Guardrails:** `src/app/api/workspace/route.ts` enforces a `64 KiB` JSON request body cap and `private, no-store` response caching.
- **Anonymous Demo Lifecycle & Admission Ceilings (`src/services/workspace.ts`):**
  - First visit triggers `POST /api/workspace` (`op: "bootstrap"`), lazily creating a cookie-scoped fictional demo workspace (`32` employees, `25` brands, `4` pods, `41` responsibilities) without needing manual `npm run db:seed`.
  - **Retention TTL:** Workspaces strictly expire **14 days from `createdAt`** (retrying/returning a new clean workspace via `bootstrap`).
  - **Rate & Storage Caps:** `60` workspace creations/resets per `10`-minute bucket (`DemoQuota`), `500` total stored workspaces, `256` versions per workspace, `12` generations/workspace/minute.
  - **Scheduled Cleanup:** Provisioning attempts one cleanup pass (`smartroster_cleanup_demo`), deleting up to `16` versions and `512` child rows per table per expired workspace. Configure an external cron or Vercel/GitHub scheduler to run `npm run db:cleanup` periodically (e.g., hourly `17 * * * *`) against pooled `DATABASE_URL`.
  - **Neon Storage Caution:** Prior baseline measurement (`docs/20_RELEASE_REPORT.md`) notes `16` full rosters averaged ~`30.5 KB` of JSON snapshots (`~3.05 MB` per `100` versions). Neon Free (up to `1 GB` storage, `100 CU-hrs`, `5-min` idle auto-suspend) comfortably handles a small supervised assessment panel, not hitting the `500 × 256` theoretical ceilings simultaneously.

---

## 4. Exact Production Deployment Order

> [!CAUTION]
> **Do not run `prisma migrate reset` or destructive commands against shared or production databases.** Keep preview environments connected to a separate Neon branch/database from production.

1. **Confirm Git Release Commit & Freeze:**
   - Ensure the target repository commit matches the verified release candidate (`dc75077` / final HEAD on target branch) and verify `.env` is NOT committed.
2. **Provision Neon PostgreSQL Project:**
   - Create a dedicated production Neon database/branch (Postgres `>=14`). Copy both:
     - Pooled TLS URL → `DATABASE_URL`
     - Direct TLS URL → `DIRECT_DATABASE_URL`
   - Ensure the migration role has permission to create schemas/tables/indexes/triggers/PL/pgSQL functions (`smartroster_immutable_run`, `smartroster_cleanup_demo`).
3. **Run One-Time Production Migrations (Outside Concurrent App Builds):**
   From a clean checkout with Node `24.x` (`node -v`) and production DB env vars injected securely:
   ```sh
   npm ci --engine-strict
   npx --no-install prisma migrate status
   npm run db:migrate
   npx --no-install prisma migrate status
   ```
   Verify both migrations (`20261203000000_initial`, `20261203000100_demo_retention`) show `Applied` with zero pending migrations. **Do not** run `npm run db:seed` unless explicitly requested (first browser visit automatically seeds its isolated workspace; `db:seed` consumes one demo quota slot).
4. **Configure Vercel Project & Environment Variables:**
   - Connect repository to Vercel using the **Next.js** framework preset.
   - In Vercel **Project Settings → Node.js Version**, select **`24.x`**.
   - Configure Vercel **Install Command**: `npm ci`, **Build Command**: `npm run build` (keep devDependencies available for TypeScript/build unless handled cleanly).
   - Set Vercel environment variables for Production:
     - `DATABASE_URL` = Neon pooled TLS string
     - `DIRECT_DATABASE_URL` = Neon direct TLS string (if running migrations in CI/CD)
     - `APP_ORIGIN` / `ALLOWED_ORIGINS` = exact HTTPS custom domain(s) if using a non-`*.vercel.app` custom domain
   - Place Vercel Function region near your Neon database region to minimize query latency.
5. **Deploy & Verify Alias + Cookie/Origin Security:**
   - Trigger production build deployment on Vercel.
   - Verify HTTP `200` on `/` and `/favicon.ico`, confirm `Set-Cookie` contains `HttpOnly; Path=/; SameSite=Lax; Secure`, and confirm cross-origin `POST /api/workspace` returns `403`.
6. **Execute Safe Hosted Smoke Plan:**
   - Complete every step in [HOSTED_SMOKE_TEST_PLAN.md](HOSTED_SMOKE_TEST_PLAN.md) using two clean browser profiles (fictional data only).
7. **Configure Cleanup Schedule (`npm run db:cleanup`):**
   - Point an hourly runner with Node `24.x`, `DATABASE_URL`, and repository checkout at `npm run db:cleanup` and confirm its first successful execution log.
8. **Rollback Procedure (If Smoke Fails):**
   - Revert Vercel production alias to the previous verified deployment without running destructive database drops unless restoring a Neon point-in-time branch.
