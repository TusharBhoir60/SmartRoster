# SmartRoster

SmartRoster plans a month of operations for a team serving several brands. A manager can see who owns each process, which days need coverage and how one person's absence affects several clients. The December 2026 demo has 32 employees in four pods, 25 brands and 41 brand–process responsibilities. A healthy run covers 1,211 required staffing slots across 1,179 process-days.

**Live demo:** [https://smart-roster-bice.vercel.app/](https://smart-roster-bice.vercel.app/) (each incognito visit provisions an isolated 14-day demo workspace on Neon PostgreSQL).

**Try it.** Generate December, publish it, then preview Aarav Rao's leave for Dec 16. Inspect the three affected duties across Juniper Parcel and Cedar Loom. Save the selected backups and compare the repaired draft with the original published version. [Four-minute recording script](docs/20_RELEASE_REPORT.md#four-minute-demonstration) · [Technical approach](APPROACH.md)

## Run locally

Use Node 24.23.0, npm 10.8.2 and a PostgreSQL database you own. The release replay used PostgreSQL 14.24. Create an empty database and a role with permission to create tables, indexes, functions and triggers in its application schema.

For a new database on Debian or Ubuntu with PostgreSQL installed, start the service and create a dedicated login and database. If you already have a working database, use it and skip these provisioning commands.

```sh
sudo systemctl start postgresql
sudo -u postgres createuser --pwprompt smartroster
sudo -u postgres createdb --owner=smartroster smartroster
pg_isready -h 127.0.0.1 -p 5432
psql -h 127.0.0.1 -p 5432 -U smartroster -d smartroster -c 'SELECT current_database(), current_user;'
```

```sh
npm ci
test -f .env || cp .env.example .env
# Set DATABASE_URL in .env to the connection you just verified.
# Example shape: postgresql://smartroster:PASSWORD@127.0.0.1:5432/smartroster
npm run db:migrate
npx --no-install prisma migrate status
npm run dev
```

Open http://localhost:3000. The first browser visit creates a private fictional workspace with sample records. For a production-mode local run, use `npm run build` and `npm start`.

If the shell opens but data fails to load, check that the connection in the repository-root `.env` works with `psql` and that Prisma shows the schema is up to date. Restart the server after changing its environment and choose **Reload data**. Ensure any exported `DATABASE_URL` or local Next.js environment overrides point to the same database that you migrated. The integration and browser suites use separate databases and leave the development database configuration to you.

| Setting | Consumer and purpose |
|---|---|
| `DATABASE_URL` | Required server-side PostgreSQL connection for the app, seed and cleanup. Use the pooled TLS connection on Neon. |
| `DIRECT_DATABASE_URL` | Prisma CLI migration connection. Set to the direct TLS endpoint for the same Neon branch/database. Locally Prisma falls back to `DATABASE_URL`. |
| `TEST_DATABASE_URL`, `BROWSER_DATABASE_URL` | Separate, migrated loopback databases used only by the integration and browser suites. |
| `BROWSER_CHANNEL` | Set to `chrome` for installed Google Chrome. Otherwise install Playwright Chromium. |
| `APP_ORIGIN`, `ALLOWED_ORIGINS` | Optional explicit HTTPS origin(s) allowed for CSRF validation behind custom domains or reverse proxies. Localhost/`127.0.0.1`/`[::1]` loopback aliases and `VERCEL_*` URLs are allowed automatically. |

`npm ci` generates the Prisma client. `npm run db:migrate` applies pending versioned migrations. Optional `npm run db:seed` creates **one additional workspace each time** and reports its record counts. Browser onboarding supplies its own sample. The cleanup CLI expects `DATABASE_URL` in its process environment. [Environment template](.env.example) · [Hosted deployment and rollback](docs/20_RELEASE_REPORT.md#deployment-runbook)

## Architecture

```mermaid
flowchart LR
  UI["React roster grid and manager forms"] --> API["Next.js Node workspace API"]
  API --> Service["Workspace-scoped application services"]
  Service --> Engine["Pure TypeScript scheduler, impact simulator and validator"]
  Service --> Prisma["Prisma 7 with PostgreSQL driver"]
  Prisma --> DB["PostgreSQL master records and immutable roster versions"]
```

Next.js 16 serves the React 19 interface and API. Zod parses configuration and mutations. The engine takes explicit dates, current rules and any frozen history. Services compare the expected workspace revision, revalidate writes and commit a new version atomically. Company, Pod, Brand, Process and Employee views read the same stored roster. [Engine](src/engine/planner.ts) · [Service boundary](src/services/roster.ts) · [Data model](prisma/schema.prisma)

## Eight assessment questions

**1. How are employees, brands, processes, pods and their relationships modeled?** An employee belongs to a pod with an optional lead. A brand has one or more process responsibilities. Effective-dated allocations authorize an employee as primary or backup for a particular responsibility and carry a workload cost. A stored roster has one entry per employed person and date, with status and assignments. Each saved version freezes its plan and configuration.

**2. How does generation work, and how do you decide whether a roster is valid?** Resolve effective employment, calendars, staffing minima and availability. Use adjacent dates to place required weekly offs and check consecutive workdays. Preserve applicable primary duties, manual releases and locks. Fill the gap with the fewest eligible choices first, then try bounded repairs. An independent validator recomputes distinct headcount per process and date and checks assignments, employee status, workload, shifts, weekly entitlement and history. Publication requires a current, independently valid draft. [Validator](src/engine/validator.ts)

**3. How do single-resource and multi-resource brands differ?** Twenty demo brands have one primary person, three have two and two have three. The same process-level rule handles all of them. At Cloudberry Goods, losing one of three customer-support staff can leave two people against a minimum of two, while the same absence can still leave Accounts short.

**4. What happens when a person covering all of a brand's processes is unavailable?** The preview checks every affected duty, including work for other brands. A backup needs active authorization for that process and enough compatible capacity across the day. Managers can record leave alone with visible gaps or commit a validated set of backups. The old published version remains available.

**5. How are conflicts and insufficient staffing handled?** Mandatory constraints include availability, effective authorization, capacity, shift compatibility, required offs, work streaks and distinct staffing minima. Preferred off-days and backup ranking influence choices within those rules. A daily or weekly upper bound can prove demand impossible. Other unresolved gaps remain visible in a partial draft. Recommendation budget exhaustion produces an explicit limited-search message alongside the exact impact.

**6. Which decisions are automated and which stay with the manager?** The engine calculates demand, drafts work/off days, counts gaps and checks combined backup choices. The manager owns staffing requirements, authorizations, leave, manual releases and publication because those decisions change real operational commitments.

**7. What would change if the team and brand count doubled?** The doubled 64-person, 50-brand fixture already runs through the same engine. Start by measuring a dense change preview and concurrent reads on the chosen host. Generation scales differently from ranking many eligible backups. Use those profiles to decide whether further date and eligibility indexing pays off. [Measured results and fixture scope](docs/20_RELEASE_REPORT.md#local-verification)

**8. What would you improve with one more week?** Expand the independent exhaustive fixtures to cover simultaneous processes, exclusive shifts and adjacent-month locks together. Then profile hosted cold starts and the largest evaluated roster responses. Those checks address the remaining uncertainty around difficult schedules and evaluator experience.

## Verification and limits

The release replay passed 36 engine tests, 19 PostgreSQL integration tests and 15 production-build Chrome tests. In five instrumented local trials the dense monthly preview took 1.057–1.127 s and concurrent reads took 573–677 ms. All 59 missing slots were reported. Ordinary Dec 16 leave previews took 337–379 ms. The fixed-off generation benchmark measured 49.54 ms median for 32 employees and 98.02 ms for 64. Benchmark fixtures had zero repair states. [Release replay](docs/20_RELEASE_REPORT.md) · [Hardening measurements](docs/19_RELEASE_HARDENING.md) · [A01–A18 evidence](SmartRoster_Knowledge_Pack/progress/ASSESSMENT_EVIDENCE.md)

```sh
npm run typecheck
npm run lint -- --max-warnings 0
npm test
npm run benchmark
python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py
```

Export separate local connection strings as `TEST_DATABASE_URL` and `BROWSER_DATABASE_URL` for databases named `smartroster_test` and `smartroster_browser` (an underscore plus a lowercase alphanumeric suffix is also supported). Then run:

```sh
DATABASE_URL="$TEST_DATABASE_URL" DIRECT_DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
npm run test:integration
DATABASE_URL="$BROWSER_DATABASE_URL" DIRECT_DATABASE_URL="$BROWSER_DATABASE_URL" npm run db:migrate
npx playwright install chromium
npm run build
npm run test:e2e
```

### Public demo lifetime

Browser workspaces expire 14 days after creation. Reset retires the old token immediately. Admission allows 60 creations/resets per shared ten-minute window, 500 stored workspaces and 256 roster versions per workspace. Provisioning runs one cleanup batch. Operators can run `npm run db:cleanup` on an existing scheduler during idle periods. One call processes at most one expired workspace and 16 versions.

The demo uses fictional costs, same-day shift windows and a fixed Dec 1, 2026 planning date. Bounded search can leave a feasible arrangement undiscovered. A published snapshot records the approved schedule, while Live operations applies current rules to its assignments. Use fictional data in the anonymous demo.

### Architectural decisions and assumptions

- **Effective-date removal rather than unrestricted hard deletion:** Core entities (`Employee`, `Pod`, `Brand`, `Process`, `BrandProcess`, `CoverageRule`, `Allocation`, `Availability`) use effective end-dates (`validTo`/`employmentTo`) or `active: false` deactivation instead of destructive deletion so published historical rosters never develop orphaned references. Only ephemeral calendar items (`Holiday`, `CoverageOverride`) support `remove: true`, and unsupported `remove: true` flags are strictly rejected (`400 INVALID_INPUT`).
- **Validated weekly-off swaps (`OFF_SWAP`):** Manual weekly-off adjustments swap an unlocked flexible `WEEKLY_OFF` with a `WORKING` day within the same planning week rather than toggling individual days independently, preserving each employee's mandatory `weeklyOffCount`.
- **Cross-month scheduling context:** Sequential month planning uses published prior-month schedules (or explicit Settings → Boundary context guards) to enforce work streaks and split-week off counts across month boundaries. Jumping ahead to a future month without published prior context computes staffing coverage but flags `INCOMPLETE_CONTEXT` (`BOUNDARY_CONTEXT_MISSING`) and blocks publication until prior context is supplied.
- **Human-controlled revisions and snapshot immutability:** Configuration or leave changes update **Live operations** immediately against the active roster while keeping **Published snapshot** versions immutable in PostgreSQL; publishing new changes requires an explicit manager-approved revision.
- **Hard vs soft constraints and infeasibility:** Availability exclusions, off targets, work streaks, capacities, shift compatibility, and client minima are hard constraints; `preferredOffWeekdays` and backup ranking are soft preferences. Proven impossible demand reports explicit upper bounds (`PROVEN_INFEASIBLE`), while unresolved feasible/budgeted searches leave partial drafts unpublishable.
- **Scope boundaries:** Optional unattended auto-regeneration, CSV/Excel export, AI-generated conflict explanations, approval workflows, and notifications are intentionally omitted in favor of deterministic offline validation, conflict grouping, and manager-controlled revisions.
