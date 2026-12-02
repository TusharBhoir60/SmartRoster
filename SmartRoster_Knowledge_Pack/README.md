# SmartRoster — implementation knowledge pack

**Baseline:** Hybrid V2, engineering decision freeze v1.1 (assessment compliance audit). **Status:** specification only; no application code, deployments, or engine tests have been completed. Designed for the DataStraw Tech Internship Assessment (four-day deadline; 1.5–2 days focused effort). Extract the pack into a new repository or merge carefully into an existing one. This README is a pack index, not the final submission README; replace or extend it at release without losing links to the specifications.

## Start here

1. Read [AGENTS.md](AGENTS.md) and [project scope](docs/00_PROJECT_SPEC.md).
2. Read [requirements and source hierarchy](docs/01_REQUIREMENTS.md), [business rules](docs/02_BUSINESS_RULES.md), [implementation plan](docs/11_IMPLEMENTATION_PLAN.md) and [current state](progress/CURRENT_STATE.md).
3. Follow the phase-specific documents below. Do not load the entire project history into every model context; load relevant specs and inspect actual code.
4. Use the reusable prompts in [PROMPTS.md](PROMPTS.md). Work autonomously through authorized phases, with automatic tests and Git checkpoints. Update progress before a context reset or interruption.

| File | Authoritative purpose |
|---|---|
| docs/00_PROJECT_SPEC.md | Scope, goals, product behavior and priorities |
| docs/01_REQUIREMENTS.md | Official assessment traceability and deliverables |
| docs/02_BUSINESS_RULES.md | Calendar, employment, availability, workload and primary allocation semantics |
| docs/03_ARCHITECTURE.md | Boundaries, stack, interfaces, security and repository layout |
| docs/04_DATA_MODEL.md | Physical schema contract, keys, constraints and snapshot model |
| docs/05_SCHEDULER_DESIGN.md | Deterministic generation, off placement, MRV, repair, complexity |
| docs/06_CONSTRAINT_SPEC.md | Validator, conflict codes, status and coverage metrics |
| docs/07_CHANGE_MANAGEMENT.md | Simulation, manual edits, locks, publishing, transactions |
| docs/08_UI_SPEC.md | Minimal UI, five views and demo flow |
| docs/09_TEST_PLAN.md | Test IDs, gates, invariant and integration testing |
| docs/10_EDGE_CASES.md | Adversarial review counterexamples and pitfalls |
| docs/11_IMPLEMENTATION_PLAN.md | Phases, acceptance gates, time budget and cuts |
| docs/12_DECISIONS.md | Accepted design decisions, limitations, remaining empirical work |
| docs/13_DEPLOYMENT.md | Deployment, submission, README and interview readiness |
| docs/14_SEED_DATA.md | Exact fictional dataset and constructive witness |
| docs/15_ASSESSMENT_COMPLIANCE.md | PDF-by-PDF requirement checklist, optional decisions and release evidence gate |
| progress/ | Live state, tasks, issue register, session log |
| reference/verify_seed_witness.py | Optional independent fixture audit; not application code |

## Release principle

A roster is not valid merely because the generator returned it. Only independent validation can establish compliance with configured constraints. A heuristic failure is not a proof of infeasibility. Do not promise optimality, staffing productivity or a runtime that has not been measured.

Source files remain the original user-provided documents; this pack maps their requirements and records our later decisions. It does not include or need the full brainstorming transcripts. No external service credentials are included. The independent witness audit ran successfully; see `docs/14_SEED_DATA.md` for exact results. All sample identities and dates used for demonstration are fictional configuration, not real employee data.
