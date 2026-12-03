# SmartRoster

SmartRoster is a workforce roster planner for operations teams serving multiple brands. The frozen project specifications and implementation status are in the [knowledge pack](SmartRoster_Knowledge_Pack/README.md).

## Local verification

Use Node 24.23.0 (see `.nvmrc`) and npm 10.8.2.

```sh
npm ci
cp .env.example .env
# Set DATABASE_URL to a local PostgreSQL database you own.
npm run db:migrate
npm run dev
```

The first visit creates an isolated fictional demo workspace. Open http://localhost:3000. The optional `npm run db:seed` command checks that a fresh copy of the dataset can be inserted.

```sh
npm test
npm run typecheck
npm run lint
npm run build
npm run benchmark
python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py
```

For integration tests, use a separate loopback PostgreSQL database named `smartroster_test` (or `smartroster_test_<suffix>`). Apply migrations to it first.

```sh
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
npm run test:integration
```

Set `TEST_DATABASE_URL` in the shell before running these commands. Tests create new isolated demo workspaces in that database.

## Core engine

The pure TypeScript API in `src/engine/index.ts` prepares effective configuration, generates and validates monthly plans, audits structural shortages, and previews changes with ranked backup suggestions. Allocation authorization, coverage calendars, employee availability and planned statuses are modeled separately. Each recommendation and combined selection is checked against the plan's current workload, shift and lock rules.

The fictional December 2026 configuration lives in `src/demo/seed.ts`. The tests verify the actual generator and an independently constructed witness. The scheduler uses a deterministic heuristic with bounded repair and reports unresolved work separately from shortages proved by authorization and weekly off bounds.

PostgreSQL stores relational master data and immutable roster snapshots. The interface provides five roster views, workload and coverage details, and editable team and client configuration. See the [checkpoint details](SmartRoster_Knowledge_Pack/progress/CURRENT_STATE.md).

### Browser checks

Use a separate local database named `smartroster_browser` and set `BROWSER_DATABASE_URL`. Then run:

```sh
DATABASE_URL="$BROWSER_DATABASE_URL" npm run db:migrate
npx playwright install chromium
npm run build
npm run test:e2e
```

Set `BROWSER_CHANNEL=chrome` to use an installed Google Chrome instead. Playwright starts the production build on localhost port 3107.
