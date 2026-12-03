# SmartRoster independent release verification

**Recommendation: NO-GO for public deployment of `33e24fc`.** The original EA-01 through EA-05 reproductions pass. A dense first-pass preview can delay a different session on the same application instance. A new master-data preview discrepancy and missing public demo retention controls also require attention. The normal assessment workflow passed locally.

## Baseline and method

Reviewed the clean `main` checkpoint `33e24fc654a6a4eab12508e0c873a4c6db8563ff` on 2026-12-03. Compared application and tests with `8dff55e`, read the frozen business, validation, persistence, change and deployment specs, and inspected the A01–A18 checklist. The original assessment PDF is absent from the repository. Used the supplied checklist for traceability.

Ran the checked-in suites and separate temporary fixture scripts against a new loopback PostgreSQL 14.24 cluster. Used separate databases for integration, Chrome, seed and additional probes. Chrome 154.0.8037.57 exercised the Next.js 16.5.0 production build on Node 24.23.0. Tests wrote fictional data only to those disposable databases. Production source, migrations and checked-in tests were left as reviewed. [Original audit](16_ENGINEERING_AUDIT.md) · [Correction report](17_AUDIT_RESOLUTION.md) · [Assessment checklist](../SmartRoster_Knowledge_Pack/docs/15_ASSESSMENT_COMPLIANCE.md)

## Original audit resolutions

| Finding | Independent status | Reproduction and assertions |
|---|---|---|
| EA-01 | Original moves resolved. See RV-01 for the new Add preview discrepancy. | Generated and published December, then moved the Dec 25 holiday to Dec 24. SQL showed zero old rows and exactly one destination row. Preview metrics equaled live metrics after save. B02-CS reopened on Dec 25 and closed on Dec 24. Moving to the occupied Jan 1 key failed with the whole configuration and revision unchanged. Moved B21-CS minimum two from Dec 15 to Dec 16 through the operational change service, compared preview and saved metrics, then regenerated. Coverage was 1/1 on Dec 15 and 2/2 on Dec 16. The earlier published plan, configuration and report still matched exactly. Checked-in Chrome also exercised both master forms. |
| EA-02 | Resolved | Published with explicit X releases for A and C, B covering X, and D covering Y under a manually locked backup. Ended A's X authorization at the exclusive Dec 16 boundary. On regeneration only A's release retired. C's still-effective release and D's exact locked assignment remained. The new revision published with zero missing slots. The older published plan and configuration retained both releases. The engine suite separately verifies ended employment, role change and frozen past releases. |
| EA-03 | Resolved | A's leave exposes X and Y at 40 units each. B's existing 40-unit Z duty makes the pair total 120. The read-only pair review rejected it with `CAPACITY_OVERLOAD`. Direct commit rejected and preserved the same revision, run count and zero availability writes. Both single selections were accepted separately before writes. One selected backup saved with the same missing-slot count as preview. Its old binding was then stale. Chrome showed the combined conflict before save and kept leave-only available. |
| EA-04 | Resolved | October 2026 had no active scope, N/A staffing and a mandatory `EMPTY_ROSTER_SCOPE` conflict. Direct publication failed without incrementing revision. A separate intentionally zero-demand fixture had active employee entries, N/A staffing and a successful publication. Healthy December also published. |
| EA-05 | Resolved | In an independent Chrome session, ended Aarav Rao's employment before Dec 17 and generated January without adjacent published context. North's lead displayed “Unassigned” and January had zero E01 entries. The checked-in browser test also verified the December cutoff, replacement lead and original frozen published label. |

The new tests assert coverage values, record ownership, revision and write counts, and frozen history. They would fail if a change merely suppressed an error or altered a display label. The independent probes extend the checked-in cases with regeneration after both calendar moves, a valid release and exact assignment lock in the same revision, both single backup choices and publication of an intentionally idle fixture. The added tests miss first-pass preview cost, tenant lifetime and duplicate Add preview behavior. [Engine tests](../tests/engine/audit-regressions.test.ts) · [PostgreSQL tests](../tests/integration/persistence.test.ts#L271) · [Chrome tests](../tests/browser/audit-regressions.spec.ts)

## Executed release checks

| Check | Actual result |
|---|---|
| `npm test` | **35 passed** across seven files. The TypeScript generator and validator independently covered the healthy seed and deliberate shortages. |
| `npm run test:integration` | **16 passed** on PostgreSQL. Includes workspace isolation, stale revisions, concurrent saves, rollback, immutable run snapshots and adjacent published context. |
| `npm run test:e2e` | **13 passed** in Chrome in 28.8 seconds. All five roster views and persisted workflows exercised. |
| Independent 192-case oracle | Reused the earlier temporary enumerator. Seven feasible cases produced valid schedules. The oracle agreed that 173 proven and 12 unresolved cases were infeasible. No false proof or missed feasible fixture in this sample. Reordered flexible seed, cross-brand comp-off with three combined fixes and partial-week fixed off also passed. |
| `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py` | Passed the healthy witness, combined cross-brand leave, multi-resource absence and eight-gap structural variant. |
| `npm run db:migrate` and `npm run db:seed` | The initial migration applied cleanly to four fresh databases. The separate seed inserted 32 employees, 25 brands and 41 responsibilities. |
| `npm run typecheck`, `npm run lint -- --max-warnings 0`, `npm run build` | All passed. Lint reported zero warnings. |
| `npm audit` | Passed with zero vulnerabilities reported. |
| `npm run benchmark` | At 32 employees and 25 brands, p50/p95 was 49.76/57.95 ms over 31 samples. At 64 employees and 50 brands, 98.86/104.12 ms over 21. Both filled every required slot. These are fixed-off generation benchmarks. |

The gate exited zero. A first supplementary EA-02 probe used the wrong manual-assignment command name, then passed with the correct public service command. The 192-case oracle checks one responsibility over one week for two employees. It varied employment starts, fixed and weekly offs, streaks, capacity, comp-off, allocation dates and staffing minima using seed `103391`. The 48-case multiple-duty oracle also ran inside the engine suite. [Local commands](../README.md) · [Independent oracle scope](16_ENGINEERING_AUDIT.md#additional-adversarial-evidence)

## RV-01 · Medium · Duplicate override Add preview misstates the pending change

**Reproduce.** Generate the stock December roster. In Clients → Date overrides, use **Add date override** for Olive & Oak / Customer support on Dec 15, where a process override with minimum two already exists. Enter minimum three. Select **Preview roster impact**, then submit the Add form.

**Observed and expected.** Chrome displayed “0 → 1 missing slots” and the service preview evaluated minimum two → three. Save correctly rejected the duplicate. The persisted minimum remained two and the revision did not change. The Add preview should surface that same conflict. The existing edit form should still be able to change the record.

**Cause and impact.** The master form reuses the operational override preview, which upserts when there is no original key. The master Add endpoint uses create-only semantics. A manager can review an impact that this action will never save. The transaction prevents ambiguous live demand and published history is safe. Keep explicit create/edit semantics in the master preview path, and retain replacement semantics in the operational coverage action. Add a Chrome regression that asserts an error at preview with no hypothetical impact, then verifies a real edit and an unused-key Add. [Master form](../src/components/master-data.tsx#L267) · [Simulator upsert](../src/engine/simulator.ts#L52) · [Master write](../src/services/configuration.ts#L101)

## RV-02 · High · Dense first-pass previews can stall other sessions

**Method.** Ran sequential production HTTP requests against the same loopback server, then overlapped one dense Chrome preview with one ordinary roster read from a second workspace. The test machine was Linux 6.8 with an Intel Core i5-13450HX and 16 logical CPUs. The stock case uses the normal E01 roster. The dense case starts with the same valid, fully staffed 32-person December roster. For E02 through E15, add an authorized 5-unit backup on B01-CS and B01-NDR wherever the authorization is absent, effective Nov 25. This adds 24 allocations. Preview E01's approved comp-off for Dec 1 through Dec 31. The renderer check timed a 50 ms browser timer while the preview was pending.

| Preview | Samples | Observed |
|---|---:|---|
| Stock E01 leave, Dec 16 only | 5 | HTTP 200 in 357–440 ms, median 373 ms. Three missing slots and three suggested fixes. |
| Stock E01 comp-off, Dec 1 through Dec 31 | 3 | HTTP 200 in 6.554–6.701 s, median 6.636 s. 59 missing slots and 59 suggested fixes. Response size 106,164 bytes. |
| Same stock month, review of three selected backups | 1 | HTTP 200 in 203 ms. Selection reduced the missing count from 59 to 56. |
| Dense full month, impact only | 1 | HTTP 200 in 151 ms with 59 missing slots. The request skipped ranking. |
| Dense full month, default ranked Chrome preview | 1 | HTTP 200 after **31.509 s**. Chrome displayed “Checking…” and the 50 ms renderer timer fired in 50 ms. An ordinary roster read in another workspace ended without an HTTP response after **31.463 s**. A fresh read right after the preview returned HTTP 200 in **78 ms**. The dense workspace revision, run count and events were unchanged. |

An initial supplemental run with 58 extra authorizations returned the impact-only result in 109 ms. Its concurrent roster read ended with `ECONNRESET` and the probe stopped before saving the ranked response timing. The measured 24-authorization run above used a fresh connection for the independent read and captured the complete ranked response. These are local observations. Hosted latency, concurrency and provider timeout behavior remain unmeasured.

**Expected.** A preview provides exact change impact within a server work budget. If ranking exceeds it, an explicit partial result or a clear request to narrow scope leaves normal preview and leave-only workflows available. Other sessions should retain ordinary responsiveness.

**Cause and impact.** The initial pass ranks every affected gap. It clones and revalidates the full plan for each eligible candidate, then repeats ranking inside the greedy selection loop. Returning three options per gap and limiting the eventual selection to 200 do not bound the ranking work. The request body and selected list have bounds, and the workspace read transaction specifies 20 seconds. The synchronous calculation still completed successfully after 31.5 seconds. The browser request has no app-level deadline or cancellation signal. The measured shared-instance delay is a public release blocker. The stock one-day workflow is responsive and the stock full-month workflow is a measurable slow path. [Ranking loop](../src/engine/simulator.ts#L238) · [Per-candidate validation](../src/engine/backup.ts#L43) · [Read transaction](../src/services/workspace.ts#L34) · [Browser fetch](../src/components/ui.tsx#L10)

**Smallest correction and regression.** Cap total ranking work per preview and return exact candidate coverage with an explicit “recommendations limited” state when the budget is hit. Keep the faster impact-only path and commit-side independent validation. Add a deterministic engine test for budget exhaustion and a production Chrome check that overlaps the same dense case with a separate workspace read. Measure both deadlines on the intended runtime. Raising a provider timeout alone would leave the shared-instance delay.

## Public workspace retention · Manageable for a bounded evaluation

- A fresh browser receives an opaque token for its own seeded workspace. An active cookie reused that workspace. Reset retired the caller's workspace, rotated the token and returned 404 with the old token. The second evaluator's read remained 200 at revision zero. Both the draft and published records in the retired workspace matched the pre-reset database records exactly.
- The cookie advertises 14 days. A fixture with a 30-day-old workspace creation timestamp was still accepted by the service with its original token. Workspace lookup only checks the token hash and retirement. No server-side expiry, retention job or approved cleanup procedure is implemented. The snapshot trigger forbids deletes, and foreign keys restrict workspace deletion. A cleanup procedure would need explicit support for retiring an entire disposable workspace or database while preserving active snapshots. [Cookie](../src/app/api/workspace/route.ts#L33) · [Workspace lookup and reset](../src/services/workspace.ts#L12) · [SQL immutability](../prisma/migrations/20261203000000_initial/migration.sql#L401)
- One stock workspace carried 386 master and guard rows, including 192 guards. One published and one draft December version added a combined 63,785 bytes measured with PostgreSQL `pg_column_size` on both JSON columns, or 600,231 bytes when serialized as JSON text. This omits row and index overhead. Each new saved revision adds another snapshot. The 50-version read limit only limits the response list. The rate limit permits up to 60 new workspaces/reset allocations per ten-minute bucket, or 8,640 per day at continuous nominal capacity. Neither that rate nor the generation limit bounds total storage across a deployment. [Quota](../src/services/workspace.ts#L17) · [Version list](../src/services/roster.ts#L29) · [Snapshot write](../src/services/roster-store.ts#L107)
- A separate quota fixture placed the isolated database at the current bucket limit. New workspace creation and a reset both returned `RATE_LIMITED`, with no partial reset, while the established session could still read its roster. Therefore global admission can affect a new evaluator, even though the tested workspaces were isolated. No mass traffic or hosted saturation test was performed.

For a one-off evaluator window, use one dedicated fictional-only demo database, cap total admitted workspaces and saved versions at a size verified against its storage budget, surface an explicit admission message and arrange an owner-approved retirement date for the whole disposable environment. Enforce server-side workspace expiry aligned with the advertised cookie lifetime. Preserve normal reset and isolation within that window. For an ongoing deployment, replace one-off retirement with a narrowly scoped administrative retention process for entire expired demo workspaces, including abandoned quota buckets. Keep immutable schedules in active workspaces. A queue or a separate service is unnecessary for this mitigation. No purge was attempted.

## Final A01–A18 local compliance

“Verified” refers to the local required behavior in the evidenced workflows. Public access and submission are still pending.

| ID | Local status | Evidence |
|---|---|---|
| A01 | Verified | T01/T28 generate and reload a persisted 32-person roster. Hosted T30 remains pending. |
| A02 | Verified | T01/T02/T28/T29 and EA-05 cover pods, employee membership, lead editing and effective display. |
| A03 | Verified | T01 measures the 20/3/2 primary split across 25 brands. |
| A04 | Verified | T01/T06/T13 cover distinct staff, process overlap and two-person staffing. |
| A05 | Verified | T07/T17/T32 exercise permanent work across brands and cross-brand leave. |
| A06 | Verified | T02/T20/T29/T32 and EA-02 cover durable allocation changes, explicit releases and effective ends. |
| A07 | Verified | T03 checks the three operating modes against holidays and Sundays. |
| A08 | Verified with RV-01 | T03/T04/T09 and EA-01 verify per-process calendars, date/weekday minima, offs and edits. Duplicate override Add reports the conflict late. |
| A09 | Verified | T08–T11/T29 and EA-01 separate employee availability, offs, holidays, leave and comp-off from client demand. |
| A10 | Verified | T01/T28 and EA-04 cover monthly persistence, 992 scheduled employee-days, 1,211 covered staffing slots and the empty-month boundary. |
| A11 | Verified | T06–T16/T27 and Chrome coverage details exercise staffing, capacity, authorization, availability and shift conflicts. |
| A12 | Verified | T09/T17/T22/T32 and the independent comp-off probe verify ripple effects and preferences while preserving compulsory offs. |
| A13 | Verified | T12–T14/T21 and the 192-case oracle distinguish proven shortage and unresolved work from valid generation. |
| A14 | Verified | T28 exercises all five views. EA-05 verifies effective lead grouping. |
| A15 | Verified | T20/T23/T29 and EA-02 verify persisted manual schedule edits, duties, releases and locks. |
| A16 | Verified for normal local workflows | T13/T17–T21/T24 and EA-03 cover leave impact, one-of-three staffing, safe partial/full repair and stale saves. Dense first-pass availability preview remains the operational blocker. |
| A17 | Verified with RV-01 | T33 and EA-01 cover post-generation requirement edits that preserve unaffected work and the published baseline. The master Add mismatch also applies to the optional calendar impact preview. |
| A18 | Verified | T01/T02/T29/T32 cover the fictional seed and editable extensions without changes to source. |

## Release prerequisites

1. Bound ranked preview work, provide a timely impact result when ranking hits its budget and replay the dense fixture while a second session reads its roster. Fix RV-01 and add a focused browser regression.
2. Agree on the bounded public demo retention and admission policy. Verify it using the intended runtime and database settings, including request limits, connection limits and migration access. Obtain owner authorization and credentials before any external operation.
3. Complete the README's eight assessment answers and short approach note. Verify public repository access, the intended deployment and fresh-browser T30 after authorization. Exercise the healthy and conflict flows plus reset and a second session. The candidate must verify video, LinkedIn and email deliverables. [Deployment and submission checklist](../SmartRoster_Knowledge_Pack/docs/13_DEPLOYMENT.md)


### Subsequent measurement correction

The supplemental 24-authorization probe called native Fetch's numeric status property as a function. The resulting TypeError was recorded as a missing HTTP response. Replaying the parent with the corrected probe returned HTTP 200 and the expected other workspace roster after 31.464 seconds. The observed delay and the release decision for the parent still stand. [Corrected probe and hardened results](19_RELEASE_HARDENING.md)
