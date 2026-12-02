# Project specification — Hybrid V2

## Goal
Build a browser-based, allocation-preserving workforce roster planner for an operations company serving multiple D2C brands. It should generate monthly schedules, calculate process-specific demand, detect impossible or unresolved coverage, validate manual changes and help managers resolve post-generation availability changes. Preserve primary client relationships, avoid unsafe assignments, explain shortages. Not a generic CRUD calendar, unrestricted workforce optimizer, payroll system or production HR platform.

## Scope and priorities
- **P0 assessment:** editable employees, pods/leads, brands, processes and allocations; employee availability, weekly offs, comp-offs and holidays; independent brand/process calendars and daily minimum headcounts; monthly generation for 30+ staff; validate overlaps, shortages and ripple effects; all five views; manual editing; post-generation change demonstration; realistic seed; public working deployment and required submission deliverables.
- **P1 design baseline:** pure TypeScript engine, deterministic allocation-preserving scheduling with bounded MRV gap repair, sound preflight checks, automated tests, what-if leave preview, explicitly authorized backup suggestions, simple immutable roster versions, revision checks and demo isolation. Independent validation and tests are engineering essentials, not optional polish. Basic change handling remains P0 if advanced preview must be simplified.
- **P2 if time remains:** CSV export, deeper repair search, alternative plan comparison, fairness refinements, dashboard polish, detailed history UI.
- **Exclude:** LLM in critical path, Python optimization service, microservices, full auth/approval/notifications, drag/drop calendar, payroll/leave balances, hourly staffing/overnight shifts, advanced analytics/event sourcing.

## Success and workflow
Manager configures master data → chooses month → generates draft → sees valid coverage or explicit conflicts → edits or simulates change → verifies combined resolution → publishes only verified roster. Record legitimate leave even when coverage cannot be resolved. Published snapshot remains unchanged; current operations are re-evaluated using live effective rules; a new revision can fix future work. A role selector is a view filter, not authentication.

Default sample: December 2026, 32 employees, 25 brands (20 single primary owners, 3 two-owner and 2 three-owner brands), four pods, four core processes CS/ACC/retention/NDR. Secondary authorization and actual temporary backups demonstrate cross-brand work. See seed spec for concrete feasible witness and failure variants. Fictional Indian holiday dates, Asia/Kolkata business date convention. No claim of actual DataStraw policies.

## Definition of done
All mandatory traceability rows in `01_REQUIREMENTS.md` have implemented evidence; healthy seed generation independently validates; infeasible scenario remains explicit; leave and combined backup flow works; five views and CRUD work on deployed app; automated regression suite and production build pass; actual benchmark and limitations recorded; user verifies submission links/video. A partial draft is an acceptable operational result, not a passing publication. No claim of global optimality or guaranteed feasibility search. Planning completed; implementation not started.
