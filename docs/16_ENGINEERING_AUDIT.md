# SmartRoster independent engineering audit

**Reviewed 2026-12-03 at `8dff55e`. Deployment recommendation: NO-GO.**

## Executive assessment

The application is a working local MVP. The normal December setup, PostgreSQL round trip, five browser views, change previews, transactional backup selection, and immutable published history were reproduced. The tracked engine and its tests match `20ec4e2`. A clean run reproduced all previously reported test counts.

Two High findings block release. Moving a holiday or date override in the editor silently retains the original. A roster can then validate and be publishable against the unintended configuration. Separately, ending an allocation can leave an obsolete primary release that prevents publication of an otherwise fully covered revision. Three Medium findings affect combined preview, empty-month publication, and leadership display. No Critical defect or cross-workspace data access was reproduced within the exercised scope.

This review used the frozen [requirements](../SmartRoster_Knowledge_Pack/docs/01_REQUIREMENTS.md), [business rules](../SmartRoster_Knowledge_Pack/docs/02_BUSINESS_RULES.md), [validation contract](../SmartRoster_Knowledge_Pack/docs/06_CONSTRAINT_SPEC.md), [change-management contract](../SmartRoster_Knowledge_Pack/docs/07_CHANGE_MANAGEMENT.md), [test plan](../SmartRoster_Knowledge_Pack/docs/09_TEST_PLAN.md), and [assessment checklist](../SmartRoster_Knowledge_Pack/docs/15_ASSESSMENT_COMPLIANCE.md). The original assessment PDF is not in the repository. Its mapping was reviewed as supplied. Application source, migrations, and existing tests were left untouched. Additional probes ran from temporary files against disposable loopback databases and a local production server. No deployment, push, or submission was attempted.

## Independent verification

| Check | Actual result |
|---|---|
| Git | Clean at start. Confirmed checkpoints `8867f36`, `20ec4e2`, `3948c2c`, `6842ed4`, and `8dff55e`. The engine and existing engine tests are identical to P1. |
| `npm ci` | Passed on Node 24.23.0 and npm 10.8.2. Prisma Client 7.10.1 generated during install. npm reported that ESLint 9.39.5 is deprecated. |
| `npm run typecheck`, `npm run lint -- --max-warnings 0`, `npm run build` | All exited 0. Lint emitted zero warnings. Production build included the dynamic workspace route. |
| `npm test` | 29 passed across six files. |
| `npm run db:migrate`, `npm run db:seed` | Initial migration applied to two fresh databases on PostgreSQL 14.24. Seed reported 32 employees, 25 brands and 41 responsibilities. |
| `npm run test:integration` | 10 passed on a separate loopback test database. Includes compare-and-swap concurrency, unsafe combined rollback, workspace isolation, past and future locks, and adjacent published months. |
| `npm run test:e2e` | 9 passed in Chrome 154.0.8037.57 against the production build on a distinct PostgreSQL database. |
| `npm audit` | Registry reported zero known vulnerabilities for the installed dependency graph at review time. |
| Python witness | `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py` passed. The TypeScript generator was separately exercised by T01 and the persistent/browser tests. |
| `npm run benchmark` | 32 employees/25 brands p50 55.03 ms and p95 60.93 ms across 29 measured invocations. 64 employees/50 brands p50 98.70 ms and p95 100.04 ms across 21. Both filled every required slot. Linux 6.8, Intel Core i5-13450HX, 16 available logical CPUs. Both fixtures use fixed offs and required zero repair states. |

### Additional adversarial evidence

- An independent enumerator considered 192 small, single-week configurations with two employees, varying their employment start, mandated and fixed offs, work streak, capacity, approved comp-off, eligible allocation dates, and demand of one or two. It enumerated employee off subsets and checked every required day. SmartRoster returned 7 feasible, 173 proven infeasible, and 12 unresolved. The oracle found all 185 of the latter two groups infeasible. There was no disagreement on a proof or on a roster declared feasible in this sample. The oracle covers one responsibility with backup authorizations. The existing T14/T19 multi-duty fixtures independently exercise contested capacity and bounded repair.
- Reversing every top-level input array of the flexible December seed reproduced the same complete result, including search counters. An employee with four active days and an arithmetically zero prorated allowance still received their compulsory Sunday off.
- A Dec 16 comp-off for E01 through the service opened three gaps across two brands. Authorized combined backups closed all three, and the approved comp-off record persisted.
- With two distinct sessions, a foreign draft ID was refused by preview, commit, and publication. The second workspace revision remained unchanged. A direct PostgreSQL attempt to point one workspace month to the other's draft failed with Prisma `P2003`. The published-run immutability and reset behavior also passed the existing integration suite.
- A 390 px browser viewport generated the December roster with no page-level horizontal overflow. Its 1,649 px matrix remained horizontally scrollable inside the page.
- Other temporary fixtures reproduced EA-01 through EA-05 below. These probes asserted the observed behavior and did not change checked-in expectations.

## Assessment compliance matrix

**Verified** means the local evidence supports the requirement within the demonstrated scope. **Partial** identifies a reproduced gap. Public access and all submission items have a separate release gate.

| ID | Status | Evidence and qualification |
|---|---|---|
| A01 | Verified locally | T01 round-tripped a generated 32-person roster through PostgreSQL. T28 generated and reloaded it in Chrome. Public evaluator access is pending. |
| A02 | Partial | T01/T02/T28/T29 verified editable records, four pods, and pod leadership. A departed lead is still printed as January's lead in EA-05. |
| A03 | Verified | T01 measured 20 single-primary brands, three with two, and two with three in the 25-brand seed. |
| A04 | Verified | T06 distinguishes staff from assignments and forbids offsets across processes. T13 and T28 browser checks showed 2/2 staffing and the one-of-three absence case. |
| A05 | Verified | T32 created a second permanent primary authorization through the browser, scheduled 80 workload units for E21 and listed both affected duties on leave. |
| A06 | Partial | T02 verifies durable allocation end dates and T32 verifies browser creation. Ending an allocation tied to a prior release can strand a revision in EA-02. |
| A07 | Verified | T03 exercises all three recurring modes on Sunday and a public holiday, including distinct process calendars. The modes are exposed in the Brands and Process Rules forms. |
| A08 | Partial | T03/T04/T09 and T33 verify process-specific rules, dated and weekday minima, and different offs. Editing an override's effective date silently retains its previous demand in EA-01. |
| A09 | Partial | T08–T11, T28, and the additional comp-off probe verify independent availability, offs and boundary handling. A moved holiday can suppress coverage on both dates in EA-01. |
| A10 | Partial | T01/T28 verify month selection and a complete effective December roster with 992 employee days and 1,211 required staffing slots. Empty historical scope can be published as feasible in EA-04. |
| A11 | Verified | T06–T16/T27 and browser coverage checks verified headcounts, authorizations, available staffing, integer capacity, exclusive windows/groups and actionable conflicts. |
| A12 | Verified | T09/T17/T22/T32 and the independent comp-off case verified cross-brand impact and preference handling. Compulsory offs remained binding. |
| A13 | Verified | T12 and T12/T33 verified a staffing upper bound, a partial draft and disabled publication. The independent oracle found no false proof among the 173 cases classified as proven infeasible. |
| A14 | Verified | Chrome T28 exercised company, pod, brand, process and employee perspectives, with roster cells, staffing and lead grouping. EA-05 qualifies the future lead label. |
| A15 | Partial | T20/T23/T29 verified a manual off swap, authorized backup, lock handling and a reasoned primary release. EA-02 exposes a missing recovery path after a later authorization change. |
| A16 | Partial | T13/T17/T21/T24 verified change impact, no-backup outcomes and saving leave alone or with valid backups. T18/T25 proved rechecking and rollback. The customized selection cannot be reviewed as a combination before submission in EA-03. |
| A17 | Partial | T33 verified a post-generation minimum increase, an authorized resolution, preserved unaffected assignments and an immutable published baseline. A moved override can also unintentionally change the former date in EA-01. |
| A18 | Verified with qualifications | T01/T02/T29/T32 verified a realistic fictional seed and editable extensions without source changes. EA-01 and EA-05 qualify temporal configuration management. |

## Confirmed findings

### EA-01 · High · Moving a calendar record duplicates its effective date

**Locations.** [Master form submits only the edited record](../src/components/master-data.tsx#L252), [master contracts lack an original key](../src/lib/contracts.ts#L23), [holiday and override writes](../src/services/configuration.ts#L101), [override persistence](../src/services/config-store.ts#L67).

**Reproduce.** In a fresh demo, generate December. In Settings → Holidays, edit “December demo holiday” from Dec 25 to Dec 24 and save. Reload and generate a revision. Separately, in Clients → Date overrides, move the Dec 15 B21-CS minimum of two to Dec 16 and save.

**Expected.** A successful edit changes the selected record atomically. If changing the natural key is unsupported, its fields should be read-only and the interface should explain how to replace it.

**Actual.** Both edits display “Changes saved.” PostgreSQL still contains the Dec 25 and Dec 24 holidays with the same label, and both Dec 15 and Dec 16 B21-CS overrides with minimum two. For B02-CS the revised report showed `isOpen=false, required=0` on both Dec 24 and Dec 25 and remained publishable. The application upserts by the newly submitted key and has no reference to the original one.

**Impact.** A valid-looking plan can omit coverage on the intended working day or require staffing on a date where an override was supposed to be removed. This is a release blocker.

**Correction.** Submit the original key for edits and update the row under workspace/revision ownership. Reject a collision with an existing target key. Alternatively, prohibit key edits and make the alternative explicit. Check the same pattern for guard statuses, where the upsert also uses the submitted natural key.

**Regression.** Browser and PostgreSQL tests for moving a holiday and changing a coverage override's date or scope. Assert the original key is absent from current configuration, the new one is present once, and regenerated coverage changes only on the intended dates. Assert rollback on a key collision and unchanged published history.

### EA-02 · High · Ending an allocation leaves a release that blocks publication

**Locations.** [Draft initialization copies baseline releases](../src/engine/draft.ts#L20), [validator requires an active primary allocation](../src/engine/validator.ts#L238), [supported changes omit withdrawal of a release](../src/engine/schemas.ts#L83), [publication gate](../src/services/roster.ts#L76).

**Reproduce.** Use one operating date, Dec 16, with X minimum one, and employees A and B both employed Dec 16 only. Give each a primary X allocation of cost 20 effective from Nov 1, no off entitlement and no exclusivity. Generate. Release A's X duty on Dec 16 with a reason and publish; B still covers the minimum. Set A's allocation end to Dec 16, the exclusive boundary, then generate a revision and attempt to publish it.

**Expected.** Preserve the release in the old immutable version. In the new draft the release no longer applies and should be retired, or the manager should have an explicit way to reconcile it while keeping the old snapshot.

**Actual.** Version 3 has zero missing staffing slots and no authorization shortage. Its sole mandatory error is `INVALID_PRIMARY_RELEASE`. Generation returns `UNRESOLVED`. Publication returns `VALIDATION_FAILED`, while the old published snapshot still validates. Regeneration copies the obsolete release again. The current edit API and UI have no release-withdrawal action.

**Impact.** A normal combination of manual editing and staff reassignment can make publication impossible without reversing valid configuration changes or abandoning the workspace. This is a release blocker.

**Correction.** Keep frozen past release records and reconcile obsolete future releases in a new version. Add explicit release withdrawal if needed to restore a still-effective primary duty. Never rewrite a published run.

**Regression.** Service test for release → publish → end allocation → regenerate → publish, with no gap after regeneration and old release history unchanged. Add role type change, ended employment and a still-effective release as separate cases.

### EA-03 · Medium · Customized backups are not reviewed as a combined selection

**Locations.** [Preview API receives a change only](../src/app/api/workspace/route.ts#L18), [default resolution](../src/engine/simulator.ts#L213), [checkbox and save conditions](../src/components/change-preview.tsx#L175), [transactional selection check](../src/services/changes.ts#L124).

**Reproduce.** On Dec 16 let A hold X and Y at 40 units each. Let B hold Z at 40 units and have backup authorization for X and Y at 40 each. All three minimums are one. Generate, preview leave for A, then check B for both exposed gaps and try to save.

**Expected.** The review recalculates both selections together and reports the capacity error before enabling the combined save. The legitimate leave-only action remains available.

**Actual.** B is correctly eligible for either gap alone, the greedy suggestion selects one, and both boxes can then be checked. The impact display does not update and the combined save is enabled. Save rejects the pair with the workload explanation. PostgreSQL rolls back the leave and revised draft, and the revision stays unchanged.

**Impact.** The preview cannot support a reliable decision for customized alternatives. The authoritative commit prevents an unsafe saved assignment.

**Correction.** Add a bounded read-only server check of the selected combination using the existing engine and preview binding. Display its coverage and conflicts and gate combined save. Keep the existing commit checks, including the revision check.

**Regression.** Browser test the incompatible pair and each single selection before attempting any write. Verify safe selection, stale invalidation and independent server rollback for a bypassed client.

### EA-04 · Medium · A month with no operational scope can be published

**Locations.** [Input checks presence of master arrays](../src/engine/input.ts#L171), [no-demand warning and publishable flag](../src/engine/validator.ts#L230), [publication validation](../src/services/roster.ts#L76), [validated status](../src/components/workspace-app.tsx#L225).

**Reproduce.** From a fresh workspace select October 2026, before any seed employment or configured operating responsibility is effective. Generate and publish.

**Expected.** The UI distinguishes “no active roster scope” from verified staffing and blocks normal publication or uses an explicitly acknowledged empty state. A valid roster with employed staff and intentionally zero coverage minima can still use N/A metrics.

**Actual.** The API returns `FEASIBLE`, zero entries, zero coverage rows and `publishable=true`. The matrix is empty and staffing fulfillment correctly shows N/A, but the UI also shows “Validated” and successfully publishes the zero-row version.

**Impact.** A wrong month or fully ended configuration can be recorded as an approved operational roster. No coverage fraction is overstated, but the publication status is misleading.

**Correction.** Validate operational scope separately from coverage denominator. Keep intentional zero-demand cases where eligible employees are scheduled and flag the empty roster distinctly.

**Regression.** Verify October's empty scope, a month with working employees and all zero minima, and normal December publication. Assert the correct distinct statuses.

### EA-05 · Medium · A departed employee still appears as lead of a later roster

**Locations.** [Lead membership check uses workspace as-of date](../src/services/configuration.ts#L24), [pod group renders the configured lead without checking the selected period](../src/components/roster-grid.tsx#L97).

**Reproduce.** In Team, set Aarav Rao (E01, North lead) to end employment before Dec 17. Generate January 2027 and open Pod → North. No adjacent publication is required to observe the group label.

**Expected.** January should identify an effective lead, show no active lead, or flag the vacancy explicitly. A historical roster should retain its original leadership display.

**Actual.** The edit is accepted because the lead is employed on the fixed Dec 1 workspace as-of date. January correctly has no E01 roster entries, but the pod header still says “North · Lead: Aarav Rao.”

**Impact.** A future operational handoff can point to someone no longer employed. Staffing coverage still excludes that employee correctly.

**Correction.** At minimum, render lead eligibility using the roster period. For a future leadership change, define a simple effective-date transition or flag a missing replacement rather than rewriting earlier snapshots.

**Regression.** Test a lead who ends before the selected month, a mid-month departure, a replacement, and a previously published snapshot whose original label must be preserved.

## Persistence, operational risks and code quality

- **Verified defenses.** The migration applied cleanly on blank PostgreSQL. Workspace-scoped keys protected the tested cross-tenant references. Authorization uses the cookie digest, and mutation requests are origin-checked and size-limited. The tested browser session cookie was HttpOnly, Secure and SameSite=Lax. The production static client chunks did not contain `DATABASE_URL`. The service validates under a conditional revision increment, and tests observed one winner for concurrent saves and no writes after a rejected combined selection. Snapshot immutability is enforced in SQL in addition to the service. [API](../src/app/api/workspace/route.ts#L15) · [workspace transaction](../src/services/workspace.ts#L43) · [migration](../prisma/migrations/20261203000000_initial/migration.sql#L299)
- **Previews are costlier than the generation benchmark.** A single full-December E01 comp-off preview on the fixed sample took 6.635 seconds in a temporary local harness, processed 992 employee days, opened 59 staffing slots and proposed 59 backups. This is one measured invocation. It does not establish public throughput or a failure threshold. Ranking clones and revalidates the full plan for each eligible option and repeats that work during greedy selection. Generation has a quota, and dense preview and commit work are not covered by that quota. Before exposing the app publicly, set a practical preview cost budget, rate-limit expensive operations, and profile long and dense cases without dropping final independent validation. [Ranking](../src/engine/backup.ts#L52) · [Greedy resolution](../src/engine/simulator.ts#L213) · [Generation quota](../src/services/workspace.ts#L54)
- **Public operations remain unverified.** A global quota serializes and caps workspace provision/reset. Inactive browser workspaces and immutable runs have no documented working cleanup mechanism in the repository. The database trigger intentionally prevents normal roster deletes. Before a long-lived public demo, define an authorized retention procedure and bounds for stored versions and guard data, then test with the actual provider and connection limits. A global bound is helpful for cost control and can also make admission sensitive to unrelated traffic. These are release risks, not a reproduced isolation failure. [Provision/reset](../src/services/workspace.ts#L17) · [Known status read](../src/services/config-store.ts#L59)
- **Validation and persistence.** Application checks enforce overlapping effective periods and semantic references inside the workspace transaction. SQL keys and CHECK constraints cover many structural conditions. This design relies on using the service for master writes. Keep an independent validator and a solver ledger, and strengthen their parity checks for invalid live locks. Reduce repeated input preparation and whole-plan validation within a request where scoped checks are proven equivalent. Retain typed snapshot parsing at the database boundary and plan a schema-version reader before changing the JSON contract. [Input intervals](../src/engine/input.ts#L48) · [Snapshot boundary](../src/services/roster-store.ts#L86) · [Report recomputation](../src/services/roster.ts#L18)
- **Test quality.** The current suites use real engine code, PostgreSQL, and Chrome. The published mutation test asserts a generic throw, so it should also assert the immutability rejection and the exact unchanged data. Existing date override and end-date cases test creation or an unreferenced end, respectively, so they miss EA-01 and EA-02. Add a selected-combination browser test, an empty-scope case, and a future lead case rather than relying on extra healthy runs. A broader oracle should include multiple simultaneous duties, shifts, and cross-month cases. Explicitly preserve small deterministic failure fixtures and distinguish test-only synthetic plans from production schedule data. [Integration coverage](../tests/integration/persistence.test.ts#L58) · [Published test](../tests/integration/persistence.test.ts#L119) · [Browser coverage](../tests/browser/changes.spec.ts#L83)

The fixed demo as-of date, fictional staffing workload units, known off context, and bounded heuristic are documented limitations. Workload estimates are not payroll, productivity or hourly coverage guarantees. Unresolved search is not proof. The review did not establish behavior under production traffic, external TLS/pooler/migration settings, a hosted browser session, or soft launch quotas.

## Correction and release sequence

1. Correct date-key edits and stale future releases. Add the specified persistence and browser regressions and verify both published history and effective dates.
2. Add precommit validation for customized backup selections. Correct the empty roster publication state and operational lead labels.
3. Rerun the unchanged and new unit, PostgreSQL and production browser suites. Profile month-long changes and cap high-cost public operations. Verify migrations against a staging-equivalent database before wiring public credentials.
4. Finish the required README answers and approach note. Public application verification, accessible GitHub repository, video, LinkedIn and confirmed submission details remain open in the [release checklist](../SmartRoster_Knowledge_Pack/docs/15_ASSESSMENT_COMPLIANCE.md#submission-acceptance--pdf-pp67-710). Request deployment authorization and credentials only when the corrected release candidate is ready.

**Exit decision.** EA-01 and EA-02 must be corrected before public deployment. This local baseline is sufficient to demonstrate the normal assessment workflow, with the above limitations made explicit. The checks do not justify a public release or a claim of complete submission compliance.
