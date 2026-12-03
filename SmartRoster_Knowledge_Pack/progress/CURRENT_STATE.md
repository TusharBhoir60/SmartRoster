# Current implementation state

**P0 through P3 passed on 2026-12-03. P4 Change Management Integration is next.** Foundation `8867f36`, engine `20ec4e2`, persistence `3948c2c`, operational interface commit titled `Build and verify the SmartRoster operational interface`.

P2 includes the Prisma schema and PostgreSQL migration, isolated demo seed, scoped master data, revision CAS, immutable roster versions, typed workspace API, and server side preview, commit and publish services. PostgreSQL 14 tests verified persisted generation, master data, immutable history, stale writes, rollback, and isolation.

P3 adds the operational roster matrix and Team, Clients and Settings controls. The browser verified all five views, a month switch, configuration additions, an off swap, an authorized backup edit and a persisted date minimum shortage.

## Next work

Integrate the preview and publish controls with the existing endpoints in `src/app/api/workspace/route.ts`. Expose the draft, live and historical views and both commit paths. Verify cross-brand leave, the multi-resource scenario, multiple primary brands, client minimum changes, unsafe combinations and stale revision handling in the browser. See [change management](../docs/07_CHANGE_MANAGEMENT.md) and [UI specification](../docs/08_UI_SPEC.md).

Local setup, database prerequisites and verification commands are in the root README.

## Verified behavior

- The healthy December 2026 seed generated a publishable roster for 32 employees, 25 brands and four pods. Independent engine validation confirmed 992 target employee days, 1,251 assignments, 1,179 fully covered required process days and all 1,211 required headcount slots filled. Peak daily workload was 90 of 100 units.
- The flexible off variant passed. Reversing the input arrays produced the same plan, conflicts and search counters.
- Removing the designated B01 backup authorizations produced eight explicit shortage days and sound capacity independent daily and weekly bounds. The partial draft was blocked from publication. A separate case verified that an exhausted repair budget produces `UNRESOLVED` without a proof.
- The Dec 16 E01 leave preview showed three gaps across two brands. The authorized combined resolution removed all three gaps. A separate combination was rejected because two individually legal duties exceeded the same employee's remaining capacity.
- The independent Python witness passed. Vitest passed 29 tests across six files. TypeScript verification, lint with zero warnings, production build and npm audit passed.
