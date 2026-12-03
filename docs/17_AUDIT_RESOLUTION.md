# SmartRoster audit resolution

All five confirmed findings from the independent audit of `8dff55e` passed local regression verification. The corrected checkpoint awaits independent re-verification. The audit's NO-GO stays in effect for public deployment. [Independent audit and original reproductions](16_ENGINEERING_AUDIT.md)

The corrections use the existing engine, snapshot format and revision transactions. No dependencies or migrations changed. The original tests and their assertions remain in the gate.

## EA-01 · Holiday and date override lifecycle · High

**Root cause and before.** The form sent only the edited natural key. Persistence upserted that destination, leaving the source active. Moving the Dec 25 holiday to Dec 24 left B02-CS closed on both dates. Moving the B21-CS Dec 15 override to Dec 16 left both minima at two.

**Correction and after.** The form sends the original key. The workspace-scoped transaction updates that row atomically and rejects a missing source or a destination collision. The simulator applies the same key change and reevaluates both dates. B02-CS now closes Dec 24 and requires one person on Dec 25. B21-CS returns to a minimum of one on Dec 15 and requires two on Dec 16. Preview and committed coverage metrics agree. Published plans and saved configuration snapshots retain their original keys. Dated guard edits use the same scoped update pattern.

**Files changed.** [Master forms](../src/components/master-data.tsx#L248), [workspace UI](../src/components/workspace-app.tsx), [application contracts](../src/lib/contracts.ts), [configuration transactions](../src/services/configuration.ts), [record persistence](../src/services/config-store.ts#L68), [change service](../src/services/changes.ts), [simulation](../src/engine/simulator.ts), [calendar keys](../src/engine/calendar.ts#L20), [engine schemas](../src/engine/schemas.ts) and [engine types](../src/engine/types.ts).

**Regression and status.** Resolved locally. Against `8dff55e`, Chrome found both holiday records, the holiday service preview rejected the proposal and the override preview reported only the replacement date. The green Chrome and PostgreSQL checks cover both moves, including override scope change, invalid dates, record collisions, unchanged revision on rollback, foreign source lookup and unchanged publication. A moved calendar fact can expose a real staffing gap in the existing plan. The impact preview shows that gap so the manager can repair it or regenerate. [Chrome reproduction](../tests/browser/audit-regressions.spec.ts#L6) · [PostgreSQL regressions](../tests/integration/persistence.test.ts#L271)

## EA-02 · Obsolete primary allocation releases · High

**Root cause and before.** A new draft copied every primary release even after the primary authorization expired. The independent validator correctly rejected the obsolete release. The otherwise covered A/B fixture returned `UNRESOLVED` with `INVALID_PRIMARY_RELEASE`.

**Correction and after.** New drafts and change revisions reconcile inherited releases against effective primary authorizations for applicable dates. Still-effective releases, frozen dates and assignment locks remain in force. Duplicate, unknown and out-of-scope release records remain visible to the validator. In the A/B fixture, ending A's authorization on Dec 16 retires A's exception in the new draft. B keeps X covered, publication succeeds and the published version containing A's release stays intact.

**Files changed.** [Release reconciliation](../src/engine/plan.ts#L26), [draft initialization](../src/engine/draft.ts), [change simulation](../src/engine/simulator.ts) and [change and unlock revisions](../src/services/changes.ts).

**Regression and status.** Resolved locally. The pre-fix engine failed regeneration for an ended allocation, changed allocation role and ended employment. The pre-fix service rejected publication. All three variants pass now, as do the preview reconciliation, preservation of a still-applicable release, frozen past behavior and the PostgreSQL release → publish → end → regenerate → publish workflow. Publication still runs the independent validator. A release that remains effective continues to suppress that primary duty for its recorded date. [Engine regressions](../tests/engine/audit-regressions.test.ts#L20) · [PostgreSQL reproduction](../tests/integration/persistence.test.ts#L338)

## EA-03 · Combined backup previews · Medium

**Root cause and before.** Backup suggestions were checked individually. Editing the checkboxes left the original suggested resolution in the preview. Assigning B to both X and Y in the audit fixture appeared saveable until the commit rejected the combined 120-unit workload.

**Correction and after.** Checkbox changes request a revision-bound, read-only check of the full selection. The UI shows the resulting coverage or conflict before enabling the combined save. It ignores superseded responses. Both B choices now show the capacity conflict, one choice leaves one missing slot in a partial draft, and leave alone remains available. The transaction still validates selections with the persisted configuration and rolls back an unsafe write.

**Files changed.** [Workspace route](../src/app/api/workspace/route.ts), [application contracts](../src/lib/contracts.ts), [change service](../src/services/changes.ts#L81), [simulation](../src/engine/simulator.ts), [preview panel](../src/components/change-preview.tsx) and [workspace UI](../src/components/workspace-app.tsx).

**Regression and status.** Resolved locally. The baseline browser test failed because the combined conflict never appeared before save. Chrome now verifies the disabled unsafe action, the leave-only action and the save with one backup. PostgreSQL verifies the read-only check, the stale-revision refusal and the existing rollback on a direct unsafe commit. Selected-combination checks skip automatic ranking. The initial recommendation pass can still be expensive for long changes. [Chrome reproduction](../tests/browser/audit-regressions.spec.ts#L42) · [PostgreSQL preview and revision](../tests/integration/persistence.test.ts#L386) · [Direct commit rollback](../tests/integration/persistence.test.ts#L149)

## EA-04 · Empty-month publication · Medium

**Root cause and before.** Zero required coverage produced a warning even when the configuration supplied no active employees in the selected month. October 2026 could therefore show “Validated” and publish an empty plan.

**Correction and after.** The validator emits the mandatory `EMPTY_ROSTER_SCOPE` conflict when both employee scope and required demand are absent. The UI shows “No active roster scope,” reports staffing fulfillment as N/A and disables publication. The service rejects direct publication. An intentionally non-operating month with valid scheduled employees and zero demand can still publish with N/A staffing fulfillment. Missing master configuration continues to fail input validation.

**Files changed.** [Independent validator](../src/engine/validator.ts#L230), [conflict type](../src/engine/types.ts) and [workspace UI](../src/components/workspace-app.tsx).

**Regression and status.** Resolved locally. Before the fix, the engine marked October publishable, Chrome found an enabled Publish button and PostgreSQL accepted publication. The corrected gate verifies October, the intentional zero-demand case, missing masters and normal December publication. A genuinely empty workspace must select an operating month or supply effective configuration to publish. [Engine regression](../tests/engine/audit-regressions.test.ts#L49) · [PostgreSQL reproduction](../tests/integration/persistence.test.ts#L359) · [Chrome reproduction](../tests/browser/audit-regressions.spec.ts#L75)

## EA-05 · Departed pod leads · Medium

**Root cause and before.** The roster header showed the configured lead without checking membership and employment on the displayed dates. January still named Aarav Rao after his employment ended before Dec 17.

**Correction and after.** Pod headers evaluate leadership eligibility by roster date. Live views use frozen configuration for historical days when available. Live December shows Aarav Rao through Dec 16 and an unassigned lead from Dec 17. January shows “Unassigned” until the manager selects an eligible replacement. The earlier published December snapshot retains its original lead.

**Files changed.** [Roster grid](../src/components/roster-grid.tsx#L34).

**Regression and status.** Resolved locally. The baseline Chrome test failed on the lead label. The corrected test exercises a mid-month departure, the later month, a replacement and the frozen published label. The data model still has one configured lead per pod. For live dates lacking frozen history, an eligible replacement follows the current configuration. [Chrome reproduction](../tests/browser/audit-regressions.spec.ts#L86)

## Verification gate

Checks ran on Node 24.23.0, with isolated loopback PostgreSQL 14 databases and Chrome 154.0.8037.57 against the Next.js production build. All commands below exited zero.

| Check | Result |
|---|---|
| `npm test` | 35 passed across seven files, including six new cases. The TypeScript generator filled all 1,211 required seed slots. Independent validation and input-order determinism passed. |
| `npm run db:migrate` and `npm run db:seed` | Existing migration applied to fresh local databases. The seed command created 32 employees, 25 brands and 41 responsibilities in an isolated workspace. |
| `npm run test:integration` | 16 passed, including six new cases. Covered exact published plan and configuration preservation, transaction rollback, scoped ownership, stale revisions, one winner on a concurrent save, assignment locks and adjacent published months. |
| `npm run test:e2e` | 13 passed, including four new cases. All five roster views, cross-brand leave, combined backups, client changes and draft/live/published views were exercised with persisted data. |
| Independent 192-case audit oracle | Reran the earlier temporary single-duty enumerator. It agreed on seven feasible and 185 infeasible fixtures. The scheduler issued proofs for 173 and returned `UNRESOLVED` for the remaining 12. No false proof or missed feasible fixture. The reordered flexible seed, three-gap cross-brand comp-off and partial-week fixed off probes also passed. |
| `python3 SmartRoster_Knowledge_Pack/reference/verify_seed_witness.py` | Passed the healthy witness, cross-brand leave with combined backups, multi-resource absence and eight-gap structural shortage cases. |
| `npm run typecheck`, `npm run lint -- --max-warnings 0`, `npm run build` | Passed. Lint emitted zero warnings. |
| `npm audit` | Registry reported zero vulnerabilities. |
| `npm run benchmark` | 32 employees and 25 brands reported p50 51.80 ms and p95 58.21 ms across 30 samples. 64 employees and 50 brands reported p50 98.91 ms and p95 111.98 ms across 21. Both fixed-off fixtures filled every slot with zero repair states. |

Use the README's separate integration and browser database setup to replay the checked-in gates. The temporary independent oracle used a fixed seed of `103391` and enumerated legal off subsets for two employees, one open week and one responsibility. It varied start dates, off entitlements, work streaks, capacity, comp-off, allocation dates and staffing minimums. The checked-in engine suite also runs its separate 48-case exhaustive check. [Local verification commands](../README.md) · [Independent audit protocol](16_ENGINEERING_AUDIT.md#additional-adversarial-evidence)

## Assessment and release

Reviewed A01–A18 against the assessment checklist and reran the local tests behind the matrix. The corrected evidence for A02, A06, A08–A10 and A14–A18 is recorded alongside the retained coverage for each other item. The public evaluator workflow and submission artifacts still have their own acceptance gate. [A01–A18 evidence](../SmartRoster_Knowledge_Pack/progress/ASSESSMENT_EVIDENCE.md) · [Assessment checklist](../SmartRoster_Knowledge_Pack/docs/15_ASSESSMENT_COMPLIANCE.md)

The independent audit measured 6.635 seconds for one dense first-pass comp-off preview. The full ranking path still needs profiling and a public cost budget. Workspace admission quotas and retention, production provider settings and public smoke remain unverified. The demo retains its explicit as-of date and the scheduler retains bounded heuristic search. Next, have an independent reviewer replay EA-01–EA-05 on the checkpoint, then use the release checklist for operational readiness and the remaining assessment artifacts. No external deployment occurred. [Operational risks](16_ENGINEERING_AUDIT.md#persistence-operational-risks-and-code-quality)
