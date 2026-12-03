# Tasks — implementation tracker

Mark complete only after gate evidence. See CURRENT_STATE.md and SESSION_LOG.md for checkpoint and command evidence.

- [x] P0: inspect repo and install/pin verified stack, scripts, types, smoke test, Git checkpoint.
- [x] P1a: canonical date/calendar, availability, guard context, demand and config validation (T03–T05,T08,T10,T11).
- [x] P1b: independent validator, metrics, primary/authorization/capacity/shift checks (T06,T07,T15,T16,T27).
- [x] P1c: feasibility, weekly off selection, MRV, bounded repair, deterministic outcomes (T09,T12–T14,T19,T22).
- [x] P1d: pure impact simulator and backup eligibility/combined plan (T17,T18); seed witness and generated result T01; benchmark T31; gate.
- [x] P2: physical schema, migrations, seed, isolated workspace CRUD, CAS transactions, snapshots (T02,T20–T26,T29 service tests); gate.
- [x] P3: master data/config, five matrix views, generation/edit/coverage/conflicts (T28,T29); gate.
- [ ] P4: preview, leave-alone and combined save, locks, publish/revision, end-to-end tests (T17–T25); gate.
- [ ] P5a: independent code audit and regression fixes; complete applicable T01–T33, typecheck/lint/build and benchmark.
- [ ] P5b: public deployment with owner authorization, fresh-session smoke, README eight answers, approach note, env example, GitHub.
- [ ] P5c: owner video 3–5 min, LinkedIn, verified links/recipient and submission.

- [ ] PDF compliance: record A01–A18 evidence and submission checklist in `docs/15_ASSESSMENT_COMPLIANCE.md`; T32/T33 verified in P4/P5.

Optional only if gates on track: CSV, deeper repair, advanced fairness, alternate plan comparisons, detailed version history UI. Record deferred work explicitly.


## P1 assessment evidence

Reproduce via `npm test`. Source files are under `src/engine/`, with fictional configuration in `src/demo/seed.ts`. These checks cover the engine portion of assessment items. Persistence and browser acceptance remain open where required.

| Assessment items | Verified engine evidence | Remaining work |
|---|---|---|
| A01, A02, A03, A04, A18 | T01 seed verifies 32 employees, four pods and leads, 25 brands, the 20/3/2 distinct primary split and 41 real responsibilities. T06 and T13 cover process overlap and distinct staffing. | P2/P3 persisted and editable records, P5 public smoke. |
| A05, A12 | T07, T09, T17 and T32 validate cross-brand load and leave impact, permanent multi-brand primary work and preference warnings. | P3/P4 visible schedules and change flow. |
| A07, A08, A09 | T03–T05 and T08–T11 cover separate calendars, weekday and date precedence, employment, holidays, leave, comp-off and weekly offs across boundaries. | P3 editable controls and browser evidence. |
| A10, A11, A13 | T01, T06–T16, T19, T22 and T27 cover full month generation, shortages, workload, incompatible shifts, explicit infeasibility and deterministic repair. | P3 generation and coverage views. |
| A15, A16, A17 | T17–T21, T23 and T33 cover pure mutation, safe combined backup selection, release/lock validation, future rule changes and preservation of unaffected work. | P2/P4 revision transactions, history and end-to-end checks. |
| A06, A14 | Tracked in P2 and P3. | Scoped assignment CRUD and all five browser views. |

## P2 assessment evidence

- A01–A04 and A18: PostgreSQL migration, scoped dataset and T01 round trip verified a generated December roster identical to the pure engine result.
- A06–A09 and A15: T02/T29 persisted additions, rules, holidays and allocation end dates. T20/T23 exercised manual assignments, explicit future unlocks and frozen past dates.
- A16: T17/T24 verified published versions, live leave gaps and a validated backup revision. T18/T21 and T25 verified rollback, leave alone and one winner on concurrent saves. T26 rejected foreign IDs and isolated reset. Browser evidence remains P3/P4.

## P3 assessment evidence

- T28 covers A01, A02, A04, A09, A10 and A14 in the browser. It generated a persisted 32-person roster, checked all five perspectives, inspected lead grouping, multi-person coverage, employee exclusions and a month switch, then reloaded.
- T20/T29 covers A06, A08, A11, A13, A15 and A18 in the browser. It created a pod and employee, saved a flexible off swap and authorized assignment, and reloaded a persisted daily minimum shortage. The configuration screens also expose all calendar modes, holiday and availability events, weekday minimums and optional exclusive windows.
