# SmartRoster release hardening

**Conditional GO for an authorized assessment deployment.** The local candidate meets the proposed responsiveness targets on the reproduced 32-person fixture. The engine, API and Chrome checks cover RV-01, RV-02 and workspace expiry. Apply both migrations, configure cleanup and confirm database capacity and deadlines on the intended host. Public smoke, release materials and owner authorization remain pending. The parent checkpoint was `33e24fc`. [Independent verification](18_RELEASE_VERIFICATION.md) · [Earlier audit corrections](17_AUDIT_RESOLUTION.md)

## RV-02 · Dense preview processing

The stock December test has 32 employees, 41 responsibilities and 992 employee-days. The dense variant adds 24 eligible backup authorizations across B01-CS and B01-NDR. E01 takes comp-off for Dec 1 through Dec 31. The existing roster is fully staffed before the change. The change exposes 59 missing slots.

The baseline reproduced a 31.661-second Chrome preview. A separate instrumented run on a copy of the parent engine took 31.068 seconds. It made 118 ranking calls, 1,411 individual backup application trials and 1,467 full validations. Of 29,237 CPU profile samples, 25,823 included the independent validator on the call stack. Repeated date calculations and plan cloning contributed to the cost. Keeping only three displayed candidates still evaluated every eligible candidate, then the greedy pass ranked them again.

The bounded search accounts for gap scans, candidate trials and combined applications across the entire proposal. Its deterministic allowance scales down with roster entries and coverage rows, up to 48 units. The reproduced fixture receives 42. Display candidates are checked against the baseline candidate plan. The greedy step reuses that ranking while its plan is identical and rechecks eligibility after applying any assignment. The browser receives exact change coverage, validated selections and a visible limited-search message when the budget runs out. The limit supplies no infeasibility proof. Custom selection reviews enforce their own share of the request budget and give an explicit smaller-selection message if the request exceeds it.

The service reads a consistent revision and releases the database transaction before running the cooperative preview. The synchronous pure-engine API and the server run the same generator. The server yields between ranking trials and selected assignments. Commit still recomputes the change and checks the combination against persisted configuration inside the revision transaction. [Engine simulation](../src/engine/simulator.ts) · [Candidate and combined checks](../src/engine/backup.ts) · [Server preview and commit](../src/services/changes.ts) · [Manager feedback](../src/components/change-preview.tsx)

### Measured latency

Node 24.23.0, PostgreSQL 14.24 and Chrome 154 on loopback, Linux 6.8, Intel Core i5-13450HX. Old stock timings are from the independent audit. New stock samples use production HTTP. For dense replay, a second workspace with its own generated roster reads the month while Chrome awaits the preview. Timings are elapsed milliseconds. Medians and extrema describe these samples only.

| Case | Before | Hardened median | Hardened range | Result |
|---|---:|---:|---:|---|
| Stock single-day change, five new requests | 373 median | 361 | 345–604 | All three suggested repairs validated. Used 19 of 42 units. |
| Stock month-long change, five new requests | 6,636 median | 713 | 694–740 | All 59 missing slots reported. Six validated repairs proposed, 53 slots still missing in that partial resolution. |
| Dense monthly Chrome preview, five independent replays | 31,661 | 1,102 | 1,054–1,141 | Five HTTP 200 responses, exact 59-slot impact, 42 units consumed and limited search disclosed every time. |
| Concurrent read in the same five replays | 31,464 | 689 | 654–729 | Five HTTP 200 responses with valid, publishable rosters. All reads finished before the preview. |
| Checked-in Chrome concurrency regression, five further trials | — | 1,069 preview / 593 read | 1,047–1,121 preview / 508–606 read | All ten requests succeeded. Ordering, time bounds, impact counts and visible search limitation asserted. |

In the five independent hardened replays, the second request started 104–120 ms after the preview began. The 50 ms browser timer fired in 50 ms in each trial. The preview wrote no revisions, runs or availability events. There were zero unsuccessful HTTP requests in the corrected five-pair measurements. [Reproducible Chrome regression](../tests/browser/release-hardening.spec.ts)

**Probe discrepancy.** The earlier supplemental script called native Fetch's numeric `response.status` as a function. Its error handler labeled the resulting JavaScript exception a failed read even after receiving an HTTP response. The old probe reproduced that reporting error on the hardened build too. The corrected probe reads the status property and parses the second workspace's roster body. The checked-in Playwright regression uses Playwright's own response API and independently checks the content and completion order. A fresh run of the parent served the ranked preview in 31,485 ms. The second workspace returned HTTP 200 and a publishable roster in 31,464 ms, after starting 101 ms later. An immediately subsequent read took 70 ms. This corrects the original transport interpretation and confirms the shared-instance delay.

## RV-01 · Duplicate override Add

The parent preview changed the existing B21-CS Dec 15 minimum from two to three while the master Add transaction rejected the duplicate and retained two. The form now passes explicit create-only intent. The simulator rejects an occupied destination and the roster transaction passes that intent to the same database writer used by master Add. Edits still identify the original record and operational coverage changes retain their existing replacement semantics. Chrome checks that duplicate Add shows an error during preview without displaying a hypothetical result, then also rejects save. PostgreSQL tests verify rejected preview/commit, explicit Edit coverage agreement and unchanged published configuration. [Master form](../src/components/master-data.tsx) · [Scoped writer](../src/services/config-store.ts) · [Integration tests](../tests/integration/persistence.test.ts)

## Workspace retention and admission

A 30-day-old workspace accepted its old token on the parent build. The server now enforces an absolute **14 days from creation**, including workspaces created before the migration. Token lookup and the conditional write both check the cutoff. Activity cannot extend it. Reset retires the old token immediately. Returning with an expired cookie starts a fresh workspace through bootstrap. A stale mutation cannot be replayed onto that replacement. Tests check the last millisecond before expiry, the exact boundary, read and reset rejection, normal browser recovery and preservation of an unrelated published roster.

The existing shared 60 creations/resets per ten-minute bucket remains in force. Admission also uses a serialized count of up to **500 stored workspaces** and each workspace can save **256 roster versions**. These are engineering defaults for the fictional demo. A separate database fixture at both ceilings verified rejected creates, resets and saves, unchanged revision and continued access for the active session. Active and retired workspaces count toward storage until their lifetime ends.

The migration adds an index on creation time. Its cleanup function locks one expired workspace with `SKIP LOCKED`, removes at most 16 versions, and deletes dependent records in scoped batches of up to 512 rows per table. It also removes up to 64 old admission buckets. A partial cleanup can resume. The run trigger permits deletion only for a workspace past its lifetime and retains the existing immutability rules on active runs. Provisioning invokes one batch. Operators can run `npm run db:cleanup` using the runtime connection, including on an existing maintenance schedule. A 17-version fixture required two passes, and an unrelated published plan, configuration and revision survived intact. [Migration](../prisma/migrations/20261203000100_demo_retention/migration.sql) · [Workspace lifecycle](../src/services/workspace.ts) · [Operator instructions](../README.md#public-demo-lifetime)

## Final local gate

| Check | Actual result |
|---|---|
| Engine | 36 tests passed including exact-impact parity under exhausted ranking. |
| PostgreSQL | 19 integration tests passed including expiry, cleanup, preview parity, oversized custom selection, rollback, stale revisions, concurrency and isolation. |
| Chrome | 15 tests passed on the production build including five timed concurrent pairs, expired-cookie recovery and duplicate Add. |
| Independent 192-case oracle | Seven feasible, 173 proven infeasible and 12 unresolved infeasible. No false proof or missed feasible case in the sample. Reordered flexible input, combined cross-brand comp-off and partial-week fixed off also passed. |
| Independent Python witness | Healthy schedule, cross-brand leave, multi-resource absence and structural shortage scenarios passed. The TypeScript seed checks ran separately. |
| Database initialization | Both migrations applied on three fresh loopback databases. Seed created 32 employees, 25 brands and 41 responsibilities. |
| Toolchain | TypeScript, lint with zero warnings and production build passed. npm audit reported zero vulnerabilities. |

### A01–A18

The full regression gate rechecked the application evidence mapped in the assessment matrix. [Per-item local evidence](../SmartRoster_Knowledge_Pack/progress/ASSESSMENT_EVIDENCE.md) · [Official requirement mapping](../SmartRoster_Knowledge_Pack/docs/15_ASSESSMENT_COMPLIANCE.md)

| Items | Local verification |
|---|---|
| A01–A06 | T01/T02/T06/T13/T28/T29/T32 and EA-02 cover the stored seed, pod leads, primary mix, distinct staffing, multi-brand schedules and effective assignment changes. |
| A07–A10 | T03–T11/T28/T29 and EA-01/EA-04 cover calendars, separate employee availability, effective dates, empty scope and monthly generation. RV-01 adds create/edit parity. |
| A11–A15 | T06–T17/T20/T22/T23/T27/T28/T29 cover capacity and shift conflicts, cross-brand consequences, shortage classification, all five views, locks and manual edits. |
| A16–A18 | T13/T17–T21/T24/T32/T33 cover leave, validated combined backups, post-generation client edits and editable sample data. RV-02 verifies complete impact and explicit partial recommendations under load. |

## Remaining limits

The budget bounds optional recommendation work. Exact baseline and candidate validation still depend on input size. These timings cover one local application instance and the measured fixtures. They do not establish a hosted latency guarantee at the largest schema limits. Expiry cuts off access immediately at the boundary, while physical reclamation depends on provisioning or running cleanup. Shared admission and version ceilings can refuse new writes at capacity. Verify the provider's actual storage budget, schedule the cleanup command and run a fresh-session smoke test during authorized deployment.
